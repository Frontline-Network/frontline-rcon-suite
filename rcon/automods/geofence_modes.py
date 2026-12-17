"""Mode-specific rules and HLL small-map spawn locations."""

from math import floor

from rcon.automods.zone_geometry import image_width_cm
from rcon.game import get_game_profile
from rcon.maps import GameMode
from rcon.user_config.geofences import SCALE, Rectangle, playable_bounds

WARFARE_SCORES = {(1, 4), (2, 3), (2, 2), (3, 2), (4, 1)}


def round_mode(game, map_id):
    """Use the game profile and require agreement with the active layer."""
    layer = game.get("current_map") or {}
    mode = game.get("game_mode")
    if not layer.get("id") or not mode or layer.get("game_mode", mode) != mode:
        return None
    profile = get_game_profile("hllv" if map_id.startswith("wdev_") else "hll")
    if mode in profile.supported_game_modes:
        return GameMode(mode)
    return None


def round_scores(game, mode):
    remaining = game.get("time_remaining")
    if hasattr(remaining, "total_seconds"):
        remaining = remaining.total_seconds()
    if remaining is not None and remaining <= 0:
        return None
    scores = game.get("allied_score"), game.get("axis_score")
    if not all(type(v) is int and v >= 0 for v in scores):
        return None
    if mode == GameMode.WARFARE and scores not in WARFARE_SCORES:
        return None
    return scores


# HLL Steam 27246443, gameplay levels *_S_*_GP and *_GP_Skirmish.
# Owning team and DummyRoot.RelativeLocation in metres. Order along the
# short axis follows the corresponding team in the editor. Small maps
# have two slots per team. Never substitute a large-map HQ for a missing one.
_SMALL_HQS = {
    "carentan": (
        ((-574.7, -345.7), (-574.7, 460.7)),
        ((604.2, -345.7), (604.2, 460.7)),
    ),
    "driel": (
        ((-388.24, 942.64), (390.13, 935.02)),
        ((-359.03, -354.67), (363.36, -308.56)),
    ),
    "elalamein": (
        ((582.01, -318.87), (582.91, 351.52)),
        ((-703.41, -378.67), (-735.23, 372.69)),
    ),
    "elsenbornridge": (
        ((-293.9, -635.45), (308.15, -635.45)),
        ((-268.95, 647.8), (308.15, 647.8)),
    ),
    "hill400": (((-658.5, 415.3), (-658.5, -370.3)), ((640.8, -277.5), (610.4, 395.8))),
    "junobeach": (
        ((-293.9, -635.45), (308.15, -635.45)),
        ((-268.95, 647.8), (308.15, 647.8)),
    ),
    "lakebalaton": (
        ((-407.9, 600), (353.9, 600)),
        ((350.6, -657.6), (-360.25, -667.77)),
    ),
    "mortain": (
        ((-644.27, -504), (-597.95, 245.5)),
        ((658.92, -400.02), (639.19, 321.31)),
    ),
    "purpleheartlane": (
        ((485.14, -654.14), (-468.39, -654.14)),
        ((507.53, 668.06), (-489.59, 644.29)),
    ),
    "remagen": (
        ((-238.67, 645.25), (340.66, 664.34)),
        ((-451.64, -567.17), (523.54, -634.92)),
    ),
    "smolensk": (
        ((705.75, -379.65), (668.44, 374.75)),
        ((-692.75, -403.45), (-692.75, 413.35)),
    ),
    "stalingrad": (
        ((620.99, -439.73), (628.78, 431.24)),
        ((-602.75, -425.23), (-602.75, 430.08)),
    ),
    "stmariedumont": (
        ((-487.78, -937.96), (484.07, -938.02)),
        ((-487.65, 309.9), (494.6, 309.9)),
    ),
    "stmereeglise": (
        ((623.97, -497.52), (623.97, 480.36)),
        ((-628.21, -488.6), (-628.21, 483.24)),
    ),
    "tobruk": (
        ((667.93, -375.29), (657.36, 285.07)),
        ((-678.95, -233.32), (-610.94, 219.78)),
    ),
}


# Offensive variants with different roots from the shared map. Source
# HLL 27246443, map packages named after the active layer IDs below.
_LANDING = ((921.59, -446.02), (921.59, -8.75), (921.59, 357.71))
_OMAHA = (_LANDING, ((-894.39, -465.76), (-904.75, -45.33), (-929.74, 324.18)))
_HURTGEN_AXIS = ((944.74, -400), (950, 0), (931.63, 480))
_OFFENSIVE_HQS = {
    "omahabeach_offensive_ger": _OMAHA,
    "omahabeach_offensive_us": _OMAHA,
    "utahbeach_offensive_us": (
        _LANDING,
        ((-815.66, -460.71), (-874.82, -19.72), (-894.47, 324.18)),
    ),
    "hurtgenforest_offensive_ger": (
        ((-950, -400), (-950, 0), (-950, 242.61)),
        _HURTGEN_AXIS,
    ),
    "hurtgenforest_offensive_us": (
        ((-950, -400), (-950, 0), (-950, 264.39)),
        _HURTGEN_AXIS,
    ),
    "kursk_offensive_ger": (
        ((-269.34, -853.72), (87.84, -853.72), (494.57, -853.72)),
        ((-305.65, 839.91), (51.53, 839.91), (458.26, 839.91)),
    ),
    "kursk_offensive_rus": (
        ((-416.56, -809.5), (20.71, -809.5), (387.17, -809.5)),
        ((-415.84, 870.4), (-8.92, 802.36), (396.59, 800.74)),
    ),
}


def mode_hqs(map_id, mode, layer_id):
    """None keeps map geometry. Empty slots suppress unverified HQs."""
    if mode in GameMode.small():
        allies, axis = _SMALL_HQS.get(map_id, ((), ()))
    elif mode == GameMode.OFFENSIVE and layer_id.lower() in _OFFENSIVE_HQS:
        if not layer_id.lower().startswith(map_id + "_"):
            return {"allies": (), "axis": ()}
        allies, axis = _OFFENSIVE_HQS[layer_id.lower()]
    else:
        return None
    return {"allies": allies, "axis": axis}


def mode_zones(map_id, zones, slots):
    """Keep drawn areas in world space. Apply HQ policies to this layout only."""
    if slots is None:
        return zones
    left, top, right, bottom = playable_bounds(map_id)
    width = image_width_cm(map_id) / 100

    def project(value):
        return floor((value / width + 0.5) * SCALE + 0.5)

    result = []
    for z in zones:
        if not z.hq:
            result.append(z)
            continue
        points = slots["axis" if z.team == "allies" else "allies"]
        if z.hq > len(points):
            continue
        x, y = points[z.hq - 1]
        rect = Rectangle(
            x1=max(left, project(x - 50)),
            y1=max(top, project(y - 50)),
            x2=min(right, project(x + 50)),
            y2=min(bottom, project(y + 50)),
        )
        result.append(
            z.model_copy(
                update={"cells": [], "rectangles": [rect], "night_rectangle": None}
            )
        )
    return result
