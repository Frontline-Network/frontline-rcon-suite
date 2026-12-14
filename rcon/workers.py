import datetime
import hashlib
import logging
import os
from datetime import UTC, timedelta
from typing import Any
from typing_extensions import TypeIs
from uuid import uuid4

from rq import Queue
from rq.job import Dependency, Job, Retry
from sqlalchemy import and_, select
from sqlalchemy.orm import Session

from rcon.cache_utils import get_redis_client
from rcon.game.registry import GAME_ID
from rcon.game_logs import get_historical_logs_records
from rcon.log_queries import match_logs
from rcon.logs.recorder import LogRecorder
from rcon.models import Maps, PlayerID, PlayerStats, get_session_maker
from rcon.player_stats import TimeWindowStats
from rcon.round_stats_state import recording_complete
from rcon.rcon import get_rcon
from rcon.types import MapInfo, MapScore, MapsType, PlayerStat, GameLayout
from rcon.utils import GAME_LOG_STAT_FIELDS, TEMP_FIELDS, LogsHistory, MapsHistory, batched, get_server_number, get_temp_default_stats

# Keep the original RQ lookup path for jobs queued before the upgrade.
from rcon.steam_jobs import (
    update_player_steaminfo_on_connect_worker as update_player_steaminfo_on_connect_worker,
)

logger = logging.getLogger("rcon")


def get_queue(redis_client=None):
    red = get_redis_client()
    return Queue(connection=red, default_timeout=60 * 20)


def broadcast(msg):
    from rcon.api_commands import get_rcon_api

    rcon = get_rcon_api()
    rcon.set_broadcast(msg)


def temporary_broadcast(rcon, message, seconds):
    prev = rcon.set_broadcast(message, save=False)
    queue = get_queue()
    queue.enqueue_in(timedelta(seconds=seconds), broadcast, prev)


def welcome(msg):
    from rcon.api_commands import get_rcon_api

    rcon = get_rcon_api()
    rcon.set_welcome_message(msg)


def temporary_welcome(rcon, message, seconds):
    prev = rcon.set_welcome_message(message)
    queue = get_queue()
    queue.enqueue_in(timedelta(seconds=seconds), welcome, prev)


def temp_welcome_standalone(msg, seconds):
    from rcon.api_commands import get_rcon_api

    rcon = get_rcon_api()
    prev = rcon.set_welcome_message(msg)
    queue = get_queue()
    queue.enqueue_in(timedelta(seconds=seconds), welcome, prev)


def temporary_welcome_in(message, seconds, restore_after_seconds):
    queue = get_queue()
    queue.enqueue_in(
        timedelta(seconds=seconds),
        temp_welcome_standalone,
        message,
        restore_after_seconds,
    )


def get_or_create_map(sess: Session, start: datetime.datetime, end: datetime.datetime, server_number: int, map_name: str, game_layout: GameLayout, cap_flips: list[MapScore], match_time: int):
    map_ = (
        sess.query(Maps)
        .filter(
            and_(
                Maps.start == start,
                Maps.end == end,
                Maps.server_number == server_number,
                Maps.map_name == map_name,
            )
        )
        .with_for_update()
        .one_or_none()
    )
    if map_:
        logger.warning("Map already exists %s", map_.to_dict())
        return map_
    map_ = Maps(
        start=start,
        end=end,
        server_number=server_number,
        map_name=map_name,
        game_layout=game_layout,
        cap_flips=cap_flips,
        match_time=match_time,
        game=GAME_ID,
    )
    sess.add(map_)
    # Allocate the ID without making an empty completed round visible.
    sess.flush()
    return map_

def save_missing_match_logs_worker(map_info: MapInfo) -> Job:
    queue = get_queue()
    return queue.enqueue(finish_round, map_info, retry=Retry(max=15, interval=30))


def finish_round(map_info: MapInfo) -> bool:
    """Reuse the imported worker modules, never the backfill transaction."""
    save_missing_match_logs(map_info)
    try:
        record_stats(map_info)
    except Exception:
        # The dependent job owns the stats retries. Never retry a committed
        # backfill just because the independent stats transaction failed.
        logger.exception("Deferring round statistics to the fallback job")
        return False
    return True


def unique_id(text: str, length: int = 16) -> str:
    """
    Create a short, unique ID from any text (timestamp + message content).
    """
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:length]


def save_missing_match_logs(map_: MapInfo):
    """Attempts to fetch logs from the server for the given match and save any missing ones"""
    logger.info("[WORKER] - Started analyzing match logs")
    try:
        raw_start = map_.get("start")
        raw_end = map_.get("end")

        if not raw_start or not raw_end:
            logger.error("Can't backtrack logs, no time info for %s", map_)
            return

        match_start = datetime.datetime.fromtimestamp(raw_start, datetime.UTC)
        match_end = datetime.datetime.fromtimestamp(raw_end, datetime.UTC)

        with get_session_maker().begin() as sess:
            if not _are_match_logs_available(
                sess, int(get_server_number()), match_start, match_end
            ):
                raise Exception(
                    "match logs are not yet available, skipping backtracking logs"
                )

        # Adding 1 more minute to the query just to be sure no logs are missed by a few seconds
        minutes_from_now = 1 + int(
            (datetime.datetime.now(tz=datetime.UTC) - match_start).total_seconds() // 60
        )

        rcon_logs = get_rcon().get_structured_logs(since_min_ago=minutes_from_now)
        rcon_match_logs = [
            log
            for log in rcon_logs["logs"]
            if match_start <= log["event_time"].replace(tzinfo=datetime.UTC)
            and log["event_time"].replace(tzinfo=datetime.UTC) <= match_end
        ]
        # 20_000 logs should be enough (90 min warfare full server results in approx 4000 logs)
        match_redis_logs = LogsHistory().select_snapshot(
            20_000, lambda log: match_start <= log["event_time"].replace(tzinfo=UTC) <= match_end
        )

        logger.info("Match start: %s | Match end: %s", match_start, match_end)
        logger.info("HLLSERVER logs count: %d", len(rcon_match_logs))

        logger.info("CACHE logs count: %d", len(match_redis_logs))

        # The same message can occur more than once (kills, reconnects, etc.).
        # Match the timestamp and content, not just a hash of message text.
        def identity(event_time, message):
            return (event_time.replace(tzinfo=datetime.UTC), message)

        available = {
            identity(log["event_time"], log["message"]): log
            for log in rcon_match_logs + match_redis_logs
        }

        # A failed commit must propagate to RQ before the stats phase starts.
        with get_session_maker().begin() as sess:
            # Get the logs from the database for the given match
            rows = sess.execute(match_logs(
                get_server_number(), match_start, match_end, identities_only=True
            ).execution_options(yield_per=512))
            recorded = {identity(row.event_time, row.content) for row in rows}
            logger.info("DATABASE distinct log identities: %d", len(recorded))
            # Previously this difference was reversed and ORM LogLine objects
            # were passed to _save_logs(), which expects structured dictionaries.
            logs_to_store = [
                log for key, log in available.items() if key not in recorded
            ]
            if logs_to_store:
                recorder = LogRecorder()
                logger.info("Saving missing logs: %d", len(logs_to_store))
                recorder._save_logs(sess, logs_to_store)
                # The periodic recorder rolls back integrity errors internally.
                # Backfill must retry instead of signalling success to stats.
                if not sess.in_transaction():
                    raise RuntimeError("Match log backfill rolled back")

        logger.info("[WORKER] - Done analyzing match logs")
    except Exception as e:
        logger.error("[WORKER] - Error while backtracking logs\n:%s", str(e))
        raise


def record_stats_worker(map_info: MapInfo, depends_on: Job | None = None):
    queue = get_queue()
    # tries to record stats instantly and retries up to 5 times, e.g. when the game logs are
    # not yet saved in the database.
    # One possible expected exception occurs when the game logs are not yet dumped into the db. This retries should
    # therefore be higher than the default dump interval of logs in LogRecorder
    if depends_on:
        from scripts.round_stats import ensure_recorded

        dependency = Dependency(jobs=depends_on, allow_failure=True)
        queue.enqueue(ensure_recorded, depends_on.id, map_info,
                      retry=Retry(max=15, interval=30), depends_on=dependency)
    else:
        queue.enqueue(record_stats, map_info, retry=Retry(max=15, interval=30))


def record_stats(map_info: MapInfo):
    logger.info("Recording stats for %s", (map_info["name"], map_info["start"], map_info["end"]))
    try:
        _record_stats(map_info)
        logger.info("Done recording stats for %s", (map_info["name"], map_info["start"], map_info["end"]))
    except Exception as e:
        logger.exception("Unexpected error while recording stats for %s", map_info)
        raise e

def clear_stats_cache(map: Maps, map_info: MapInfo | None):
    # ensure the map result and stats were saved
    if map_info is None or map.result is None:
        return
    MapsHistory().clear_recorded_stats(map_info)

def _record_stats(map_info: MapInfo):
    raw_start = map_info.get("start")
    raw_end = map_info.get("end")

    if not raw_start or not raw_end:
        logger.error("Can't record stats, no time info for %s", map_info)
        return

    start = datetime.datetime.fromtimestamp(raw_start, datetime.timezone.utc)
    end = datetime.datetime.fromtimestamp(raw_end, datetime.timezone.utc)
    # Session.close rolls back failures; unlike the legacy enter_session
    # helper it must not swallow a failed commit and mark an RQ job successful.
    with get_session_maker()() as sess:
        map_ = get_or_create_map(
            sess=sess,
            start=start,
            end=end,
            server_number=int(os.getenv("SERVER_NUMBER")),
            map_name=map_info["name"],
            game_layout=map_info.get("game_layout", GameLayout(requested=[], set=[])),
            cap_flips=map_info.get("cap_flips", []),
            match_time=map_info["match_time"],
        )
        record_stats_from_map(sess, map_, map_info)
        sess.commit()
        # Never discard the retry input until all permanent data is committed.
        clear_stats_cache(map_, map_info)

def _compute_temporary_stats(temp_stats: dict[str, Any]) -> dict[str, int]:
    """Add any p_* [shortly for prev] contributions to produce final values."""
    adjusted = {}
    for field, p_field in TEMP_FIELDS.items():
        base = temp_stats.get(field)
        p_val = temp_stats.get(p_field)
        if isinstance(p_val, int) and base:
            adjusted[field] = base + p_val
        else:
            adjusted[field] = base
    return adjusted

def _build_player_stat_dict(
    player_id_id: int,
    map_id: int,
    game_log_stats: dict[str, Any],
    temp_stats: dict[str, Any],
) -> dict[str, Any]:
    """Combine game log stats with temp stats values."""
    adjusted = _compute_temporary_stats(temp_stats)
    # The live endpoint may temporarily report no level. PlayerStats.level is
    # intentionally non-nullable, and 0 is CRCON's existing "unknown" value.
    if adjusted.get("level") is None:
        adjusted["level"] = 0
    return {
        "player_id_id": player_id_id,
        "map_id": map_id,
        "name": game_log_stats.get("player"),
        **{field: game_log_stats.get(field) for field in GAME_LOG_STAT_FIELDS},
        **adjusted,
    }

def _are_match_logs_available(session: Session, server_number: int, start: datetime.datetime | None = None, end: datetime.datetime | None = None) -> bool:
    # A game can either be ended by a MATCH ENDED log event (when the game ended normally after a 5-0 win or the
    # match time is up) or when a new MATCH STARTED log event occurred (e.g. on a map change or objective change).
    # If both did not happen in the historical logs, assume that the LogRecorder did not yet dumped the logs into the
    # database.

    match_ended_search = get_historical_logs_records(
        session,
        from_=start,
        till=end,
        time_sort="asc",
        action="MATCH ENDED",
        exact_action=True,
        server_filter=str(server_number),
        limit=1,
    )
    if len(match_ended_search) > 0:
        logger.debug("match logs available based on found 'MATCH ENDED' log")
        return True

    match_started_search = get_historical_logs_records(
        session,
        from_=start,
        till=end + datetime.timedelta(seconds=30),
        time_sort="asc",
        action="MATCH START",
        exact_action=True,
        server_filter=str(server_number),
        limit=2,
    )

    if len(match_started_search) > 1:
        logger.debug("match logs available based on found 'MATCH START' log")
        return True

    return False

def _save_match_result(session: Session, map: Maps):
    game_log_stats = TimeWindowStats()
    map.result = game_log_stats.map_result(
        from_=map.start, until=map.end, server_number=str(map.server_number)
    )
    if len(map.cap_flips) > 0:
        last_flip = map.cap_flips[-1]
        if map.start + timedelta(seconds=last_flip.get("ts", 0)) > map.end:
            last_flip["ts"] = (map.end - map.start).seconds

    logger.info("Saving map result: %s", map.result)
    session.add(map)

def _get_game_logs_stats(session: Session, map: Maps, cached_players: dict[str, PlayerStat] = {}):
    game_log_stats = TimeWindowStats()
    return game_log_stats.get_players_stats_at_time(
        from_=map.start.replace(tzinfo=UTC), until=map.end.replace(tzinfo=UTC),
        server_number=str(map.server_number), cached_players=cached_players,
        include_profiles=False,
    )


def _round_players(sess: Session, map_: Maps, stats, force: bool):
    """Resolve both keys at once, keeping the first row for each external ID."""
    unique = {}
    for row in stats.values():
        player_id = row.get("player_id")
        if not player_id:
            logger.error("Stat object does not contain a player ID: %s", row)
        elif player_id in unique:
            logger.info("Failed to record duplicate stats for %s", player_id)
        else:
            unique[player_id] = row

    for ids in batched(unique, 500):
        # A retry only needs to know whether a row exists. A forced rebuild
        # needs the ORM row, including its previously stored temporary stats.
        statement = (
            select(PlayerID.player_id, PlayerID.id, PlayerStats if force else PlayerStats.id)
            .outerjoin(
                PlayerStats,
                and_(PlayerStats.player_id_id == PlayerID.id, PlayerStats.map_id == map_.id),
            )
            .where(PlayerID.player_id.in_(ids))
        )
        matches = {key: (pk, old) for key, pk, old in sess.execute(statement)}
        for key in ids:
            if key not in matches:
                logger.error("Can't find DB record for %s", key)
                continue
            pk, old = matches[key]
            if old is None or force:
                yield key, pk, old, unique[key]


def record_stats_from_map(
    sess: Session, map_: Maps, map_info: MapInfo | None, force: bool = False
) -> None:
    if not _are_match_logs_available(sess, map_.server_number, map_.start, map_.end):
        # An exception will automatically re-enqueue the record stats task.
        raise Exception("match logs are not yet available, skipping recording stats")

    temp_stats = map_info.get("player_stats", {}) if map_info else {}

    _save_match_result(sess, map_)

    stats = _get_game_logs_stats(sess, map_, temp_stats)
    for player_id, pk, existing, player_game_log_stats in _round_players(sess, map_, stats, force):
        player_temp_stats = (
            temp_stats[player_id] if player_id in temp_stats else get_temp_default_stats(existing)
        )

        combined_player_stats = _build_player_stat_dict(
            pk, map_.id, player_game_log_stats, player_temp_stats
        )

        if existing is not None and force:
            logger.debug("Updating stats for player %s on map %s", player_id, map_.id)
            for key, value in combined_player_stats.items():
                if key not in ("player_id_id", "map_id"):
                    setattr(existing, key, value)
            continue

        logger.debug("Saving stats for player %s on map %s", player_id, map_.id)
        player_stat_record = PlayerStats(**combined_player_stats)
        sess.add(player_stat_record)

    # A legacy log-reader context can suppress a database read error and return
    # no result. Never commit that intermediate state as a successful recording.
    if not recording_complete(map_.end, map_.result):
        raise ValueError("Round result is unavailable; recording must be retried")
    # Commit the revision together with the final result and all player rows.
    map_.stats_revision = str(uuid4())

def get_job_results(job_key):
    job = Job.fetch(job_key, connection=get_redis_client())
    if not job:
        return {
            "status": "Job not found or expired",
            "result": None,
            "started_at": None,
            "ended_at": None,
            "func_name": None,
        }
    return {
        "status": job.get_status(),
        # avoid showing previous' job result if they use the same id
        "result": job.result if job.get_status() == "finished" else None,
        "started_at": job.started_at,
        "ended_at": job.ended_at,
        "func_name": job.func_name,
        "check_timestamp": datetime.datetime.now().timestamp(),
    }


def worker_bulk_vip(name_ids, job_key, mode="override"):
    queue = get_queue()
    return queue.enqueue(
        bulk_vip,
        name_ids=name_ids,
        mode=mode,
        result_ttl=6000,
        job_timeout=1200,
        job_id=job_key,
    )


def bulk_vip(name_ids, mode="override"):
    from rcon.api_commands import get_rcon_api
    from rcon.vip_import import replace_vips

    if mode != "override":
        raise ValueError(f"Unsupported VIP import mode: {mode}")
    return replace_vips(get_rcon_api(), name_ids)
