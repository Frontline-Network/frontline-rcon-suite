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
from rcon.automods.geofence_modes import mode_hqs, mode_zones
from rcon.automods.warfare_objectives import OUTER_OBJECTIVES
from rcon.automods.map_zones import GeofenceMonitor, map_catalog, sector_restrictions
from rcon.automods.zone_geometry import image_width_cm, restricted_zone
from rcon.types import GameEnum
from rcon.user_config.auto_mod_seeding import AutoModSeedingUserConfig
from rcon.user_config.geofences import (
    GeofenceUserConfig,
    SectorPreset,
    Zone,
    playable_bounds,
)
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


def staged(**changes):
    return SectorPreset.model_validate(
        dict(
            {
                "mode": "or",
                "near": {"minute": 10, "scores": ["3:2", "4:1"]},
                "far": {"minute": 20, "scores": ["4:1"]},
                "action": "punish",
                "grace_seconds": 60,
            },
            **changes,
        )
    )


@pytest.mark.parametrize("game_id", ["hll", "hllv"])
def test_stages_follow_the_starting_side_and_playable_bounds_of_each_map(game_id):
    for m in map_catalog(game_id):
        key = m["id"]
        width = image_width_cm(key)
        horizontal = m["orientation"] == "horizontal"
        forward = m["direction"] in ("LEFT_TO_RIGHT", "TOP_TO_BOTTOM")
        for side in ("allies", "axis"):
            for score, count in [((2, 2), 3), ((3, 2), 4), ((4, 1), 5), ((1, 4), 3)]:
                scores = score if side == "allies" else score[::-1]
                restrictions = sector_restrictions(key, staged(), scores, 0)
                for i in range(5):
                    coord = (i - 2) * width / 5
                    if forward != (side == "allies"):
                        coord *= -1
                    point = (coord, 0) if horizontal else (0, coord)
                    blocked, _ = restricted_zone(restrictions, side, scores, point, key)
                    assert bool(blocked) == (i >= count), (key, side, scores, i)
                for z in restrictions:
                    (r,) = z.rectangles
                    x1, y1, x2, y2 = playable_bounds(key)
                    assert x1 <= r.x1 < r.x2 <= x2 and y1 <= r.y1 < r.y2 <= y2


@pytest.mark.parametrize(
    "mode,score,elapsed,closed",
    [
        ("score", (2, 2), 30, 2),
        ("score", (3, 2), None, 1),
        ("time", (4, 1), 9, 2),
        ("time", (2, 2), 10, 1),
        ("time", (1, 4), 20, 0),
        ("or", (4, 1), 0, 0),
        ("or", (2, 3), 10, 1),
        ("and", (4, 1), 9, 2),
        ("and", (4, 1), 10, 1),
        ("and", (3, 2), 20, 1),
        ("and", (4, 1), 20, 0),
        ("and", (1, 4), None, 0),
    ],
)
def test_stage_transitions(mode, score, elapsed, closed):
    zones = sector_restrictions("carentan", staged(mode=mode), score, elapsed)
    home = [z for z in zones if z.team == "allies"]
    assert len(home) == int(bool(closed))
    if closed:
        assert home[0].rectangles[0].x1 == 10000 - 2000 * closed


def test_stage_validation_and_existing_config():
    legacy = {"enabled": False, "dry_run": True, "maps": {}}
    GeofenceUserConfig.save_to_db(legacy, dry_run=True)
    with pytest.raises(ValidationError):
        GeofenceUserConfig(sector_presets={"unknown": staged()})
    for changes in [
        {"mode": "bad"},
        {"near": {"minute": 0, "scores": ["4:1"]}},
        {"far": {"minute": 9, "scores": ["4:1"]}},
        {"far": {"minute": 181, "scores": ["4:1"]}},
        {"far": {"minute": 25, "scores": ["2:2"]}},
        {"near": {"minute": 10, "scores": []}},
        {"far": {"minute": 18, "scores": ["4:1", "4:1"]}},
        {"far": {"minute": 15, "scores": ["5:0"]}},
    ]:
        with pytest.raises(ValidationError):
            staged(**changes)


def test_upgrade_only_accepts_empty_geofence_defaults():
    from scripts.upgrade_probe import safe_geofence_default

    initial = GeofenceUserConfig().model_dump()
    assert safe_geofence_default(initial)
    for update in [
        {"enabled": True},
        {"dry_run": False},
        {"notify_on_join": True},
        {"notify_on_change": True},
        {"maps": {"carentan": [zone()]}},
        {"sector_presets": {"carentan": staged()}},
        {"templates": [{}]},
        {"additional": None},
    ]:
        assert not safe_geofence_default({**initial, **update})


def test_templates_are_checked_like_live_layouts_but_remain_inactive():
    item = {"map_id": "wdev_g", "name": "Friday", "zones": [zone(hq=1)]}
    saved = GeofenceUserConfig(templates=[item])
    assert not saved.maps and not saved.sector_presets
    for update in [
        {"zones": []},
        {"name": " "},
        {"map_id": "unknown"},
        {"zones": [zone(cells=["A1"])]},
        {"zones": [zone(hq=3)]},
    ]:
        with pytest.raises(ValidationError):
            GeofenceUserConfig(templates=[{**item, **update}])
    with pytest.raises(ValidationError):
        GeofenceUserConfig(templates=[item, dict(item, name="friday")])


def test_safe_defaults_and_mock_catalog_matches_server():
    assert GeofenceUserConfig().model_dump() == {
        "enabled": False,
        "dry_run": True,
        "notify_on_join": False,
        "notify_on_change": False,
        "sector_presets": {},
        "templates": [],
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
    data["sector_presets"] = {
        m["id"]: staged().model_dump() for m in map_catalog("hllv")
    }
    data["templates"] = [
        {
            "map_id": "wdev_g",
            "name": "Friday",
            "sectors": data["sector_presets"]["wdev_g"],
            "zones": data["maps"]["wdev_g"],
        }
    ]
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


@pytest.mark.parametrize("key", sorted(OUTER_OBJECTIVES))
@pytest.mark.parametrize("owner", ["allies", "axis"])
def test_dynamic_hqs_require_a_matching_final_objective(key, owner):
    visitor = "axis" if owner == "allies" else "allies"
    scores = (1, 4) if owner == "allies" else (4, 1)
    zones = [
        zone(team=visitor, hq=n, dynamic_hq=True, open_at=[], punish_hq_kills=True)
        for n in range(1, 3 if key == "wdev_g" else 4)
    ]

    def released(context):
        effective = geofence_round.effective_zones(zones, key, scores, context)
        return [z.hq for z in effective if "4:1" in z.open_at]

    assert not released({})
    for point, slot in OUTER_OBJECTIVES[key][owner].items():
        assert not released({"objectives": {visitor: point}})
        assert released({"objectives": {owner: point}}) == [slot]
    assert not released({"objectives": {}})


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


def test_raster_cells_never_inherit_hq_padding():
    hq = zone(
        hq=1,
        buffer_m=25,
        punish_hq_kills=True,
        cells=["A4"],
        rectangles=[dict(x1=200, y1=5000, x2=700, y2=5500)],
    )

    def hit(x, y, kill=False):
        return restricted_zone([hq], "axis", (2, 2), (x, y, 1), "wdev_g", hq_kill=kill)[
            0
        ]

    assert hit(-79500, -30000) is None  # 5 m outside A4
    assert hit(-80100, -30000) is None  # 1 m inside, still within leeway
    assert hit(-80300, -30000) == hq
    assert hit(-85000, 5000) == hq  # 10 m inside the HQ buffer
    assert hit(-85000, 5000, kill=True) is None
    assert hit(-90000, 5000, kill=True) == hq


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
        for unknown in ({}, {"allies": "missing"}, {"axis": "Canal Locks"}):
            assert hit(dynamic, (1, 4), {"objectives": unknown}, kill=kill)
            assert hit(other, (1, 4), {"objectives": unknown}, kill=kill)
        mirrored = dynamic.model_copy(update={"team": "allies"})
        assert hit(mirrored, (4, 1), {}, kill=kill)
        assert hit(other, (1, 4), context, kill=kill)
        assert not hit(other, (1, 4), context, role="spotter", kill=kill)
        assert hit(dynamic, (4, 1), context, kill=kill)
    assert dynamic.open_at == []


@pytest.mark.parametrize("decode", [True, False])
def test_objective_confirmation_expires_on_round_change_and_heat_is_anonymous(
    game, monkeypatch, decode
):
    import fakeredis

    red = fakeredis.FakeRedis(decode_responses=decode)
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
    geofence_round.log_entries("carentan", {"A4": 2, "kill:B5": 3})
    context = geofence_round.activity(api, "carentan")
    assert context["heat"] == {"A4": 2}
    assert context["kills"] == {"B5": 3}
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


@pytest.mark.parametrize(
    "profile,map_id,layer",
    [
        (GameEnum.HLL_WW2, "carentan", "carentan_offensive_us"),
        (GameEnum.HLL_VIETNAM, "wdev_g", "wdevg_offensivenva_day"),
    ],
)
def test_offensive_preview_includes_score_but_no_warfare_objective_token(
    game, monkeypatch, profile, map_id, layer
):
    import fakeredis

    red = fakeredis.FakeRedis(decode_responses=True)
    monkeypatch.setattr(geofence_round, "get_redis_client", lambda: red)
    history = {"name": layer, "start": 100}
    monkeypatch.setattr(
        geofence_round, "MapsHistory", lambda: Mock(get_current_map=lambda: history)
    )
    monkeypatch.setattr(geofence_round, "time", lambda: 700)
    api = Mock(config=Mock(game=profile))
    game.update(
        game_mode="offensive",
        allied_score=0,
        axis_score=5,
        current_map={
            "id": layer,
            "map": {"id": map_id.upper()},
            "game_mode": "offensive",
        },
    )
    api.get_gamestate.return_value = game
    empty = {"heat": {}, "kills": {}}
    assert geofence_round.activity(api, map_id) == {
        **empty,
        "layer": layer,
        "start": 100,
        "game_mode": "offensive",
        "elapsed": 10,
        "scores": [0, 5],
        "seeding": False,
    }
    with pytest.raises(ValueError, match="Round changed"):
        geofence_round.confirm_objective(api, "admin", map_id, layer, "axis", "HQ")
    history["end"] = 620
    assert geofence_round.activity(api, map_id) == empty
    history.update(name="another_layer", end=None)
    assert geofence_round.activity(api, map_id) == empty


@pytest.mark.parametrize(
    "key,mode,scores",
    [
        ("carentan", "warfare", (2, 2)),
        ("carentan", "offensive", (5, 0)),
        ("carentan", "conquest", (0, 0)),
        ("carentan", "skirmish", (0, 1)),
        ("carentan", "phased", (1, 0)),
        ("carentan", "majority", (0, 0)),
        ("wdev_a", "warfare", (3, 2)),
        ("wdev_a", "domination", (1, 1)),
        ("wdev_a", "domination", (3, 1)),
        ("wdev_a", "domination", (1, 4)),
        ("wdev_a", "offensive", (0, 5)),
        ("wdev_a", "conquest", (4, 1)),
    ],
)
def test_modes_keep_real_scores_and_require_fresh_movement(game, key, mode, scores):
    game.update(game_mode=mode, allied_score=scores[0], axis_score=scores[1])
    game["current_map"].update(map={"id": key}, game_mode=mode, id=f"{key}_{mode}")
    monitor = GeofenceMonitor()
    monitor.config = config(zone(open_at=[]), key=key)
    assert not monitor.evaluate(roster(), game)
    assert not monitor.evaluate(roster(), game)
    assert len(monitor.evaluate(roster(-89200), game).warning) == 1
    assert monitor.scores == scores
    assert monitor.entries == {"A4": 1}
    for bad in (None, True, -1, "2", 1.5):
        assert not monitor.evaluate(roster(), {**game, "axis_score": bad})
        assert not monitor.players


@pytest.mark.parametrize(
    "key,mode",
    [
        ("carentan", "domination"),
        ("wdev_a", "skirmish"),
        ("wdev_a", "unknown"),
        ("carentan", None),
    ],
)
def test_cross_game_or_unknown_modes_never_arm_rules(game, key, mode):
    game.update(game_mode=mode)
    game["current_map"].update(map={"id": key}, game_mode=mode)
    monitor = GeofenceMonitor()
    monitor.config = config(zone(open_at=[]), key=key)
    for x in (-90000, -89200):
        assert not monitor.evaluate(roster(x), game)
        assert not monitor.players


def test_domination_hq_at_four_one_uses_no_warfare_objective(game, monkeypatch):
    game.update(game_mode="domination", allied_score=1, axis_score=4)
    game["current_map"].update(
        map={"id": "WDEV_A"}, game_mode="domination", id="wdeva_domination_day"
    )
    monitor = GeofenceMonitor()
    hq = zone(hq=1, cells=["J4"], open_at=[], dynamic_hq=True, punish_hq_kills=True)
    monitor.config = config(hq, key="wdev_a")
    monkeypatch.setattr(map_zones, "round_context", Mock(side_effect=AssertionError))
    assert not monitor.evaluate(roster(90000), game)
    assert len(monitor.evaluate(roster(89200), game).warning) == 1
    assert restricted_zone(
        monitor.kill_zones, "axis", (1, 4), (90000, -30000), "wdev_a", hq_kill=True
    )[0]
    assert hq.dynamic_hq
    game.update(game_mode="conquest")
    game["current_map"]["game_mode"] = "conquest"
    assert not monitor.evaluate(roster(90000), game)
    assert not monitor.players["a"].moving


def test_non_warfare_clock_releases_both_teams_without_assuming_a_score():
    timed = zone(team="both", open_after_minutes=5, open_at=[])
    for scores in [(3, 1), (0, 0), (0, 5)]:
        for elapsed in (4, 5, None):
            zones = geofence_round.effective_zones(
                [timed], "carentan", scores, {"elapsed": elapsed}
            )
            for side in ("allies", "axis"):
                hit, _ = restricted_zone(
                    zones, side, scores, (-90000, -30000), "carentan"
                )
                assert bool(hit) == (elapsed == 4)


def test_small_hqs_use_real_roots_and_never_fall_back_to_large_hqs():
    zones = [
        zone(team=side, hq=n, open_at=[], punish_hq_kills=True)
        for side in ("allies", "axis")
        for n in (1, 2, 3)
    ]
    layouts = 0
    for m in map_catalog("hll"):
        key = m["id"]
        slots = mode_hqs(key, "skirmish", "")
        adjusted = mode_zones(key, zones, slots)
        if not slots["allies"]:
            assert not adjusted
            continue
        layouts += 1
        assert len(adjusted) == 4
        for owner, points in slots.items():
            visitor = "axis" if owner == "allies" else "allies"
            for slot, (x, y) in enumerate(points, 1):
                point = x * 100, y * 100
                assert not restricted_zone(adjusted, owner, (0, 0), point, key)[0]
                for kill in (True, False):
                    hit, _ = restricted_zone(
                        adjusted, visitor, (0, 0), point, key, hq_kill=kill
                    )
                    assert hit and hit.hq == slot, (key, owner, slot)
    assert layouts == 15
    assert all(z.cells == ["A4"] for z in zones)


@pytest.mark.parametrize(
    "layer,x,y",
    [
        ("hurtgenforest_offensive_US", -950, -400),
        ("kursk_offensive_rus", -416.56, -809.50),
        ("utahbeach_offensive_us", 921.59, -446.02),
        ("omahabeach_offensive_ger", 921.59, -446.02),
    ],
)
def test_offensive_spawns_follow_attacking_variant(layer, x, y):
    key = layer.split("_")[0]
    hq = zone(hq=1, open_at=[], punish_hq_kills=True)
    zones = mode_zones(key, [hq], mode_hqs(key, "offensive", layer))
    assert restricted_zone(
        zones, "axis", (0, 5), (100 * x, 100 * y), key, hq_kill=True
    )[0]
    assert mode_hqs(key, "warfare", layer) is None
    assert mode_hqs("utahbeach", "offensive", "utahbeach_offensive_ger") is None


def test_skirmish_drops_large_sectors_but_keeps_hq_rules(game):
    game.update(game_mode="skirmish", allied_score=0, axis_score=0)
    game["current_map"].update(game_mode="skirmish", id="CAR_S_1944_Day_P_Skirmish")
    monitor = GeofenceMonitor()
    monitor.config = config(zone(hq=1, open_at=[], punish_hq_kills=True))
    monitor.config.sector_presets["carentan"] = staged(mode="score")
    assert not monitor.evaluate(roster(), game)
    assert not monitor.evaluate(roster(-89200), game)
    assert len(monitor.evaluate(roster(-57470), game).warning) == 1
    assert not monitor.evaluate(roster(-57170), game)
    assert len(monitor.kill_zones) == 1


def test_standby_keeps_heat_but_never_exposes_cached_round_or_accepts_confirmation(
    monkeypatch,
):
    from rcon.game_standby import GameServerPaused

    api = Mock(config=Mock(game=GameEnum.HLL_WW2))
    red = Mock()
    red.hgetall.return_value = {"D5": "3", "kill:E5": "1"}
    monkeypatch.setattr(geofence_round, "get_redis_client", lambda: red)
    monkeypatch.setattr(
        geofence_round, "check_game_access", Mock(side_effect=GameServerPaused())
    )
    assert geofence_round.activity(api, "carentan") == {
        "heat": {"D5": 3},
        "kills": {"E5": 1},
    }
    with pytest.raises(ValueError, match="Round changed"):
        geofence_round.confirm_objective(
            api, "admin", "carentan", "old", "axis", "Canal Locks"
        )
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


@pytest.mark.parametrize("key", ["carentan", "wdev_g"])
def test_immediate_hq_punishment_only_on_confirmed_violation(game, key):
    game["current_map"].update(id=f"{key}_warfare", map={"id": key})
    monitor = GeofenceMonitor()
    hq = zone(hq=1, action="immediate", grace_seconds=300, buffer_m=25)
    monitor.config = config(zone(name="Delayed"), hq, key=key)
    assert not monitor.evaluate(roster(), game)
    assert not monitor.evaluate(roster(), game)
    actions = monitor.evaluate(roster(-89200), game)
    assert not actions.warning
    (punish,) = actions.punish
    assert punish.player_id == "a"
    assert "Basecamping ist verboten" in punish.details.message
    assert "Sekunden" not in punish.details.message
    assert monitor.players["a"].warned is None
    monitor.player_punish_started(punish)
    assert not monitor.evaluate(roster(-88900), game)
    assert not monitor.evaluate(roster(-71000), game)
    assert monitor.evaluate(roster(-89200), game).punish
    assert not monitor.evaluate(roster(-89200, deaths=1), game)
    assert not monitor.evaluate(
        roster(-88500, deaths=1), dict(game, axis_score=4, allied_score=1)
    )
    assert not monitor.players["a"].zone
    assert monitor.evaluate(roster(-88500, deaths=1), game).punish


@pytest.mark.parametrize("key", ["carentan", "wdev_g"])
@pytest.mark.parametrize("action", ["observe", "warn", "punish", "immediate"])
def test_hq_buffer_uses_selected_entry_action_but_never_kill_rule(
    game, key, action, monkeypatch
):
    game["current_map"].update(id=f"{key}_warfare", map={"id": key})
    monitor = GeofenceMonitor()
    hq = zone(
        hq=1,
        action=action,
        buffer_m=25,
        punish_hq_kills=True,
        cells=[],
        rectangles=[dict(x1=200, y1=3200, x2=700, y2=3700)],
    )
    monitor.config = config(hq, key=key)
    clock = Mock(return_value=0)
    monkeypatch.setattr(map_zones, "monotonic", clock)
    edge = round(-0.43 * image_width_cm(key))
    assert not monitor.evaluate(roster(edge + 3000), game)
    player = roster(edge + 1500)  # 15 m outside the core, 10 m inside the buffer
    result = monitor.evaluate(player, game)
    assert monitor.players["a"].zone == hq
    assert bool(result.warning) == (action in ("warn", "punish"))
    assert bool(result.punish) == (action == "immediate")
    assert restricted_zone(
        [hq], "axis", (2, 2), (edge + 1500, -30000), key, hq_kill=True
    ) == (None, None)
    if result.warning:
        message = result.warning[0].details.message
        assert "Basecamping ist verboten" in message
        assert ("10 Sekunden" in message) == (action == "punish")
        monitor.player_warning_succeeded(result.warning[0])
    clock.return_value = 11
    delayed = monitor.evaluate(player, game).punish
    assert bool(delayed) == (action == "punish")
    if delayed:
        assert "Basecamping ist verboten" in delayed[0].details.message
        assert "Sekunden" not in delayed[0].details.message


@pytest.mark.parametrize("key,profile,team", [
    ("carentan", GameEnum.HLL_WW2, 0), ("wdev_g", GameEnum.HLL_VIETNAM, 6),
])
@pytest.mark.parametrize("action", ["immediate", "warn"])
@pytest.mark.parametrize("change", ["none", "left", "dead", "unspawned", "outside", "score", "map", "restart"])
def test_entry_dispatch_requires_current_target(game, monkeypatch, key, profile, team, action, change):
    from rcon.automods import automod
    from rcon.game import get_game_profile
    from rcon.utils import parse_raw_player_info

    monkeypatch.setattr(automod, "get_server_number", lambda: "3")
    monkeypatch.setattr(automod.action_guard, "reserve", Mock(return_value="token"))
    finish = Mock()
    monkeypatch.setattr(automod.action_guard, "finish", finish)
    monkeypatch.setattr(automod, "audit", Mock())
    api = Mock()
    api.config.game = profile
    api.game_profile = get_game_profile(profile)
    api.message_player.return_value = api.punish.return_value = True
    game["current_map"].update(id=f"{key}_warfare", map={"id": key})
    api.get_gamestate.return_value = game
    raw = dict(iD="a", name="A", platoon="Able", role=10, team=team,
               stats=dict(deaths=0), worldPosition=dict(x=-89200, y=-30000, z=1))
    api.get_uncached_player_snapshot.return_value = {"players": [raw]}
    monitor = GeofenceMonitor()
    monitor.config = config(zone(action=action), key=key)
    for x in (-90000, -89200):
        players = roster(x)
        info = parse_raw_player_info(api.game_profile.player_adapter.adapt_for_squad_check(raw), profile)
        players["axis"]["squads"]["able"]["players"][0]["role"] = info["role"]
        actions = monitor.evaluate(players, game)
    assert actions
    if change == "left":
        api.get_uncached_player_snapshot.return_value["players"].clear()
    elif change == "dead":
        raw["stats"]["deaths"] += 1
    elif change == "unspawned":
        raw["worldPosition"] = dict(x=0, y=0, z=0)
    elif change == "outside":
        raw["worldPosition"]["x"] = -70000
    elif change == "score":
        game.update(axis_score=4, allied_score=1)
    elif change == "map":
        game["current_map"]["id"] = "other_layer"
    elif change == "restart":
        game["time_remaining"] = timedelta(minutes=90)
    automod.do_punitions(api, actions, [monitor])
    assert api.message_player.call_count == int(change == "none" and action == "warn")
    assert api.punish.call_count == int(change == "none" and action == "immediate")
    assert ("a" in monitor.players) == (change == "none")
    assert finish.call_args.args[3] == ("confirmed" if change == "none" else "rejected")


def test_immediate_staged_zone_does_not_repeat_when_front_moves(game):
    monitor = GeofenceMonitor()
    monitor.config = GeofenceUserConfig(
        enabled=True,
        dry_run=False,
        sector_presets={"carentan": staged(action="immediate", mode="score")},
    )
    assert not monitor.evaluate(roster(), game)
    (punish,) = monitor.evaluate(roster(-89200), game).punish
    monitor.player_punish_started(punish)
    assert not monitor.evaluate(roster(), dict(game, axis_score=3, allied_score=2))
    assert not monitor.evaluate(roster(), dict(game, axis_score=4, allied_score=1))
    assert monitor.evaluate(roster(), game).punish


def test_node_access_requires_a_vietnam_hq_and_distinct_partial_exemptions():
    for fields in (
        dict(node_roles=["sniper"]),
        dict(hq=1, node_roles=["commander"]),
        dict(hq=1, node_roles=["spotter", "spotter"]),
        dict(hq=1, node_roles=["sniper"], exempt_roles=["sniper"]),
    ):
        with pytest.raises(ValidationError):
            zone(**fields)
    hq = zone(hq=1, node_roles=["sniper", "spotter"])
    with pytest.raises(ValidationError):
        config(hq)
    with pytest.raises(ValidationError):
        GeofenceUserConfig(templates=[dict(map_id="carentan", name="WW2", zones=[hq])])
    assert config(hq, key="wdev_g").maps["wdev_g"][0] == hq
    grid = hq.model_copy(update={"buffer_m": 25})
    assert restricted_zone(
        [grid],
        "axis",
        (2, 2),
        (-78500, -30000),
        "wdev_g",
        role="sniper",
        node_access=True,
    ) == (None, None)


@pytest.mark.parametrize(
    "allowed,other", [("sniper", "spotter"), ("spotter", "sniper")]
)
def test_node_access_includes_buffer_and_one_notice_per_visit(game, allowed, other):
    game["current_map"].update(id="wdevg_warfare_day", map={"id": "wdev_g"})
    hq = zone(
        name="US HQ 1",
        hq=1,
        cells=[],
        buffer_m=25,
        action="immediate",
        rectangles=[dict(x1=0, x2=1000, y1=3000, y2=4000)],
        node_roles=[allowed],
    )
    monitor = GeofenceMonitor()
    monitor.config = config(hq, key="wdev_g")
    api = Mock()

    def tick(x, role=allowed, busy=False):
        players = roster(x)
        players["axis"]["squads"]["able"]["players"][0]["role"] = role
        actions = monitor.evaluate(players, game)
        monitor.notices.send(api, {"a"} if busy else set())
        return actions

    assert not tick(-75000)
    assert not tick(-78500)
    assert not tick(-90000)
    api.message_player_info.assert_called_once()
    assert "Node-Abbau" in api.message_player_info.call_args.kwargs["message"]
    assert not tick(-75000)
    assert not tick(-90000, busy=True)
    assert not tick(-75000)
    assert not tick(-78500, busy=True)
    api.message_player_info.assert_called_once()
    assert not tick(-90000)
    assert api.message_player_info.call_count == 2
    assert not tick(-75000, other)
    assert tick(-90000, other).punish
    assert api.message_player_info.call_count == 2
    monitor.config.dry_run = True
    assert not tick(-75000)
    assert not tick(-90000)
    assert api.message_player_info.call_count == 2
    assert not restricted_zone(
        [hq], "axis", (2, 2), (-90000, -30000), "wdev_g", role=allowed
    )[0]
    blocked = zone(name="Other", open_at=[])
    assert (
        restricted_zone(
            [hq, blocked], "axis", (2, 2), (-90000, -30000), "wdev_g", role=allowed
        )[0]
        == blocked
    )


@pytest.mark.parametrize("role", ["sniper", "spotter"])
def test_unknown_objective_preserves_node_access_and_kill_protection(role):
    hq = zone(
        hq=1,
        cells=[],
        rectangles=[dict(x1=9000, x2=10000, y1=3000, y2=4000)],
        buffer_m=25,
        open_at=[],
        dynamic_hq=True,
        node_roles=[role],
    )
    zones = geofence_round.effective_zones([hq], "wdev_a", (1, 4), {})

    def hit(x, **kwargs):
        return restricted_zone(
            zones, "axis", (1, 4), (x, -30000), "wdev_a", role=role, **kwargs
        )[0]

    assert not hit(90000)
    assert hit(90000, node_access=True) == hq
    assert hit(90000, hq_kill=True) == hq
    assert hit(78500, node_access=True) == hq
    assert not hit(78500, hq_kill=True)


def test_unknown_final_objective_keeps_hq_rules_and_notices(game, monkeypatch):
    objectives = {}
    monkeypatch.setattr(
        map_zones,
        "round_context",
        lambda *_: {"round": "match", "objectives": objectives},
    )
    monitor = GeofenceMonitor()
    monitor.config = config(
        zone(name="US HQ 1", hq=1, dynamic_hq=True, open_at=[], punish_hq_kills=True)
    )
    monitor.config.notify_on_join = monitor.config.notify_on_change = True
    api = Mock()

    def tick(a, b):
        monitor.evaluate(roster(), dict(game, allied_score=a, axis_score=b))
        api.reset_mock()
        monitor.notices.send(api, set())
        return [c.kwargs["message"] for c in api.message_player_info.call_args_list]

    (joined,) = tick(1, 4)
    assert "US HQ 1" in joined and "von außerhalb" in joined
    assert not tick(2, 3)
    assert not tick(1, 4)
    objectives["allies"] = "Blactot"
    (opened,) = tick(1, 4)
    assert "US HQ 1" in opened and "von außerhalb" not in opened
    objectives.clear()
    (closed,) = tick(1, 4)
    assert "Wieder gesperrt" in closed and "von außerhalb" in closed


def test_join_rules_and_openings_use_visitor_score_and_active_hq_only(game):
    monitor = GeofenceMonitor()
    monitor.config = GeofenceUserConfig(
        enabled=True,
        dry_run=False,
        notify_on_join=True,
        notify_on_change=True,
        sector_presets={"carentan": staged(mode="score")},
        maps={
            "carentan": [
                zone(
                    name="US HQ 1",
                    hq=1,
                    buffer_m=25,
                    punish_hq_kills=True,
                    action="immediate",
                )
            ]
        },
    )
    api = Mock()

    def tick(a, b, deaths=0, session=2):
        players = roster(deaths=deaths)
        p = players["axis"]["squads"]["able"]["players"][0]
        p["profile"]["sessions_count"] = session
        players["allies"] = {
            "commander": dict(p, team="allies", player_id="c"),
            "squads": {},
        }
        monitor.evaluate(players, dict(game, allied_score=a, axis_score=b))
        api.reset_mock()
        monitor.notices.send(api, set())
        return {
            call.kwargs["player_id"]: call.kwargs["message"]
            for call in api.message_player_info.call_args_list
        }

    both = tick(2, 2)
    assert "E–J" in both["a"] and "A–F" in both["c"]
    assert "US HQ 1 (+25 m)" in both["a"] and "sofort" in both["a"]
    assert "von außerhalb" in both["a"] and "von außerhalb" not in both["c"]
    assert not tick(2, 2, deaths=1)
    changed = tick(2, 3)
    assert set(changed) == {"a"}
    assert (
        "Neu freigegeben" in changed["a"]
        and "C–D" in changed["a"]
        and "3:2" in changed["a"]
    )
    assert "US HQ 1" in changed["a"]
    assert not tick(2, 3)
    opened = tick(1, 4)["a"]
    assert "A–B" in opened and "US HQ 1" in opened and "von außerhalb" not in opened
    closed = tick(2, 3)["a"]
    assert "Wieder gesperrt" in closed and "von außerhalb" in closed
    assert "Zonenregeln" in tick(2, 3, session=3)["a"]
    api.message_player.assert_not_called()
    api.punish.assert_not_called()


def test_delayed_notices_use_fresh_data_and_ignore_missing_clock(game, monkeypatch):
    monitor = GeofenceMonitor()
    clock = {"round": "one", "elapsed": 4}
    monkeypatch.setattr(map_zones, "round_context", lambda *_: clock)
    monitor.config = config(zone(name="Dorf", open_after_minutes=5))
    monitor.config.notify_on_change = True
    api = Mock()

    def tick(busy=False):
        monitor.evaluate(roster(), game)
        monitor.notices.send(api, {"a"} if busy else set())

    tick()
    clock.pop("elapsed")
    tick()
    clock["elapsed"] = 5
    tick(busy=True)
    api.message_player_info.assert_not_called()
    tick()
    api.message_player_info.assert_called_once()
    assert "Neu freigegeben" in api.message_player_info.call_args.kwargs["message"]
    assert "Dorf" in api.message_player_info.call_args.kwargs["message"]
    clock.update(round="two", elapsed=1)
    tick()
    monitor.config.dry_run = True
    monitor.config.notify_on_join = True
    clock.update(round="three", elapsed=7)
    tick()
    api.message_player_info.assert_called_once()


def test_notice_failures_and_seeding_do_not_send_or_repeat_commands(game, monkeypatch):
    monitor = GeofenceMonitor()
    monitor.config = config(zone())
    monitor.config.notify_on_join = True
    api = Mock()
    api.message_player_info.side_effect = RuntimeError("disconnected")
    monitor.evaluate(roster(), game)
    monitor.notices.send(api, set())
    assert monitor.evaluate(roster(-89200), game).warning
    monitor.notices.send(api, set())
    seeding = AutoModSeedingUserConfig()
    seeding.enabled = seeding.enforce_cap_fight.enabled = True
    monkeypatch.setattr(
        AutoModSeedingUserConfig, "load_from_db", Mock(return_value=seeding)
    )
    monitor.evaluate(roster(), game)
    monitor.notices.send(api, set())
    api.message_player_info.assert_called_once()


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


def test_staged_only_monitor_custom_timing_relock_and_seeding(game, monkeypatch):
    preset = staged(near={"minute": 7, "scores": ["2:3", "3:2", "4:1"]})
    cfg = GeofenceUserConfig(
        enabled=True, dry_run=False, sector_presets={"carentan": preset}
    )
    monkeypatch.setattr(GeofenceUserConfig, "load_from_db", Mock(return_value=cfg))
    clock = {"round": "r", "elapsed": 6}
    monkeypatch.setattr(map_zones, "round_context", lambda *_: clock)
    monitor = GeofenceMonitor()
    assert monitor.enabled()
    assert not monitor.evaluate(roster(-40000), game)
    (warning,) = monitor.evaluate(roster(-39600), game).warning
    assert "60 Sekunden" in warning.details.message
    assert not monitor.evaluate(
        roster(-39600), dict(game, allied_score=3, axis_score=2)
    )
    assert monitor.players["a"].zone is None
    assert monitor.evaluate(roster(-39600), game).warning
    clock["elapsed"] = 7
    assert not monitor.evaluate(roster(-39600), game)
    assert monitor.players["a"].zone is None
    assert monitor.evaluate(roster(-85000), game).warning
    seeding = AutoModSeedingUserConfig()
    seeding.enabled = seeding.enforce_cap_fight.enabled = True
    monkeypatch.setattr(
        AutoModSeedingUserConfig, "load_from_db", Mock(return_value=seeding)
    )
    assert not monitor.evaluate(roster(-85000), game)
    assert not monitor.players


def test_open_sector_still_respects_custom_hq_and_its_kill_rule():
    hq = zone(hq=1, open_at=[], punish_hq_kills=True)
    zones = [hq, *sector_restrictions("carentan", staged(), (1, 4), 25)]
    for kill in (True, False):
        assert (
            restricted_zone(
                zones, "axis", (1, 4), (-90000, -30000), "carentan", hq_kill=kill
            )[0]
            == hq
        )


@pytest.mark.parametrize("action", ["punish", "immediate"])
def test_dry_run_and_seeding_pause_all_actions(game, monkeypatch, action):
    monitor = GeofenceMonitor()
    hq = zone(hq=1, punish_hq_kills=True, action=action)
    monitor.config = config(hq, dry=True)
    monitor.evaluate(roster(), game)
    assert not monitor.evaluate(roster(-89200), game)
    assert monitor.players["a"].zone and monitor.kill_zones
    monitor.config = config(hq)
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
