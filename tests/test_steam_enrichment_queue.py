from datetime import UTC, datetime, timedelta
from contextlib import contextmanager
from unittest.mock import Mock

import pytest

from rcon import hooks, steam_jobs, workers
from rcon.steam_batch import collect_steam_jobs, current_poll


def _connection_log(event_time: datetime) -> dict:
    return {
        "event_time": event_time,
        "timestamp_ms": int(event_time.timestamp() * 1000),
        "player_name_1": "Test Player",
        "player_id_1": "76561198000000000",
    }


def _patch_queue_dependencies(monkeypatch, *, marker_created: bool = True):
    red = Mock()
    red.set.return_value = marker_created
    queue = Mock()
    monkeypatch.setattr(hooks, "get_redis_client", lambda: red)
    monkeypatch.setattr(hooks, "get_queue", lambda: queue)
    monkeypatch.setattr(hooks, "get_server_number", lambda: 2)
    return red, queue


def test_historical_connections_do_not_queue_steam_enrichment(monkeypatch):
    red, queue = _patch_queue_dependencies(monkeypatch)
    log = _connection_log(datetime.now(tz=UTC) - timedelta(minutes=6))

    hooks.update_player_steaminfo_on_connect(None, log)

    red.set.assert_not_called()
    queue.enqueue.assert_not_called()


def test_recent_connection_queues_one_deduplicated_enrichment(monkeypatch):
    red, queue = _patch_queue_dependencies(monkeypatch)
    log = _connection_log(datetime.now(tz=UTC) - timedelta(seconds=5))

    hooks.update_player_steaminfo_on_connect(None, log)

    red.set.assert_called_once_with(
        "steam_connect_enrichment:2:76561198000000000",
        "1",
        nx=True,
        ex=hooks.STEAM_ENRICHMENT_DEDUPE_SECONDS,
    )
    queue.enqueue.assert_called_once_with(
        hooks.update_player_steaminfo_on_connect_worker,
        "Test Player",
        "76561198000000000",
        job_timeout=60,
    )


def test_recent_duplicate_connection_does_not_queue_again(monkeypatch):
    _, queue = _patch_queue_dependencies(monkeypatch, marker_created=False)
    log = _connection_log(datetime.now(tz=UTC) - timedelta(seconds=5))

    hooks.update_player_steaminfo_on_connect(None, log)

    queue.enqueue.assert_not_called()


def test_failed_enqueue_releases_dedupe_marker(monkeypatch):
    red, queue = _patch_queue_dependencies(monkeypatch)
    queue.enqueue.side_effect = RuntimeError("queue unavailable")
    log = _connection_log(datetime.now(tz=UTC) - timedelta(seconds=5))

    with pytest.raises(RuntimeError, match="queue unavailable"):
        hooks.update_player_steaminfo_on_connect(None, log)

    red.delete.assert_called_once_with("steam_connect_enrichment:2:76561198000000000")


def _wave(monkeypatch, days=0):
    red, queue = _patch_queue_dependencies(monkeypatch)
    config = hooks.VacGameBansUserConfig(vac_history_days=days)
    monkeypatch.setattr(hooks.VacGameBansUserConfig, "load_from_db", lambda: config)
    return red, queue


def _join(i):
    log = _connection_log(datetime.now(UTC))
    log["player_id_1"] = f"{i:032x}"
    hooks.update_player_steaminfo_on_connect(None, log)


def test_one_poll_splits_wave_without_losing_names_or_ids(monkeypatch):
    _, queue = _wave(monkeypatch)
    with collect_steam_jobs():
        for i in range(93):
            _join(i)
    assert current_poll() is None
    calls = queue.enqueue.call_args_list
    assert [len(call.args[1]) for call in calls] == [20, 20, 20, 20, 13]
    assert all(call.args[0] == steam_jobs.update_steam_batch for call in calls)
    assert [pair for call in calls for pair in call.args[1]] == [
        ("Test Player", f"{i:032x}") for i in range(93)
    ]


def test_enabled_vac_is_queued_immediately(monkeypatch):
    _, queue = _wave(monkeypatch, days=7)
    with collect_steam_jobs():
        _join(1)
        assert queue.enqueue.call_args.args[0] is hooks.update_player_steaminfo_on_connect_worker
    assert queue.enqueue.call_count == 1


def test_unknown_vac_policy_does_not_delay_or_drop_enrichment(monkeypatch):
    _, queue = _wave(monkeypatch)
    monkeypatch.setattr(hooks.VacGameBansUserConfig, "load_from_db", Mock(side_effect=RuntimeError))
    with collect_steam_jobs():
        _join(1)
        assert queue.enqueue.call_args.args[0] is hooks.update_player_steaminfo_on_connect_worker
    assert queue.enqueue.call_count == 1


def test_batch_survives_rq_serialization(monkeypatch):
    from fakeredis import FakeRedis
    from rq import Queue

    _wave(monkeypatch)
    queue = Queue(connection=FakeRedis())
    get_queue = Mock(return_value=queue)
    monkeypatch.setattr(hooks, "get_queue", get_queue)
    with collect_steam_jobs():
        _join(1)
        _join(2)
    get_queue.assert_called_once_with()
    job, = queue.jobs
    assert job.func is steam_jobs.update_steam_batch
    assert job.args == ([("Test Player", f"{i:032x}") for i in (1, 2)],)
    assert job.timeout == 120


def test_timer_flushes_during_blocked_hook_once(monkeypatch):
    from threading import Event

    _, queue = _wave(monkeypatch)
    sent = Event()
    queue.enqueue.side_effect = lambda *a, **k: sent.set()
    monkeypatch.setattr("rcon.steam_batch.MAX_WAIT", 0.05)
    with collect_steam_jobs():
        _join(1)
        assert sent.wait(2)
    assert queue.enqueue.call_count == 1


def test_poll_flush_failure_releases_only_this_group(monkeypatch):
    red, queue = _wave(monkeypatch)
    queue.enqueue.side_effect = RuntimeError("queue unavailable")
    with pytest.raises(ValueError), collect_steam_jobs():
        _join(1)
        _join(2)
        raise ValueError("another hook")
    red.delete.assert_called_once_with(*(f"steam_connect_enrichment:2:{i:032x}" for i in (1, 2)))
    assert current_poll() is None


def test_batch_failure_does_not_skip_other_players(monkeypatch):
    work = Mock(side_effect=[ValueError("broken"), None])
    monkeypatch.setattr(steam_jobs, "update_player_steaminfo_on_connect_worker", work)
    with pytest.raises(ExceptionGroup):
        steam_jobs.update_steam_batch([("one", "a"), ("two", "b")])
    assert [call.args for call in work.call_args_list] == [("one", "a"), ("two", "b")]


@pytest.mark.parametrize("days", [0, 30])
def test_steam_job_checks_current_vac_policy_after_commit(monkeypatch, days):
    events = []
    session, player, ctl = object(), object(), object()
    config = hooks.VacGameBansUserConfig(vac_history_days=days)

    @contextmanager
    def transaction():
        yield session
        events.append("commit")

    def policy():
        events.append("policy")
        return config

    get_player = Mock(return_value=player)
    refresh = Mock(side_effect=lambda **kwargs: events.append("steam"))
    controller = Mock(return_value=ctl)
    check = Mock()
    monkeypatch.setattr(steam_jobs, "enter_session", transaction)
    monkeypatch.setattr(steam_jobs, "_get_set_player", get_player)
    monkeypatch.setattr(steam_jobs.steam_utils, "update_missing_old_steam_info_single_player", refresh)
    monkeypatch.setattr(hooks.VacGameBansUserConfig, "load_from_db", policy)
    monkeypatch.setattr("rcon.rcon.get_rcon", controller)
    monkeypatch.setattr(hooks, "ban_if_has_vac_bans", check)
    assert workers.update_player_steaminfo_on_connect_worker is hooks.update_player_steaminfo_on_connect_worker
    assert hooks.update_player_steaminfo_on_connect_worker.__module__ == "rcon.steam_jobs"
    workers.update_player_steaminfo_on_connect_worker("name", "id")
    get_player.assert_called_once_with(session, player_name="name", player_id="id")
    refresh.assert_called_once_with(sess=session, player=player)
    assert events == ["steam", "commit", "policy"]
    if days:
        check.assert_called_once_with(ctl, "id", "name", config=config)
    else:
        check.assert_not_called()
        controller.assert_not_called()
