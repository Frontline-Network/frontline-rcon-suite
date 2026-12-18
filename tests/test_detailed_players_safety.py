from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from rcon.rcon import Rcon
from rcon.commands import ServerCtl
from rcon.game import get_game_profile
from rcon.types import GameEnum


def test_missing_player_details_are_reported_as_incomplete(monkeypatch):
    monkeypatch.setattr("rcon.rcon.MapsHistory", lambda: [{"start": 1}])
    fake = SimpleNamespace(
        get_players=Mock(return_value=[{"player_id": "missing"}]),
        get_all_player_info=Mock(return_value=[]),
    )
    result = Rcon.get_detailed_players.__wrapped__(fake)
    assert result["players"] == {}
    assert result["fail_count"] == 1


def test_new_players_are_rechecked_in_one_bulk_request(monkeypatch):
    monkeypatch.setattr("rcon.rcon.MapsHistory", lambda: [{"start": 1}])
    fake = SimpleNamespace(
        get_players=Mock(return_value=[{"player_id": k, "profile": None} for k in ("a", "b", "c")]),
        get_all_player_info=Mock(side_effect=[[{"iD": "a"}], [{"iD": "b"}, {"iD": "c"}]]),
        _get_detailed_player_info=Mock(side_effect=lambda *_: {}),
    )
    result = Rcon.get_detailed_players.__wrapped__(fake)
    assert set(result["players"]) == {"a", "b", "c"}
    assert result["fail_count"] == 0
    assert fake.get_all_player_info.call_count == 2
    fake.get_all_player_info.assert_called_with(fresh=True)


def test_missing_session_profile_does_not_invent_round_playtime(monkeypatch):
    from rcon.end_match_stats import score

    monkeypatch.setattr("rcon.rcon.MapsHistory", lambda: [{"start": 1}])
    player = {"player_id": "id", "name": "Player", "profile": None}
    fake = SimpleNamespace(
        get_players=Mock(return_value=[player]),
        get_all_player_info=Mock(return_value=[{"iD": "id"}]),
        _get_detailed_player_info=Mock(return_value={"kills": 10}),
    )
    result = Rcon.get_detailed_players.__wrapped__(fake)
    assert result["players"]["id"]["map_playtime_seconds"] == 0
    assert score(result["players"]["id"], "kpm", SimpleNamespace()) == 0


def test_player_id_list_preserves_equal_names(monkeypatch):
    response = SimpleNamespace(content_dict={"players": [
        {"name": "Same", "iD": "id-1"}, {"name": "Same", "iD": "id-2"},
    ]})
    monkeypatch.setattr(ServerCtl, "exchange", lambda *_args, **_kwargs: response)
    rcon = object.__new__(Rcon)
    rcon.game_profile = get_game_profile(GameEnum.HLL_WW2)
    assert rcon.get_player_ids() == [("Same", "id-1"), ("Same", "id-2")]
    with pytest.raises(ValueError, match="Duplicate player names"):
        rcon.get_player_ids(as_dict=True)
    with pytest.raises(ValueError, match="Duplicate player names"):
        ServerCtl.get_player_ids(rcon)


def test_unique_player_names_remain_compatible_with_legacy_mapping(monkeypatch):
    monkeypatch.setattr(ServerCtl, "get_player_id_pairs", lambda _: [("A", "id-1"), ("B", "id-2")])
    rcon = object.__new__(Rcon)
    assert rcon.get_player_ids(as_dict=True) == {"A": "id-1", "B": "id-2"}


def test_vietnam_player_list_accepts_v2_field_names(monkeypatch):
    response = SimpleNamespace(content_dict={"players": [{"Name": "Player", "Id": "vietnam-id"}]})
    monkeypatch.setattr(ServerCtl, "exchange", lambda *_args, **_kwargs: response)
    rcon = object.__new__(Rcon)
    rcon.game_profile = get_game_profile(GameEnum.HLL_VIETNAM)
    assert rcon.get_player_ids() == [("Player", "vietnam-id")]


@pytest.mark.parametrize("game", [GameEnum.HLL_WW2, GameEnum.HLL_VIETNAM])
def test_team_view_keeps_squadless_player_alongside_commander(game):
    rcon = object.__new__(Rcon)
    rcon.config = SimpleNamespace(game=game)
    stats = {"team": "allies", "unit_name": None, "combat": 0, "offense": 0,
             "defense": 0, "support": 0, "kills": 0, "deaths": 0}
    commander = {**stats, "player_id": "commander", "role": "armycommander"}
    soldier = {**stats, "player_id": "soldier", "role": "rifleman"}
    rcon.get_detailed_players = Mock(return_value={"players": {"commander": commander, "soldier": soldier}, "fail_count": 0})
    team = Rcon.get_team_view.__wrapped__(rcon)["allies"]
    assert team["commander"]["player_id"] == "commander"
    assert [p["player_id"] for squad in team["squads"].values() for p in squad["players"]] == ["soldier"]
    assert team["count"] == 2
