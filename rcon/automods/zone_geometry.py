"""Shared projection and score checks for entry restrictions and HQ kills."""

from rcon.automods.geofence import (
    DEFAULT_WARFARE_GRID_SIZE_CM,
    WARFARE_GRID_SIZE_CM_BY_MAP,
)
from rcon.user_config.geofences import CELL, SCALE, playable_point

PRIORITY = {"observe": 0, "warn": 1, "punish": 2, "immediate": 3}


def image_width_cm(map_id):
    # This is the full grid. The editor fits the slightly narrower A–F
    # tactical raster to this frame, just like the live map.
    if map_id.startswith("wdev_") or map_id == "lakebalaton":
        return 200_000
    return 10 * WARFARE_GRID_SIZE_CM_BY_MAP.get(map_id, DEFAULT_WARFARE_GRID_SIZE_CM)


def grid_cell(x, y):
    return f"{chr(65 + int(x // CELL))}{int(y // CELL) + 1}"


def contains(zone, x, y, padding=0):
    # Grid cells are always exact, including cells attached to an HQ.
    if not zone.hq:
        padding = 0
    return (
        0 <= x < SCALE
        and 0 <= y < SCALE
        and (
            grid_cell(x, y) in zone.cells
            or any(
                r.x1 - padding <= x < r.x2 + padding
                and r.y1 - padding <= y < r.y2 + padding
                for r in zone.rectangles
            )
        )
    )


def restricted_zone(
    zones, team, scores, point, map_id, *, hq_kill=False, node_access=False, role=None
):
    """HQ victims use the core. Node visitors use the entry area including the buffer."""
    own, other = scores if team == "allies" else scores[::-1]
    score = f"{own}:{other}"
    scale = SCALE / image_width_cm(map_id)
    x, y = (SCALE / 2 + coordinate * scale for coordinate in point[:2])
    if not playable_point(map_id, x, y):
        return None, None
    # A configured home spawn remains accessible even if a generic zone
    # overlaps it. Enemy HQs keep their own restrictions inside open sectors.
    if not hq_kill and any(
        z.hq and z.team != team and contains(z, x, y, z.buffer_m * 100 * scale)
        for z in zones
    ):
        return None, None
    # Requiring a margin inside the union preserves shared cell edges.
    # A kill needs a 5 m margin inside the core. Entry allows 2 m leeway.
    margin = (500 if hq_kill else 200) * scale
    checks = [
        (x, y),
        (x - margin, y),
        (x + margin, y),
        (x, y - margin),
        (x, y + margin),
    ]

    def applies(z):
        if z.exempt_roles and (not role or role in z.exempt_roles):
            return False
        if hq_kill:
            return z.hq and (z.punish_hq_kills or role in z.node_roles)
        if not role and z.node_roles:
            return False
        return (role in z.node_roles) == node_access

    hits = (
        z
        for z in zones
        if z.team in ("both", team)
        and applies(z)
        and score not in z.open_at
        and all(
            contains(z, *sample, 0 if hq_kill else z.buffer_m * 100 * scale)
            for sample in checks
        )
    )
    zone = max(hits, key=lambda z: PRIORITY[z.action], default=None)
    return (zone, grid_cell(x, y)) if zone else (None, None)
