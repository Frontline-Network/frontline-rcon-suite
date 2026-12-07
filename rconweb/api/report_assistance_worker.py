"""Live-report priority; reserve before inference; no replay after uncertain HTTP."""

import logging
import time

from sqlalchemy import select

from api.discord_capabilities import decrypt_capability
from api.models import DiscordReportIntegration
from rcon import report_admin as admin, report_assistance as service
from rcon.models import AdminIncident, AdminIncidentEvent
from rcon.report_assistance_actions import collect
from rcon.report_assistance_contract import AssistanceRequest

logger = logging.getLogger(__name__)


def process_one(http):
    integration = DiscordReportIntegration.objects.filter(pk=1, enabled=True).first()
    if (
        not integration
        or not integration.service_url
        or not integration.outbound_capability_ciphertext
    ):
        return False
    now = time.time()
    with admin.enter_session() as sess:
        event = sess.scalar(
            select(AdminIncidentEvent)
            .join(AdminIncident)
            .where(
                AdminIncident.status == "new",
                AdminIncident.assigned_to.is_(None),
                AdminIncidentEvent.event_type == "report_assistance",
                AdminIncidentEvent.payload["status"].as_string() == "queued_ai",
            )
            .order_by(AdminIncidentEvent.id)
            .limit(1)
        )
        if not event:
            return False
        server, eid = event.incident.server_number, event.id
        admin.votes.lock(sess, server)
        sess.refresh(event)
        sess.refresh(event.incident)
        cfg = service.config(sess, server)
        p = event.payload
        if p.get("next_attempt_at", 0) > now:
            return False
        if not service.valid(sess, event, cfg) or p.get("status") != "queued_ai":
            return False
        if now - p["request_at"] > 60 or p["calls"] >= cfg.max_model_calls:
            service.handoff(event, "KI-Zeit- oder Aufrufgrenze erreicht.")
            return True
        ai = dict(integration.ai_config or {})
        provider, model = ai.get("provider"), ai.get("ai_model")
        api_key = (
            decrypt_capability(integration.ai_api_key_ciphertext)
            if provider == "api_key" and integration.ai_api_key_ciphertext
            else None
        )
        if (
            provider not in {"api_key", "codex"}
            or not model
            or (provider == "api_key" and not api_key)
        ):
            service.handoff(event, "KI-Anbindung nicht verfügbar.")
            return True
        evidence = collect(sess, event, now)
        job = AssistanceRequest(
            installation_id=str(integration.installation_id),
            request_id=f"{event.incident_id}:{p['turn']}",
            incident_id=event.incident_id,
            server_number=server,
            messages=p["messages"],
            evidence=evidence,
            profile=cfg.profile,
            ai_provider=provider,
            ai_model=model,
            api_key=api_key,
        )
        event.payload = {
            **p,
            "status": "sending",
            "calls": p["calls"] + 1,
            "evidence": evidence,
        }
    busy, decision = False, None
    try:
        response = http.post(
            integration.service_url.rstrip("/") + "/v1/report-assistance",
            headers={
                "Authorization": "Bearer "
                + decrypt_capability(integration.outbound_capability_ciphertext)
            },
            json={**job.model_dump(), "api_key": api_key},
            timeout=(3, 45),
            allow_redirects=False,
        )
        busy = (
            response.status_code == 429
            and response.json().get("detail") == "assistance_not_started_busy"
        )
        if not busy:
            response.raise_for_status()
            decision = response.json()["decision"]
    except Exception as exc:
        logger.warning("Report assistance unavailable: %s", type(exc).__name__)
    with admin.enter_session() as sess:
        admin.votes.lock(sess, server)
        event = sess.get(AdminIncidentEvent, eid)
        if (
            not event
            or not service.valid(sess, event, service.config(sess, server))
            or event.payload.get("status") != "sending"
        ):
            return True
        if busy:
            event.payload = {
                **event.payload,
                "status": "queued_ai",
                "calls": event.payload["calls"] - 1,
                "next_attempt_at": time.time() + 2,
            }
        elif decision is None:
            service.handoff(
                event, "KI-Ergebnis nicht sicher verfügbar; Admin-Prüfung erforderlich."
            )
        else:
            try:
                service.apply_decision(sess, event, decision, time.time())
            except ValueError:
                service.handoff(
                    event, "Ungültiges KI-Ergebnis; Admin-Prüfung erforderlich."
                )
    return True
