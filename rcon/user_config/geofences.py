"""Per-server map zones. Coordinates are ten-thousandths of the map image."""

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
EntryAction = Literal["observe", "warn", "punish", "immediate"]
GridCell = Annotated[str, StringConstraints(pattern=r"^[A-J](10|[1-9])$")]
LayoutName = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=1,
        max_length=50,
        pattern=r"^[^\x00-\x1f\x7f]+$",
    ),
]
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
    name: LayoutName
    team: Literal["allies", "axis", "both"]
    # HQ slots belong to the opposite of the restricted team.
    hq: int | None = Field(default=None, ge=1, le=3)
    buffer_m: int = Field(default=0, ge=0, le=100)
    punish_hq_kills: bool = False
    # Entry only. These visitors may never kill in or from the protected HQ.
    node_roles: list[Literal["sniper", "spotter"]] = Field(
        default_factory=list, max_length=2
    )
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
    action: EntryAction
    grace_seconds: int = Field(ge=10, le=300)

    @model_validator(mode="after")
    def check_selection(self):
        if self.hq is None and (
            self.buffer_m or self.punish_hq_kills or self.dynamic_hq or self.node_roles
        ):
            raise ValueError("Buffer and kill protection require a headquarters")
        if self.hq and self.kind != "area":
            raise ValueError("Headquarters cannot also be artillery or exit zones")
        if self.dynamic_hq and (self.open_at or self.open_after_minutes is not None):
            raise ValueError("Dynamic HQ protection controls its own release")
        if not (self.cells or self.rectangles):
            raise ValueError("Select an area")
        if set(self.node_roles).intersection(self.exempt_roles):
            raise ValueError("Node access conflicts with a full role exemption")
        for values in (self.cells, self.open_at, self.exempt_roles, self.node_roles):
            if len(values) != len(set(values)):
                raise ValueError("Duplicate selections")
        return self


class SectorStage(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    minute: int = Field(ge=1, le=180)
    scores: list[Score] = Field(max_length=5)

    def is_open(self, mode, score, elapsed):
        matched = score in self.scores
        if mode == "score":
            return matched
        # A missing round clock cannot justify a time-dependent penalty.
        if elapsed is None:
            return True
        reached = elapsed >= self.minute
        if mode == "time":
            return reached
        return (matched and reached) if mode == "and" else (matched or reached)


class SectorPreset(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    mode: Literal["score", "time", "and", "or"]
    near: SectorStage
    far: SectorStage
    action: EntryAction
    grace_seconds: int = Field(ge=10, le=300)

    @model_validator(mode="after")
    def check_stages(self):
        for stage in (self.near, self.far):
            if len(set(stage.scores)) != len(stage.scores):
                raise ValueError("Duplicate sector scores")
            if self.mode != "time" and not stage.scores:
                raise ValueError("Choose at least one score per stage")
        if self.mode != "score" and self.far.minute < self.near.minute:
            raise ValueError("The HQ sector cannot open before the preceding sector")
        if self.mode != "time" and set(self.far.scores) - set(self.near.scores):
            raise ValueError("HQ sector scores must also open the preceding sector")
        return self


class ZoneTemplate(BaseModel):
    """A saved map layout. Only applied copies participate in enforcement."""

    model_config = ConfigDict(extra="forbid", strict=True)
    name: LayoutName
    map_id: str
    zones: list[Zone] = Field(default_factory=list, max_length=32)
    sectors: SectorPreset | None = None


class GeofenceUserConfig(BaseUserConfig):
    model_config = ConfigDict(extra="forbid", strict=True)
    enabled: bool = False
    dry_run: bool = True
    notify_on_join: bool = False
    notify_on_change: bool = False
    sector_presets: dict[str, SectorPreset] = Field(default_factory=dict)
    templates: list[ZoneTemplate] = Field(default_factory=list, max_length=32)
    maps: dict[str, Annotated[list[Zone], Field(min_length=1, max_length=32)]] = Field(
        default_factory=dict
    )

    @model_validator(mode="after")
    def check_maps(self):
        if (self.maps.keys() | self.sector_presets.keys()) - WARFARE_MAPS.keys():
            raise ValueError("Unknown Warfare map")
        names = set()
        layouts = list(self.maps.items())
        for item in self.templates:
            if item.map_id not in WARFARE_MAPS or not (item.zones or item.sectors):
                raise ValueError("A template needs a known map and rules")
            key = (item.map_id.startswith("wdev_"), item.name.casefold())
            if key in names:
                raise ValueError("Template names must be unique within a game")
            names.add(key)
            layouts.append((item.map_id, item.zones))
        for map_id, zones in layouts:
            slots = set()
            left, top, right, bottom = playable_bounds(map_id)
            roles = HLLV_ROLES if map_id.startswith("wdev_") else HLL_ROLES
            for zone in zones:
                if zone.node_roles and not map_id.startswith("wdev_"):
                    raise ValueError("Node access is only available in HLL Vietnam")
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
            key_check(
                frozenset({"enabled", "dry_run", "maps"}),
                frozenset(
                    {
                        "sector_presets",
                        "templates",
                        "notify_on_join",
                        "notify_on_change",
                    }
                ),
                values.keys(),
            )
        config = cls.model_validate(values)
        if not dry_run:
            set_user_config(cls.KEY(), config)
