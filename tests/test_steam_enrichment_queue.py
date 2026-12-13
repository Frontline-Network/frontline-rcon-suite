from datetime import UTC, datetime, timedelta
from contextlib import contextmanager
from unittest.mock import Mock

import pytest

from rcon import hooks, steam_jobs, workers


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
