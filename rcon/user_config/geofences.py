"""Per-server Warfare zones. Coordinates are ten-thousandths of the map image."""

from functools import lru_cache
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from rcon.game.hllv.legacy_layers import HLLV_LEGACY_MAPS
from rcon.game.hll.roles import HLL_ROLES
from rcon.game.hllv.roles import HLLV_ROLES
from rcon.maps import MAPS
from rcon.user_config.utils import BaseUserConfig, key_check, set_user_config

SCALE = 10_000
CELL = SCALE // 10
WARFARE_MAPS = {
    m.id.lower(): m
    for m in [*MAPS.values(), *HLLV_LEGACY_MAPS.values()]
    if m.id.lower() != "unknown"
}


@lru_cache(maxsize=None)
def playable_bounds(map_id: str) -> tuple[int, int, int, int]:
    # Warfare uses five sectors along the main axis and three across.
    # KHE_L_LayoutMeta has just two across, with 600 m above and below.
    if map_id == "wdev_g":
        return (0, 3 * CELL, SCALE, 7 * CELL)
    if WARFARE_MAPS[map_id].orientation.value == "horizontal":
        return (0, 2 * CELL, SCALE, 8 * CELL)
    return (2 * CELL, 0, 8 * CELL, SCALE)


def playable_point(map_id, x, y):
    left, top, right, bottom = playable_bounds(map_id)
    return left <= x < right and top <= y < bottom


Score = Literal["1:4", "2:3", "2:2", "3:2", "4:1"]
GridCell = Annotated[str, StringConstraints(pattern=r"^[A-J](10|[1-9])$")]
Coordinate = Annotated[int, Field(ge=0, le=SCALE)]


class Rectangle(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    x1: Coordinate
    y1: Coordinate
    x2: Coordinate
    y2: Coordinate

    @model_validator(mode="after")
    def check_bounds(self):
        if self.x1 >= self.x2 or self.y1 >= self.y2:
            raise ValueError("Empty or inverted rectangle")
        return self


class Zone(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    name: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True,
            min_length=1,
            max_length=50,
            pattern=r"^[^\x00-\x1f\x7f]+$",
        ),
    ]
    team: Literal["allies", "axis", "both"]
    # HQ slots belong to the opposite of the restricted team.
    hq: int | None = Field(default=None, ge=1, le=3)
    buffer_m: int = Field(default=0, ge=0, le=100)
    punish_hq_kills: bool = False
    dynamic_hq: bool = False
    kind: Literal["area", "artillery", "exit"] = "area"
    exempt_roles: list[str] = Field(default_factory=list, max_length=32)
    open_after_minutes: int | None = Field(default=None, ge=1, le=180)
    # Score of the restricted team first. Empty means permanently restricted.
    open_at: list[Score] = Field(max_length=5)
    cells: list[GridCell] = Field(max_length=100)
    rectangles: list[Rectangle] = Field(max_length=32)
    # Hürtgen Forest moves one spawn at night. Only its first box changes.
    night_rectangle: Rectangle | None = None
    action: Literal["observe", "warn", "punish"]
    grace_seconds: int = Field(ge=10, le=300)

    @model_validator(mode="after")
    def check_selection(self):
        if self.hq is None and (
            self.buffer_m or self.punish_hq_kills or self.dynamic_hq
        ):
            raise ValueError("Buffer and kill protection require a headquarters")
        if self.hq and self.kind != "area":
            raise ValueError("Headquarters cannot also be artillery or exit zones")
        if self.dynamic_hq and (self.open_at or self.open_after_minutes is not None):
            raise ValueError("Dynamic HQ protection controls its own release")
        if not (self.cells or self.rectangles):
            raise ValueError("Select an area")
        for values in (self.cells, self.open_at, self.exempt_roles):
            if len(values) != len(set(values)):
                raise ValueError("Duplicate selections")
        return self


class GeofenceUserConfig(BaseUserConfig):
    model_config = ConfigDict(extra="forbid", strict=True)
    enabled: bool = False
    dry_run: bool = True
    maps: dict[str, Annotated[list[Zone], Field(min_length=1, max_length=32)]] = Field(
        default_factory=dict
    )

    @model_validator(mode="after")
    def check_maps(self):
        if self.maps.keys() - WARFARE_MAPS.keys():
            raise ValueError("Unknown Warfare map")
        for map_id, zones in self.maps.items():
            slots = set()
            left, top, right, bottom = playable_bounds(map_id)
            for zone in zones:
                roles = HLLV_ROLES if map_id.startswith("wdev_") else HLL_ROLES
                if set(zone.exempt_roles) - roles:
                    raise ValueError("Unknown role for the selected game")
                rectangles = zone.rectangles
                if zone.night_rectangle:
                    if not rectangles or (map_id, zone.team, zone.hq) != (
                        "hurtgenforest",
                        "axis",
                        1,
                    ):
                        raise ValueError("Invalid night HQ override")
                    rectangles = [*rectangles, zone.night_rectangle]
                if any(
                    not playable_point(
                        map_id, (ord(c[0]) - 65) * CELL, (int(c[1:]) - 1) * CELL
                    )
                    for c in zone.cells
                ) or any(
                    r.x2 <= left or r.y2 <= top or r.x1 >= right or r.y1 >= bottom
                    for r in rectangles
                ):
                    raise ValueError("Area outside the Warfare sectors")
                if zone.hq is None:
                    continue
                slot = (zone.team, zone.hq)
                if (
                    zone.team == "both"
                    or slot in slots
                    or (map_id == "wdev_g" and zone.hq > 2)
                ):
                    raise ValueError("Invalid or duplicate headquarters")
                slots.add(slot)
            if len({z.name.casefold() for z in zones}) != len(zones):
                raise ValueError("Zone names must be unique within a map")
        return self

    @classmethod
    def save_to_db(cls, values, dry_run=False):
        if isinstance(values, dict):
            key_check(frozenset(cls.model_fields), frozenset(), values.keys())
        config = cls.model_validate(values)
        if not dry_run:
            set_user_config(cls.KEY(), config)
