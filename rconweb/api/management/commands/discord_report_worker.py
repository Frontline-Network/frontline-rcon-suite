"""Reliable CRCON incident outbox for the centrally hosted Discord service."""

from __future__ import annotations

import hashlib
import os
import time
from threading import Thread
from datetime import datetime, timedelta, timezone

import requests
from django.core.management.base import BaseCommand, CommandError
from sqlalchemy import and_, or_, select, func
from sqlalchemy.orm import aliased

from api.discord_capabilities import decrypt_capability
from api.models import DiscordReportIntegration
from rcon.incident_settings import ai_moderation_enabled, discord_reports_enabled
from rcon.discord_delivery import EventPacer, retry_after_seconds
from rcon.models import (
    AdminIncidentDiscordDelivery,
    AdminIncidentEvent,
    ModerationAnalysisRecord,
    ModerationCandidateOutbox,
    enter_session,
)
from rcon.moderation import (
    IncidentEventEnvelope,
    ModerationAnalysis,
    ModerationAnalysisJobEnvelope,
    PlayerNameAnalysisBatchEnvelope,
)
from rcon.moderation_candidates import (
    next_player_name_batch_at,
    player_name_batch_window_is_open,
)


def _server_label(server_number: int) -> tuple[str, str]:
    suffix = "" if server_number == 1 else f"_{server_number}"
    name = os.getenv(f"HLL_SERVER_NAME{suffix}") or f"CRCON Server {server_number}"
    raw_game = (os.getenv(f"HLL_GAME{suffix}") or "hll").strip().lower()
    game = "hll_vietnam" if raw_game in {"hllv", "hll_vietnam", "vietnam"} else "hll"
    return name[:255], game


def _newer_layout():
    newer = aliased(AdminIncidentEvent)
    return (
        select(func.max(newer.id))
        .where(
            newer.incident_id == AdminIncidentEvent.incident_id,
            newer.event_type == "assistance_layout",
            newer.id > AdminIncidentEvent.id,
        )
        .correlate(AdminIncidentEvent)
        .scalar_subquery()
    )


def _coalesce_layouts(session, since, now):
    """Keep the journal; retire only obsolete presentation deliveries."""
    rows = session.execute(
        select(AdminIncidentEvent, AdminIncidentDiscordDelivery, _newer_layout())
        .outerjoin(
            AdminIncidentDiscordDelivery,
            AdminIncidentDiscordDelivery.event_id == AdminIncidentEvent.id,
        )
        .where(
            AdminIncidentEvent.created_at >= since,
            AdminIncidentEvent.event_type == "assistance_layout",
            _newer_layout().is_not(None),
            AdminIncidentDiscordDelivery.delivered_at.is_(None),
        )
        .order_by(AdminIncidentEvent.id)
        .limit(500)
        .with_for_update(of=AdminIncidentEvent, skip_locked=True)
    ).all()
    for event, delivery, latest in rows:
        if delivery is None:
            delivery = AdminIncidentDiscordDelivery(
                event_id=event.id, next_attempt_at=now
            )
            session.add(delivery)
        delivery.delivered_at = now
        delivery.updated_at = now
        delivery.last_error = f"superseded_layout:{latest}"
    session.commit()
    return len(rows)


class Command(BaseCommand):
    help = "Deliver complete incident events to the Frontline Discord service"
    # This long-running worker never serves Django URLs. Running the default
    # system checks imports the complete API/view graph and keeps it resident.
    requires_system_checks = []

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._http = requests.Session()

    def _post_after_commit(self, session, url: str, **kwargs):
        """Never hold a SQL transaction while waiting on the broker or AI."""

        session.commit()
        return self._http.post(url, **kwargs)

    def add_arguments(self, parser):
        parser.add_argument(
            "--events-only",
            action="store_true",
            help="Deliver incident events without processing AI moderation jobs",
        )
        parser.add_argument(
            "--moderation-only",
            action="store_true",
            help="Process AI moderation jobs without delivering incident events",
        )

    @staticmethod
    def _poll_intervals(*, moderation_only: bool) -> tuple[float, float]:
        active = max(
            0.1,
            float(os.getenv("DISCORD_WORKER_ACTIVE_POLL_SECONDS", "0.25")),
        )
        idle_default = "10" if moderation_only else "1"
        idle = max(
            active,
            float(os.getenv("DISCORD_WORKER_IDLE_POLL_SECONDS", idle_default)),
        )
        return active, idle

    def handle(self, *args, **options):
        events_only = bool(options.get("events_only"))
        moderation_only = bool(options.get("moderation_only"))
        if events_only and moderation_only:
            raise CommandError(
                "--events-only and --moderation-only cannot be used together"
            )
        if not moderation_only and discord_reports_enabled():
            # Both the combined deployment and the standalone Discord worker
            # use this events loop. AI latency must never block report delivery.
            from api.report_reason_worker import run as reason_loop

            Thread(target=reason_loop, name="report-reason", daemon=True).start()
            from api.voice_player_worker import run as player_loop
            Thread(target=player_loop, name="voice-player-delivery", daemon=True).start()
            if os.getenv("FRONTLINE_VOICE_REPORT_SERVERS", "").strip():
                from api.voice_translation_worker import run as translation_loop

                Thread(target=translation_loop, name="voice-translation", daemon=True).start()
        active_sleep, maximum_idle_sleep = self._poll_intervals(
            moderation_only=moderation_only
        )
        sleep_seconds = active_sleep
        self.stdout.write(
            "CRCON Discord outbox worker started "
            f"(events={not moderation_only}, moderation={not events_only})"
        )
        while True:
            try:
                delivered = self._deliver_batch(
                    deliver_events=not moderation_only,
                    deliver_moderation=not events_only,
                )
            except Exception as exc:
                # Never include payloads or capabilities in worker logs.
                self.stderr.write(
                    f"Discord outbox iteration failed: {type(exc).__name__}"
                )
                delivered = 0
            if delivered:
                sleep_seconds = active_sleep
            else:
                sleep_seconds = min(maximum_idle_sleep, sleep_seconds * 2)
            time.sleep(sleep_seconds)

    def _deliver_batch(
        self, *, deliver_events: bool = True, deliver_moderation: bool = True
    ) -> int:
        if not discord_reports_enabled():
            return 0
        integration = DiscordReportIntegration.objects.filter(
            pk=1, enabled=True
        ).first()
        if (
            integration is None
            or not integration.service_url
            or not integration.outbound_capability_ciphertext
        ):
            return 0
        capability = decrypt_capability(integration.outbound_capability_ciphertext)
        now = datetime.now(tz=timezone.utc)
        delivery_started_at = integration.delivery_started_at
        if delivery_started_at is None:
            # Safe upgrade path for installations paired before the cut-over
            # field existed: do not replay their complete incident history.
            integration.delivery_started_at = now
            integration.save(update_fields=["delivery_started_at", "updated_at"])
            return 0
        delivered_count = 0
        with enter_session() as session:
            incident_context_by_id = {}
            rows = []
            if deliver_events:
                _coalesce_layouts(session, delivery_started_at, now)
                rows = session.execute(
                    select(AdminIncidentEvent, AdminIncidentDiscordDelivery)
                    .outerjoin(
                        AdminIncidentDiscordDelivery,
                        AdminIncidentDiscordDelivery.event_id
                        == AdminIncidentEvent.id,
                    )
                    .where(
                        AdminIncidentEvent.created_at >= delivery_started_at,
                        AdminIncidentEvent.event_type != "action_started",
                        or_(
                            AdminIncidentEvent.event_type != "assistance_layout",
                            _newer_layout().is_(None),
                        ),
                        or_(
                            AdminIncidentDiscordDelivery.id.is_(None),
                            and_(
                                AdminIncidentDiscordDelivery.delivered_at.is_(None),
                                AdminIncidentDiscordDelivery.next_attempt_at <= now,
                            ),
                        ),
                    )
                    # Backfills must not stand ahead of a new report or action.
                    .order_by(
                        (AdminIncidentEvent.event_type == "assistance_layout").asc(),
                        AdminIncidentEvent.id.asc(),
                    )
                    .limit(1)
                    .with_for_update(of=AdminIncidentEvent, skip_locked=True)
                ).all()
            for event, delivery in rows:
                if delivery is None:
                    delivery = AdminIncidentDiscordDelivery(
                        event_id=event.id, next_attempt_at=now
                    )
                    session.add(delivery)
                    session.flush()
                incident = event.incident
                incident_context = incident_context_by_id.get(incident.id)
                if incident_context is None:
                    analysis_record = session.execute(
                        select(ModerationAnalysisRecord)
                        .where(ModerationAnalysisRecord.incident_id == incident.id)
                        .order_by(ModerationAnalysisRecord.created_at.desc())
                        .limit(1)
                    ).scalar_one_or_none()
                    server_name, game = _server_label(incident.server_number)
                    analysis = None
                    if analysis_record:
                        analysis = ModerationAnalysis.model_validate(
                            analysis_record.analysis
                        )
                    incident_payload = incident.to_dict(include_events=True)
                    from rcon.report_assistance import config as assistance_config, summary as assistance_summary
                    assistance_cfg = assistance_config(session, incident.server_number)
                    assistance = assistance_summary(incident)
                    if assistance:
                        incident_payload["assistance"] = assistance
                        assistance_event = next(e for e in incident.events if e.event_type == "report_assistance")
                        incident_payload["case_evidence"] = assistance_event.payload.get("evidence", [])
                    if assistance_cfg.forum_enabled:
                        incident_payload["case_forum"] = {"enabled": True,
                            "forum_id": assistance_cfg.forum_id, "tags": assistance_cfg.forum_tags}
                    if not incident_payload.get("case_evidence"):
                        assessment = (incident_payload.get("report_admin") or {}).get("assessment") or {}
                        incident_payload["case_evidence"] = [{"id": f.get("log_id") or "live", "observed_at": f.get("at"),
                            "text": f.get("body") or f"{f.get('type')}: {f.get('name')} → {f.get('victim_name')} ({f.get('weapon') or ''})"}
                            for f in assessment.get("timeline", [])[:30]]
                    incident_payload["moderation_policy"] = integration.policy or {}
                    ai_config = dict(integration.ai_config or {})
                    if not ai_moderation_enabled():
                        ai_config.update(
                            reports_enabled=False,
                            chat_enabled=False,
                            names_enabled=False,
                        )
                    incident_payload["ai_config"] = ai_config
                    incident_payload["discord_language"] = integration.language
                    incident_payload["admin_notification_role_ids"] = integration.moderator_role_ids or []
                    incident_payload["allowed_actions"] = (
                        integration.allowed_actions or []
                    )
                    incident_payload["discord_moderation_ready"] = bool(
                        integration.moderator_role_ids
                    )
                    if analysis_record:
                        incident_payload["analysis_id"] = analysis_record.id
                    incident_context = (
                        server_name,
                        game,
                        analysis,
                        incident_payload,
                    )
                    incident_context_by_id[incident.id] = incident_context
                server_name, game, analysis, incident_payload = incident_context
                assistance = incident_payload.get("assistance") or {}
                if assistance.get("duplicate_of"):
                    delivery.delivered_at = now
                    delivery.updated_at = now
                    continue
                if assistance.get("intent") == "pending" and assistance.get("status") not in {"waiting_admin", "cancelled"}:
                    # Preserve the event until classification: routine help must
                    # not create a moderation case merely by racing the model.
                    delivery.next_attempt_at = now + timedelta(seconds=2)
                    continue
                if assistance.get("intent") == "help" and assistance.get("status") not in {"waiting_admin", "cancelled"} and incident.status != "claimed":
                    delivery.delivered_at = now
                    delivery.updated_at = now
                    continue
                envelope = IncidentEventEnvelope(
                    installation_id=str(integration.installation_id),
                    event_id=event.id,
                    event_type=event.event_type,
                    incident_id=incident.id,
                    incident_revision=incident.revision,
                    occurred_at=event.created_at,
                    server_number=incident.server_number,
                    server_name=server_name,
                    game=game,
                    incident=incident_payload,
                    analysis=analysis,
                )
                session.commit()
                pacer = EventPacer(integration.installation_id)
                token = pacer.acquire()
                if token is None:
                    break
                cooldown = 0
                local_only = False
                try:
                    response = self._post_after_commit(
                        session,
                        f"{integration.service_url.rstrip('/')}/v1/events",
                        headers={
                            "Authorization": f"Bearer {capability}",
                            "Idempotency-Key": (
                                f"{integration.installation_id}:{event.id}"
                            ),
                        },
                        json=envelope.model_dump(mode="json"),
                        timeout=30 if incident_payload.get("case_forum") else 10,
                    )
                    response.raise_for_status()
                except requests.RequestException as exc:
                    delivery.attempts += 1
                    delivery.last_error = (
                        f"{type(exc).__name__}:status="
                        f"{getattr(exc.response, 'status_code', None)}"
                    )[:500]
                    if getattr(exc.response, "status_code", None) == 429:
                        cooldown = retry_after_seconds(exc.response)
                    delivery.next_attempt_at = datetime.now(tz=timezone.utc) + timedelta(
                        seconds=cooldown or min(300, 2 ** min(delivery.attempts, 8))
                    )
                else:
                    try:
                        acknowledgement = response.json()
                        local_only = isinstance(acknowledgement, dict) and (
                            acknowledgement.get("cached") is True
                            or acknowledgement.get("layout_unchanged") is True
                        )
                    except ValueError:
                        pass
                    delivery.attempts += 1
                    delivery.delivered_at = now
                    delivery.last_error = None
                    delivered_count += 1
                finally:
                    pacer.finish(token, cooldown, local_only=local_only)
                delivery.updated_at = now
                session.flush()
            if not deliver_moderation or not ai_moderation_enabled():
                return delivered_count
            ai_config = {
                **{
                    "provider": "api_key",
                    "ai_model": "gpt-5.6-luna",
                    "player_name_model": "gpt-5.4-nano",
                    "chat_enabled": False,
                    "names_enabled": False,
                },
                **dict(integration.ai_config or {}),
            }
            if ai_config.get("provider") not in {"api_key", "codex"}:
                # Legacy managed configurations must not spend from the
                # central Frontline project.
                ai_config.update(
                    provider="api_key",
                    chat_enabled=False,
                    names_enabled=False,
                )
            candidate_query = select(ModerationCandidateOutbox).where(
                ModerationCandidateOutbox.delivered_at.is_(None),
                ModerationCandidateOutbox.next_attempt_at <= now,
            )
            if not bool(ai_config["chat_enabled"]):
                candidate_query = candidate_query.where(
                    ModerationCandidateOutbox.source != "ai_chat"
                )
            if not bool(ai_config["names_enabled"]) or not (
                player_name_batch_window_is_open(now)
            ):
                # Old installations may contain name retries with arbitrary
                # timestamps or may have been disabled after enqueueing. Never
                # let those bypass the current source settings and cadence.
                candidate_query = candidate_query.where(
                    ModerationCandidateOutbox.source != "ai_player_name"
                )
            candidates = list(
                session.execute(
                    candidate_query
                    .order_by(ModerationCandidateOutbox.created_at.asc())
                    .limit(50)
                )
                .scalars()
            )
            provider = str(ai_config["provider"])
            api_key = None
            if provider == "api_key" and integration.ai_api_key_ciphertext:
                api_key = decrypt_capability(integration.ai_api_key_ciphertext)

            def build_job(candidate):
                return ModerationAnalysisJobEnvelope(
                    installation_id=str(integration.installation_id),
                    job_id=candidate.id,
                    source=candidate.source,
                    server_number=candidate.server_number,
                    player_id=candidate.player_id,
                    player_name=candidate.player_name,
                    candidate_text=candidate.candidate_text,
                    matched_rule_ids=candidate.matched_rule_ids,
                    policy=candidate.policy,
                    shadow_only=candidate.shadow_only,
                    ai_provider=provider,
                    ai_model=str(ai_config["ai_model"]),
                    player_name_model=str(ai_config["player_name_model"]),
                    api_key=api_key,
                    created_at=candidate.created_at,
                )

            name_candidates = [
                item for item in candidates if item.source == "ai_player_name"
            ]
            if name_candidates:
                if provider == "api_key" and not api_key:
                    for candidate in name_candidates:
                        candidate.attempts += 1
                        candidate.last_error = "api_key_not_configured"
                        candidate.next_attempt_at = next_player_name_batch_at(now)
                else:
                    batch = PlayerNameAnalysisBatchEnvelope(
                        installation_id=str(integration.installation_id),
                        jobs=[build_job(candidate) for candidate in name_candidates],
                    )
                    batch_fingerprint = hashlib.sha256(
                        ":".join(item.id for item in name_candidates).encode("utf-8")
                    ).hexdigest()
                    try:
                        response = self._post_after_commit(
                            session,
                            (
                                f"{integration.service_url.rstrip('/')}"
                                "/v1/player-name-analysis-batches"
                            ),
                            headers={
                                "Authorization": f"Bearer {capability}",
                                "Idempotency-Key": (
                                    f"{integration.installation_id}:names:"
                                    f"{batch_fingerprint}"
                                ),
                            },
                            json=batch.model_dump(mode="json"),
                            timeout=180,
                        )
                        response.raise_for_status()
                    except requests.RequestException as exc:
                        for candidate in name_candidates:
                            candidate.attempts += 1
                            candidate.last_error = (
                                f"{type(exc).__name__}:status="
                                f"{getattr(exc.response, 'status_code', None)}"
                            )[:500]
                            # A failed batch is retried in the next window rather
                            # than generating repeated model turns immediately.
                            candidate.next_attempt_at = next_player_name_batch_at(now)
                    else:
                        for candidate in name_candidates:
                            candidate.attempts += 1
                            candidate.delivered_at = now
                            candidate.last_error = None
                            delivered_count += 1
                session.flush()

            for candidate in (
                item for item in candidates if item.source != "ai_player_name"
            ):
                if provider == "api_key" and not api_key:
                    candidate.attempts += 1
                    candidate.last_error = "api_key_not_configured"
                    candidate.next_attempt_at = now + timedelta(minutes=5)
                    session.flush()
                    continue
                job = build_job(candidate)
                try:
                    response = self._post_after_commit(
                        session,
                        f"{integration.service_url.rstrip('/')}/v1/analysis-jobs",
                        headers={
                            "Authorization": f"Bearer {capability}",
                            "Idempotency-Key": (
                                f"{integration.installation_id}:analysis:{candidate.id}"
                            ),
                        },
                        json=job.model_dump(mode="json"),
                        timeout=20,
                    )
                    response.raise_for_status()
                except requests.RequestException as exc:
                    candidate.attempts += 1
                    candidate.last_error = (
                        f"{type(exc).__name__}:status="
                        f"{getattr(exc.response, 'status_code', None)}"
                    )[:500]
                    candidate.next_attempt_at = now + timedelta(
                        seconds=min(300, 2 ** min(candidate.attempts, 8))
                    )
                else:
                    candidate.attempts += 1
                    candidate.delivered_at = now
                    candidate.last_error = None
                    delivered_count += 1
                session.flush()
        return delivered_count
