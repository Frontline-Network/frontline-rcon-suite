"""Narrow approved-rule executor; no model-selected commands or bans.

Semantic/uncertain rules remain human decisions. Automated chat measures need
an exact, admin-approved observation, then a confirmed notice, then a NEW exact
observation from the same verified connection. Timers never authorize a kick.
"""

import hashlib
import json

from sqlalchemy import select, text

from rcon import report_admin as admin
from rcon.models import (
    AdminIncident,
    AdminIncidentEvent,
    LogLine,
    PlayerID,
    PlayerSession,
)


def reference(pid, stamp, body):
    return hashlib.sha256(
        json.dumps([pid, stamp, body], ensure_ascii=False).encode()
    ).hexdigest()[:32]


def action_allowed(sess, action):
    if not admin.votes.discord_ready(sess):
        return False
    actions = sess.scalar(
        text("SELECT allowed_actions FROM api_discordreportintegration WHERE id = 1")
    )
    if isinstance(actions, str):
        actions = json.loads(actions)
    return isinstance(actions, list) and action in actions


def collect(sess, event, now):
    i = event.incident
    if not i.target_id:
        return []
    token = admin.session_token(sess, i.server_number, i.target_id, now)
    connection = sess.get(PlayerSession, token) if token else None
    if not connection or not connection.start_event_us:
        return []
    earliest = max(now - 300, connection.start_event_us / 1_000_000)
    rows = sess.scalars(
        select(LogLine)
        .join(PlayerID, PlayerID.id == LogLine.player1_player_id)
        .where(
            LogLine.server == str(i.server_number),
            PlayerID.player_id == i.target_id,
            LogLine.type.like("CHAT[%"),
            LogLine.event_time >= admin.utc(earliest).replace(tzinfo=None),
            LogLine.event_time <= admin.utc(now).replace(tzinfo=None),
        )
        .order_by(LogLine.event_time.desc())
        .limit(30)
    ).all()
    facts = []
    for row in rows:
        body = admin.evidence_rules.chat_body(
            row.content, row.player1_name, i.target_id
        )
        stamp = row.event_time.replace(tzinfo=admin.timezone.utc).timestamp()
        if body and len(body) <= 500:
            facts.append(
                {
                    "id": reference(i.target_id, stamp, body),
                    "observed_at": stamp,
                    "kind": "chat",
                    "text": body,
                }
            )
    return facts


def execute_proposal(sess, event, cfg, context, api, now):
    from rcon.report_assistance import change, handoff, journal

    i, p = event.incident, event.payload
    decision = p["proposal"]
    rule = next(
        (r for r in cfg.profile.internal_rules if r.id == decision["rule_id"]), None
    )
    if (
        not cfg.new_actions_enabled
        or cfg.mode != "active"
        or not rule
        or rule.category not in {"chat", "player_name"}
        or rule.category != decision["category"]
        or decision["uncertainties"]
        or rule.evidence_mode == "manual"
        or not rule.match_text
    ):
        handoff(
            event, "Maßnahme benötigt Admin-Prüfung oder freigegebene prüfbare Regel."
        )
        return
    if not admin.delivered(sess, i.id):
        return  # A visible moderation case is a prerequisite for every action.
    targets = [
        q
        for q in (context or {}).get("players", [])
        if str(q.get("player_id")) == i.target_id
    ]
    original_session = admin.session_token(
        sess, i.server_number, i.target_id, p["created_at"]
    )
    current_session = admin.session_token(sess, i.server_number, i.target_id, now)
    if (
        not admin.valid_context(context, now)
        or len(targets) != 1
        or not original_session
        or original_session != current_session
        or context["round_id"] != p.get("round_id")
        or targets[0].get("online") is False
    ):
        handoff(
            event, "Identität, Spielersitzung oder Rundenkontext hat sich geändert."
        )
        return
    # Never infer a player ID from the model's target_text.
    if not any(
        s.state == "confirmed" and s.kind == "player" and s.player_id == i.target_id
        for s in i.subjects
    ):
        handoff(event, "Kein unabhängig bestätigter Spieler zugeordnet.")
        return
    facts = collect(sess, event, now)
    if rule.evidence_mode == "exact_name":
        if str(targets[0].get("name")) != rule.match_text:
            handoff(event, "Gemeldeter Name nicht mehr vorhanden.")
            return
        # A persistent name alone never proves ability/refusal to change it.
        if decision["next_step"] == "propose_kick":
            handoff(
                event,
                "Namenskorrektur manuell prüfen; keine erwiesene erneute Handlung.",
            )
            return
    else:
        refs = set(decision["evidence_refs"])
        matches = [f for f in facts if f["id"] in refs and f["text"] == rule.match_text]
        if not matches:
            handoff(event, "Keine passende verifizierte Chat-Beobachtung.")
            return
        try:
            live = admin.evidence_rules.fresh_logs(api)
        except Exception:
            handoff(event, "Live-Logs für Nachprüfung nicht verfügbar.")
            return
        if not 0 <= now - live.get("captured_at", 0) <= 10:
            handoff(event, "Aktuelle Chat-Belege sind veraltet.")
            return
        live_refs = {
            reference(
                str(row.get("player_id_1") or ""),
                row["timestamp_ms"] / 1000,
                row.get("sub_content"),
            )
            for row in live["logs"]
            if str(row.get("action", "")).startswith("CHAT[")
        }
        if any(f["id"] not in live_refs for f in matches):
            handoff(event, "Gespeicherte und aktuelle Chat-Belege widersprechen sich.")
            return
        if any(f["observed_at"] < p["created_at"] - 300 for f in matches):
            handoff(event, "Belege sind veraltet.")
            return
    previous = p.get("warning")
    kicking = decision["next_step"] == "propose_kick"
    if kicking:
        if (
            "kick" not in rule.allowed_actions
            or not previous
            or previous.get("status") != "sent"
            or previous.get("session") != current_session
            or previous.get("rule_id") != rule.id
            or not any(f["observed_at"] > previous["at"] for f in matches)
        ):
            handoff(
                event, "Keine neue bestätigte Verletzung nach zugestelltem Hinweis."
            )
            return
    elif "message" not in rule.allowed_actions or previous:
        handoff(event, "Hinweis nicht freigegeben oder bereits versucht.")
        return
    # Cross-case duplicate observations never authorize a second warning/kick.
    others = sess.scalars(
        select(AdminIncidentEvent)
        .join(AdminIncident)
        .where(
            AdminIncident.server_number == i.server_number,
            AdminIncident.target_id == i.target_id,
            AdminIncidentEvent.event_type == "assistance_action",
            AdminIncident.id != i.id,
        )
    ).all()
    if any(
        e.payload.get("session") == current_session
        and e.payload.get("rule_id") == rule.id
        and now - e.payload.get("at", 0) < 600
        for e in others
    ):
        handoff(
            event,
            "Doppelmeldung: bestehender Fall behandelt diese Beobachtung bereits.",
        )
        return
    action = "kick" if kicking else "message"
    if not action_allowed(sess, action):
        handoff(
            event, "Discord-Anbindung, Moderatorenrollen oder Maßnahmenfreigabe fehlen."
        )
        return
    body = rule.player_notice
    journal(
        i,
        "assistance_action",
        action=action,
        status="sending",
        at=now,
        session=current_session,
        rule_id=rule.id,
        text=body,
        evidence_refs=decision["evidence_refs"],
        profile_digest=cfg.approved_digest,
    )
    change(event, "action_sending")
    # Caller leaves its transaction before dispatch. The marker survives a
    # process crash and cannot be claimed for a second send.
    return True


def dispatch(api, server, event_id):
    from rcon.report_assistance import config, valid, handoff, change, queue_message
    import time

    now = time.time()
    with admin.enter_session() as sess:
        admin.votes.lock(sess, server)
        event = sess.get(AdminIncidentEvent, event_id)
        if (
            not event
            or event.incident.server_number != server
            or event.payload.get("status") != "action_sending"
        ):
            return
        i = event.incident
        audit = next(
            (
                e
                for e in reversed(i.events)
                if e.event_type == "assistance_action"
                and e.payload.get("status") == "sending"
            ),
            None,
        )
        cfg = config(sess, server)
        if (
            not audit
            or not valid(sess, event, cfg)
            or now - audit.payload["at"] > 10
            or not action_allowed(sess, audit.payload["action"])
            or admin.session_token(sess, server, i.target_id, now)
            != audit.payload["session"]
        ):
            if audit:
                audit.payload = {**audit.payload, "status": "cancelled"}
            handoff(
                event,
                "Maßnahme vor Versand gestoppt; Konfiguration oder Sitzung geändert.",
            )
            return
        body = audit.payload["text"]
        kicking = audit.payload["action"] == "kick"
        result = None
        try:
            # Short game call under the shared lock; no AI request in this TX.
            with admin.votes.automatic_action(), api.without_retries():
                if kicking:
                    result = api.kick(i.target_id, body, by="system:report-assistance")
                else:
                    result = api.message_player(
                        i.target_id,
                        body,
                        by="system:report-assistance",
                        save_message=False,
                    )
        except Exception:
            pass
        confirmed = result is True
        audit.payload = {**audit.payload, "status": "sent" if confirmed else "unknown"}
        if not confirmed:
            handoff(event, "Ergebnis der Maßnahme unklar; keine Wiederholung.")
        elif kicking:
            change(
                event,
                "completed",
                summary="Kick nach erneutem belegtem Verstoß bestätigt.",
            )
            i.status, i.assigned_to, i.resolved_at = (
                "resolved",
                "system:report-assistance",
                admin.utc(now),
            )
            i.revision += 1
            queue_message(
                event,
                "Deine Meldung wurde geprüft. Die erforderliche Maßnahme ist bestätigt. / Report reviewed; action confirmed.",
                "completed",
            )
        else:
            change(
                event,
                "monitoring",
                warning={
                    "status": "sent",
                    "at": time.time(),
                    "rule_id": audit.payload["rule_id"],
                    "session": audit.payload["session"],
                },
                monitor_until=now + 300,
                summary="Regelhinweis zugestellt; erneute Beobachtung wird geprüft.",
            )


def recheck(sess, event, cfg, context, api, now):
    """A timer schedules a READ. Only fresh observations can close the case."""
    from rcon.report_assistance import change, handoff, journal, queue_message

    i, p = event.incident, event.payload
    warning = p.get("warning") or {}
    rule = next(
        (r for r in cfg.profile.internal_rules if r.id == warning.get("rule_id")), None
    )
    targets = [
        q
        for q in (context or {}).get("players", [])
        if str(q.get("player_id")) == i.target_id
    ]
    if (
        cfg.mode != "active"
        or not cfg.new_actions_enabled
        or not rule
        or warning.get("status") != "sent"
        or not admin.valid_context(context, now)
        or context.get("round_id") != p.get("round_id")
        or len(targets) != 1
        or targets[0].get("online") is False
        or not action_allowed(sess, "message")
    ):
        handoff(event, "Abschluss nicht frisch prüfbar; Fall bleibt offen.")
        return
    if rule.evidence_mode == "exact_name":
        current_name = str(
            targets[0].get("name") or targets[0].get("player_name") or ""
        )
        prohibited = {
            r.match_text
            for r in cfg.profile.internal_rules
            if r.category == "player_name" and r.evidence_mode == "exact_name"
        }
        if not current_name or current_name in prohibited:
            handoff(
                event,
                "Name unverändert oder weiter regelwidrig; keine automatische Sanktion.",
            )
            return
        result = "Namenskorrektur in aktueller Spieleransicht bestätigt."
    elif rule.evidence_mode == "exact_chat":
        if admin.session_token(sess, i.server_number, i.target_id, now) != warning.get(
            "session"
        ):
            handoff(event, "Spielersitzung geändert; Abschluss manuell prüfen.")
            return
        try:
            live = admin.evidence_rules.fresh_logs(api)
            if not 0 <= now - live.get("captured_at", 0) <= 10:
                raise ValueError("stale")
            live_refs = {
                reference(
                    str(row.get("player_id_1") or ""),
                    row["timestamp_ms"] / 1000,
                    row.get("sub_content"),
                )
                for row in live["logs"]
                if str(row.get("action", "")).startswith("CHAT[")
            }
            notice = next(
                (
                    e
                    for e in reversed(i.events)
                    if e.event_type == "assistance_action"
                    and e.payload.get("action") == "message"
                    and e.payload.get("status") == "sent"
                ),
                None,
            )
            known = set((notice.payload if notice else {}).get("evidence_refs", []))
            if not known or not known.issubset(live_refs):
                raise ValueError("incomplete")
            repeated = [
                row
                for row in live["logs"]
                if str(row.get("player_id_1")) == i.target_id
                and str(row.get("action", "")).startswith("CHAT[")
                and warning["at"] < row["timestamp_ms"] / 1000 <= now
                and row.get("sub_content") == rule.match_text
            ]
        except Exception:
            handoff(
                event, "Aktuelle Chat-Logs für Abschluss nicht vollständig prüfbar."
            )
            return
        if repeated:
            handoff(
                event,
                "Neue Chat-Beobachtung in Live-Logs; Admin prüft noch nicht vollständig gespeicherte Belege.",
            )
            return
        result = "Regelhinweis zugestellt; erneute Live-Logprüfung zeigt keinen weiteren passenden Verstoß."
    else:
        handoff(event, "Diese Regel erfordert einen manuellen Abschluss.")
        return
    journal(i, "assistance_recheck", text=result, observed_at=now, rule_id=rule.id)
    change(event, "completed", summary=result)
    i.status, i.assigned_to, i.resolved_at = (
        "resolved",
        "system:report-assistance",
        admin.utc(now),
    )
    i.revision += 1
    queue_message(
        event,
        "Deine Meldung wurde geprüft. Nach dem Regelhinweis ergab die aktuelle Nachprüfung keinen weiteren bestätigten Verstoß. / Report reviewed; the latest check found no further verified violation after the notice.",
        "completed",
    )
