"""Read-only protocol regressions for every layer offered on 2026-12-07."""

import json
from pathlib import Path
from unittest.mock import Mock

import pytest

from rcon.commands import HLLVServerCtl
from rcon.game.hll.profile import HLL_PROFILE
from rcon.game.hllv.profile import HLLV_PROFILE
from rcon.maps import GameMode, Orientation, Team
from rcon.types import GameEnum, ServerInfo
from tests.test_game_profiles import _response, _session


LIVE_LAYERS = json.loads(
    (Path(__file__).parent / "fixtures/hllv_live_layers_20261207.json").read_text()
)
MODE_LABELS = {
    "warfare": ["Warfare"],
    "domination": ["Domination"],
    "conquest": ["Conquest"],
    "offensiveus": ["Offensive", "US Offensive", "US & Allies Offensive"],
    "offensivenva": ["Offensive", "NVA Offensive", "NVA & Allies Offensive"],
}
SESSIONS = [
    (layer, label)
    for layer in LIVE_LAYERS
    for label in MODE_LABELS[layer.split("_")[1]]
]


@pytest.mark.parametrize("layer_id,raw_mode", SESSIONS)
def test_every_live_layer_retains_map_mode_and_attacking_side(layer_id, raw_mode):
    controller = HLLVServerCtl(ServerInfo(game=GameEnum.HLL_VIETNAM), Mock())
    controller.exchange = Mock(side_effect=[
        _response(_session(layer_id, raw_mode)),
        _response({"mAPS": [{"iD": layer_id}], "currentIndex": 0}),
    ])

    state = controller.get_gamestate()

    prefix, mode, _ = layer_id.split("_")
    expected_mode = GameMode.OFFENSIVE if mode.startswith("offensive") else GameMode(mode)
    attackers = Team.ALLIES if mode == "offensiveus" else Team.AXIS if mode == "offensivenva" else None
    assert state["game_mode"] is expected_mode
    for field in ("current_map", "next_map"):
        layer = state[field]
        assert layer["id"] == layer_id
        assert layer["map"]["id"] == "WDEV_" + prefix[-1].upper()
        assert layer["map"]["pretty_name"] != "unknown"
        assert layer["game_mode"] is expected_mode
        assert layer["attackers"] is attackers


@pytest.mark.parametrize("label", ["US & Allies Offensive", "NVA & Allies Offensive"])
def test_vietnam_labels_remain_scoped_to_vietnam(label):
    assert HLLV_PROFILE.parse_game_mode("  " + label.upper() + "  ") is GameMode.OFFENSIVE
    with pytest.raises(ValueError):
        HLL_PROFILE.parse_game_mode(label)


def test_unknown_game_mode_is_not_silently_treated_as_offensive():
    with pytest.raises(ValueError):
        HLLV_PROFILE.parse_game_mode("Future unknown mode")


@pytest.mark.parametrize("mode", ["warfare", "domination", "conquest", "offensiveus", "offensivenva"])
def test_khe_sanh_uses_the_horizontal_sector_axis_from_game_assets(mode):
    # KHE_L_LayoutMeta has five X columns and two Y rows; US HQs are west,
    # NVA HQs east. Vertical would block the HQ edges in the objective preview.
    layer_id = f"wdevg_{mode}_day"
    controller = HLLVServerCtl(ServerInfo(game=GameEnum.HLL_VIETNAM), Mock())
    controller.exchange = Mock(side_effect=[
        _response(_session(layer_id, MODE_LABELS[mode][0])),
        _response({"mAPS": [{"iD": layer_id}], "currentIndex": 0}),
    ])
    state = controller.get_gamestate()
    for field in ("current_map", "next_map"):
        assert state[field]["map"]["orientation"] is Orientation.HORIZONTAL
