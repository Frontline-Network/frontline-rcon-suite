"""Compare live readers with a fresh full calculation at every step."""

import datetime as dt
from contextlib import nullcontext
from unittest.mock import Mock

import fakeredis
import pytest

from rcon import player_stats as stats, utils
from rcon.stats_progress import StatsProgress
from rcon.types import AllLogTypes

START = 1_800_000_000


class Clock(dt.datetime):
    tick = 0

    @classmethod
    def now(cls, tz=None):
        return cls.fromtimestamp(START + cls.tick, tz)


def line(second, action=AllLogTypes.kill, actor="a", other="b"):
    return dict(
        timestamp_ms=(START + second) * 1000,
        action=action,
        player_id_1=actor,
        player_name_1=actor,
        player_id_2=other,
        player_name_2=other,
        raw=f"line {second}",
        weapon="test",
    )


@pytest.fixture
def live(monkeypatch):
    client = fakeredis.FakeRedis()
    monkeypatch.setattr(utils, "get_redis_pool", lambda: client.connection_pool)
    monkeypatch.setattr(dt, "datetime", Clock)
    Clock.tick = 100
    roster = Mock()
    monkeypatch.setattr(stats, "get_rcon", lambda: roster)
    monkeypatch.setattr(stats, "get_redis_client", lambda: client)
    monkeypatch.setattr(stats, "enter_session", nullcontext)
    monkeypatch.setattr(stats, "get_player_profile_by_player_ids", lambda *_: [])
    monkeypatch.setattr(stats, "MapsHistory", lambda: [])
    starts = {"a": 0, "b": 0}
    roster.get_all_player_info.side_effect = lambda **_: [
        {"iD": pid, "name": pid, "platform": "test"} for pid in starts
    ]
    monkeypatch.setattr(
        stats,
        "get_live_stats_profiles",
        lambda *_: (
            {},
            {
                pid: dict(
                    current_session_start=Clock.fromtimestamp(START + t, dt.UTC),
                    current_playtime_seconds=int(Clock.tick - t),
                )
                for pid, t in starts.items()
            },
        ),
    )
    return utils.LogsHistory(), starts


def calculator(reader, source, progress, start=0):
    history = utils.LogsHistorySnapshot(source, page_size=3)
    if isinstance(reader, stats.LiveStats):
        return reader.get_current_players_stats(history, progress=progress)
    return reader.get_players_stats_from_time(
        START + start, {}, history, progress=progress
    )


@pytest.mark.parametrize("kind", [stats.LiveStats, stats.TimeWindowStats])
def test_refresh_is_incremental_and_preserves_every_stat(live, kind, monkeypatch):
    source, starts = live
    progress = StatsProgress()
    reader = kind()
    spy = Mock(wraps=reader._process_log)
    monkeypatch.setattr(reader, "_process_log", spy)

    def verify(*rows, start=0):
        for row in rows:
            source.add(row)
        spy.reset_mock()
        Clock.tick += 15
        actual = calculator(reader, source, progress, start)
        expected = calculator(kind(), source, None, start)
        assert actual == expected
        return actual

    first = verify(
        line(1, AllLogTypes.connected, "a", None),
        line(2, AllLogTypes.connected, "b", None),
        *(line(t) for t in range(3, 32)),
    )
    assert spy.call_count == 60 and progress.head
    verify(line(32))
    assert spy.call_count == 2
    assert first["a"]["weapons"]["test"] == 29
    verify()
    assert spy.call_count == 0
    verify(line(32, AllLogTypes.team_kill, "b", "a"))
    verify(line(35, AllLogTypes.disconnected, "b", None))
    del starts["b"]
    verify(line(37, AllLogTypes.kill, "a", "c"))
    starts["b"] = 40
    verify(line(40, AllLogTypes.connected, "b", None), line(42, actor="b", other="a"))
    verify(line(50), start=48)
    source.clear()
    verify(line(55), start=48)
    assert spy.call_count == 2
    source.add(line(60))
    source.red.ltrim(source.key, 0, 0)
    verify(start=48)
    assert spy.call_count == 2


def test_round_rebuilds_for_legacy_identity_and_late_resolution(live):
    source, _ = live
    progress = StatsProgress()
    reader = stats.TimeWindowStats()
    source.add(line(10))
    calculator(reader, source, progress)
    source.add({**line(11), "player_id_2": None, "player_name_2": "legacy"})
    for cached in ({}, {"b": {"names": ["legacy"]}}):

        def read(cursor):
            return reader.get_players_stats_from_time(
                START, cached, utils.LogsHistorySnapshot(source), progress=cursor
            )

        assert read(progress) == read(None)
        assert progress.head is None


def test_rounded_session_cutoff_can_cross_an_event_in_either_direction(live):
    source, starts = live
    starts["a"] = 0.1
    progress = StatsProgress()
    source.add(line(0.5))
    source.add(line(5))
    for tick in (100.3, 115.8, 130.3):
        Clock.tick = tick
        result = calculator(stats.LiveStats(), source, progress)
        assert result == calculator(stats.LiveStats(), source, None)
        assert result["a"]["kills"] == (1 if tick == 115.8 else 2)


@pytest.mark.parametrize("kind", [stats.LiveStats, stats.TimeWindowStats])
def test_large_gap_and_trimmed_tail_force_rebuild(live, kind):
    source, _ = live
    progress = StatsProgress()
    source.add(line(1))
    source.add(line(2))
    calculator(kind(), source, progress)
    # The newest item survives but a trim has removed an already counted kill.
    source.red.ltrim(source.key, 0, 0)
    assert calculator(kind(), source, progress) == calculator(kind(), source, None)
    for i in range(3, 505):
        source.add(line(i))
    Clock.tick = 600
    assert calculator(kind(), source, progress) == calculator(kind(), source, None)
