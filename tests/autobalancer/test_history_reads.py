import os
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import sqlalchemy as sa
from sqlalchemy.orm import Session

os.environ.setdefault("HLL_MAINTENANCE_CONTAINER", "1")
os.environ.setdefault("SERVER_NUMBER", "1")

from rcon.autobalancer import history, service
from rcon.autobalancer.rating import HistoricalSample


def test_history_limits_each_source_after_qualification(monkeypatch):
    # Minimal temporary tables also catch accidental loading of full ORM rows.
    engine = sa.create_engine(os.getenv("TEST_POSTGRES_DSN") or "sqlite://")
    now = datetime(2026, 12, 1, microsecond=123456)
    columns = ", ".join(
        f"{field} integer default {value}" for value, field in enumerate(
            ("kills", "deaths", "teamkills", "combat", "offense", "defense", "support"), 1
        )
    )
    with engine.connect() as conn:
        for table in (
            "steam_id_64 (id int, steam_id_64 text)",
            'map_history (id int, start timestamp, "end" timestamp, server_number int)',
            f"player_stats (playersteamid_id int, map_id int, time_seconds int, {columns})",
            f"autobalance_player_role_stats (player_id text, round_id text, "
            f"server_number int, last_seen timestamp, role_family text, time_seconds int, {columns})",
        ):
            conn.exec_driver_sql("CREATE TEMP TABLE " + table)
        conn.exec_driver_sql("INSERT INTO steam_id_64 VALUES (1, 'a'), (2, 'b')")
        for i, days, server, seconds in (
            (1, 91, 1, 800), (2, 1, 1, 600), (3, 1, 2, 700),
            (4, 0, 3, 800), (5, 0, 2, 599),
        ):
            conn.execute(sa.text("INSERT INTO map_history VALUES (:i, :dt, :dt, :server)"),
                         dict(i=i, dt=now - timedelta(days=days), server=server))
            conn.execute(sa.text("INSERT INTO player_stats (playersteamid_id, map_id, time_seconds) "
                                 "VALUES (1, :i, :seconds)"),
                         dict(i=i, seconds=seconds))
        conn.exec_driver_sql("INSERT INTO player_stats (playersteamid_id, map_id, time_seconds) "
                             "VALUES (2, 1, 700), (2, 2, 800)")
        for pid, key, server, days, role, seconds in (
            ("a", "short", 1, 0, "support", 599),
            ("a", "other", 3, 0, "support", 700),
            ("a", "first", 2, 1, "leader", 350),
            ("a", "first", 2, 3, "support", 250),
            ("a", "second", 1, 1, "support", 800),
            ("b", "expired", 2, 91, "support", 900),
            ("b", "older", 1, 90, "support", 700),
        ):
            conn.execute(sa.text("INSERT INTO autobalance_player_role_stats "
                                 "(player_id, round_id, server_number, last_seen, role_family, time_seconds) "
                                 "VALUES (:pid, :key, :server, :dt, :role, :seconds)"),
                         dict(pid=pid, key=key, server=server, dt=now - timedelta(days=days),
                              role=role, seconds=seconds))

        monkeypatch.setattr(history, "enter_session", lambda: Session(conn))
        players = ["a", "b", "missing"]
        reads = []
        sa.event.listen(conn, "before_cursor_execute", lambda *args: reads.append(args[2]))
        assert not history.load_history([], [], now)
        assert not history.load_history(players, [], now, 0)
        data = history.load_history(players, [1, 2], now, 1)
        assert len(reads) == 2
        assert set(data) == {"a", "b"}
        assert [(s.map_key, s.role_family, s.time_seconds) for s in data["a"]] == [
            ("first", "leader", 350), ("first", "support", 250), ("map:3", "legacy", 700)
        ]
        assert [s.map_key for s in data["b"]] == ["older", "map:2"]
        assert data["a"][0] == HistoricalSample(
            time_seconds=350, kills=1, deaths=2, teamkills=3, combat=4, offense=5,
            defense=6, support=7, role_family="leader", map_key="first",
            observed_at=now - timedelta(days=1), exact=True,
        )
        assert [s.map_key for s in history.load_history(players, [], now, 1)["a"]] == [
            "other", "map:4"
        ]
    engine.dispose()


def test_roster_changes_only_load_missing_players(monkeypatch):
    calls = []

    def load(ids, servers, now):
        calls.append(ids)
        return {pid: [now] for pid in ids if pid != "b"}

    monkeypatch.setattr(service, "load_history", load)
    worker = service.AutobalancerService(rcon=object(), store=object(), repository=object())
    start = datetime(2026, 12, 1, tzinfo=timezone.utc)

    def read(ids, seconds, servers=(1, 2), round_id="r"):
        snapshot = SimpleNamespace(
            players=[SimpleNamespace(player_id=pid) for pid in ids], round_id=round_id
        )
        return worker._load_history(snapshot, list(servers), start + timedelta(seconds=seconds))

    first = read("ab", 0)
    assert read("ba", 10, (2, 1)) == first
    assert set(read("abc", 20)) == {"a", "c"}
    assert read("ab", 50) == first
    assert read("abc", 55)["a"] == first["a"]
    assert read("abc", 60)["a"] != first["a"]
    assert calls == [["a", "b"], ["c"], ["c"], ["a", "b"]]
    read("abc", 61, (1,))
    read("abc", 62, (1,), "next")
    read("abc", 59, (1,), "next")
    assert calls[4:] == [["a", "b", "c"]] * 3
    assert read("", 63) == {}
    assert not worker._history_cache
