"""Single collector per server; HTTP readers only consume its cached output."""
import json
import logging
import threading
import time

from rcon.live_map import storage
from rcon.live_map.domain import (
    WINDOW_SECONDS,
    SelectionPositions,
    unassigned,
    evaluate_encounters,
    evaluate_gameplay_patterns,
    list_only_position,
    normalize_event,
    normalize_stored_frame,
    observed_death_totals,
    position,
    project,
    segment_break,
)
from rcon.live_map.projections import display_projection, projection_ready
from rcon.live_map.window import PlayerWindow

logger = logging.getLogger(__name__)


def key(server, suffix):
    return f"frontline:live-map:{server}:{suffix}"


def read_snapshot(red, server):
    raw = red.get(key(server, "snapshot"))
    return normalize_stored_frame(json.loads(raw)) if raw else None


def read_pending(red, server):
    raw = red.get(key(server, "pending"))
    return [normalize_stored_frame(frame) for frame in json.loads(raw)] if raw else []


def session_ids(server, player_ids):
    from sqlalchemy import func, select

    from rcon.models import PlayerID, PlayerSession, enter_session
    if not player_ids:
        return {}
    with enter_session() as session:
        rows = session.execute(select(PlayerID.player_id, func.max(PlayerSession.id))
                               .join(PlayerSession, PlayerSession.player_id_id == PlayerID.id)
                               .where(PlayerID.player_id.in_(player_ids), PlayerSession.server_number == server)
                               .group_by(PlayerID.player_id)).all()
        return {p: str(s) for p, s in rows}


def round_summary(state, history, round_start, game):
    """Reuse the collector sample. A configured layout is not a capture event."""
    from rcon.automods.map_zones import map_catalog
    from rcon.automods.geofence_modes import mode_hqs, round_mode, round_scores

    layer = state.get("current_map") or {}
    map_id = str((layer.get("map") or {}).get("id", "")).lower()
    if not map_id:
        return None
    mode = round_mode(state, map_id)
    if not mode:
        return None
    area = next((item for item in map_catalog(game) if item["id"] == map_id), None)
    if not area:
        return None
    # The Skirmish artwork has a different extent from the full-size map.
    if map_id == "lakebalaton" and mode.value == "skirmish":
        from rcon.live_map.projections import BALATON_WIDTHS
        area = {**area, "width_m": BALATON_WIDTHS["lakebalaton-skirmish"] / 100}
    # Layer geometry is independent of the recorder's round confirmation.
    # Never carry a previous round's score, timer or layout into the new one.
    geometry = {
        "area": area, "mode": mode.value,
        "mode_hqs": mode_hqs(map_id, mode, layer["id"]),
    }
    if round_start is None:
        return {**geometry, "scores": None, "remaining": None, "configured": []}
    remaining = state.get("time_remaining")
    if hasattr(remaining, "total_seconds"):
        remaining = int(remaining.total_seconds())
    layout = history.get("game_layout")
    names = layout.get("set") if isinstance(layout, dict) else None
    if (mode.value != "warfare" or not isinstance(names, list) or len(names) != 5
            or not all(isinstance(n, str) and n.strip() and len(n) <= 120
                       and not n.strip().isdigit() for n in names)):
        names = []
    return {
        **geometry, "scores": round_scores(state, mode),
        "remaining": remaining if type(remaining) is int and remaining >= 0 else None,
        "configured": names,
    }


def capture(api, server, previous, settings, selection=None):
    from rcon.utils import MapsHistory, parse_raw_player_info
    state = api.get_gamestate()
    map_data = state["current_map"]
    layer_id = map_data["id"]
    game = api.config.game.value
    raw_sample = api.get_raw_player_snapshot()
    now = raw_sample["captured_at"]
    map_history = MapsHistory().get_current_map() or {}
    # Without a recorder-confirmed round identity, a reconnect cannot safely
    # establish continuity. Expose the map/roster, but don't accumulate evidence.
    round_start = map_history.get("start")
    if (not isinstance(round_start, (int, float)) or round_start > now
            or map_history.get("name") != layer_id or map_history.get("end") is not None):
        round_start = None
    round_id = f"{server}:{game}:{layer_id}:{round_start or 'unknown'}"
    calibration = display_projection(
        game, map_data["map"]["id"], settings["calibrations"], game_mode=map_data.get("game_mode")
    )
    scale = calibration["units_per_meter"] if calibration and calibration.get("verified") else None
    selection = selection if selection is not None else SelectionPositions()
    selection.begin(round_id)
    adapted = []
    for raw in raw_sample["players"][:200]:
        try:
            p = api.game_profile.player_adapter.adapt(raw)
            detailed = parse_raw_player_info(p, api.config.game)
            lowered = {k.lower(): v for k, v in raw.items()}
            vector = position(lowered.get("worldposition"))
            # A stale squad label may outlive membership in the spawn menu.
            # Commanders legitimately have no platoon index.
            if (unassigned(detailed) or lowered.get("team") is None
                    or (p["platoonIndex"] < 0 and detailed["unit_name"] != "command")):
                selection.observe(vector)
                vector = None
            elif list_only_position(detailed, vector, map_data["map"]["id"]):
                vector = None
            raw_stats = lowered.get("stats") or {}
            raw_deaths = {k.lower(): v for k, v in raw_stats.items()}.get("deaths")
            deaths_valid = isinstance(raw_deaths, (int, float)) and not isinstance(raw_deaths, bool) and raw_deaths >= 0
            adapted.append({"player_id": detailed["player_id"], "name": detailed["name"],
                            "team": detailed["team"], "unit_name": detailed["unit_name"],
                            "role": detailed["role"], "deaths": detailed["deaths"], "deaths_valid": deaths_valid,
                            "position": vector})
        except (ValueError, KeyError, TypeError):
            logger.warning("Invalid player payload in tactical sample")
    sessions = session_ids(server, [p["player_id"] for p in adapted])
    old = {p["player_id"]: p for p in (previous or {}).get("players", [])}
    # Process the whole sample before projecting. A player already assigned
    # to a squad may still report the same menu transform as a later row.
    for p in adapted:
        vector = p["position"]
        if selection.contains(vector):
            vector = p["position"] = None
        p["position_valid"] = vector is not None
        p["map_position"] = project(vector, calibration)
        p["position_m"] = {k: v / scale for k, v in vector.items()} if vector and scale else None
        p["session_id"] = sessions.get(p["player_id"])
        prior = old.get(p["player_id"])
        broken = (not previous or previous["round_id"] != round_id
                  or previous.get("calibration") != calibration
                  or segment_break(prior, p, previous["captured_at"], now, scale,
                                   display_only=projection_ready(calibration) and scale is None))
        p["segment_id"] = f"{round_id}:{p['player_id']}:{now}" if broken else prior["segment_id"]
    return {"schema_version": 1, "server_number": server, "game": game, "round_id": round_id,
            "battlefield": round_summary(state, map_history, round_start, game),
            "round_start": round_start, "captured_at": now, "map": map_data, "players": adapted,
            "calibration": calibration, "objects": [], "events": [], "signals": [], "detections": [],
            "collector_interval": 2, "collection_seconds": 0,
            "quality": {"valid_positions": sum(p["position_valid"] for p in adapted),
                        "mapped_positions": sum(p["map_position"] is not None for p in adapted),
                        "total_players": len(adapted), "round_confirmed": round_start is not None}}


def attach_event_position(event, frames):
    for frame in reversed(frames):
        if frame["round_id"] != event["round_id"] or not 0 <= event["time"] - frame["captured_at"] <= 3:
            continue
        player = next((p for p in frame["players"] if p["player_id"] == event["victim"]), None)
        attacker = next(
            (p for p in frame["players"] if p["player_id"] == event["attacker"]),
            None,
        )
        if player and player["position_valid"]:
            event.update(position=player["position"], position_m=player["position_m"],
                         position_sample_at=frame["captured_at"], map_position=player["map_position"],
                         victim_role=player["role"], victim_squad=player["unit_name"])
        if attacker:
            event.update(
                attacker_role=attacker.get("role"),
                attacker_squad=attacker.get("unit_name"),
                attacker_position=attacker.get("position"),
                attacker_position_m=attacker.get("position_m"),
                attacker_map_position=attacker.get("map_position"),
                attacker_position_sample_at=(
                    frame["captured_at"] if attacker.get("position_valid") else None
                ),
            )
        if (player and player.get("position_valid")) or attacker:
            return


def active_protected_ids(monitors, players):
    online = {p["player_id"]: p for p in players}
    active = set()
    for monitor in monitors:
        for player_id in monitor.get("aliases", [monitor["player_id"]]):
            player = online.get(player_id)
            if monitor["scope"] == "permanent" or (player and player.get("session_id") and player["session_id"] == monitor.get("session_id")):
                active.add(player_id)
    return active


def owns_lease(lease):
    # Redis itself can be unavailable in the error handler. Never let that
    # bypass backoff or accidentally publish as a second collector.
    try:
        return lease is not None and lease.owned()
    except Exception:
        return False


def _window_logs(history, round_start, now):
    """Scan newest-first history only through the last relevant Redis page."""
    page_size = 250
    cutoff = max(round_start, now - WINDOW_SECONDS)
    previous_ms = None
    ordered = True
    # LogLoop.record_line rejects entries older than the current head.
    # Finish each fetched page anyway, and fall back to the full bounded
    # scan if the observed history is malformed or out of order.
    for index, raw in enumerate(history.iter_range(stop=5000, page_size=page_size), 1):
        stamp = raw.get("timestamp_ms") if isinstance(raw, dict) else None
        if (type(stamp) is not int or stamp <= 0
                or (previous_ms is not None and stamp > previous_ms)):
            ordered = False
        if not ordered:
            yield raw
            continue
        previous_ms = stamp
        if stamp / 1000 >= cutoff:
            yield raw
        elif index % page_size == 0:
            return


def _restore(server, previous, pending, recent, now):
    """Keep the decoded startup list local, so eviction releases its players."""
    events, first_seen = {}, {}
    recent.clear()
    restored = storage.history(server, now - WINDOW_SECONDS, now) + pending
    unique = {(f["round_id"], f["captured_at"]): f for f in restored}
    if previous and previous.get("quality", {}).get("round_confirmed"):
        stored_events, first_seen = storage.round_events(server, previous["round_id"])
        events.update({event["id"]: event for event in stored_events})
    for frame in sorted(unique.values(), key=lambda f: f["captured_at"]):
        if previous and frame["round_id"] != previous["round_id"]:
            continue
        events.update({e["id"]: e for e in frame.get("events", [])})
        for player in frame.get("players", []):
            if player.get("player_id"):
                first_seen.setdefault(player["player_id"], frame["captured_at"])
        recent.append(frame)
    return events, first_seen


def run(stop_event=None):
    from rcon.cache_utils import get_redis_client
    from rcon.rcon import get_rcon
    from rcon.utils import LogsHistory, get_server_number
    stop = stop_event or threading.Event()
    red, api, server = get_redis_client(), get_rcon(), int(get_server_number())
    lease = None
    restore_required = True
    selection = SelectionPositions()
    pending, events, recent, first_seen = [], {}, PlayerWindow(), {}
    previous, cleanup_at, interval = None, 0, 2
    while not stop.is_set():
        started = time.monotonic()
        try:
            if lease is None:
                lease = red.lock(key(server, "collector-lock"), timeout=120, blocking_timeout=0, thread_local=False)
                if not lease.acquire(blocking=False):
                    lease = None
                    stop.wait(5)
                    continue
                previous = read_snapshot(red, server)
                pending = read_pending(red, server)
                restore_required = True
            lease.extend(120, replace_ttl=True)
            # Retry failed persistence before querying again. A database outage
            # must not produce an unbounded in-memory or Redis history buffer.
            if pending and pending[-1]["captured_at"] - pending[0]["captured_at"] >= 30:
                storage.save_block(server, pending)
                pending = []
                red.delete(key(server, "pending"))
            if time.time() >= cleanup_at:
                storage.cleanup(server)
                cleanup_at = time.time() + 60
            settings = storage.get_settings(server)
            if not settings["enabled"]:
                if pending:
                    storage.save_block(server, pending)
                    pending = []
                red.delete(key(server, "snapshot"), key(server, "pending"))
                previous = None
                selection.begin(None)
                restore_required = True
                recent.clear()
                events.clear()
                first_seen.clear()
                stop.wait(5)
                continue
            frame = capture(api, server, previous, settings, selection)
            if restore_required:
                # Defer the database read while disabled. If collection resumes
                # without a snapshot, use the confirmed live round for continuity.
                events, first_seen = _restore(server, previous or frame, pending, recent, time.time())
                restore_required = False
            if previous and frame["captured_at"] <= previous["captured_at"]:
                stop.wait(interval)
                continue
            if previous and previous["round_id"] != frame["round_id"]:
                storage.finish_archive(
                    server, previous["round_id"], previous["captured_at"]
                )
                if pending:
                    storage.save_block(server, pending)
                    pending = []
                events = {}
                first_seen = {}
                recent.clear()
            metric = (frame.get("calibration") or {}).get("verified") is True
            recent.set_compact(not (settings["monitor_enabled"] or
                                    (settings["detection_enabled"] and metric)))
            recent.append(frame)
            now = frame["captured_at"]
            for player in frame["players"]:
                first_seen.setdefault(player["player_id"], now)
            if frame["round_start"] is not None:
                for raw in _window_logs(LogsHistory(), frame["round_start"], now):
                    event = normalize_event(raw, frame["round_id"], frame["round_start"], now)
                    if event and event["time"] >= now - WINDOW_SECONDS and event["id"] not in events:
                        attach_event_position(event, recent.event_frames(event))
                        events[event["id"]] = event
                        frame["events"].append(event)
            events = {k: e for k, e in events.items() if e["round_id"] == frame["round_id"]}
            protected = active_protected_ids(settings["monitors"], frame["players"])
            if settings["monitor_enabled"]:
                totals = observed_death_totals(recent.frames, protected, now, frame["round_id"])
                frame["signals"] = evaluate_encounters(events.values(), protected, now, frame["round_id"], totals)
            if settings["detection_enabled"] and frame["quality"]["round_confirmed"]:
                frame["detections"] = evaluate_gameplay_patterns(
                    events.values(), recent.detection_frames(), now, frame["round_id"], first_seen,
                    settings["detection_profile"], metric,
                )
                storage.upsert_detections(server, frame["detections"], now)
            duration = time.monotonic() - started
            interval = 10 if duration >= 4 else 5 if duration >= 1.5 else 2
            frame.update(collector_interval=interval, collection_seconds=round(duration, 3))
            if not owns_lease(lease):
                raise RuntimeError("Collector lease lost")
            previous = frame
            # Signals are derived; only store raw evidence once per chunk.
            pending.append({**frame, "signals": [], "detections": []})
            red.set(key(server, "snapshot"), json.dumps(frame, allow_nan=False), ex=120)
            red.set(key(server, "pending"), json.dumps(pending, allow_nan=False), ex=120)
            if pending[-1]["captured_at"] - pending[0]["captured_at"] >= 30:
                storage.save_block(server, pending)
                pending = []
                red.delete(key(server, "pending"))
        except Exception:
            logger.exception("Live-map collector unavailable; last sample remains dated")
            interval = 10
            if not owns_lease(lease):
                lease = None
                pending = []
                recent.clear()
                events.clear()
                first_seen.clear()
        stop.wait(max(.1, interval - (time.monotonic() - started)))
    if owns_lease(lease):
        if pending:
            storage.save_block(server, pending)
        lease.release()
