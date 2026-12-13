"""Round recording must stay cheap on a cold RQ child and on retries."""

import os
import subprocess
import sys
from contextlib import nullcontext
from datetime import UTC, datetime, timedelta
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session

from rcon import player_stats, workers
from rcon.models import PlayerID
from rcon.types import AllLogTypes


def test_round_worker_does_not_initialize_optional_clients():
    root = Path(__file__).resolve().parents[1]
    env = {
        key: value
        for key, value in os.environ.items()
        if not key.startswith(("HLL_", "RQ_"))
    }
    env.update(
        HLL_MAINTENANCE_CONTAINER="1",
        HLL_SUPERVISOR_PROCESS="1",
        SERVER_NUMBER="1",
        PYTHONPATH=str(root),
        LOGGING_FILENAME=os.devnull,
    )
    subprocess.run(
        [
            sys.executable,
            "-c",
            """
import sys
from rcon import workers
assert callable(workers.finish_round)
assert callable(workers.update_player_steaminfo_on_connect_worker)
assert not {"discord", "rcon.logs.loop", "steam.webapi"}.intersection(sys.modules)
""",
        ],
        check=True,
        timeout=30,
        cwd=root,
        env=env,
    )


@pytest.mark.parametrize("size", [0, 100, 500, 501])
def test_recording_lookup_scales_by_batches(size):
    engine = create_engine("sqlite://")
    PlayerID.__table__.create(engine)
    with engine.begin() as conn:
        conn.exec_driver_sql(
            "CREATE TABLE player_stats(id INT PRIMARY KEY, map_id INT, playersteamid_id INT)"
        )
        if size:
            conn.execute(
                PlayerID.__table__.insert(),
                [{"id": i, "steam_id_64": f"p{i}"} for i in range(1, size + 1)],
            )
        # The second player has a row on another map only.
        conn.exec_driver_sql("INSERT INTO player_stats VALUES (1, 7, 1), (2, 8, 2)")

    statements = []

    @event.listens_for(engine, "before_cursor_execute")
    def count(conn, cursor, statement, params, context, many):
        statements.append(statement)

    stats = {i: {"player_id": f"p{i}"} for i in range(1, size + 1)}
    if size:
        stats["duplicate"] = {"player_id": "p2", "duplicate": True}
    with Session(engine) as db:
        rows = list(workers._round_players(db, SimpleNamespace(id=7), stats, False))
    assert len(statements) == (size + 499) // 500
    assert rows == [(f"p{i}", i, None, stats[i]) for i in range(2, size + 1)]


def test_steam_client_still_initializes_once_on_demand(monkeypatch):
    from steam import webapi
    from rcon import steam_utils

    factory = Mock()
    monkeypatch.setattr(webapi, "WebAPI", factory)
    monkeypatch.setattr(steam_utils, "get_steam_api_key", lambda: "fixture")
    monkeypatch.setattr(steam_utils, "STEAM_API", None)
    assert steam_utils.get_steam_api() is steam_utils.get_steam_api()
    factory.assert_called_once_with(
        key="fixture", http_timeout=steam_utils.STEAM_API_TIMEOUT_SECONDS
    )


def test_round_writer_streams_history_in_bounded_batches(monkeypatch):
    db = Mock()
    log = Mock()
    db.scalars.return_value = iter([log])
    monkeypatch.setattr(player_stats, "enter_session", lambda: nullcontext(db))
    stats = player_stats.TimeWindowStats.__new__(player_stats.TimeWindowStats)
    start = datetime(2026, 1, 1, tzinfo=UTC)
    end = start + timedelta(minutes=45)

    def consume(logs, *args, **kwargs):
        assert kwargs["include_profiles"] is False
        log.compatible_dict.assert_not_called()
        assert list(logs) == [log.compatible_dict.return_value]
        return {}

    monkeypatch.setattr(stats, "_get_players_stats_from_logs", consume)
    monkeypatch.setattr(workers, "TimeWindowStats", lambda: stats)
    match = SimpleNamespace(server_number=3, start=start, end=end)
    assert workers._get_game_logs_stats(db, match) == {}
    statement = db.scalars.call_args.args[0]
    assert statement.get_execution_options()["yield_per"] == 512


def test_unknown_ids_are_skipped_and_first_valid_row_wins():
    db = Mock()
    db.execute.return_value = [("found", 27, None)]
    first = {"player_id": "found", "kills": 1}
    stats = {
        "invalid": {},
        "missing": {"player_id": "unknown"},
        "first": first,
        "duplicate": {"player_id": "found", "kills": 9},
    }
    assert list(workers._round_players(db, SimpleNamespace(id=5), stats, False)) == [
        ("found", 27, None, first)
    ]


def test_only_round_writer_omits_display_profiles(monkeypatch):
    monkeypatch.setattr(player_stats, "get_rcon", lambda: None)
    monkeypatch.setattr(player_stats, "get_redis_client", lambda: None)
    monkeypatch.setattr(player_stats, "enter_session", lambda: nullcontext(None))
    profile = SimpleNamespace(
        player_id="abc",
        soldier=SimpleNamespace(platform="platform"),
        steaminfo=SimpleNamespace(to_dict=lambda: {"country": "DE"}),
    )
    load = Mock(return_value=[profile])
    monkeypatch.setattr(player_stats, "get_player_profile_by_player_ids", load)
    start = datetime(2026, 1, 1, tzinfo=UTC)
    end = start + timedelta(minutes=45)
    logs = [
        {
            "action": AllLogTypes.connected,
            "event_time": start,
            "player_id_1": "abc",
            "player_name_1": "Player",
        }
    ]
    stats = player_stats.TimeWindowStats()
    compact = stats._get_players_stats_from_logs(
        iter(logs), start, end, include_profiles=False
    )
    load.assert_not_called()
    full = stats._get_players_stats_from_logs(iter(logs), start, end)
    load.assert_called_once_with(None, ["abc"])
    assert full["abc"]["steaminfo"] == {"country": "DE"}
    assert full["abc"]["platform"] == "platform"
    for field in ("steaminfo", "platform"):
        assert compact["abc"][field] is None
        full["abc"][field] = None
    assert compact == full
