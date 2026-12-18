"""Team-specific information messages, independent of the warning/punishment path."""

from collections import defaultdict
from dataclasses import dataclass
import logging
from time import monotonic

from rcon.automods.geofence_messages import render
from rcon.automods.zone_geometry import PRIORITY
from rcon.user_config.geofences import CELL, WARFARE_MAPS

logger = logging.getLogger(__name__)


def sector_labels(map_id, sectors, team):
    """Use exactly the same contiguous restricted rectangle as the monitor."""
    horizontal = WARFARE_MAPS[map_id].orientation.value == "horizontal"
    labels = "ABCDEFGHIJ" if horizontal else list(range(1, 11))
    blocked = next((z for z in sectors if z.team == team), None)
    if not blocked:
        return f"{labels[0]}–{labels[-1]}", {}
    r = blocked.rectangles[0]
    start, end = (r.x1, r.x2) if horizontal else (r.y1, r.y2)
    start, end = start // CELL, end // CELL
    free = labels[:start] or labels[end:]
    closed = {
        ("sector", f"{labels[i]}–{labels[i + 1]}"): blocked
        for i in range(start, end, 2)
    }
    return f"{free[0]}–{free[-1]}", closed


def short_list(names):
    # Bound large user-defined layouts without cutting a zone name in half.
    result = []
    for name in names:
        if result and len(", ".join(result)) + len(name) > 90:
            return ", ".join(result) + f" (+{len(names) - len(result)})"
        result.append(name)
    return ", ".join(result)


@dataclass
class Access:
    score: str
    sectors: str
    blocked: dict

    def message(self, pid, previous):
        parts = []
        if self.sectors:
            parts.append(render("rule_sectors", pid, sectors=self.sectors))
        groups = defaultdict(list)
        nodes = []
        for (kind, name), z in self.blocked.items():
            label = name + (f" (+{z.buffer_m} m)" if z.buffer_m else "")
            if kind == "nodes":
                nodes.append(label)
                continue
            groups[z.action, z.grace_seconds if z.action == "punish" else 0].append(
                label
            )
        for action, seconds in sorted(groups, key=lambda a: -PRIORITY[a[0]]):
            parts.append(
                render(
                    "rule_" + action,
                    pid,
                    zones=short_list(groups[action, seconds]),
                    seconds=seconds,
                )
            )
        if nodes:
            parts.append(render("node_rules", pid, zones=short_list(nodes)))
        if not groups and not nodes:
            parts.append(render("rule_clear", pid))
        if any(
            z.punish_hq_kills and kind != "nodes"
            for (kind, _), z in self.blocked.items()
        ):
            parts.append(render("hq_protection", pid))

        kind = "join"
        changes = {}
        if previous is not None:
            opened = previous - self.blocked.keys()
            closed = self.blocked.keys() - previous
            if opened:
                changes["opened"] = short_list([name for _, name in sorted(opened)])
            if closed:
                changes["closed"] = short_list([name for _, name in sorted(closed)])
            kind = "changed" if opened and closed else "opened" if opened else "closed"

        # Compose fragments in each recipient language before the standard
        # renderer chooses the language, including the combined DE/EN mode.
        locales = {lang for part in parts for lang in getattr(part, "variants", {})}
        variants = {
            lang: {
                "rules": "\n".join(
                    getattr(part, "variants", {}).get(lang, str(part)) for part in parts
                )
            }
            for lang in locales
        }
        return render(
            kind,
            pid,
            score=self.score,
            **changes,
            rules="\n".join(getattr(part, "original", part) for part in parts),
            locale_variables=variants,
        )


def access_for(map_id, team, role, scores, zones, preset, sectors, context):
    own, other = scores if team == "allies" else scores[::-1]
    score = f"{own}:{other}"
    clock_missing = context.get("elapsed") is None
    if preset and preset.mode != "score" and clock_missing:
        return None
    free, blocked = sector_labels(map_id, sectors, team) if preset else ("", {})
    for z in zones:
        if z.team not in (team, "both") or role in z.exempt_roles:
            continue
        if (z.exempt_roles or z.node_roles) and not role:
            return None
        # A safety pause for missing data is not a confirmed opening.
        if z.open_after_minutes is not None and clock_missing:
            return None
        owner = "axis" if team == "allies" else "allies"
        if (
            z.dynamic_hq
            and score == "4:1"
            and not context.get("objectives", {}).get(owner)
        ):
            return None
        if score not in z.open_at:
            blocked["nodes" if role in z.node_roles else "zone", z.name] = z
    return Access(score, free, blocked)


class GeofenceNotices:
    """Track only confirmed team/session snapshots. Never send obsolete queued text."""

    def __init__(self):
        self.seen = {}
        self.pending = {}
        self.node_entries = {}
        self.round = None

    def update(self, roster, config, layer, scores, zones, sectors, context, preset=None):
        self.pending.clear()
        if config.dry_run or not (config.notify_on_join or config.notify_on_change):
            return
        map_id = layer[0]
        current_round = (layer, context.get("round", context.get("start")))
        if self.round != current_round:
            self.seen.clear()
            self.round = current_round
        now = monotonic()
        # A missing row or a respawn is not a new connection.
        self.seen = {p: v for p, v in self.seen.items() if now - v[0] < 120}
        by_role = {}
        for team in ("allies", "axis"):
            data = roster.get(team) or {}
            players = [
                p
                for squad in data.get("squads", {}).values()
                for p in squad.get("players", [])
            ]
            if data.get("commander"):
                players.append(data["commander"])
            for p in players:
                pid, role = p.get("player_id"), p.get("role")
                if (
                    not isinstance(pid, str)
                    or not pid.strip()
                    or p.get("team", team) != team
                ):
                    continue
                if (team, role) not in by_role:
                    by_role[team, role] = access_for(
                        map_id, team, role, scores, zones, preset, sectors, context
                    )
                access = by_role[team, role]
                if not access:
                    continue
                session = (p.get("profile") or {}).get("sessions_count")
                last = self.seen.get(pid)
                new = (
                    not last
                    or last[1] != team
                    or (
                        session is not None
                        and last[2] is not None
                        and last[2] != session
                    )
                )
                if not new and session is None:
                    session = last[2]
                blocked = frozenset(access.blocked)
                current = (now, team, session, role, blocked)
                if new and config.notify_on_join:
                    self.pending[pid] = (current, access, None)
                elif (
                    not new
                    and config.notify_on_change
                    and last[3] == role
                    and blocked != last[4]
                ):
                    self.pending[pid] = (current, access, last[4])
                else:
                    self.seen[pid] = current

    def send(self, api, busy):
        # Keep a burst of private messages from stalling gameplay checks.
        deadline = monotonic() + 0.75
        sent = 0
        # A node entry is an informational message, independent of optional
        # join/change notices. Do not send a second message on the same tick.
        for pid, name in list(self.node_entries.items()):
            if sent >= 10 or monotonic() >= deadline:
                break
            if pid in busy:
                continue
            del self.node_entries[pid]
            pending = self.pending.pop(pid, None)
            if pending:
                self.seen[pid] = pending[0]
            sent += 1
            try:
                api.message_player_info(
                    player_id=pid,
                    message=render("node_entry", pid, zone=name),
                    by="AutoMod_Geofences",
                )
            except Exception:
                logger.warning("Node access information delivery failed", exc_info=True)
        for pid, (snapshot, access, previous) in self.pending.items():
            if sent >= 10 or monotonic() >= deadline:
                break
            if pid in busy:
                continue
            self.seen[pid] = snapshot
            sent += 1
            try:
                api.message_player_info(
                    player_id=pid,
                    message=access.message(pid, previous),
                    by="AutoMod_Geofences",
                )
            except Exception:
                logger.warning("Geofence information delivery failed", exc_info=True)
        self.pending.clear()
