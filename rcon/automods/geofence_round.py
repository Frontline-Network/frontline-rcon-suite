"""Round-scoped objective choices and anonymous, per-day entry counts."""

import logging
from datetime import datetime, UTC
from time import time
from unicodedata import normalize

from rcon.automods.geofence_modes import mode_hqs, round_mode, round_scores
from rcon.automods.warfare_objectives import OUTER_OBJECTIVES
from rcon.cache_utils import get_redis_client
from rcon.game_standby import GameServerPaused, check_game_access
from rcon.maps import GameMode
from rcon.utils import MapsHistory, get_server_number

logger = logging.getLogger(__name__)


def _key(map_id, suffix):
    return f"geofences:{get_server_number()}:{map_id}:{suffix}"


def _heat_key(map_id):
    return _key(map_id, "entries:" + datetime.now(UTC).date().isoformat())


def _text_hash(key):
    # The combined worker also reads binary caches from this Redis pool.
    def text(value):
        return value.decode("utf-8") if isinstance(value, bytes) else value

    return {text(k): text(v) for k, v in get_redis_client().hgetall(key).items()}


def log_entries(map_id, counts):
    if not counts:
        return
    try:
        key = _heat_key(map_id)
        pipe = get_redis_client().pipeline()
        for cell, count in counts.items():
            pipe.hincrby(key, cell, count)
        pipe.expire(key, 86400)
        pipe.execute()
    except Exception:
        logger.warning("Geofence entry statistics unavailable", exc_info=True)


def canonical(name):
    return "".join(c for c in normalize("NFKD", str(name).casefold()) if c.isalnum())


def _active_history(layer, now):
    history = MapsHistory().get_current_map() or {}
    start = history.get("start")
    if (
        not layer
        or history.get("name") != layer
        or history.get("end") is not None
        or type(start) not in (int, float)
        or not 0 <= now - start <= 6 * 3600
    ):
        return {}
    return history


def round_context(map_id, layer, mode=GameMode.WARFARE):
    now = time()
    history = _active_history(layer, now)
    if not history:
        return {}
    start = history["start"]
    clock = {"start": start, "elapsed": int(now - start) // 60}
    if mode != GameMode.WARFARE:
        # A score of 4:1 need not designate a particular final objective.
        return clock
    key = _key(map_id, f"round:{layer}:{start}")
    manual = _text_hash(key)
    layout = (history.get("game_layout") or {}).get("set", [])
    # Selectable values or anonymous numeric indices are not proof of a lane.
    selected = (
        {canonical(name) for name in layout}
        if isinstance(layout, list) and len(layout) == 5
        else set()
    )
    objectives = {}
    for owner, options in OUTER_OBJECTIVES[map_id].items():
        matches = [name for name in options if canonical(name) in selected]
        if manual.get(owner) in options:
            objectives[owner] = manual[owner]
        elif len(options) == 1:
            objectives[owner] = next(iter(options))
        elif len(matches) == 1:
            objectives[owner] = matches[0]
    return {
        "round": key,
        **clock,
        "objectives": objectives,
    }


def effective_zones(zones, map_id, scores, context):
    """Only release a dynamic HQ when the final objective identifies that HQ."""
    result = []
    for z in zones:
        if z.dynamic_hq:
            owner = "axis" if z.team == "allies" else "allies"
            point = context.get("objectives", {}).get(owner)
            attack = scores if z.team == "allies" else scores[::-1]
            slot = OUTER_OBJECTIVES[map_id][owner].get(point)
            if attack == (4, 1) and slot is not None and slot == z.hq:
                z = z.model_copy(update={"open_at": ["4:1"]})
        elif z.open_after_minutes is not None:
            elapsed = context.get("elapsed")
            if elapsed is None or elapsed >= z.open_after_minutes:
                # This transient copy is used for this sample only. Both
                # team perspectives must open even on e.g. a 1:1 or 5:0.
                a, b = scores
                z = z.model_copy(update={"open_at": [f"{a}:{b}", f"{b}:{a}"]})
        result.append(z)
    return result


def activity(api, map_id):
    from rcon.automods.map_zones import map_catalog
    from rcon.autobalancer.seeding import seeding_active
    from rcon.user_config.auto_mod_seeding import AutoModSeedingUserConfig

    if map_id not in {m["id"] for m in map_catalog(api.config.game)}:
        raise ValueError("Unknown map for this server")
    heat = _text_hash(_heat_key(map_id))
    result = {
        "heat": {k: int(v) for k, v in heat.items() if not k.startswith("kill:")},
        "kills": {k[5:]: int(v) for k, v in heat.items() if k.startswith("kill:")},
    }
    try:
        # A cached score must not make a paused round look active.
        check_game_access()
        game = api.get_gamestate()
    except GameServerPaused:
        return result
    layer = game.get("current_map") or {}
    if str((layer.get("map") or {}).get("id", "")).lower() != map_id:
        return result
    mode = round_mode(game, map_id)
    if not mode or not (context := round_context(map_id, layer["id"], mode)):
        return result
    result.update(context, layer=layer["id"], game_mode=mode.value)
    if (slots := mode_hqs(map_id, mode, layer["id"])) is not None:
        result.update(mode_hqs=slots, small=mode in GameMode.small())
    scores = round_scores(game, mode)
    if scores is None:
        result.pop("round", None)
        return result
    count = (game.get("num_allied_players") or 0) + (game.get("num_axis_players") or 0)
    seeding = AutoModSeedingUserConfig.load_from_db(default_on_validation_error=False)
    return {
        **result,
        "seeding": seeding_active(seeding, count),
        "scores": list(scores),
    }


def confirm_objective(api, by, map_id, round_id, owner, objective):
    context = activity(api, map_id)
    if not round_id or context.get("round") != round_id:
        raise ValueError("Round changed or unavailable")
    if (
        owner not in ("axis", "allies")
        or objective not in OUTER_OBJECTIVES[map_id][owner]
    ):
        raise ValueError("Unknown outer objective")
    pipe = get_redis_client().pipeline()
    pipe.hset(round_id, owner, objective)
    pipe.expire(round_id, 21600)
    pipe.execute()
    logger.info(
        "Geofence round %s: %s confirmed %s for %s", round_id, by, objective, owner
    )
    return True
