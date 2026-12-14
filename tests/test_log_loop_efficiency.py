import os
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import fakeredis
import pytest
import redis
from redis.exceptions import ResponseError

from rcon.game.hll.profile import HLL_PROFILE
from rcon.game.hllv.profile import HLLV_PROFILE
from rcon.logs.loop import LogLoop


@pytest.mark.parametrize("profile", [HLL_PROFILE, HLLV_PROFILE])
def test_recording_uses_compact_roster_and_ignores_profile_history(profile):
    loop = object.__new__(LogLoop)
    loop.now = 200
    loop.RECORD_PLAYER_STATS_DELAY = 120
    player = dict(
        name="Synthetic", level=30, role=None, team=None, unit_id=None,
        world_position={"x": 0, "y": 2, "z": 0},
        combat=10, defense=8, offense=3, support=5, vehicle_kills=0,
        vehicles_destroyed=1, kills=2, deaths=1,
    )
    compact = {"players": {"a": player}, "fail_count": 0}
    loop.rcon = SimpleNamespace(
        game_profile=profile, get_detailed_players=Mock(return_value=compact)
    )
    snapshot = loop.get_detailed_players()
    loop.rcon.get_detailed_players.assert_called_once_with(compact=True)
    rich = dict(player, profile={"received_actions": [{"reason": "history"}]},
                map_playtime_seconds=140)
    full = {"players": {"a": rich}, "fail_count": 0}
    expected, actual = {"start": 1}, {"start": 1}
    for second in (199, 205):
        loop.record_player_stats(expected, second, full)
        loop.record_player_stats(actual, second, snapshot)
    assert actual == expected
    assert actual["player_stats"]["a"]["combat"] == 10


def _logs(n):
    return [
        {
            "timestamp_ms": i, "line_without_time": str(i),
            "player_id_1": None, "player_id_2": None,
            "player_name_1": None, "player_name_2": None,
        }
        for i in reversed(range(n))
    ]


def _collector(known):
    loop = object.__new__(LogLoop)
    loop.duplicate_guard_key = "guard"
    loop.red = Mock()
    loop.red.smismember.side_effect = lambda key, ids: [int(i in known) for i in ids]

    def claim(key, ident):
        if ident in known:
            return 0
        known.add(ident)
        return 1

    loop.red.sadd.side_effect = claim
    loop.log_history = Mock()
    loop.log_history.__getitem__ = Mock(return_value={"timestamp_ms": -1})
    return loop


def test_overlap_keeps_order_and_only_claims_candidates():
    known = {f"{i}|{i}" for i in range(495)}
    loop = _collector(known)
    logs = _logs(500)
    recorded = [loop.record_line(log) for log in loop._unseen_lines(logs)]
    assert recorded == list(reversed(logs[:5]))
    assert loop.red.smismember.call_count == 2
    assert loop.red.sadd.call_count == 5
    assert not list(loop._unseen_lines(logs))


def test_no_advance_claims_and_concurrent_writer_still_wins():
    known = set()
    loop = _collector(known)
    logs = _logs(10)
    candidates = loop._unseen_lines(logs)
    first = next(candidates)
    assert known == set()
    known.add("0|0")
    assert loop.record_line(first) is None
    assert list(loop._unseen_lines(logs)) == list(reversed(logs[:-1]))
    loop.log_history.add.assert_not_called()


def test_same_batch_duplicates_are_claimed_only_once():
    loop = _collector(set())
    logs = _logs(10)
    logs.insert(0, logs[0].copy())
    recorded = [loop.record_line(log) for log in loop._unseen_lines(logs)]
    assert sum(line is not None for line in recorded) == 10
    assert loop.log_history.add.call_count == 10


def test_redis_compatibility_and_unexpected_errors():
    loop = _collector(set())
    logs = _logs(10)
    loop.red.smismember.side_effect = ResponseError("unknown command 'SMISMEMBER'")
    assert list(loop._unseen_lines(logs)) == list(reversed(logs))
    loop.red.smismember.side_effect = ResponseError("WRONGTYPE")
    with pytest.raises(ResponseError, match="WRONGTYPE"):
        list(loop._unseen_lines(logs))


def test_overlapping_polls_journal_known_sessions_and_only_run_new_hooks(monkeypatch):
    logs = _logs(300)
    logs[1].update(action="DISCONNECTED", player_id_1="synthetic")
    loop = _collector(set())
    loop.red = fakeredis.FakeRedis()
    loop.red.sadd("guard", *(f"{i}|{i}" for i in range(299)))
    loop.session_server_number = 3
    loop.session_cutover_us = 0
    loop.session_journal = Mock()
    loop.GET_LOGS_SINCE_MIN = 5
    loop.rcon = Mock()
    loop.rcon.get_structured_logs.return_value = {"logs": logs}
    loop._drain_session_events = Mock()
    loop._barricade_observations_enabled = lambda: False
    loop.process_hooks = Mock()
    monkeypatch.setattr("rcon.logs.loop.MapsHistory", lambda: SimpleNamespace(get_current_map=lambda: None))
    for _ in range(2):
        loop.process_logs()
    assert loop.session_journal.remember_batch.call_count == 2
    loop.session_journal.remember_batch.assert_called_with(
        [(3, "synthetic", "disconnect", 298000)], 0, []
    )
    loop.process_hooks.assert_called_once_with(logs[0])
    assert loop.red.scard("guard") == 300


@pytest.mark.skipif(not os.getenv("TEST_REDIS_URL"), reason="requires isolated Redis")
def test_real_redis_overlapping_polls_preserve_order():
    loop = _collector(set())
    loop.red = redis.Redis.from_url(os.environ["TEST_REDIS_URL"])
    loop.duplicate_guard_key = "test:log-overlap:" + uuid4().hex
    try:
        logs = _logs(520)
        loop.red.sadd(loop.duplicate_guard_key, *(f"{i}|{i}" for i in range(510)))
        loop.red.expire(loop.duplicate_guard_key, 120)
        actual = [loop.record_line(log) for log in loop._unseen_lines(logs)]
        assert actual == list(reversed(logs[:10]))
        assert loop.red.scard(loop.duplicate_guard_key) == len(logs)
        assert list(loop._unseen_lines(logs)) == []
    finally:
        loop.red.delete(loop.duplicate_guard_key)
        loop.red.close()
