"""Correlate recent enemy kills with pre-death HQ observations.

The event log itself has no coordinates. Keep a short in-process history only
while an HQ has explicitly opted in. Never use a later respawn as evidence.
"""

from collections import deque
from dataclasses import dataclass
import logging
from time import time

from rcon.automods import event_guard
from rcon.automods.geofence import normalize_world_position
from rcon.automods.geofence_messages import render
from rcon.automods.models import PunishDetails, PunishPlayer, PunitionsToApply
from rcon.automods.zone_geometry import restricted_zone
from rcon.live_map.domain import list_only_position, position
from rcon.utils import LogsHistory, parse_raw_player_info

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class Sample:
    name: str
    team: str
    deaths: int
    position: tuple | None
    session: int | None
    role: str | None = None


def sample_players(api, snapshot, sessions, map_id=None):
    """Keep the original sample time, even if the roster is cached separately."""
    players = {}
    seen = set()
    for raw in snapshot["players"]:
        try:
            info = parse_raw_player_info(
                api.game_profile.player_adapter.adapt_for_squad_check(raw),
                api.config.game,
            )
        except (ValueError, TypeError, KeyError):
            continue
        pid = info["player_id"]
        if pid in seen:
            players.pop(pid, None)
            continue
        seen.add(pid)
        if (pid, info["team"]) not in sessions:
            continue
        stats = raw.get("stats") or raw.get("Stats") or {}
        deaths = stats.get("deaths", stats.get("Deaths"))
        if type(deaths) is not int or deaths < 0:
            continue
        # A victim can die without moving after spawning. The KILL and the
        # death increment establish the death, independently of the entry watch.
        point = position(raw.get("worldPosition", raw.get("WorldPosition")))
        pos = (
            None
            if list_only_position(info, point, map_id)
            else normalize_world_position(point)
        )
        players[pid] = Sample(
            info["name"],
            info["team"],
            deaths,
            pos,
            sessions[pid, info["team"]],
            info.get("role"),
        )
    return players


class HQKills:
    def __init__(self):
        # Allow delayed log delivery plus a pre-event sample at 2.5 s cadence.
        self.frames = deque(maxlen=9)
        self.seen = {}

    def capture(self, api, sessions, scores, map_id=None):
        raw = api.get_raw_player_snapshot()
        stamp = raw["captured_at"]
        if not 0 <= time() - stamp <= 3:
            return False
        if self.frames and (stamp < self.frames[-1][0] or scores != self.frames[-1][1]):
            self.frames.clear()
        if not self.frames or stamp > self.frames[-1][0]:
            self.frames.append(
                (stamp, scores, sample_players(api, raw, sessions, map_id))
            )
        return True

    def review(self, map_id, zones, dry_run, counts=None):
        stamp, scores, players = self.frames[-1]
        logs = LogsHistory().iter_range(stop=150, page_size=150)
        self.seen = {key: t for key, t in self.seen.items() if stamp - t < 30}
        planned = []
        for line in logs:
            if line.get("action") != "KILL":
                continue
            try:
                event = event_guard.identity(line)
            except ValueError:
                continue
            when = event[0] / 1000
            if event in self.seen or not 0 <= stamp - when <= 15:
                continue
            attacker, victim = line.get("player_id_1"), line.get("player_id_2")
            if not attacker or not victim or attacker == victim:
                continue
            prior = next(
                ((t, p) for t, _, p in reversed(self.frames) if 0 < when - t <= 3), None
            )
            if not prior:
                continue
            start, before = prior
            if any(
                pid not in before or pid not in players for pid in (attacker, victim)
            ):
                continue
            a, v = before[attacker], before[victim]
            if (
                a.team == v.team
                or players[victim].deaths != v.deaths + 1
                or any(
                    p not in frame
                    or (before[p].team, before[p].session, before[p].name)
                    != (frame[p].team, frame[p].session, frame[p].name)
                    for t, _, frame in self.frames
                    if t > start
                    for p in (attacker, victim)
                )
            ):
                continue
            # The visitor may be shooting OUT of the HQ or its buffer. Only
            # use the pre-kill position, never a later spawn or a new role.
            zone, cell = None, None
            if a.position and any(a.role in z.node_roles for z in zones):
                zone, cell = restricted_zone(
                    zones,
                    a.team,
                    scores,
                    a.position,
                    map_id,
                    node_access=True,
                    role=a.role,
                )
            if not zone and v.position:
                zone, cell = restricted_zone(
                    zones, a.team, scores, v.position, map_id, hq_kill=True, role=a.role
                )
            if not zone or (
                (zone.exempt_roles or zone.node_roles)
                and any(
                    frame[attacker].role != a.role
                    for t, _, frame in self.frames
                    if t > start
                )
            ):
                continue
            self.seen[event] = stamp
            if counts is not None:
                counts["kill:" + cell] += 1
            logger.info(
                "Geofence HQ kill %s: %s %s attacker=%s event=%s",
                "test" if dry_run else "live",
                map_id,
                zone.name,
                attacker,
                event[1],
            )
            if not dry_run:
                player = PunishPlayer(
                    player_id=attacker,
                    name=a.name,
                    team="",
                    squad="",
                    details=PunishDetails(
                        author="AutoMod_HQKill",
                        message=render(
                            "node_kill" if a.role in zone.node_roles else "hq_kill",
                            attacker,
                            zone=zone.name,
                        ),
                    ),
                )
                planned.append((event, PunitionsToApply(punish=[player])))
        return planned
