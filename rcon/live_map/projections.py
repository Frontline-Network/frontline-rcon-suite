"""Display-only projections, separate from independently verified calibration.

Quang Ngai and Thanh Hoa have paired stationary WorldPosition / in-game-grid
observations suggesting a -100000..100000 XY display frame. The operator has
explicitly requested this provisional display for the first six HLLV maps,
confirming alignment of the tactical images with the game maps. Applying the
same world frame to the other four maps remains an unvalidated assumption.
This is NOT decoded map metadata, a measured metre scale, or a <=10 m claim.

The operator also enabled the shipped HLL tactical images. Their display uses
the same centred XY frame as an explicit display assumption, NOT as a verified
calibration. Keep this allowlist separate from HLLV and from metric evidence;
an operator's measured per-map calibration always takes precedence.
"""
from copy import deepcopy


DISPLAY_PREVIEWS = {
    "wdev_a": "Van Tuong: operator-requested preview; image alignment confirmed, world frame unvalidated, 2026-09-05",
    "wdev_b": "Quang Ngai: stationary F4/G3 references and separate G4 peninsula check, 2026-09-05",
    "wdev_c": "Hue Outskirts: operator-requested preview; image alignment confirmed, world frame unvalidated, 2026-09-05",
    "wdev_d": "Dak To Airfield: operator-requested preview; image alignment confirmed, world frame unvalidated, 2026-09-05",
    "wdev_e": "Cam Ranh Port: operator-requested preview; image alignment confirmed, world frame unvalidated, 2026-09-05",
    "wdev_f": "Thanh Hoa: stationary C8/C7 in-game grid references, 2026-09-05",
}

# Exact IDs of the HLL images shipped in assets/images/tac-maps. Do not enable
# future/unknown maps implicitly just because the server returns coordinates.
HLL_DISPLAY_MAPS = frozenset({
    "carentan", "driel", "elalamein", "elsenbornridge", "foy", "hill400",
    "hurtgenforest", "junobeach", "kharkov", "kursk", "mortain", "omahabeach",
    "purpleheartlane", "remagen", "smolensk", "stalingrad", "stmariedumont",
    "stmereeglise", "tobruk", "utahbeach",
})


# U22 LayoutMeta, in Unreal units. Both square images are centred on (0, 0).
# The large layout includes two masked side columns outside the 3x5 sectors.
BALATON_WIDTHS = {"lakebalaton": 5 * 40000, "lakebalaton-skirmish": 5 * 27852.8}


def projection_layout(game, map_id, game_mode=None):
    """Keep operator calibrations separate when one map has two world frames."""
    map_id = str(map_id).lower()
    if game == "hll" and map_id == "lakebalaton" and game_mode == "skirmish":
        return "lakebalaton-skirmish"
    return map_id


def display_projection(game, map_id, calibrations, *, game_mode=None):
    map_id = str(map_id).lower()
    layout = projection_layout(game, map_id, game_mode)
    configured = calibrations.get(f"{game}:{layout}")
    if configured is not None:
        # Never override an operator's explicit per-map configuration.
        return deepcopy(configured)
    width = 200000
    if game == "hll" and map_id == "lakebalaton":
        width = BALATON_WIDTHS[layout]
        source = f"{layout} · HLL U22 LayoutMeta · Steam 27246443"
        revision = f"hll-{layout}-u22-v1"
    elif game == "hllv" and map_id == "wdev_g":
        # KHE_L_LayoutMeta: 5 x 2 sectors. The square tactical image includes
        # 60000 units of padding above and below, with X right and Y down.
        width = 5 * 40000
        source = "Khe Sanh · KHE_L_LayoutMeta · estimated alignment on illustrated live map with four HQs"
        revision = "hllv-khe-sanh-layout-v1"
    elif game == "hllv" and map_id in DISPLAY_PREVIEWS:
        source = DISPLAY_PREVIEWS[map_id]
        revision = "hllv-display-preview-20260905-v2"
    elif game == "hll" and map_id in HLL_DISPLAY_MAPS:
        source = (f"{map_id}: operator-enabled HLL tactical image; centred XY "
                  "display frame assumed, metric calibration not supplied, 2026-09-05")
        revision = "hll-display-20260905-v1"
    else:
        return None
    return {
        "verified": False,
        "display_ready": True,
        "quality": "estimated",
        "matrix": [1 / width, 0, .5, 0, 1 / width, .5],
        "units_per_meter": None,
        "max_error_m": None,
        "source": source,
        "map_id": map_id,
        "revision": revision,
    }


def projection_ready(calibration):
    return bool(calibration and (calibration.get("verified") is True or (
        calibration.get("display_ready") is True
        and calibration.get("quality") == "estimated"
    )))
