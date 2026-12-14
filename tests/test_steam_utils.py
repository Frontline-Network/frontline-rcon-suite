from contextlib import contextmanager
from types import SimpleNamespace

import pytest

from rcon import steam_utils
from rcon.steam_utils import (
    filter_steam_id,
    filter_steam_ids,
    is_steam_id_64,
    redact_steam_error,
)


@pytest.mark.parametrize(
    "id_, expected",
    [
        ("1", False),
        ("", False),
        ("a21af8b5-59df-5vbr-88gf-ab4239r4g6f4", False),
        ("76561198080212634", True),
    ],
)
def test_is_steam_id_64(id_, expected):
    assert is_steam_id_64(id_) == expected


@filter_steam_id()
def should_filter_single_id(player_id: str):
    return player_id


@filter_steam_ids()
def should_filter_multiple_ids(player_ids: list[str]):
    return player_ids


@pytest.mark.parametrize(
    "player_id, expected",
    [
        ("76561198080212634", "76561198080212634"),
        ("a21af8b5-59df-5vbr-88gf-ab4239r4g6f4", None),
    ],
)
def test_steam_id_filter(player_id, expected):
    assert should_filter_single_id(player_id) == expected


@pytest.mark.parametrize(
    "player_ids, expected",
    [
        (["76561198080212634"], ["76561198080212634"]),
        ([], []),
        (
            ["76561198080212634", "a21af8b5-59df-5vbr-88gf-ab4239r4g6f4"],
            ["76561198080212634"],
        ),
    ],
)
def test_steam_ids_filter(player_ids, expected: list[str]):
    assert should_filter_multiple_ids(player_ids) == expected


@pytest.mark.parametrize("parameter", ["key", "api_key", "apikey", "KEY"])
def test_redact_steam_error_hides_sensitive_query_parameters(parameter):
    secret = "do-not-log-this"
    message = (
        "429 for https://api.steampowered.com/example?"
        f"{parameter}={secret}&steamids=76561198080212634"
    )

    redacted = redact_steam_error(RuntimeError(message))

    assert secret not in redacted
    assert f"{parameter}=<redacted>" in redacted
    assert "steamids=76561198080212634" in redacted


def test_enrich_db_users_closes_each_page_before_throttling(monkeypatch):
    pages = [
        [
            SimpleNamespace(id=1, player_id="76561198000000001"),
            SimpleNamespace(id=2, player_id="76561198000000002"),
        ],
        [SimpleNamespace(id=3, player_id="76561198000000003")],
        [],
    ]
    events = []
    statements = []

    class FakeSession:
        def __init__(self, players):
            self.players = players

        def scalars(self, statement):
            statements.append(statement)
            return iter(self.players)

    sessions = [FakeSession(players) for players in pages]

    @contextmanager
    def fake_enter_session():
        index = len([event for event in events if event[0] == "enter"])
        events.append(("enter", index))
        try:
            yield sessions[index]
        finally:
            events.append(("exit", index))

    def fake_update_db_player_info(session, players):
        events.append(("update", tuple(player.id for player in players)))
        return len(players), len(players)

    monkeypatch.setattr(steam_utils, "enter_session", fake_enter_session)
    monkeypatch.setattr(
        steam_utils, "update_db_player_info", fake_update_db_player_info
    )
    monkeypatch.setattr(
        steam_utils.time, "sleep", lambda seconds: events.append(("sleep", seconds))
    )

    steam_utils.enrich_db_users(chunk_size=2)

    assert events == [
        ("enter", 0),
        ("update", (1, 2)),
        ("exit", 0),
        ("sleep", 1),
        ("enter", 1),
        ("update", (3,)),
        ("exit", 1),
        ("sleep", 1),
        ("enter", 2),
        ("exit", 2),
    ]
    assert [statement._limit_clause.value for statement in statements] == [2, 2, 2]
    assert [
        statement._where_criteria[0].right.value for statement in statements
    ] == [0, 2, 3]
    assert all("ORDER BY steam_id_64.id" in str(statement) for statement in statements)


def test_roster_reads_public_fields_in_one_query_without_loading_profile(monkeypatch):
    from sqlalchemy import create_engine, event
    from sqlalchemy.orm import sessionmaker

    engine = create_engine("sqlite://")
    with engine.begin() as conn:
        conn.exec_driver_sql("CREATE TABLE steam_id_64 (id INT, steam_id_64 TEXT)")
        conn.exec_driver_sql("INSERT INTO steam_id_64 VALUES (1,'a'), (2,'b'), (3,'c')")
        conn.exec_driver_sql("CREATE TABLE steam_info (playersteamid_id INT, country TEXT, bans JSON)")
        conn.exec_driver_sql("""INSERT INTO steam_info VALUES
            (1, 'DE', '{"VACBanned":false}'), (2, NULL, '{"VACBanned":true}')""")
    statements = []
    event.listen(engine, "before_cursor_execute", lambda *args: statements.append(args[2]))
    monkeypatch.setattr(steam_utils, "enter_session", sessionmaker(engine))
    assert steam_utils.get_roster_steam_fields([]) == {}
    roster = steam_utils.get_roster_steam_fields(iter(["a", "b", "c", "a"]))
    assert roster == {
        "a": {"country": "DE", "bans": {"VACBanned": False}},
        "b": {"country": None, "bans": {"VACBanned": True}},
    }
    assert len(statements) == 1
    assert "profile" not in statements[0]
    engine.dispose()


def test_refresh_batches_are_not_cached_as_whole_rosters(monkeypatch):
    from unittest.mock import Mock

    ids = [str(76561198000000000 + i) for i in range(101)]
    user = Mock()
    user.GetPlayerSummaries.return_value = {"response": {"players": []}}
    user.GetPlayerBans.return_value = {"players": []}
    monkeypatch.setattr(steam_utils, "get_steam_api", lambda: SimpleNamespace(key=True, ISteamUser=user))
    for fn in (steam_utils.fetch_steam_player_summary_mult_players, steam_utils.fetch_steam_bans_mult_players):
        assert not hasattr(fn, "cache_clear")
        fn(ids + [ids[0], "console"])
    for method in (user.GetPlayerSummaries, user.GetPlayerBans):
        assert [len(c.kwargs["steamids"].split(",")) for c in method.call_args_list] == [100, 1]
    assert not hasattr(steam_utils.get_steam_profiles_mult_players, "cache_clear")
