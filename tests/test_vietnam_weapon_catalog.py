"""Observed Vietnam log spellings must reach the normal catalog consumers."""
from types import SimpleNamespace

import pytest

from rcon.api_commands import HLLVRconAPI
from rcon.game.hll.profile import HLL_PROFILE
from rcon.game.hllv.profile import HLLV_PROFILE
from rcon.maps import Team
from rcon.models import Maps, PlayerID, PlayerStats, calc_weapon_type_usage
from rcon.report_admin_evidence import weapon_category
from rcon.types import GameEnum
from rcon.weapons import WeaponType


@pytest.mark.parametrize(
    ("weapon", "kind", "team"),
    [
        ("M14", WeaponType.Infantry, Team.ALLIES),
        ("M16A1 - 30 rounds", WeaponType.Infantry, Team.ALLIES),
        ("M1A1 Thompson", WeaponType.Infantry, Team.ALLIES),
        ("SKS Bayonet", WeaponType.Infantry, Team.AXIS),
        ("M72", WeaponType.Bazooka, Team.ALLIES),
        ("M79", WeaponType.Grenade, Team.ALLIES),
        ("Dhsk", WeaponType.Armor, Team.AXIS),
        ("M2 Browning", WeaponType.Armor, Team.ALLIES),
        ("M60D", WeaponType.Armor, Team.ALLIES),
        ("Artillery Strike", WeaponType.Commander, None),
        ("BOMBING RUN", WeaponType.Commander, None),
        ("NAPALM STRIKE", WeaponType.Commander, None),
        ("PRECISION STRIKE", WeaponType.Commander, None),
        ("STRAFING RUN", WeaponType.Commander, None),
    ],
)
def test_vietnam_log_names_in_catalog_stats_evidence_and_api(weapon, kind, team):
    assert HLLV_PROFILE.weapons[weapon] is kind
    assert HLLV_PROFILE.weapon_sides.get(weapon) is team
    assert calc_weapon_type_usage({weapon: 3}, game=2) == {kind.value: 3}
    assert weapon_category(weapon, 2) == kind.value
    api = HLLVRconAPI.__new__(HLLVRconAPI)
    api.game_profile = HLLV_PROFILE
    api.config = SimpleNamespace(game=GameEnum.HLL_VIETNAM)
    assert {"name": weapon, "type": kind.value} in api.get_available_weapons()["weapons"]
    stats = PlayerStats(
        player=PlayerID(player_id="weapon-test"), map=Maps(game=2),
        weapons={weapon: 3}, death_by_weapons={weapon: 2},
    )
    result = stats.to_dict()
    assert result["kills_by_type"] == {kind.value: 3}
    assert result["deaths_by_type"] == {kind.value: 2}
    if team:
        assert stats.detect_team()["side"] is team


def test_trimmed_reference_names_preserve_legacy_counts():
    assert calc_weapon_type_usage({"M72 ": 2, "M72": 3}, game=2) == {"bazooka": 5}
    assert calc_weapon_type_usage({"M79 ": 4, "M79": 1}, game=2) == {"grenade": 5}


def test_no_weapon_identity_and_environment_damage_remain_unclassified():
    values = {"UNKNOWN": 3, "Unknown": 2, "FireSpot": 1, "BARBED WIRE": 1}
    assert calc_weapon_type_usage(values, game=2) == {}
    for weapon in values:
        assert weapon_category(weapon, 2) == "unknown"
        assert weapon not in HLLV_PROFILE.weapon_sides


def test_vietnam_additions_do_not_extend_ww2_catalog():
    for weapon in ("M14", "M16A1 - 30 rounds", "SKS Bayonet", "M60D", "M72", "M79"):
        assert weapon not in HLL_PROFILE.weapons
        assert calc_weapon_type_usage({weapon: 3}, game=1) == {}
