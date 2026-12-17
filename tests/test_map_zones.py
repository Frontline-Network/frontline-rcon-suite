import json
from datetime import timedelta
from pathlib import Path
from unittest.mock import Mock, patch

import hllrcon
import pytest
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from rcon.api_commands import RconAPI
from rcon.automods import map_zones
from rcon.automods import geofence_round
from rcon.automods.warfare_objectives import OUTER_OBJECTIVES
from rcon.automods.map_zones import GeofenceMonitor, map_catalog
from rcon.automods.zone_geometry import image_width_cm, restricted_zone
from rcon.types import GameEnum
from rcon.user_config.auto_mod_seeding import AutoModSeedingUserConfig
from rcon.user_config.geofences import GeofenceUserConfig, Zone, playable_bounds
from rcon.user_config import utils


def zone(**changes):
    return Zone.model_validate(
        dict(
            {
                "name": "Test",
                "team": "axis",
                "cells": ["A4"],
                "rectangles": [],
                "open_at": ["4:1"],
                "action": "punish",
                "grace_seconds": 10,
            },
            **changes,
        )
    )


def config(*zones, key="carentan", dry=False):
    return GeofenceUserConfig(enabled=True, dry_run=dry, maps={key: list(zones)})


def test_safe_defaults_and_mock_catalog_matches_server():
    assert GeofenceUserConfig().model_dump() == {
        "enabled": False,
        "dry_run": True,
        "maps": {},
    }
    demo = json.loads(
        (
            Path(__file__).parents[1] / "rcongui/src/mirage/data/geofence-maps.json"
        ).read_text(encoding="utf-8")
    )
    for game, expected in (("hll", 21), ("hllv", 7)):
        maps = map_catalog(game)
        assert len(maps) == expected
        assert sorted(demo[game], key=lambda m: m["name"]) == maps
        assert all(m["direction"] for m in maps)
    assert playable_bounds("wdev_g") == (0, 3000, 10000, 7000)
    assert playable_bounds("lakebalaton") == (2000, 0, 8000, 10000)


@pytest.mark.parametrize("layers", [hllrcon.HLLLayer, hllrcon.HLLVLayer])
def test_warfare_data_matches_all_installed_sectors(layers):
    for layer in layers.all():
        if "warfare" not in layer.id.lower():
            continue
        key = layer.map.id.lower()
        edges = (*layer.sectors[0].from_, *layer.sectors[-1].to)
        width = image_width_cm(key)
        assert playable_bounds(key) == tuple(
            round(5000 + v / width * 10000) for v in edges
        )


@pytest.mark.parametrize(
    "fields",
    [
        {"name": " "},
        {"team": "us"},
        {"action": "kick"},
        {"open_at": ["5:0"]},
        {"cells": []},
        {"cells": ["A4", "A4"]},
        {"cells": ["J11"]},
        {"cells": ["A2"]},
        {"rectangles": [{"x1": 0, "x2": 1000, "y1": 20, "y2": 1900}]},
        {"rectangles": [{"x1": 15, "x2": 15, "y1": 30, "y2": 1200}]},
        {"team": "both", "hq": 1},
        {"hq": 4},
        {"punish_hq_kills": True},
        {"buffer_m": 5},
        {"hq": 1, "buffer_m": 101},
        {"grace_seconds": 9},
        {"dynamic_hq": True, "open_at": []},
        {"dynamic_hq": True, "hq": 1},
        {"open_after_minutes": 0},
        {"open_after_minutes": 181},
        {"exempt_roles": ["sniper", "sniper"]},
        {"exempt_roles": ["helicopterpilot"]},
        {"kind": "exit", "hq": 1},
    ],
)
def test_invalid_config(fields):
    with pytest.raises(ValidationError):
        config(zone(**fields))


def test_slots_are_per_owner_and_map():
    config(zone(hq=1), zone(hq=1, team="allies", name="B"))
    for key, zones in [
        ("wdev_g", [zone(hq=3)]),
        ("wdev_g", [zone(cells=["A3"])]),
        ("unknown", [zone()]),
        ("carentan", [zone(hq=1), zone(hq=1, name="B")]),
        ("carentan", [zone(), zone(name="test")]),
    ]:
        with pytest.raises(ValidationError):
            config(*zones, key=key)


def test_persistence_audit_and_isolation(monkeypatch):
    engine = create_engine("sqlite+pysqlite:///:memory:")
    with engine.begin() as conn:
        conn.exec_driver_sql(
            "CREATE TABLE user_config (id INTEGER PRIMARY KEY, key TEXT UNIQUE, value JSON)"
        )
    monkeypatch.setenv("HLL_DB_URL", "sqlite+pysqlite:///:memory:")
    monkeypatch.setattr(utils, "enter_session", sessionmaker(engine).begin)
    api = RconAPI.__new__(RconAPI)
    api.config = Mock(game=GameEnum.HLL_VIETNAM)
    data = config(
        zone(hq=2, buffer_m=25, punish_hq_kills=True), key="wdev_g"
    ).model_dump()
    with patch("rcon.api_commands.audit_user_config_differences") as audit:
        assert api.set_geofence_config("admin", data)
        assert audit.call_args.kwargs["author"] == "admin"
        assert api.get_geofence_config()["config"] == data
        assert utils.get_user_config(AutoModSeedingUserConfig.KEY()) is None
        with pytest.raises(ValidationError):
            api.set_geofence_config("admin", dict(data, maps={"bad": []}))
        assert api.get_geofence_config()["config"] == data
    utils._invalidate_user_config_cache(GeofenceUserConfig.KEY())


def test_round_objectives_and_demo_metadata():
    from rcon.game import get_game_profile

    data = json.loads(
        (
            Path(__file__).parents[1] / "rcongui/src/mirage/data/geofence-options.json"
        ).read_text(encoding="utf-8")
    )
    assert data["objectives"] == OUTER_OBJECTIVES
    for game in (GameEnum.HLL_WW2, GameEnum.HLL_VIETNAM):
        assert data["roles"][game.value] == dict(get_game_profile(game).role_labels)
        assert all(m["id"] in OUTER_OBJECTIVES for m in map_catalog(game))


def test_own_hq_access_priority_and_relative_score():
    hq = zone(hq=1)
    sector = zone(team="both", action="warn", open_at=[])
    point = (-90000, -30000, 10)

    def hit(team, score):
        return restricted_zone([sector, hq], team, score, point, "carentan")[0]

    assert hit("axis", (4, 1)) == hq
    assert hit("axis", (1, 4)) == sector
    assert hit("allies", (4, 1)) is None
    assert restricted_zone([hq], "axis", (1, 4), point, "carentan") == (None, None)


def test_buffer_and_edge_tolerance_never_extend_playable_bounds():
    hq = zone(
        hq=1, buffer_m=25, cells=[], rectangles=[dict(x1=200, y1=3000, x2=700, y2=3500)]
    )

    def hit(x, y=-35000):
        return restricted_zone([hq], "axis", (2, 2), (x, y, 1), "wdev_g")[0]

    assert hit(-84000) == hq
    assert hit(-83500) is None
    assert hit(-86000, -41000) is None
    assert hit(-86000, -39000) == hq


@pytest.fixture
def game(monkeypatch):
    seeding = AutoModSeedingUserConfig()
    seeding.enabled = False
    monkeypatch.setattr(
        AutoModSeedingUserConfig, "load_from_db", Mock(return_value=seeding)
    )
    return dict(
        current_map={
            "id": "carentan_warfare",
            "map": {"id": "carentan"},
            "game_mode": "warfare",
        },
        game_mode="warfare",
        allied_score=2,
        axis_score=2,
        time_remaining=timedelta(seconds=600),
    )


def roster(x=-90000, deaths=0):
    p = dict(
        name="A",
        player_id="a",
        team="axis",
        deaths=deaths,
        profile={"sessions_count": 2},
        world_position=dict(x=x, y=-30000, z=1),
    )
    return {"axis": {"commander": None, "squads": {"able": {"players": [p]}}}}


def test_hurtgen_hq_uses_active_variant_for_entry_and_kill_without_changing_config(
    game,
):
    day = dict(x1=55, y1=5867, x2=559, y2=6371)
    night = dict(x1=77, y1=6080, x2=581, y2=6584)
    hq = zone(
        hq=1, cells=[], rectangles=[day], night_rectangle=night, punish_hq_kills=True
    )
    with pytest.raises(ValidationError):
        config(hq, key="carentan")
    monitor = GeofenceMonitor()
    monitor.config = config(hq, key="hurtgenforest")
    layer = game["current_map"]
    layer["map"]["id"] = "hurtgenforest"
    for when in ("day", "night", "day"):
        layer["id"] = "hurtgenforest_warfare_V2" + ("_night" if when == "night" else "")
        # Inside only the night box. The two 100 m boxes partly overlap.
        for x in (-93500, -92900):
            players = roster(x)
            players["axis"]["squads"]["able"]["players"][0]["world_position"][
                "y"
            ] = 30000
            result = monitor.evaluate(players, game)
        assert bool(result.warning) == (when == "night")
        hit, _ = restricted_zone(
            monitor.kill_zones,
            "axis",
            (2, 2),
            (-92900, 30000, 1),
            "hurtgenforest",
            hq_kill=True,
        )
        assert bool(hit) == (when == "night")
        assert hq.rectangles[0].model_dump() == day


def test_release_timer_role_and_dynamic_hq_safety():
    timed = zone(kind="exit", open_after_minutes=5, exempt_roles=["spotter", "sniper"])

    def hit(z, scores=(2, 2), context=None, role="rifleman", kill=False):
        zones = geofence_round.effective_zones([z], "carentan", scores, context or {})
        return restricted_zone(
            zones,
            z.team,
            scores,
            (-90000, -30000, 1),
            "carentan",
            role=role,
            hq_kill=kill,
        )[0]

    assert hit(timed, context={"elapsed": 4}) == timed
    assert not hit(timed, context={"elapsed": 5})
    assert not hit(timed, context={"elapsed": 4}, role="sniper")
    assert not hit(timed, context={"elapsed": 4}, role=None)
    assert not hit(timed)
    assert not hit(timed, (1, 4), {"elapsed": 0})
    dynamic = zone(
        hq=1,
        dynamic_hq=True,
        open_at=[],
        punish_hq_kills=True,
        exempt_roles=["spotter"],
    )
    other = dynamic.model_copy(update={"hq": 2})
    context = {"objectives": {"allies": "Blactot"}}
    for kill in (True, False):
        assert hit(dynamic, (2, 3), context, kill=kill)
        assert not hit(dynamic, (1, 4), context, kill=kill)
        assert not hit(dynamic, (1, 4), {}, kill=kill)
        assert hit(other, (1, 4), context, kill=kill)
        assert not hit(other, (1, 4), context, role="spotter", kill=kill)
        assert hit(dynamic, (4, 1), context, kill=kill)
    assert dynamic.open_at == []


def test_objective_confirmation_expires_on_round_change_and_heat_is_anonymous(
    game, monkeypatch
):
    import fakeredis

    red = fakeredis.FakeRedis(decode_responses=True)
    monkeypatch.setattr(geofence_round, "get_redis_client", lambda: red)
    history = {
        "name": "carentan_warfare",
        "start": 100,
        "game_layout": {
            "set": ["Blactot", "Ruins", "Town Center", "Customs", "Rail Causeway"]
        },
    }
    monkeypatch.setattr(
        geofence_round, "MapsHistory", lambda: Mock(get_current_map=lambda: history)
    )
    monkeypatch.setattr(geofence_round, "time", lambda: 700)
    api = Mock(config=Mock(game=GameEnum.HLL_WW2))
    api.get_gamestate.return_value = game
    geofence_round.log_entries("carentan", {"A4": 2})
    context = geofence_round.activity(api, "carentan")
    assert context["heat"] == {"A4": 2}
    assert context["elapsed"] == 10
    assert context["objectives"] == {"allies": "Blactot", "axis": "Rail Causeway"}
    assert geofence_round.confirm_objective(
        api, "admin", "carentan", context["round"], "axis", "Canal Locks"
    )
    assert (
        geofence_round.activity(api, "carentan")["objectives"]["axis"] == "Canal Locks"
    )
    history.update(start=620, game_layout={"set": ["1"] * 5})
    assert geofence_round.activity(api, "carentan")["objectives"] == {}
    with pytest.raises(ValueError):
        geofence_round.confirm_objective(
            api, "admin", "carentan", context["round"], "axis", "Canal Locks"
        )
    history["end"] = 630
    assert "round" not in geofence_round.activity(api, "carentan")


def test_standby_keeps_heat_but_never_exposes_cached_round_or_accepts_confirmation(monkeypatch):
    from rcon.game_standby import GameServerPaused

    api = Mock(config=Mock(game=GameEnum.HLL_WW2))
    red = Mock()
    red.hgetall.return_value = {"D5": "3", "kill:E5": "1"}
    monkeypatch.setattr(geofence_round, "get_redis_client", lambda: red)
    monkeypatch.setattr(geofence_round, "check_game_access", Mock(side_effect=GameServerPaused()))
    assert geofence_round.activity(api, "carentan") == {"heat": {"D5": 3}, "kills": {"E5": 1}}
    with pytest.raises(ValueError, match="Round changed"):
        geofence_round.confirm_objective(api, "admin", "carentan", "old", "axis", "Canal Locks")
    api.get_gamestate.assert_not_called()
    red.pipeline.assert_not_called()


def test_monitor_relocks_after_score_change_and_counts_once(game, monkeypatch):
    monkeypatch.setattr(
        map_zones,
        "round_context",
        lambda *_: {"round": "match", "objectives": {"allies": "Blactot"}},
    )
    monitor = GeofenceMonitor()
    monitor.config = config(zone(hq=1, dynamic_hq=True, open_at=[], grace_seconds=60))
    game.update(allied_score=1, axis_score=4)
    for x in (-90000, -89700):
        assert not monitor.evaluate(roster(x), game)
    game.update(allied_score=2, axis_score=3)
    (warning,) = monitor.evaluate(roster(), game).warning
    assert "60 Sekunden" in warning.details.message
    assert not monitor.evaluate(roster(), game)
    assert monitor.entries == {"A4": 1}


def test_warn_before_punishing_once_and_reset_on_exit(game, monkeypatch):
    monitor = GeofenceMonitor()
    monitor.config = config(zone())
    clock = Mock(return_value=0)
    monkeypatch.setattr(map_zones, "monotonic", clock)
    assert not monitor.evaluate(roster(), game)
    (warning,) = monitor.evaluate(roster(-89200), game).warning
    clock.return_value = 12
    assert not monitor.evaluate(roster(-89200), game)
    monitor.player_warning_succeeded(warning)
    clock.return_value = 21
    assert not monitor.evaluate(roster(-89200), game)
    clock.return_value = 22
    (punish,) = monitor.evaluate(roster(-89200), game).punish
    monitor.player_punish_started(punish)
    assert not monitor.evaluate(roster(-89200), game)
    assert not monitor.evaluate(roster(-71000), game)
    assert monitor.evaluate(roster(-89200), game).warning
    assert not monitor.evaluate(roster(-89100, deaths=1), game)
    assert not monitor.evaluate(
        roster(-88100, deaths=1), dict(game, axis_score=4, allied_score=1)
    )


def test_dry_run_and_seeding_pause_all_actions(game, monkeypatch):
    monitor = GeofenceMonitor()
    monitor.config = config(zone(hq=1, punish_hq_kills=True), dry=True)
    monitor.evaluate(roster(), game)
    assert not monitor.evaluate(roster(-89200), game)
    assert monitor.players["a"].zone and monitor.kill_zones
    monitor.config = config(zone(hq=1, punish_hq_kills=True))
    for changes in (
        dict(game_mode="offensive"),
        dict(time_remaining=timedelta(0)),
        dict(axis_score=0),
        dict(axis_score=True),
    ):
        assert not monitor.evaluate(roster(), {**game, **changes})
        assert not monitor.players and not monitor.kill_zones
    seeding = AutoModSeedingUserConfig()
    seeding.enabled = True
    seeding.enforce_cap_fight.enabled = True
    monkeypatch.setattr(
        AutoModSeedingUserConfig, "load_from_db", Mock(return_value=seeding)
    )
    assert not monitor.evaluate(roster(), game)
    assert not monitor.players and not monitor.kill_zones
    api = Mock()
    monitor.check_kills(api)
    api.get_raw_player_snapshot.assert_not_called()
