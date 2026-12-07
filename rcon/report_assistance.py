"""Server-owned report dialogue and outbox; AI results are only proposals.

Every network attempt is reserved durably. Missing answers, reconnects and
uncertain deliveries hand off to admins and never resolve or punish a player.
"""

import time
import math
from datetime import datetime, timezone

from sqlalchemy import select, and_

from rcon import report_admin as admin
from rcon.models import AdminIncident, AdminIncidentEvent, UserConfig
from rcon.report_assistance_contract import AssistanceDecision
from rcon.user_config.report_assistance import ReportAssistanceUserConfig as Config

ACTOR = "system:report-assistance"
QUESTIONS = {
    "target": (
        "Welchen Spieler meinst du? Bitte nenne den Spielernamen im Chat.",
        "Which player do you mean? Please reply with the player name in chat.",
        "De quel joueur s’agit-il ? Indique son nom dans le chat.",
    ),
    "time": (
        "Wann ist der Vorfall ungefähr passiert? Bitte antworte im Chat.",
        "About when did this happen? Please reply in chat.",
        "Quand l’incident s’est-il produit environ ? Réponds dans le chat.",
    ),
    "details": (
        "Was ist genau passiert? Bitte beschreibe den Vorfall kurz im Chat.",
        "What exactly happened? Please briefly describe the incident in chat.",
        "Que s’est-il passé exactement ? Décris brièvement l’incident dans le chat.",
    ),
}


def key(server):
    return f"{server}_ReportAssistanceUserConfig"


def config(sess, server):
    row = sess.scalar(select(UserConfig).where(UserConfig.key == key(server)))
    return Config.model_validate(row.value) if row else Config()


def journal(incident, kind, **payload):
    event = AdminIncidentEvent(
        actor=ACTOR,
        event_type=kind,
        payload=payload,
        created_at=datetime.now(timezone.utc),
    )
    incident.events.append(event)
    return event


def change(event, status, **updates):
    event.payload = {
        **event.payload,
        **updates,
        "status": status,
        "updated_at": time.time(),
    }
    if status == "cancelled":
        for message in event.incident.events:
            if message.event_type == "assistance_message" and message.payload.get(
                "status"
            ) in {"pending", "private_pending"}:
                message.payload = {**message.payload, "status": "cancelled"}
    journal(
        event.incident,
        "assistance_status",
        status=status,
        text=event.payload.get("summary", ""),
    )


def enqueue(sess, incident, context, now):
    cfg = config(sess, incident.server_number)
    if not cfg.enabled or incident.source not in {"chat", "manual"}:
        return False
    # Legacy Discord voice intake retains its tested ownership and reply forms.
    if admin.voice_reports.discord_intake(incident, context):
        return False
    stamp = (context or {}).get("event_time")
    recent = (
        type(stamp) in {int, float} and math.isfinite(stamp) and 0 <= now - stamp <= 30
    )
    # Bind to the actual game event, including reconnects during log delivery.
    token = (
        admin.session_token(sess, incident.server_number, incident.reporter_id, stamp)
        if recent
        else None
    )
    players = (context or {}).get("players")
    players = (
        [p for p in players if isinstance(p, dict)] if isinstance(players, list) else []
    )
    event = journal(
        incident,
        "report_assistance",
        status="queued_ai",
        category="other",
        profile_digest=cfg.approved_digest,
        config=cfg.model_dump(),
        reporter_session=token,
        round_id=(context or {}).get("round_id"),
        created_at=stamp if recent else now,
        updated_at=now,
        original_players=[
            {
                k: p[k]
                for k in (
                    "player_id",
                    "name",
                    "player_name",
                    "team",
                    "role",
                    "unit_name",
                    "unit_id",
                    "online",
                )
                if k in p
            }
            for p in players
        ][:150],
        request_at=now,
        calls=0,
        questions=0,
        turn=0,
        intent="pending",
        evidence=[],
        messages=[{"role": "player", "text": incident.raw_message}],
        summary="Meldung wird geprüft.",
    )
    queue_message(
        event,
        "Deine Meldung ist angekommen. Ich prüfe sie und melde mich bei Rückfragen. / Report received; I will keep you informed.",
        "receipt",
    )
    if not recent or not admin.valid_context(context, now):
        event.payload = {**event.payload, "intent": "report"}
        handoff(
            event,
            "Ursprünglicher Meldezeitpunkt oder Live-Kontext nicht frisch bestätigt; manuell prüfen.",
        )
    return True


def queue_message(event, text, purpose):
    message = journal(
        event.incident,
        "assistance_message",
        text=str(text)[:500],
        purpose=purpose,
        status="pending",
        state_id=event.id,
        reporter_session=event.payload.get("reporter_session"),
        template_version="report-assistance-1",
        turn=event.payload.get("turn", 0),
    )
    discord_id = (event.incident.reporter_context or {}).get("voice_discord_id")
    if discord_id and not event.payload.get("reporter_session"):
        from sqlalchemy.orm import object_session
        from rcon.voice_player_store import VoicePlayerDelivery

        sess = object_session(event)
        sess.flush()
        message.payload = {**message.payload, "status": "private_pending"}
        sess.add(
            VoicePlayerDelivery(
                incident_id=event.incident_id,
                discord_id=discord_id,
                kind=f"assist:{message.id}",
                done=False,
                attempts=0,
                due=datetime.now(timezone.utc),
                payload={
                    "assistance_message_id": message.id,
                    "text": text,
                    "question": False,
                    "send_dm": False,
                    "server_number": event.incident.server_number,
                },
            )
        )
    return message


def handoff(event, reason):
    if event.payload.get("status") == "waiting_admin":
        return
    change(
        event,
        "waiting_admin",
        summary=reason,
        next_step="Admin prüft den Fall.",
        waiting_since=time.time(),
    )
    queue_message(
        event,
        "Deine Meldung bleibt offen und wartet auf einen Admin. Aktuell gibt es noch kein Ergebnis. / Your report is open and waiting for an admin.",
        "waiting_admin",
    )


def state(incident):
    return next(
        (e for e in incident.events if e.event_type == "report_assistance"), None
    )


def valid(sess, event, cfg):
    i, p = event.incident, event.payload
    return (
        cfg.enabled
        and cfg.approved_digest == p.get("profile_digest")
        and cfg.model_dump() == p.get("config")
        and i.status == "new"
        and not i.assigned_to
    )


def summary(incident):
    event = state(incident)
    if not event:
        return None
    return {
        k: event.payload.get(k)
        for k in (
            "status",
            "category",
            "intent",
            "summary",
            "next_step",
            "uncertainties",
            "questions",
            "duplicate_of",
        )
    }


def apply_decision(sess, event, decision, now):
    decision = AssistanceDecision.model_validate(decision)
    cfg = config(sess, event.incident.server_number)
    if not valid(sess, event, cfg) or event.payload.get("status") != "sending":
        return False
    p = event.payload
    journal(
        event.incident,
        "assistance_analysis",
        **decision.model_dump(),
        profile_digest=cfg.approved_digest,
    )
    event.payload = {
        **p,
        "category": decision.category,
        "intent": decision.intent,
        "summary": decision.summary,
        "uncertainties": decision.uncertainties,
    }
    if (
        decision.intent == "report"
        and event.incident.target_id
        and not p.get("warning")
    ):
        previous = sess.scalar(
            select(AdminIncidentEvent)
            .join(AdminIncident)
            .where(
                AdminIncident.server_number == event.incident.server_number,
                AdminIncident.target_id == event.incident.target_id,
                AdminIncident.status.in_(["new", "claimed"]),
                AdminIncident.id != event.incident_id,
                AdminIncident.created_at >= admin.utc(now - 600),
                AdminIncidentEvent.event_type == "report_assistance",
                AdminIncidentEvent.payload["category"].as_string() == decision.category,
                AdminIncidentEvent.payload["status"].as_string() != "duplicate",
            )
            .order_by(AdminIncidentEvent.id)
            .limit(1)
        )
        if previous:
            journal(
                previous.incident,
                "duplicate_report",
                text=event.incident.raw_message,
                source_incident_id=event.incident_id,
                allegation_only=True,
            )
            change(
                event,
                "duplicate",
                duplicate_of=previous.incident_id,
                summary="Mit bestehendem Fall verknüpft; keine zusätzliche Maßnahme.",
            )
            queue_message(
                event,
                "Dazu gibt es bereits einen offenen Fall. Deine Meldung wurde ergänzt; sie ist kein zusätzlicher Beweis. / Your report was added to an existing open case.",
                "duplicate",
            )
            return True
    # Shadow runs publish their proposal and leave all actions to a moderator.
    if cfg.mode == "shadow":
        handoff(event, "Vorschau der Assistenz: " + decision.summary)
    elif decision.next_step == "delegate" and decision.category in {
        "communication",
        "teamkills",
    }:
        # Runtime obtains fresh context before delegating, never the AI worker.
        change(event, "delegate_pending")
    elif decision.next_step == "answer" and decision.intent == "help":
        knowledge = {e.id: e for e in cfg.profile.public_knowledge}
        if (
            decision.uncertainties
            or len(decision.knowledge_refs) != 1
            or decision.knowledge_refs[0] not in knowledge
        ):
            handoff(event, "Keine eindeutig freigegebene Antwort vorhanden.")
        else:
            answer = knowledge[decision.knowledge_refs[0]].answer
            if len(answer) > 500:
                handoff(event, "Freigegebene Antwort zu lang für die Spielnachricht.")
            else:
                change(event, "awaiting_delivery")
                queue_message(event, answer, "answer")
    elif decision.next_step == "ask" and decision.question_kind in QUESTIONS:
        if p.get("questions", 0) >= cfg.max_questions or (
            not p.get("reporter_session")
            and not (event.incident.reporter_context or {}).get("voice_discord_id")
        ):
            handoff(
                event,
                "Rückfragen ausgeschöpft oder Spielersitzung nicht sicher zuordenbar.",
            )
        else:
            # One active question per player/server, including the legacy voice flow.
            same_reporter = (
                AdminIncident.reporter_id == event.incident.reporter_id
                if event.incident.reporter_id
                else and_(
                    AdminIncident.reporter_id.is_(None),
                    AdminIncident.reporter_context["voice_discord_id"].as_string()
                    == (event.incident.reporter_context or {}).get("voice_discord_id"),
                )
            )
            competing = sess.scalar(
                select(AdminIncidentEvent.id)
                .join(AdminIncident)
                .where(
                    AdminIncident.server_number == event.incident.server_number,
                    same_reporter,
                    AdminIncident.status == "new",
                    AdminIncidentEvent.id != event.id,
                    AdminIncidentEvent.event_type == "report_assistance",
                    AdminIncidentEvent.payload["status"]
                    .as_string()
                    .in_(["awaiting_delivery", "awaiting_answer"]),
                )
                .limit(1)
            )
            if competing or (
                event.incident.reporter_id
                and admin.voice_reports._open_pc_questions(
                    sess,
                    event.incident.server_number,
                    event.incident.reporter_id,
                    now,
                    now,
                )
            ):
                handoff(
                    event,
                    "Weitere offene Rückfrage; keine mehrdeutige Antwortzuordnung.",
                )
            else:
                change(event, "awaiting_delivery", questions=p.get("questions", 0) + 1)
                from rcon.voice_language import preferred_language

                locale = (event.incident.reporter_context or {}).get(
                    "voice_locale"
                ) or preferred_language(sess, game_id=event.incident.reporter_id)
                # Player-facing questions cannot expose internal policy or
                # evidence by copying arbitrary model output into a game DM.
                labels = QUESTIONS[decision.question_kind]
                question = labels[{"de": 0, "fr": 2}.get(locale, 1)]
                if (event.incident.reporter_context or {}).get(
                    "voice_discord_id"
                ) and not p.get("reporter_session"):
                    question = (
                        question.replace(" im Chat", "")
                        .replace(" in chat", "")
                        .replace(" dans le chat", "")
                    )
                queue_message(event, question, "question")
    elif decision.next_step in {"propose_warning", "propose_kick"}:
        # Execution happens only in the server tick with freshly read evidence.
        change(event, "action_pending", proposal=decision.model_dump())
    else:
        handoff(event, decision.summary or "Manuelle Prüfung erforderlich.")
    return True


def handle_chat(api, log, server):
    from rcon.leadership_vote.domain import event_time

    text = str(log.get("sub_content") or "").strip()
    if not text or text.startswith("!"):
        return False  # Existing commands remain owned by their original handlers.
    pid, stamp, now = str(log.get("player_id_1") or ""), event_time(log), time.time()
    if not isinstance(stamp, (int, float)):
        return False
    with admin.enter_session() as sess:
        if not config(sess, server).enabled:
            return False
        admin.votes.lock(sess, server)
        events = sess.scalars(
            select(AdminIncidentEvent)
            .join(AdminIncident)
            .where(
                AdminIncident.server_number == server,
                AdminIncident.reporter_id == pid,
                AdminIncident.status == "new",
                AdminIncident.assigned_to.is_(None),
                AdminIncidentEvent.event_type == "report_assistance",
                AdminIncidentEvent.payload["status"].as_string() == "awaiting_answer",
            )
        ).all()
        if len(events) != 1:
            return False
        event = events[0]
        p = event.payload
        cfg = config(sess, server)
        if (
            not valid(sess, event, cfg)
            or not p.get("question_sent_at")
            or not p["question_sent_at"] <= stamp <= now
            or now > p.get("deadline", 0)
            or admin.session_token(sess, server, pid, stamp)
            != p.get("reporter_session")
        ):
            return False
        journal(event.incident, "assistance_reply", text=text[:2000], observed_at=stamp)
        change(
            event,
            "queued_ai",
            messages=[*p["messages"], {"role": "player", "text": text[:2000]}][-12:],
            turn=p["turn"] + 1,
            request_at=now,
        )
        return True


def private_reply(sess, incident, actor, text, now, question_id):
    event = state(incident)
    from rcon.voice_language import linked_game_id

    owns = str(
        (incident.reporter_context or {}).get("voice_discord_id")
    ) == actor or bool(
        incident.source == "chat"
        and incident.reporter_id
        and linked_game_id(sess, actor) == incident.reporter_id
    )
    if (
        not owns
        or not event
        or not valid(sess, event, config(sess, incident.server_number))
        or str(event.payload.get("question_message_id")) != str(question_id)
        or event.payload.get("status") != "awaiting_answer"
        or now > event.payload.get("deadline", 0)
    ):
        raise ValueError("No open question for this player")
    p = event.payload
    journal(
        incident, "assistance_reply", text=text[:2000], observed_at=now, route="discord"
    )
    change(
        event,
        "queued_ai",
        messages=[*p["messages"], {"role": "player", "text": text[:2000]}][-12:],
        turn=p["turn"] + 1,
        request_at=now,
    )


def private_receipt(sess, message_id, sent):
    message = sess.get(AdminIncidentEvent, message_id)
    if not message or message.payload.get("status") != "private_pending":
        return
    event = state(message.incident)
    cfg = config(sess, message.incident.server_number)
    message.payload = {
        **message.payload,
        "status": "sent" if sent else "unknown",
        "sent_at": time.time() if sent else None,
    }
    journal(
        message.incident,
        "assistance_delivery",
        text=message.payload["text"],
        status=message.payload["status"],
        message_id=message.id,
        route="discord",
        purpose=message.payload["purpose"],
    )
    if not valid(sess, event, cfg):
        return
    if not sent:
        handoff(event, "Private Nachricht nicht zugestellt; Fall bleibt offen.")
    elif message.payload["purpose"] == "question":
        now = time.time()
        change(
            event,
            "awaiting_answer",
            question_sent_at=now,
            question_message_id=message.id,
            deadline=now + cfg.response_seconds,
            reminder_at=now + cfg.reminder_seconds,
            reminded=False,
            messages=[
                *event.payload["messages"],
                {"role": "assistant", "text": message.payload["text"]},
            ][-12:],
        )
    elif message.payload["purpose"] == "answer":
        change(event, "answered", summary="Freigegebene Hilfsantwort zugestellt.")
        event.incident.status, event.incident.resolved_at = "resolved", datetime.now(
            timezone.utc
        )
        event.incident.revision += 1


def _send_one(api, server):
    now = time.time()
    with admin.enter_session() as sess:
        admin.votes.lock(sess, server)
        message = sess.scalar(
            select(AdminIncidentEvent)
            .join(AdminIncident)
            .where(
                AdminIncident.server_number == server,
                AdminIncident.status.in_(["new", "resolved"]),
                AdminIncidentEvent.event_type == "assistance_message",
                AdminIncidentEvent.payload["status"].as_string() == "pending",
            )
            .order_by(AdminIncidentEvent.id)
            .limit(1)
        )
        if not message:
            return
        event = state(message.incident)
        p = dict(message.payload)
        if event and not message_current(event, p):
            message.payload = {**p, "status": "cancelled"}
            return
        cfg = config(sess, server)
        final_message = bool(
            event
            and p["purpose"] == "completed"
            and event.payload.get("status") == "completed"
            and message.incident.assigned_to == ACTOR
            and cfg.enabled
            and cfg.approved_digest == event.payload.get("profile_digest")
        )
        if (
            not event
            or not (valid(sess, event, cfg) or final_message)
            or not p.get("reporter_session")
            or admin.session_token(sess, server, message.incident.reporter_id, now)
            != p["reporter_session"]
        ):
            message.payload = {**p, "status": "cancelled"}
            if event:
                handoff(
                    event, "Spielersitzung nicht mehr erreichbar; Fall bleibt offen."
                )
            return
        message.payload = {**p, "status": "sending", "started_at": now}
        mid, pid, body = message.id, message.incident.reporter_id, p["text"]
    try:
        with api.without_retries():
            result = api.message_player(pid, body, by=ACTOR, save_message=False)
    except Exception:
        result = None
    sent = result is True
    with admin.enter_session() as sess:
        admin.votes.lock(sess, server)
        message = sess.get(AdminIncidentEvent, mid)
        event = state(message.incident)
        message.payload = {
            **message.payload,
            "status": "sent" if sent else "unknown",
            "sent_at": time.time() if sent else None,
        }
        journal(
            message.incident,
            "assistance_delivery",
            text=body,
            status=message.payload["status"],
            message_id=mid,
            route="game",
            purpose=p["purpose"],
        )
        if not valid(sess, event, config(sess, server)):
            return
        if not sent:
            handoff(
                event,
                "Zustellung nicht bestätigt; keine erneute oder verspätete Aktion.",
            )
        elif p["purpose"] == "question":
            cfg = config(sess, server)
            sent_at = time.time()
            change(
                event,
                "awaiting_answer",
                question_sent_at=sent_at,
                question_message_id=mid,
                deadline=sent_at + cfg.response_seconds,
                reminder_at=sent_at + cfg.reminder_seconds,
                reminded=False,
                messages=[
                    *event.payload["messages"],
                    {"role": "assistant", "text": body},
                ][-12:],
            )
        elif p["purpose"] == "answer":
            change(event, "answered", summary="Freigegebene Hilfsantwort zugestellt.")
            event.incident.status = "resolved"
            event.incident.resolved_at = datetime.now(timezone.utc)
            event.incident.revision += 1


def message_current(event, payload):
    purpose, status = payload["purpose"], event.payload.get("status")
    phases = {
        "question": {"awaiting_delivery"},
        "answer": {"awaiting_delivery"},
        "reminder": {"awaiting_answer"},
        "waiting_admin": {"waiting_admin"},
        "waiting_update": {"waiting_admin"},
        "duplicate": {"duplicate"},
        "completed": {"completed"},
    }
    if purpose in phases and status not in phases[purpose]:
        return False
    return purpose not in {"question", "answer", "reminder"} or payload.get(
        "turn"
    ) == event.payload.get("turn")


def final_message_allowed(event, cfg, purpose):
    return bool(
        purpose == "completed"
        and event.payload.get("status") == "completed"
        and event.incident.assigned_to == ACTOR
        and cfg.enabled
        and cfg.approved_digest == event.payload.get("profile_digest")
    )


def tick(api, server):
    now = time.time()
    with admin.enter_session() as sess:
        admin.votes.lock(sess, server)
        cfg = config(sess, server)
        delegated = sess.scalars(
            select(AdminIncidentEvent)
            .join(AdminIncident)
            .where(
                AdminIncident.server_number == server,
                AdminIncident.status == "new",
                AdminIncidentEvent.event_type == "report_assistance",
                AdminIncidentEvent.payload["status"].as_string() == "delegated",
            )
        ).all()
        for event in delegated:
            legacy = next(
                (e for e in event.incident.events if e.event_type == "report_admin"),
                None,
            )
            if legacy and legacy.payload.get("status") not in admin.OPEN:
                reason = (
                    legacy.payload.get("result")
                    or "Bestehende Prüfung benötigt einen Admin."
                )
                if legacy.payload.get("voice"):
                    # The existing voice engine already queued its own receipt.
                    change(event, "waiting_admin", summary=reason, waiting_since=now)
                else:
                    handoff(event, reason)
        if cfg.enabled:
            duplicates = sess.scalars(
                select(AdminIncidentEvent)
                .join(AdminIncident)
                .where(
                    AdminIncident.server_number == server,
                    AdminIncident.status == "new",
                    AdminIncidentEvent.event_type == "report_assistance",
                    AdminIncidentEvent.payload["status"].as_string() == "duplicate",
                )
            ).all()
            for duplicate in duplicates:
                parent = sess.get(AdminIncident, duplicate.payload.get("duplicate_of"))
                if parent and parent.status in {"resolved", "dismissed"}:
                    change(
                        duplicate,
                        "completed",
                        summary="Verknüpfter Fall abgeschlossen.",
                    )
                    (
                        duplicate.incident.status,
                        duplicate.incident.assigned_to,
                        duplicate.incident.resolved_at,
                    ) = ("resolved", ACTOR, admin.utc(now))
                    duplicate.incident.revision += 1
                    queue_message(
                        duplicate,
                        "Der zugehörige Fall wurde durch einen Admin oder einen bestätigten Ablauf abgeschlossen. Danke für deine Mithilfe. / The linked case has been closed. Thank you for your report.",
                        "completed",
                    )
        events = sess.scalars(
            select(AdminIncidentEvent)
            .join(AdminIncident)
            .where(
                AdminIncident.server_number == server,
                AdminIncident.status == "new",
                AdminIncidentEvent.event_type == "report_assistance",
                AdminIncidentEvent.payload["status"]
                .as_string()
                .not_in(
                    ["answered", "cancelled", "delegated", "completed", "duplicate"]
                ),
            )
        ).all()
        for event in events:
            p = event.payload
            if p.get("status") in {"answered", "cancelled", "delegated"}:
                continue
            if not valid(sess, event, cfg):
                change(
                    event,
                    "cancelled",
                    summary="Assistenz gestoppt: Konfiguration oder Admin-Übernahme geändert.",
                )
            elif p["status"] == "awaiting_answer":
                if now >= p["deadline"]:
                    handoff(
                        event,
                        "Keine rechtzeitige Antwort; Fall bleibt offen, keine Sanktion.",
                    )
                elif not p.get("reminded") and now >= p["reminder_at"]:
                    queue_message(
                        event,
                        "Deine Rückmeldung steht noch aus. Bitte antworte im Chat. / Please reply in chat when you can.",
                        "reminder",
                    )
                    event.payload = {**p, "reminded": True}
            elif (
                p["status"] == "waiting_admin"
                and not p.get("waiting_update")
                and now >= p.get("waiting_since", now) + cfg.admin_update_seconds
            ):
                queue_message(
                    event,
                    "Der Fall ist weiterhin offen. Ein Admin hat noch kein Ergebnis bestätigt. / Still waiting for an admin; no result yet.",
                    "waiting_update",
                )
                event.payload = {**p, "waiting_update": True}
            elif (
                p["status"] in {"queued_ai", "sending"}
                and now - p.get("request_at", now) > 60
            ):
                handoff(event, "KI-Prüfung nicht rechtzeitig verfügbar.")
            elif p["status"] == "awaiting_delivery":
                if any(
                    m.event_type == "assistance_message"
                    and m.payload.get("status") == "sending"
                    and now - m.payload.get("started_at", now) > 30
                    for m in event.incident.events
                ):
                    handoff(
                        event,
                        "Nachrichten-Zustellung nach Neustart unklar; keine Wiederholung.",
                    )
            elif p["status"] == "action_sending":
                # The durable marker predates the game call. After a crash its
                # outcome is unknown, even if the player subsequently left.
                if now - p.get("updated_at", now) > 30:
                    handoff(event, "Maßnahme nach Neustart unklar; keine Wiederholung.")
            elif p["status"] == "monitoring":
                from rcon.report_assistance_actions import collect

                facts = collect(sess, event, now)
                warning = p["warning"]
                rule = next(
                    (
                        r
                        for r in cfg.profile.internal_rules
                        if r.id == warning["rule_id"]
                    ),
                    None,
                )
                new = [
                    f
                    for f in facts
                    if f["observed_at"] > warning["at"]
                    and rule
                    and f["text"] == rule.match_text
                ]
                if new and rule.evidence_mode == "exact_chat":
                    change(
                        event,
                        "queued_ai",
                        turn=p["turn"] + 1,
                        request_at=now,
                        messages=[
                            *p["messages"],
                            {
                                "role": "server",
                                "text": "Confirmed warning delivered",
                                "at": warning["at"],
                            },
                        ][-12:],
                    )
                elif now >= p["monitor_until"]:
                    change(
                        event,
                        "recheck_pending",
                        summary="Regelhinweis zugestellt; erneute Live-Prüfung steht an.",
                    )
        work = [
            e.id
            for e in events
            if e.payload.get("status")
            in {"delegate_pending", "action_pending", "recheck_pending"}
        ]
    _send_one(api, server)
    if work:
        try:
            context = admin.read_context(api)
        except Exception:
            context = None
        for eid in work:
            dispatch = False
            with admin.enter_session() as sess:
                admin.votes.lock(sess, server)
                event = sess.get(AdminIncidentEvent, eid)
                cfg = config(sess, server)
                if not valid(sess, event, cfg):
                    continue
                if event.payload["status"] == "delegate_pending":
                    p = event.payload
                    reporter_ok = not event.incident.reporter_id or admin.session_token(
                        sess, server, event.incident.reporter_id, now
                    ) == p.get("reporter_session")
                    dialogue = event.incident.raw_message + "".join(
                        "\n[" + m["role"] + "] " + m["text"] for m in p["messages"][1:]
                    )
                    if (
                        not context
                        or not admin.config(sess, server).enabled
                        or not reporter_ok
                        or context.get("round_id") != p.get("round_id")
                        or len(dialogue) > 4000
                    ):
                        handoff(event, "Live-Kontext nicht verfügbar.")
                    else:
                        admin.enqueue(
                            sess,
                            event.incident,
                            {
                                **context,
                                "event_time": now,
                                "assistance_dialogue": dialogue,
                                "assistance_original_players": p["original_players"],
                                "assistance_origin_time": p["created_at"],
                                "report_assistance_intake": True,
                                "voice_discord_intake": bool(
                                    (event.incident.reporter_context or {}).get(
                                        "voice_discord_id"
                                    )
                                )
                                and p.get("category") == "communication",
                            },
                            now,
                            bypass_assistance=True,
                        )
                        change(
                            event,
                            "delegated",
                            summary="Prüfung an bestehende Voice-/Teamkill-Regeln übergeben.",
                        )
                elif event.payload["status"] == "action_pending":
                    i, p = event.incident, event.payload
                    if (
                        not i.target_id
                        and context
                        and p.get("category") in {"chat", "player_name"}
                    ):
                        from rcon.admin_incidents import _subject_from_payload

                        target_text = p["proposal"].get("target_text", "").strip()
                        last_reply = next(
                            (
                                m["text"].strip()
                                for m in reversed(p["messages"])
                                if m["role"] == "player"
                            ),
                            "",
                        )
                        current_matches = [
                            q
                            for q in context.get("players", [])
                            if str(
                                q.get("name") or q.get("player_name") or ""
                            ).casefold()
                            == target_text.casefold()
                        ]
                        original_matches = [
                            q
                            for q in p["original_players"]
                            if str(
                                q.get("name") or q.get("player_name") or ""
                            ).casefold()
                            == target_text.casefold()
                        ]
                        if (
                            target_text
                            and last_reply.casefold() == target_text.casefold()
                            and len(current_matches) == len(original_matches) == 1
                            and current_matches[0]["player_id"]
                            == original_matches[0]["player_id"]
                            and not any(
                                s.state in {"confirmed", "rejected"} for s in i.subjects
                            )
                        ):
                            player = current_matches[0]
                            pid = str(player["player_id"])
                            original_token = admin.session_token(
                                sess, server, pid, p["created_at"]
                            )
                            if (
                                original_token
                                and original_token
                                == admin.session_token(sess, server, pid, now)
                            ):
                                i.target_id, i.target_name = pid, str(
                                    player.get("name") or player.get("player_name")
                                )
                                for subject in i.subjects:
                                    subject.is_primary = False
                                i.subjects.append(
                                    _subject_from_payload(
                                        {
                                            "kind": "player",
                                            "state": "confirmed",
                                            "is_primary": True,
                                            "player_id": pid,
                                            "display_name": i.target_name,
                                            "match_method": "exact_clarification",
                                            "matched_text": target_text,
                                            "parser_version": "report-assistance-1",
                                            "snapshot": {},
                                        },
                                        actor=ACTOR,
                                    )
                                )
                                i.revision += 1
                                journal(
                                    i,
                                    "assistance_target",
                                    text=i.target_name,
                                    player_id=pid,
                                )
                                change(
                                    event,
                                    "queued_ai",
                                    turn=p["turn"] + 1,
                                    request_at=now,
                                    summary="Spieler eindeutig zugeordnet; aktuelle Belege werden geprüft.",
                                )
                                continue
                    # A proposal alone can never authorize a sanction. The new
                    # rule executor supplies the second verified observation.
                    from rcon.report_assistance_actions import execute_proposal

                    dispatch = execute_proposal(sess, event, cfg, context, api, now)
                elif event.payload["status"] == "recheck_pending":
                    from rcon.report_assistance_actions import recheck

                    recheck(sess, event, cfg, context, api, now)
            if dispatch:
                from rcon.report_assistance_actions import dispatch as send_action

                send_action(api, server, eid)
