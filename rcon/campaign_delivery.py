from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import and_, func, or_, text

from rcon.broadcast import campaign_is_eligible, format_message
from rcon.commands import HLLCommandFailedError
from rcon.models import (
    CampaignDelivery,
    PlayerID,
    VipLifecycleDelivery,
    enter_session,
)
from rcon.service_runtime import stopping, wait
from rcon.player_language import preferred_language
from rcon.player_messages import LocalizedText, routing_enabled, select_variant
from rcon.user_config.auto_broadcast import (
    AutoBroadcastMessage,
    AutoBroadcastUserConfig,
)
from rcon.user_config.auto_mod_seeding import AutoModSeedingUserConfig
from rcon.active_session_selection import latest_open_sessions
from rcon.utils import get_server_number

logger = logging.getLogger(__name__)

CHECK_INTERVAL = 5
DELIVERY_RETENTION_DAYS = 30
MAX_ATTEMPTS = 3
RETRY_DELAYS = (30, 60)
STALE_SENDING_SECONDS = 120
RECOVERY_INTERVAL_SECONDS = 30
CLAIM_LOCK_NAMESPACE = 824_000

QUEUED = "queued"
SENDING = "sending"
SENT = "sent"
FAILED = "failed"
EXPIRED = "expired"


class MessageRejected(RuntimeError):
    """The game server explicitly rejected a player message."""


def recipient_is_eligible(campaign: AutoBroadcastMessage, is_vip: bool | None) -> bool | None:
    if is_vip is None and campaign.recipient_group in {"vip", "non_vip"}:
        return None
    if campaign.recipient_group == "vip":
        return is_vip
    if campaign.recipient_group == "non_vip":
        return not is_vip
    return True


def session_is_eligible(
    campaign: AutoBroadcastMessage,
    session_start: datetime | None,
    now: datetime,
) -> bool:
    if session_start is None:
        return False
    return now >= session_start + timedelta(minutes=campaign.min_session_minutes)


def global_send_is_due(
    last_attempt: datetime | None,
    interval_seconds: int,
    now: datetime,
) -> bool:
    return last_attempt is None or _clock_time(now) >= _clock_time(
        last_attempt
    ) + timedelta(
        seconds=interval_seconds
    )


def player_gap_is_due(
    last_delivery: datetime | None,
    gap_seconds: int,
    now: datetime,
) -> bool:
    return last_delivery is None or _clock_time(now) >= _clock_time(
        last_delivery
    ) + timedelta(
        seconds=gap_seconds
    )


def _clock_time(value: datetime) -> datetime:
    """Compare legacy naive and newer timezone-aware delivery timestamps."""

    if value.tzinfo is None:
        return value
    return value.astimezone(timezone.utc).replace(tzinfo=None)


def _latest_delivery_time(*values: datetime | None) -> datetime | None:
    populated = [value for value in values if value is not None]
    return max(populated, key=_clock_time) if populated else None


def _direct_campaigns(
    config: AutoBroadcastUserConfig,
) -> list[AutoBroadcastMessage]:
    return [
        campaign
        for campaign in config.messages
        if campaign.delivery_mode == "player_message" and campaign.enabled
    ]


def _all_direct_campaigns(
    config: AutoBroadcastUserConfig,
) -> list[AutoBroadcastMessage]:
    return [
        campaign
        for campaign in config.messages
        if campaign.delivery_mode == "player_message"
    ]


def _online_players(ctl) -> dict[str, dict[str, Any]]:
    players = {
        player_id: {"player_id": player_id, "player_name": name, "is_vip": None}
        for name, player_id in ctl.get_player_ids()
    }
    if not players:
        return players

    try:
        vip_ids = {item["player_id"] for item in ctl.get_vip_ids()}
    except Exception:
        logger.exception("Unable to load VIP ids for campaign targeting")
        return players

    for player_id, player in players.items():
        player["is_vip"] = player_id in vip_ids
    return players


def _active_sessions(
    player_ids: set[str], server_number: int
) -> dict[str, dict[str, Any]]:
    if not player_ids:
        return {}

    with enter_session() as sess:
        rows = latest_open_sessions(sess, player_ids, server_number)
        result: dict[str, dict[str, Any]] = {}
        for player, player_session in sorted(
            rows, key=lambda row: PlayerID._session_order_key(row[1]), reverse=True
        ):
            result.setdefault(
                player.player_id,
                {
                    "player_db_id": player.id,
                    "session_id": player_session.id,
                    # Campaign timestamps are stored as naive UTC.  The old
                    # wall-clock column can cross a DST change, so prefer the
                    # absolute connect instant where it is available.
                    "start": (
                        datetime.fromtimestamp(
                            player_session.start_event_us / 1_000_000, timezone.utc
                        ).replace(tzinfo=None)
                        if player_session.start_event_us is not None
                        # Legacy starts are local wall time with no recorded
                        # timezone. Creation is UTC and conservatively delays
                        # delivery if an old connect was processed late.
                        else player_session.created
                    ),
                },
            )
        return result


def enqueue_eligible_deliveries(
    *,
    campaigns: list[AutoBroadcastMessage],
    online_players: dict[str, dict[str, Any]],
    active_sessions: dict[str, dict[str, Any]],
    server_number: int,
    player_count: int,
    seeding_config: AutoModSeedingUserConfig | None,
    now: datetime,
) -> int:
    candidates: list[tuple[AutoBroadcastMessage, dict[str, Any], dict[str, Any]]] = []
    for campaign in campaigns:
        if not campaign_is_eligible(campaign, player_count, seeding_config):
            continue
        for player_id, player in online_players.items():
            player_session = active_sessions.get(player_id)
            if player_session is None:
                continue
            if recipient_is_eligible(campaign, player["is_vip"]) is not True:
                continue
            if not session_is_eligible(campaign, player_session["start"], now):
                continue
            candidates.append((campaign, player, player_session))

    if not candidates:
        return 0

    keys = {
        (campaign.id, player_session["session_id"])
        for campaign, _, player_session in candidates
    }
    with enter_session() as sess:
        campaign_ids = {key[0] for key in keys}
        session_ids = {key[1] for key in keys}
        existing = {
            (row.campaign_id, row.player_session_id)
            for row in sess.query(CampaignDelivery).filter(
                CampaignDelivery.server_number == server_number,
                CampaignDelivery.campaign_id.in_(campaign_ids),
                CampaignDelivery.player_session_id.in_(session_ids),
            )
        }
        created = 0
        for campaign, player, player_session in candidates:
            key = (campaign.id, player_session["session_id"])
            if key in existing:
                continue
            eligible_at = player_session["start"] + timedelta(
                minutes=campaign.min_session_minutes
            )
            sess.add(
                CampaignDelivery(
                    server_number=server_number,
                    campaign_id=campaign.id,
                    player_id_id=player_session["player_db_id"],
                    player_session_id=player_session["session_id"],
                    player_name=player["player_name"],
                    message=campaign.message,
                    status=QUEUED,
                    attempt_count=0,
                    eligible_at=eligible_at,
                    next_attempt_at=eligible_at,
                    created_at=now,
                    updated_at=now,
                )
            )
            existing.add(key)
            created += 1
        return created


def _recover_interrupted_deliveries(server_number: int, now: datetime) -> None:
    cutoff = now - timedelta(seconds=STALE_SENDING_SECONDS)
    with enter_session() as sess:
        stale = sess.query(CampaignDelivery).filter(
            CampaignDelivery.server_number == server_number,
            CampaignDelivery.status == SENDING,
            CampaignDelivery.last_attempt_at < cutoff,
        ).with_for_update()
        for delivery in stale:
            delivery.status = FAILED
            delivery.updated_at = now
            delivery.last_error = "Worker stopped during delivery; not retried to avoid a duplicate message"


def claim_next_delivery(
    *,
    config: AutoBroadcastUserConfig,
    campaigns: list[AutoBroadcastMessage],
    online_players: dict[str, dict[str, Any]],
    active_sessions: dict[str, dict[str, Any]],
    player_count: int,
    seeding_config: AutoModSeedingUserConfig | None,
    server_number: int,
    now: datetime,
) -> dict[str, Any] | None:
    campaign_by_id = {campaign.id: campaign for campaign in campaigns}
    active_session_ids = {player["session_id"] for player in active_sessions.values()}

    with enter_session() as sess:
        acquired = sess.execute(
            text("SELECT pg_try_advisory_xact_lock(:lock_key)"),
            {"lock_key": CLAIM_LOCK_NAMESPACE + server_number},
        ).scalar()
        if not acquired:
            return None
        last_direct_attempt = (
            sess.query(func.max(CampaignDelivery.last_attempt_at))
            .filter(CampaignDelivery.server_number == server_number)
            .scalar()
        )
        last_lifecycle_attempt = (
            sess.query(func.max(VipLifecycleDelivery.last_attempt_at))
            .filter(
                VipLifecycleDelivery.server_number == server_number,
                VipLifecycleDelivery.test_mode.is_(False),
            )
            .scalar()
        )
        if not global_send_is_due(
            _latest_delivery_time(last_direct_attempt, last_lifecycle_attempt),
            config.player_message_interval_sec,
            now,
        ):
            return None

        # Scan the whole due queue in stable keyset pages. Paused or
        # temporarily ineligible entries must not hide a later eligible one.
        cursor = None
        while True:
            query = sess.query(CampaignDelivery).filter(
                CampaignDelivery.server_number == server_number,
                CampaignDelivery.status == QUEUED,
                or_(CampaignDelivery.next_attempt_at.is_(None),
                    CampaignDelivery.next_attempt_at <= now),
            )
            if cursor is not None:
                query = query.filter(or_(
                    CampaignDelivery.eligible_at > cursor[0],
                    and_(CampaignDelivery.eligible_at == cursor[0], CampaignDelivery.id > cursor[1]),
                ))
            deliveries = query.order_by(CampaignDelivery.eligible_at, CampaignDelivery.id).limit(500).all()
            if not deliveries:
                break
            cursor = (deliveries[-1].eligible_at, deliveries[-1].id)
            for delivery in deliveries:
                campaign = campaign_by_id.get(delivery.campaign_id)
                if campaign is None or delivery.player_session_id not in active_session_ids:
                    delivery.status = EXPIRED
                    delivery.updated_at = now
                    continue

                player_id = next(
                    (
                        candidate_id
                        for candidate_id, player_session in active_sessions.items()
                        if player_session["session_id"] == delivery.player_session_id
                    ),
                    None,
                )
                player = online_players.get(player_id) if player_id else None
                player_session = active_sessions.get(player_id) if player_id else None
                if player is None or player_session is None:
                    delivery.status = EXPIRED
                    delivery.updated_at = now
                    continue
                if not campaign_is_eligible(campaign, player_count, seeding_config):
                    continue
                recipient_eligible = recipient_is_eligible(campaign, player["is_vip"])
                if recipient_eligible is None:
                    continue
                if not recipient_eligible:
                    delivery.status = EXPIRED
                    delivery.updated_at = now
                    continue
                if not session_is_eligible(campaign, player_session["start"], now):
                    continue

                previous_direct_delivery = (
                    sess.query(func.max(CampaignDelivery.sent_at))
                    .filter(
                        CampaignDelivery.server_number == server_number,
                        CampaignDelivery.player_session_id == delivery.player_session_id,
                        CampaignDelivery.status == SENT,
                    )
                    .scalar()
                )
                previous_lifecycle_delivery = (
                    sess.query(func.max(VipLifecycleDelivery.sent_at))
                    .filter(
                        VipLifecycleDelivery.server_number == server_number,
                        VipLifecycleDelivery.player_session_id
                        == delivery.player_session_id,
                        VipLifecycleDelivery.status == "sent",
                        VipLifecycleDelivery.test_mode.is_(False),
                    )
                    .scalar()
                )
                if not player_gap_is_due(
                    _latest_delivery_time(
                        previous_direct_delivery, previous_lifecycle_delivery
                    ),
                    config.player_message_gap_sec,
                    now,
                ):
                    continue

                delivery.status = SENDING
                delivery.attempt_count += 1
                delivery.last_attempt_at = now
                delivery.updated_at = now
                delivery.message = campaign.message
                return {
                    "id": delivery.id,
                    "campaign_id": delivery.campaign_id,
                    "campaign_title": campaign.title,
                    "translations": campaign.translations,
                    "player_id": player_id,
                    "player_name": player["player_name"],
                    "message": delivery.message,
                    "attempt_count": delivery.attempt_count,
                }
    return None


def finish_delivery(
    delivery_id: int,
    *,
    success: bool,
    now: datetime,
    error: str | None = None,
    uncertain: bool = False,
    sent_message: str | None = None,
) -> None:
    with enter_session() as sess:
        delivery = sess.get(CampaignDelivery, delivery_id, with_for_update=True)
        if delivery is None:
            logger.error("Campaign delivery %s disappeared while sending", delivery_id)
            return
        if delivery.status != SENDING:
            logger.warning("Campaign delivery %s was already resolved; late result ignored", delivery_id)
            return
        delivery.updated_at = now
        if success:
            if sent_message is not None:
                delivery.message = sent_message
            delivery.status = SENT
            delivery.sent_at = now
            delivery.next_attempt_at = None
            delivery.last_error = None
            return

        delivery.last_error = (error or "Unknown RCON failure")[:4000]
        if uncertain or delivery.attempt_count >= MAX_ATTEMPTS:
            delivery.status = FAILED
            delivery.next_attempt_at = None
        else:
            delivery.status = QUEUED
            retry_index = min(delivery.attempt_count - 1, len(RETRY_DELAYS) - 1)
            delivery.next_attempt_at = now + timedelta(
                seconds=RETRY_DELAYS[retry_index]
            )


def expire_old_deliveries(server_number: int, now: datetime) -> int:
    cutoff = now - timedelta(days=DELIVERY_RETENTION_DAYS)
    with enter_session() as sess:
        return (
            sess.query(CampaignDelivery)
            .filter(
                CampaignDelivery.server_number == server_number,
                CampaignDelivery.created_at < cutoff,
                CampaignDelivery.status.in_([SENT, FAILED, EXPIRED]),
            )
            .delete(synchronize_session=False)
        )


def get_delivery_status(limit: int = 20) -> dict[str, Any]:
    now = datetime.utcnow()
    cutoff = now - timedelta(hours=24)
    server_number = int(get_server_number())
    config = AutoBroadcastUserConfig.load_from_db()
    campaigns = _all_direct_campaigns(config)

    result = []
    with enter_session() as sess:
        for campaign in campaigns:
            base = sess.query(CampaignDelivery).filter(
                CampaignDelivery.server_number == server_number,
                CampaignDelivery.campaign_id == campaign.id,
            )
            pending = base.filter(
                CampaignDelivery.status.in_([QUEUED, SENDING])
            ).count()
            sent_24h = base.filter(
                CampaignDelivery.status == SENT,
                CampaignDelivery.sent_at >= cutoff,
            ).count()
            failed_24h = base.filter(
                CampaignDelivery.status == FAILED,
                CampaignDelivery.updated_at >= cutoff,
            ).count()
            last_sent_at = base.with_entities(
                func.max(CampaignDelivery.sent_at)
            ).scalar()
            recent_rows = (
                base.order_by(CampaignDelivery.updated_at.desc())
                .limit(max(1, min(int(limit), 100)))
                .all()
            )
            result.append(
                {
                    "campaign_id": campaign.id,
                    "title": campaign.title,
                    "pending": pending,
                    "sent_24h": sent_24h,
                    "failed_24h": failed_24h,
                    "last_sent_at": last_sent_at,
                    "recent": [
                        {
                            "id": row.id,
                            "player_name": row.player_name,
                            "status": row.status,
                            "attempt_count": row.attempt_count,
                            "updated_at": row.updated_at,
                            "sent_at": row.sent_at,
                            "last_error": row.last_error,
                        }
                        for row in recent_rows
                    ],
                }
            )
    return {"generated_at": now, "campaigns": result, "language_routing": routing_enabled()}


def format_direct_message(ctl, *, campaign_id, source, translations, player_id, player_name):
    """Resolve at send time, outside the queue lock, including for test sends."""
    text = source
    language = None
    if translations and routing_enabled():
        text, language = select_variant(preferred_language(player_id), translations, source)
    body = format_message(
        ctl, text, player_id=player_id,
        context={"player_id": player_id, "player_name": player_name},
    )
    if language is None:
        return body
    # Keep the campaign attribution for the language audit. A manual template
    # with identical text must never translate the selected message a second time.
    return LocalizedText(body, original=source, key=f"campaign.{campaign_id}", language=language)


def send_test_message(ctl, campaign: AutoBroadcastMessage, player_id: str) -> str:
    if campaign.delivery_mode != "player_message":
        raise ValueError("Only player-message campaigns can use this test endpoint")
    online = ctl.get_player_ids()
    player_name = next(
        (name for name, candidate_id in online if candidate_id == player_id),
        None,
    )
    if player_name is None:
        raise ValueError("The selected player is no longer online")
    formatted = format_direct_message(
        ctl, campaign_id=campaign.id, source=campaign.message,
        translations=campaign.translations, player_id=player_id, player_name=player_name,
    )
    try:
        accepted = ctl.message_player(
            player_id, formatted, save_message=False, player_name=player_name
        )
    except Exception as exc:
        raise HLLCommandFailedError(
            "Message delivery could not be confirmed; it may have been delivered"
        ) from exc
    if accepted is False:
        raise HLLCommandFailedError("RCON rejected the player message")
    if accepted is not True:
        raise HLLCommandFailedError("Message delivery could not be confirmed; it may have been delivered")
    return str(formatted)


def _lifecycle_turn_due(server_number: int, *, test_mode: bool = False) -> bool:
    """Alternate occupied send slots instead of starving VIP behind the queue."""
    with enter_session() as sess:
        direct = sess.query(func.max(CampaignDelivery.last_attempt_at)).filter(
            CampaignDelivery.server_number == server_number).scalar()
        vip = sess.query(func.max(func.coalesce(
            VipLifecycleDelivery.last_attempt_at, VipLifecycleDelivery.created_at
        ))).filter(
            VipLifecycleDelivery.server_number == server_number,
            VipLifecycleDelivery.status != "test",
            or_(VipLifecycleDelivery.test_mode.is_(False),
                VipLifecycleDelivery.test_mode.is_(test_mode)),
        ).scalar()
    return direct is not None and (vip is None or _clock_time(direct) > _clock_time(vip))


def run(stop_event=None) -> None:
    from rcon.rcon import get_rcon
    from rcon.vip_lifecycle import (
        feature_enabled as vip_lifecycle_feature_enabled,
    )
    from rcon.vip_lifecycle import process_once as process_vip_lifecycle

    ctl = get_rcon()
    server_number = int(get_server_number())
    last_cleanup = datetime.min
    last_recovery = datetime.min

    while not stopping(stop_event):
        now = datetime.utcnow()
        try:
            if now - last_recovery >= timedelta(seconds=RECOVERY_INTERVAL_SECONDS):
                _recover_interrupted_deliveries(server_number, now)
                last_recovery = now
            if now - last_cleanup >= timedelta(days=1):
                expire_old_deliveries(server_number, now)
                last_cleanup = now

            config = AutoBroadcastUserConfig.load_from_db()
            all_campaigns = _all_direct_campaigns(config)
            campaigns = _direct_campaigns(config)
            direct_enabled = config.enabled and bool(campaigns)
            lifecycle_enabled = (
                vip_lifecycle_feature_enabled() and config.vip_lifecycle.enabled
            )
            if not direct_enabled and not lifecycle_enabled:
                if wait(stop_event, CHECK_INTERVAL):
                    return
                continue

            delivery = None
            lifecycle_processed = False
            if (direct_enabled and lifecycle_enabled and config.vip_lifecycle.activity_model
                    and _lifecycle_turn_due(server_number, test_mode=config.vip_lifecycle.test_mode)):
                lifecycle_processed = True
                outcome = process_vip_lifecycle(
                    ctl, config.vip_lifecycle,
                    player_message_interval_sec=config.player_message_interval_sec,
                    player_message_gap_sec=config.player_message_gap_sec,
                )
                if outcome["sent"] or outcome["simulated"]:
                    if wait(stop_event, CHECK_INTERVAL):
                        return
                    continue
            if direct_enabled:
                online_players = _online_players(ctl)
                active_sessions = _active_sessions(set(online_players), server_number)
                player_count = len(online_players)
                seeding_config = (
                    AutoModSeedingUserConfig.load_from_db()
                    if any(campaign.pause_during_seeding for campaign in campaigns)
                    else None
                )
                enqueue_eligible_deliveries(
                    campaigns=campaigns,
                    online_players=online_players,
                    active_sessions=active_sessions,
                    server_number=server_number,
                    player_count=player_count,
                    seeding_config=seeding_config,
                    now=now,
                )
                delivery = claim_next_delivery(
                    config=config,
                    campaigns=all_campaigns,
                    online_players=online_players,
                    active_sessions=active_sessions,
                    player_count=player_count,
                    seeding_config=seeding_config,
                    server_number=server_number,
                    now=now,
                )
            if delivery:
                try:
                    formatted = format_direct_message(
                        ctl, campaign_id=delivery["campaign_id"], source=delivery["message"],
                        translations=delivery.get("translations"), player_id=delivery["player_id"],
                        player_name=delivery["player_name"],
                    )
                    success = ctl.message_player_info(
                        delivery["player_id"],
                        formatted,
                        by=f"Campaign: {delivery['campaign_title'] or delivery['campaign_id']}",
                        player_name=delivery["player_name"],
                    )
                    if success is False:
                        raise MessageRejected("RCON rejected the player message")
                    if success is not True:
                        raise RuntimeError("RCON did not confirm the player message")
                except Exception as exc:
                    logger.exception(
                        "Unable to deliver campaign %s to %s",
                        delivery["campaign_id"],
                        delivery["player_id"],
                    )
                    finish_delivery(
                        delivery["id"],
                        success=False,
                        now=datetime.utcnow(),
                        error=str(exc),
                        uncertain=not isinstance(exc, MessageRejected),
                    )
                else:
                    finish_delivery(
                        delivery["id"], success=True, now=datetime.utcnow(),
                        sent_message=str(formatted),
                    )
            elif lifecycle_enabled and not lifecycle_processed:
                # When a direct slot is unused, VIP may use it immediately.
                process_vip_lifecycle(
                    ctl,
                    config.vip_lifecycle,
                    player_message_interval_sec=config.player_message_interval_sec,
                    player_message_gap_sec=config.player_message_gap_sec,
                )

        except Exception:
            logger.exception("Campaign player-message loop failed")
        if wait(stop_event, CHECK_INTERVAL):
            return
