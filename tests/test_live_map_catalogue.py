"""Exercise the actual layer catalogue instead of made-up map identifiers."""

from types import SimpleNamespace

import pytest

from rcon.game.hll.profile import HLL_PROFILE
from rcon.game.hllv.profile import HLLV_PROFILE
from rcon.live_map import service, storage


@pytest.mark.parametrize(
    "profile,layer",
    [
        pytest.param(p, layer, id=layer.id)
        for p in (HLL_PROFILE, HLLV_PROFILE)
        for layer in p.layers.values()
        if layer.map.id.lower() != "unknown"
    ],
)
def test_live_positions_follow_the_sector_grid_on_every_layer(
    monkeypatch, profile, layer
):
    current = layer.model_dump(mode="json")
    history = {"name": layer.id, "start": 900, "end": None}
    monkeypatch.setattr(
        "rcon.utils.MapsHistory",
        lambda: SimpleNamespace(get_current_map=lambda: history),
    )
    monkeypatch.setattr(service, "session_ids", lambda server, ids: {})
    state = {
        "current_map": current,
        "game_mode": current["game_mode"],
        "allied_score": 2,
        "axis_score": 2,
        "time_remaining": 300,
    }
    summary = service.round_summary(state, history, 900, profile.game.value)
    pending = service.round_summary(state, history, None, profile.game.value)
    assert pending == {**summary, "scores": None, "remaining": None, "configured": []}
    area = summary["area"]
    assert area["id"] == layer.map.id.lower()
    width = area["width_m"] * 100
    bounds = area["playable"]
    points = [
        (x, y)
        for x in (bounds["x1"] + 10, 5000, bounds["x2"] - 10)
        for y in (bounds["y1"] + 10, 5000, bounds["y2"] - 10)
    ]
    raw = [
        {
            "iD": str(76561198000000000 + i),
            "Name": f"fixture-{i}",
            "Team": 1 if i % 2 else (6 if profile is HLLV_PROFILE else 0),
            "Platoon": "Alfa",
            "Role": 0,
            "Stats": {"Deaths": 0},
            "WorldPosition": {
                "X": width * (x / 10000 - 0.5),
                "Y": width * (y / 10000 - 0.5),
                "Z": 2,
            },
        }
        for i, (x, y) in enumerate(points)
    ]
    api = SimpleNamespace(
        config=SimpleNamespace(game=profile.game),
        game_profile=profile,
        get_gamestate=lambda: state,
        get_raw_player_snapshot=lambda: {"captured_at": 1000, "players": raw},
    )
    frame = service.capture(api, 1, None, storage.DEFAULT_SETTINGS)
    assert frame["quality"]["round_confirmed"]
    assert frame["quality"]["mapped_positions"] == len(points)
    for player, (x, y) in zip(frame["players"], points):
        assert player["map_position"] == pytest.approx({"x": x / 10000, "y": y / 10000})
        assert player["position_m"] is None

    # A squad choice may leave the player at the pre-spawn camera. The
    # unassigned player might even come later in the same RCON response.
    selection = service.SelectionPositions()
    raw.append({**raw[0], "iD": "76561198000000999", "Platoon": "", "PlatoonIndex": -1})
    prior = service.capture(api, 1, None, storage.DEFAULT_SETTINGS, selection)
    assert not prior["players"][0]["position_valid"]
    assert not prior["players"][-1]["position_valid"]
    raw.pop()
    waiting = service.capture(api, 1, prior, storage.DEFAULT_SETTINGS, selection)
    assert waiting["quality"]["mapped_positions"] == len(points) - 1
    assert waiting["players"][0]["map_position"] is None
    raw[0]["WorldPosition"]["X"] += 1
    spawned = service.capture(api, 1, waiting, storage.DEFAULT_SETTINGS, selection)
    assert spawned["quality"]["mapped_positions"] == len(points)
    raw[0]["WorldPosition"]["X"] -= 1
    history["start"] += 1
    next_round = service.capture(api, 1, spawned, storage.DEFAULT_SETTINGS, selection)
    assert next_round["quality"]["mapped_positions"] == len(points)
