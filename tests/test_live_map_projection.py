"""A useful display projection must never masquerade as metric evidence."""
import copy
import re
import xml.etree.ElementTree as ET
from types import SimpleNamespace
from pathlib import Path

import pytest

from rcon.game.hllv.profile import HLLV_PROFILE
from rcon.game.hll.profile import HLL_PROFILE
from rcon.live_map import service, storage
from rcon.live_map.domain import project, segment_break
from rcon.live_map.projections import BALATON_WIDTHS, HLL_DISPLAY_MAPS, display_projection, projection_ready


IMAGES = Path(__file__).resolve().parents[1] / "assets/images/tac-maps"
VIETNAM_MAPS = sorted(p.stem for p in IMAGES.glob("wdev_*.webp"))


def test_field_frame_is_display_only_and_does_not_spread_to_unknown_maps():
    p = display_projection("hllv", "WDEV_B", {})
    assert projection_ready(p)
    assert p["verified"] is False
    assert p["units_per_meter"] is None and p["max_error_m"] is None
    assert project({"x": 0, "y": 0}, p) == {"x": .5, "y": .5}
    assert project({"x": -100000, "y": 100000}, p) == {"x": 0, "y": 1}
    assert project({"x": 100001, "y": 0}, p) is None
    assert display_projection("hll", "WDEV_B", {}) is None
    for map_id in ("unknown", "wdev_h"):
        assert display_projection("hllv", map_id, {}) is None
    assert display_projection("hllv", "wdev_f", {})["quality"] == "estimated"
    assert not projection_ready({"verified": False})


@pytest.mark.parametrize("map_id", VIETNAM_MAPS)
def test_shipped_vietnam_maps_have_explicit_nonmetric_previews(map_id):
    p = display_projection("hllv", map_id, {})
    assert projection_ready(p) and p["quality"] == "estimated"
    assert not p["verified"]
    assert p["units_per_meter"] is None and p["max_error_m"] is None
    assert p["map_id"] == map_id and p["source"]
    assert project({"x": 20000, "y": -40000}, p) == {"x": .6, "y": .3}
    assert display_projection("hll", map_id, {}) is None


def test_khe_sanh_layout_matches_four_hq_centres_on_the_tactical_image():
    # World spawn coordinates and pixel centres from the 4340 px Khe Sanh v5
    # export. These check image alignment, not independent metric accuracy.
    p = display_projection("hllv", "WDEV_G", {})
    for x, y, px, py in (
        (-91938.036, -24475.420, 175, 1639),
        (-91264.999, 23495.003, 190, 2680),
        (93670, -27350, 4203, 1577),
        (96320.001, 17715, 4260, 2554),
    ):
        uv = project({"x": x, "y": y}, p)
        assert (uv["x"] * 4340, uv["y"] * 4340) == pytest.approx((px, py), abs=.5)
    assert project({"x": 100001, "y": 0}, p) is None
    disabled = {"hllv:wdev_g": {"verified": False}}
    assert not projection_ready(display_projection("hllv", "WDEV_G", disabled))


@pytest.mark.parametrize("mode", ["offensiveus", "offensivenva", "warfare", "domination", "conquest"])
def test_khe_sanh_maps_only_valid_positions_even_before_round_confirmation(monkeypatch, mode):
    layer = HLLV_PROFILE.parse_layer(f"wdevg_{mode}_day").model_dump()
    monkeypatch.setattr("rcon.utils.MapsHistory", lambda: SimpleNamespace(get_current_map=lambda: None))
    monkeypatch.setattr(service, "session_ids", lambda server, ids: {})
    player = {"Name": "fixture", "Team": 1, "Platoon": "Alfa", "Role": 0, "Stats": {"Deaths": 0}}
    players = [
        {**player, "iD": "76561198000000001", "WorldPosition": {"X": -50000, "Y": 20000, "Z": 2}},
        {**player, "iD": "76561198000000002"},
    ]
    api = SimpleNamespace(
        config=SimpleNamespace(game=HLLV_PROFILE.game), game_profile=HLLV_PROFILE,
        get_gamestate=lambda: {"current_map": layer},
        get_raw_player_snapshot=lambda: {"captured_at": 1000, "players": players},
    )
    frame = service.capture(api, 3, None, storage.DEFAULT_SETTINGS)
    assert frame["quality"]["round_confirmed"] is False
    assert frame["quality"]["valid_positions"] == frame["quality"]["mapped_positions"] == 1
    assert [p["map_position"] for p in frame["players"]] == [{"x": .25, "y": .6}, None]
    assert all(p["position_m"] is None for p in frame["players"])


def test_existing_operator_calibration_is_preserved_and_not_mutated():
    configured = {"hllv:wdev_b": {"verified": True, "matrix": [1, 0, 0, 0, 1, 0]}}
    result = display_projection("hllv", "wdev_b", configured)
    assert result == configured["hllv:wdev_b"]
    result["matrix"][0] = 2
    assert configured["hllv:wdev_b"]["matrix"][0] == 1
    assert display_projection("hllv", "wdev_b", {"hllv:wdev_b": {"verified": False}}) == {"verified": False}


def test_hll_display_allowlist_matches_all_shipped_hll_tactical_images():
    assert HLL_DISPLAY_MAPS | set(BALATON_WIDTHS) == {
        p.stem for p in IMAGES.glob("*.webp") if not p.stem.startswith("wdev_")
    }


@pytest.mark.parametrize("map_id", sorted(HLL_DISPLAY_MAPS))
def test_hll_display_enabled_but_does_not_invent_metric_verification(map_id):
    p = display_projection("hll", map_id.upper(), {})
    assert projection_ready(p) and p["quality"] == "estimated"
    assert p["verified"] is False
    assert p["units_per_meter"] is None and p["max_error_m"] is None
    assert p["map_id"] == map_id and "assumed" in p["source"]
    assert project({"x": 0, "y": 0}, p) == {"x": .5, "y": .5}
    half = {"carentan": 100800, "elsenbornridge": 100000, "junobeach": 100000,
            "mortain": 100000, "smolensk": 100000, "tobruk": 100000}.get(map_id, 99200)
    assert project({"x": -half, "y": half}, p) == {"x": 0, "y": 1}
    assert project({"x": half + 1, "y": 0}, p) is None
    assert display_projection("hllv", map_id, {}) is None
    assert display_projection("other", map_id, {}) is None
    for custom in ({"verified": False}, {"verified": True, "matrix": [1, 0, 0, 0, 1, 0]}):
        assert display_projection("hll", map_id, {f"hll:{map_id}": custom}) == custom


def test_unknown_hll_maps_stay_unmapped():
    assert display_projection("hll", "future_map", {}) is None


@pytest.mark.parametrize("mode,layout,half,positions", [
    ("warfare", "lakebalaton", 100000, {
        "axis-1": (43500, -96300), "axis-2": (-150, -95050), "axis-3": (-42550, -94500),
        "allies-1": (-41000, 96500), "allies-2": (-500, 96500), "allies-3": (39000, 96500),
    }),
    ("skirmish", "lakebalaton-skirmish", 69632, {
        "axis-1": (-36025, -66777), "axis-2": (35060, -65760),
        "allies-1": (-40790, 60000), "allies-2": (35390, 60000),
    }),
])
def test_balaton_spawn_roots_align_with_hq_overlay_and_live_projection(mode, layout, half, positions):
    p = display_projection("hll", "lakebalaton", {}, game_mode=mode)
    assert projection_ready(p) and not p["verified"]
    assert p["units_per_meter"] is p["max_error_m"] is None
    assert project({"x": 0, "y": 0}, p) == {"x": .5, "y": .5}
    assert project({"x": -half, "y": half}, p) == {"x": 0, "y": 1}
    assert project({"x": half + 1, "y": 0}, p) is None
    assert display_projection("hllv", "lakebalaton", {}, game_mode=mode) is None
    svg = Path(__file__).resolve().parents[1] / "assets/rcongui/live-maps" / f"{layout}-hq.svg"
    root = ET.parse(svg).getroot()
    left, top, width, height = map(int, root.attrib["viewBox"].split())
    markers = {g.attrib["data-hq"]: g for g in root.findall(".//*[@data-hq]")}
    assert markers.keys() == positions.keys()
    for label, (x, y) in positions.items():
        transform = markers[label].attrib["transform"]
        sx, sy = map(int, re.match(r"translate\((-?\d+) (-?\d+)\)", transform).groups())
        uv = project({"x": x, "y": y}, p)
        assert uv == pytest.approx({"x": (sx - left) / width, "y": (sy - top) / height})
        assert (uv["y"] < .1) if label.startswith("axis") else (uv["y"] > .9)


def test_balaton_layout_calibrations_are_independent():
    settings = {"hll:lakebalaton": {"verified": False}}
    for mode in ("warfare", "offensive", "conquest"):
        assert display_projection("hll", "lakebalaton", settings, game_mode=mode) == {"verified": False}
    assert projection_ready(display_projection("hll", "lakebalaton", settings, game_mode="skirmish"))
    settings["hll:lakebalaton-skirmish"] = {"verified": True, "units_per_meter": 100}
    assert display_projection("hll", "lakebalaton", settings, game_mode="skirmish") == settings["hll:lakebalaton-skirmish"]


def test_live_capture_switches_to_balaton_skirmish_extent(monkeypatch):
    layer = HLL_PROFILE.parse_layer("lakebalaton_skirmish_day").model_dump()
    history = {"name": layer["id"], "start": 900, "end": None}
    monkeypatch.setattr("rcon.utils.MapsHistory", lambda: SimpleNamespace(get_current_map=lambda: history))
    monkeypatch.setattr(service, "session_ids", lambda server, ids: {})
    raw = {"iD": "76561198000000001", "Name": "fixture", "Team": 1, "Platoon": "Alfa",
           "Role": 0, "Stats": {"Deaths": 0}, "WorldPosition": {"X": -34816, "Y": 34816, "Z": 2}}
    api = SimpleNamespace(
        config=SimpleNamespace(game=HLL_PROFILE.game), game_profile=HLL_PROFILE,
        get_gamestate=lambda: {"current_map": layer},
        get_raw_player_snapshot=lambda: {"captured_at": 1000, "players": [raw]},
    )
    frame = service.capture(api, 1, None, storage.DEFAULT_SETTINGS)
    assert frame["players"][0]["map_position"] == {"x": .25, "y": .75}
    assert frame["players"][0]["position_m"] is None


@pytest.mark.parametrize("world, grid", [
    ({"x": 12820.8123, "y": -35222.6192}, "F4"),
    ({"x": 21121.2846, "y": -50182.5628}, "G3"),
    ({"x": 22224.9575, "y": -27796.6707}, "G4"),
])
def test_quang_ngai_stationary_samples_match_observed_in_game_cells(world, grid):
    # Grid agreement is explicitly NOT an independent <=10 metre acceptance.
    uv = project(world, display_projection("hllv", "wdev_b", {}))
    assert chr(65 + int(uv["x"] * 10)) + str(1 + int(uv["y"] * 10)) == grid


def test_preview_traces_cut_missing_positions_deaths_jumps_and_time_gaps():
    a = {"position_valid": True, "map_position": {"x": .5, "y": .5},
         "session_id": "s", "team": "allies", "deaths": 0}
    b = {**a, "map_position": {"x": .51, "y": .51}}
    assert not segment_break(a, b, 0, 2, display_only=True)
    assert segment_break(a, b, 0, 2)  # unknown projection still cannot join traces
    for change in ({"map_position": None}, {"deaths": 1}, {"session_id": "new"},
                   {"team": "axis"}, {"map_position": {"x": .9, "y": .9}}):
        assert segment_break(a, {**b, **change}, 0, 2, display_only=True)
    assert segment_break(a, b, 0, 13, display_only=True)


@pytest.mark.parametrize("profile,map_id", [(HLLV_PROFILE, map_id.upper()) for map_id in VIETNAM_MAPS]
                         + [(HLL_PROFILE, map_id) for map_id in sorted(HLL_DISPLAY_MAPS | {"lakebalaton"})])
def test_bulk_capture_maps_100_players_without_metric_monitor_positions(monkeypatch, profile, map_id):
    monkeypatch.setattr("rcon.utils.MapsHistory", lambda: SimpleNamespace(get_current_map=lambda: {"name": "layer", "start": 900, "end": None}))
    monkeypatch.setattr(service, "session_ids", lambda server, ids: {p: "s" for p in ids})
    factions = (1, 6) if profile is HLLV_PROFILE else (1, 0)
    raw = [{"iD": str(76561198000000000 + i), "Name": f"fixture-{i}", "Team": factions[i % 2],
            "Platoon": "Alfa", "Role": 0, "Stats": {"Deaths": 0},
            "WorldPosition": {"X": i * 100, "Y": -20000, "Z": 0}} for i in range(100)]
    calls = []
    def sample():
        calls.append(True)
        return {"captured_at": 1000 + 2 * len(calls), "players": raw}
    api = SimpleNamespace(config=SimpleNamespace(game=profile.game), game_profile=profile,
        get_gamestate=lambda: {"current_map": {"id": "layer", "map": {"id": map_id}}},
        get_raw_player_snapshot=sample)
    settings = copy.deepcopy(storage.DEFAULT_SETTINGS)
    frame = service.capture(api, 3, None, settings)
    assert len(calls) == 1 and frame["quality"]["mapped_positions"] == 100
    assert all(p["map_position"] is not None and p["position_m"] is None for p in frame["players"])
    second = service.capture(api, 3, frame, settings)
    assert second["players"][0]["segment_id"] == frame["players"][0]["segment_id"]
    assert not settings["calibrations"]
