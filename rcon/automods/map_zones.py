"""Map zones across game modes, independent of the seeding watch."""

from __future__ import annotations

import logging
from collections import Counter
from dataclasses import dataclass
from math import dist
from time import monotonic

from rcon.autobalancer.seeding import seeding_active
from rcon.automods.geofence import (
    _map_direction,
    is_spawned,
    normalize_world_position,
)
from rcon.automods.get_team_count import get_team_count
from rcon.automods.geofence_modes import mode_hqs, mode_zones, round_mode, round_scores
from rcon.automods.geofence_round import effective_zones, round_context, log_entries
from rcon.automods.hq_kills import HQKills, sample_players
from rcon.automods.geofence_messages import render
from rcon.automods.geofence_notices import GeofenceNotices, sector_labels
from rcon.automods.models import PunishDetails, PunishPlayer, PunitionsToApply
from rcon.automods.zone_geometry import image_width_cm, restricted_zone
from rcon.game.hllv.legacy_layers import HLLV_LEGACY_MAPS
from rcon.maps import MAPS, Environment, GameMode
from rcon.user_config.auto_mod_seeding import AutoModSeedingUserConfig
from rcon.user_config.geofences import (
    CELL,
    GeofenceUserConfig,
    Rectangle,
    SectorPreset,
    Zone,
    playable_bounds,
)

logger = logging.getLogger(__name__)
TEAMS = ("allies", "axis")


def allied_direction(map_id):
    direction = _map_direction(map_id, "allies")
    return (
        direction.name
        if direction
        else {
            "wdev_g": "LEFT_TO_RIGHT",
            "lakebalaton": "BOTTOM_TO_TOP",
        }.get(map_id.lower())
    )


def sector_restrictions(map_id, preset: SectorPreset, scores, elapsed):
    """Merge contiguous closed sectors so the edge tolerance leaves no internal gap."""
    direction = allied_direction(map_id)
    if not direction:
        return []
    horizontal = direction in ("LEFT_TO_RIGHT", "RIGHT_TO_LEFT")
    allies_first = direction in ("LEFT_TO_RIGHT", "TOP_TO_BOTTOM")
    zones = []
    for team in TEAMS:
        own, other = scores if team == "allies" else scores[::-1]
        score = f"{own}:{other}"
        if preset.far.is_open(preset.mode, score, elapsed):
            continue
        closed = 1 if preset.near.is_open(preset.mode, score, elapsed) else 2
        size = closed * 2 * CELL
        x1, y1, x2, y2 = playable_bounds(map_id)
        if (team == "allies") == allies_first:
            if horizontal:
                x1 = x2 - size
            else:
                y1 = y2 - size
        elif horizontal:
            x2 = x1 + size
        else:
            y2 = y1 + size
        zones.append(
            Zone(
                name="Sektorsperre",
                team=team,
                cells=[],
                rectangles=[Rectangle(x1=x1, y1=y1, x2=x2, y2=y2)],
                open_at=[],
                action=preset.action,
                grace_seconds=preset.grace_seconds,
            )
        )
    return zones


def map_catalog(game):
    """Keep drawn areas in a common world frame for every map variant."""
    maps = HLLV_LEGACY_MAPS if game == "hllv" else MAPS
    result = {}
    for m in maps.values():
        key = m.id.lower()
        if key == "unknown" or key in result:
            continue
        result[key] = {
            "id": key,
            "name": m.pretty_name,
            "orientation": m.orientation.value,
            "width_m": image_width_cm(key) / 100,
            "playable": dict(zip(("x1", "y1", "x2", "y2"), playable_bounds(key))),
            "allies": m.allies.name,
            "axis": m.axis.name,
            "direction": allied_direction(m.id),
        }
    return sorted(result.values(), key=lambda m: m["name"])


@dataclass
class Observation:
    point: tuple
    seen: float
    identity: tuple
    moving: bool = False
    zone: Zone | None = None
    node_zone: Zone | None = None
    warned: float | None = None
    attempted: bool = False


class GeofenceMonitor:
    """One watch per periodic worker. A restart discards observations and timers."""

    action_author = "AutoMod_Geofences"

    def __init__(self):
        self.config = None
        self.notices = GeofenceNotices()
        self.reset()

    def reset(self):
        self.notices.pending.clear()
        self.notices.node_entries.clear()
        self.entries = Counter()
        self.round_id = None
        self.players = {}
        self.layer = None
        self.remaining = None
        self.kills = HQKills()
        self.kill_zones = []
        self.active_zones = []
        self.sessions = {}
        self.events = []

    def check_kills(self, api, *, sample_only=False):
        self.events = []
        if self.kill_zones:
            try:
                if (
                    self.kills.capture(api, self.sessions, self.scores, self.layer[0])
                    and not sample_only
                ):
                    self.events = self.kills.review(
                        self.layer[0],
                        self.kill_zones,
                        self.config.dry_run,
                        self.entries,
                    )
            except Exception:
                self.kills = HQKills()
                logger.exception("HQ kill check paused: missing reliable observations")
        if self.entries and self.layer:
            log_entries(self.layer[0], self.entries)
            self.entries = Counter()

    def enabled(self):
        try:
            config = GeofenceUserConfig.load_from_db(default_on_validation_error=False)
            if config != self.config:
                self.reset()
                self.config = config
            return config.enabled and bool(config.maps or config.sector_presets)
        except Exception:
            self.reset()
            logger.exception("Geofences paused: configuration unavailable")
            return False

    def evaluate(self, roster, game):
        try:
            return self._evaluate(roster, game)
        except Exception:
            self.reset()
            logger.exception(
                "Geofences paused: unreliable roster, game or seeding state"
            )
            return PunitionsToApply()

    def _evaluate(self, roster, game):
        actions = PunitionsToApply()
        layer = game.get("current_map") or {}
        map_id = str((layer.get("map") or {}).get("id") or "").lower()
        zones = self.config.maps.get(map_id, [])
        preset = self.config.sector_presets.get(map_id)
        mode = round_mode(game, map_id)
        scores = round_scores(game, mode)
        zones = mode_zones(map_id, zones, mode_hqs(map_id, mode, layer.get("id")))
        if mode in GameMode.small():
            preset = None
        if (
            not self.config.enabled
            or not (zones or preset)
            or not mode
            or scores is None
        ):
            self.reset()
            return actions

        count = sum(get_team_count(roster, t) for t in TEAMS)
        reported = game.get("num_allied_players"), game.get("num_axis_players")
        if all(type(n) is int and n >= 0 for n in reported):
            count = min(count, sum(reported))
        seeding = AutoModSeedingUserConfig.load_from_db(
            default_on_validation_error=False
        )
        if seeding_active(seeding, count):
            self.reset()
            return actions

        night = layer.get("environment") == Environment.NIGHT or str(
            layer.get("id")
        ).lower().endswith("_night")
        if night:
            zones = [
                (
                    z.model_copy(
                        update={"rectangles": [z.night_rectangle, *z.rectangles[1:]]}
                    )
                    if z.night_rectangle
                    else z
                )
                for z in zones
            ]
        if mode != GameMode.WARFARE:
            # Keep configured HQ protection without guessing a Warfare lane.
            zones = [
                z.model_copy(update={"dynamic_hq": False}) if z.dynamic_hq else z
                for z in zones
            ]
        key = (map_id, layer.get("id"), night, mode)
        remaining = game.get("time_remaining")
        if hasattr(remaining, "total_seconds"):
            remaining = remaining.total_seconds()
        if self.layer != key or (
            remaining is not None
            and self.remaining is not None
            and remaining > self.remaining + 5
        ):
            if self.layer == key:
                self.notices = GeofenceNotices()
            self.reset()
        self.layer, self.remaining = key, remaining
        context = {}
        if (preset and preset.mode != "score") or any(
            z.dynamic_hq or z.open_after_minutes is not None for z in zones
        ):
            context = round_context(map_id, layer.get("id"), mode)
            round_id = context.get("round", context.get("start"))
            if self.round_id != round_id:
                self.players.clear()
                self.kills = HQKills()
                self.round_id = round_id
            zones = effective_zones(zones, map_id, scores, context)
        custom_zones = zones
        sectors = []
        if preset:
            sectors = sector_restrictions(
                map_id, preset, scores, context.get("elapsed")
            )
            zones = zones + sectors
        kill_zones = [z for z in zones if z.hq and (z.punish_hq_kills or z.node_roles)]
        if kill_zones != self.kill_zones:
            self.kills = HQKills()
        self.kill_zones = kill_zones
        self.active_zones = zones
        self.sessions, self.scores = {}, scores
        now = monotonic()
        previous, self.players = self.players, {}
        # Recheck deferred messages against this snapshot before sending.
        deferred, self.notices.node_entries = self.notices.node_entries, {}
        has_node_access = any(z.node_roles for z in kill_zones)
        for team in TEAMS:
            data = roster.get(team) or {}
            squads = [
                (k, v.get("players", []))
                for k, v in data.get("squads", {}).items()
                if k and k.strip().lower() not in ("", "unassigned")
            ]
            if data.get("commander"):
                squads.append(("Commander", [data["commander"]]))
            for squad, players in squads:
                for player in players:
                    pid = player.get("player_id")
                    point = normalize_world_position(player.get("world_position"))
                    if (
                        not isinstance(pid, str)
                        or not pid.strip()
                        or not player.get("name")
                        or player.get("team", team) != team
                    ):
                        continue
                    session = (player.get("profile") or {}).get("sessions_count")
                    self.sessions[pid, team] = session
                    if point is None or not is_spawned(point):
                        continue
                    identity = (
                        team,
                        squad,
                        player.get("deaths"),
                        session,
                        player.get("role"),
                    )
                    last = previous.get(pid)
                    watch = self.players[pid] = Observation(point, now, identity)
                    if (
                        not last
                        or last.identity != identity
                        or not 0 <= now - last.seen <= 15
                    ):
                        continue
                    movement = dist(point, last.point)
                    if movement > 50_000 or (not last.moving and movement < 100):
                        continue
                    watch.moving = True
                    zone, cell = restricted_zone(
                        zones, team, scores, point, map_id, role=player.get("role")
                    )
                    if zone is None:
                        if has_node_access and not self.config.dry_run:
                            watch.node_zone, _ = restricted_zone(
                                zones,
                                team,
                                scores,
                                point,
                                map_id,
                                role=player.get("role"),
                                node_access=True,
                            )
                            if watch.node_zone and (
                                watch.node_zone != last.node_zone or pid in deferred
                            ):
                                self.notices.node_entries[pid] = watch.node_zone.name
                        continue
                    watch.zone = zone
                    entered = zone != last.zone
                    if entered:
                        self.entries[cell] += 1
                        logger.info(
                            "Geofence %s: %s %s %s in %s (%s), score %s, action %s",
                            "test" if self.config.dry_run else "live",
                            map_id,
                            team,
                            pid,
                            zone.name,
                            cell,
                            scores,
                            zone.action,
                        )
                    else:
                        watch.warned, watch.attempted = last.warned, last.attempted
                    if (
                        self.config.dry_run
                        or zone.action == "observe"
                        or watch.attempted
                    ):
                        continue

                    if zone.action == "immediate":
                        # The winning zone can change while a player remains
                        # inside overlapping or resized immediate restrictions.
                        if last.zone and last.zone.action == "immediate":
                            continue
                        template = "immediate"
                        target = actions.punish
                    elif entered:
                        template = (
                            "warning_timed" if zone.action == "punish" else "warning"
                        )
                        target = actions.warning
                    elif (
                        zone.action == "punish"
                        and watch.warned is not None
                        and now - watch.warned >= zone.grace_seconds
                    ):
                        template = "punish"
                        target = actions.punish
                    else:
                        continue
                    if zone.hq:
                        template = "hq_" + template
                    label = zone.name
                    if zone in sectors:
                        _, closed = sector_labels(map_id, sectors, team)
                        label = ", ".join(name for _, name in closed)
                    message = render(
                        template, pid, zone=label, cell=cell, seconds=zone.grace_seconds
                    )
                    target.append(
                        PunishPlayer(
                            player_id=pid,
                            name=player["name"],
                            squad=squad,
                            team=team,
                            details=PunishDetails(
                                author=self.action_author, message=message
                            ),
                        )
                    )
        try:
            self.notices.update(
                roster, self.config, key, scores, custom_zones, sectors, context, preset
            )
        except Exception:
            self.notices.pending.clear()
            logger.exception("Geofence notices paused for this sample")
        return actions

    def entry_still_valid(self, api, player):
        """Check the target again at dispatch, independently of HQ kill evidence."""
        watch = self.players.get(player.player_id)
        if not self.layer or not watch or not watch.zone or watch.attempted:
            return False
        map_id, layer_id, _, mode = self.layer
        game = api.get_gamestate()
        layer = game.get("current_map") or {}
        remaining = game.get("time_remaining")
        if hasattr(remaining, "total_seconds"):
            remaining = remaining.total_seconds()
        if (
            layer.get("id") != layer_id
            or str((layer.get("map") or {}).get("id")).lower() != map_id
            or round_mode(game, map_id) != mode
            or round_scores(game, mode) != self.scores
            or (self.remaining is not None and
                (remaining is None or remaining > self.remaining + 5))
        ):
            return False
        sample = sample_players(
            api, api.get_uncached_player_snapshot(), self.sessions
        ).get(player.player_id)
        if (
            not sample
            or not sample.position
            or not is_spawned(sample.position)
            or (sample.team, sample.deaths, sample.role)
            != (watch.identity[0], watch.identity[2], watch.identity[4])
            or dist(sample.position, watch.point) > 50_000
            or not 0 <= monotonic() - watch.seen <= 15
        ):
            return False
        zone, _ = restricted_zone(
            self.active_zones, sample.team, self.scores, sample.position, map_id,
            role=sample.role,
        )
        return zone == watch.zone

    def player_warning_succeeded(self, player):
        self.players[player.player_id].warned = monotonic()

    def player_punish_started(self, player):
        self.players[player.player_id].attempted = True

    def player_punish_succeeded(self, player):
        logger.info("Geofence punishment confirmed for %s", player.player_id)
