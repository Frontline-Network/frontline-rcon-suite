"""Private forum projection. Durable metadata never contains case content."""

import hashlib
import time

import httpx
from fastapi import HTTPException
from sqlalchemy import select, or_
from sqlalchemy.exc import IntegrityError

from .models import ForumCase, ForumOverview

STATES = {
    "checking": "Bot prüft",
    "waiting_player": "Spielerantwort ausstehend",
    "waiting_admin": "Admin nötig",
    "claimed": "In Bearbeitung",
    "closed": "Abgeschlossen",
}
CATEGORIES = {
    "communication": "Kommunikation",
    "teamkills": "Teamkills",
    "cheating": "Cheat-Verdacht",
    "chat": "Chat",
    "player_name": "Spielername",
    "other": "Sonstiges",
}


def category_for(incident):
    value = (incident.get("assistance") or {}).get("category") or (
        incident.get("report_admin") or {}
    ).get("rule")
    return value if value in CATEGORIES else "other"


def thread_title(envelope):
    category = category_for(envelope.incident)
    target = " ".join(
        str(envelope.incident.get("target_name") or "Ungeklärt").split()
    ).replace("@", "＠")[:25]
    server = " ".join(envelope.server_name.split())[:20]
    return f"{'🔴 ' if category == 'cheating' else ''}{server} · {CATEGORIES[category]} · {target} · {envelope.incident_id[:8]}"


def case_state(incident):
    if incident.get("status") in {"resolved", "dismissed"}:
        return "closed"
    if incident.get("status") == "claimed":
        return "claimed"
    assistance = incident.get("assistance") or {}
    status = assistance.get("status") or (incident.get("report_admin") or {}).get(
        "status"
    )
    if status == "delegated":
        status = (incident.get("report_admin") or {}).get("status")
    if status in {"awaiting_answer", "waiting_player", "voice"}:
        return "waiting_player"
    if status in {
        "queued",
        "queued_ai",
        "sending",
        "classifying",
        "waiting",
        "delegate_pending",
        "action_pending",
        "monitoring",
        "recheck_pending",
    }:
        return "checking"
    return "waiting_admin"


def _text(value, limit=900):
    # Embeds do not ping, but suppress markdown mention formatting as well.
    return str(value or "–").replace("@", "＠")[:limit]


def sections(envelope, legacy):
    incident = envelope.incident
    assist = incident.get("assistance") or {}
    state = case_state(incident)
    why = (
        assist.get("summary")
        or (incident.get("report_admin") or {}).get("result")
        or incident.get("reason")
    )
    next_step = assist.get("next_step") or (
        "Admin prüft Belege und entscheidet."
        if state == "waiting_admin"
        else STATES[state]
    )
    overview = {
        "content": "",
        "allowed_mentions": {"parse": []},
        "embeds": [
            {
                "title": thread_title(envelope),
                "description": f"**{STATES[state]}**\n{_text(why, 1000)}\n\n**Nächster Schritt:** {_text(next_step, 500)}",
                "fields": [
                    {
                        "name": "Gemeldet von",
                        "value": _text(incident.get("reporter_name")),
                        "inline": True,
                    },
                    {
                        "name": "Betroffene Person",
                        "value": _text(incident.get("target_name")),
                        "inline": True,
                    },
                    {
                        "name": "Zuständig",
                        "value": _text(incident.get("assigned_to")),
                        "inline": True,
                    },
                ],
                "footer": {"text": f"case:{envelope.incident_id}:overview"},
            }
        ],
        "components": legacy.get("components", [])[:4],
    }
    overview["components"].append(
        {
            "type": 1,
            "components": [
                {
                    "type": 2,
                    "style": 2,
                    "label": "Notiz",
                    "custom_id": f"note:{envelope.incident_id}:{envelope.incident_revision}",
                },
                {
                    "type": 2,
                    "style": 2,
                    "label": "Verlauf",
                    "custom_id": f"history:{envelope.incident_id}:{envelope.incident_revision}",
                },
            ],
        }
    )
    evidence = incident.get("case_evidence") or []
    facts = "\n".join(
        f"• {_text(e.get('id'), 80)} · {_text(e.get('observed_at'), 80)}: {_text(e.get('text'), 350)}"
        for e in evidence[:8]
    )
    doubts = "\n".join(
        f"• {_text(x, 300)}" for x in assist.get("uncertainties", [])[:4]
    )
    proof = {
        "content": "",
        "allowed_mentions": {"parse": []},
        "embeds": [
            {
                "title": "Belege und offene Fragen",
                "description": (
                    f"**Originalmeldung (Behauptung)**\n{_text(incident.get('raw_message'), 1000)}\n\n**Verifizierte Beobachtungen**\n{facts or 'Keine bestätigten Beobachtungen übermittelt.'}\n\n**KI-Einschätzung**\n{_text(assist.get('summary'), 700)}\n\n**Offen / widersprüchlich**\n{doubts or 'Weitere Belege bei Bedarf über Logs prüfen.'}"
                )[:4000],
                "footer": {"text": f"case:{envelope.incident_id}:evidence"},
            }
        ],
    }
    events = incident.get("events") or []
    relevant = [
        e
        for e in events
        if e.get("event_type") not in {"report_assistance", "report_admin"}
    ]
    lines = []
    for event in relevant[-10:]:
        data = event.get("payload") or {}
        body = (
            data.get("text")
            or data.get("note")
            or data.get("result")
            or data.get("message")
            or ""
        )
        lines.append(
            f"{_text(event.get('created_at'), 32)} · {_text(event.get('actor'), 80)} · {_text(event.get('event_type'), 50)} · {_text(data.get('status'), 40)}\n{_text(body, 220)}"
        )
    history = {
        "content": "",
        "allowed_mentions": {"parse": []},
        "embeds": [
            {
                "title": "Dialog und Verlauf",
                "description": "\n\n".join(lines) or "Fall angelegt.",
                "footer": {
                    "text": f"case:{envelope.incident_id}:history · {len(relevant)} Einträge · Vollständiger Verlauf über ‚Verlauf‘"
                },
            }
        ],
    }
    return {"overview": overview, "evidence": proof, "history": history}


def _request(client, method, path, **kwargs):
    with client.http_client() as http:
        response = getattr(http, method)(
            "https://discord.com/api/v10" + path,
            headers={"Authorization": f"Bot {client.settings.discord_bot_token}"},
            **kwargs,
        )
    response.raise_for_status()
    return response.json() if response.content else {}


def validate_forum(client, forum_id, guild_id, moderator_roles):
    if client.settings.dry_run:
        return {"available_tags": []}
    forum = _request(client, "get", f"/channels/{forum_id}")
    if forum.get("type") != 15 or str(forum.get("guild_id")) != guild_id:
        raise HTTPException(409, "Select a forum in the paired guild")
    overwrites = forum.get("permission_overwrites") or []
    view = 1 << 10
    everyone = next((o for o in overwrites if str(o.get("id")) == guild_id), {})
    if not int(everyone.get("deny", 0)) & view or int(everyone.get("allow", 0)) & view:
        raise HTTPException(409, "Forum must deny @everyone View Channel")
    me = _request(client, "get", "/users/@me")
    allowed = {str(r) for r in moderator_roles} | {str(me.get("id"))}
    extra = [
        o
        for o in overwrites
        if int(o.get("allow", 0)) & view and str(o.get("id")) not in allowed
    ]
    if extra:
        # A managed role tagged for this exact bot is its service identity,
        # not a general role merely assigned to the bot alongside players.
        roles = _request(client, "get", f"/guilds/{guild_id}/roles")
        if not isinstance(roles, list):
            raise HTTPException(503, "Guild role metadata unavailable")
        bot_roles = {
            str(r["id"])
            for r in roles
            if r.get("managed") is True
            and str((r.get("tags") or {}).get("bot_id")) == str(me.get("id"))
        }
        extra = [
            o
            for o in extra
            if int(o.get("type", 0)) != 0 or str(o.get("id")) not in bot_roles
        ]
    if extra:
        raise HTTPException(409, "Forum grants access outside configured moderators")
    return forum


def reconcile(client, integration, row):
    """Find confirmed bot-owned posts after an unknown create; never guess."""
    me = str(_request(client, "get", "/users/@me")["id"])
    active = _request(
        client, "get", f"/guilds/{integration.guild_id}/threads/active"
    ).get("threads", [])
    archived = _request(
        client,
        "get",
        f"/channels/{row.forum_id}/threads/archived/public",
        params={"limit": 100},
    ).get("threads", [])
    found = []
    for thread in [*active, *archived]:
        if str(thread.get("parent_id")) != row.forum_id or row.incident_id[
            :8
        ] not in thread.get("name", ""):
            continue
        messages = _request(
            client, "get", f"/channels/{thread['id']}/messages", params={"limit": 100}
        )
        sections = {}
        for message in messages:
            if str((message.get("author") or {}).get("id")) != me:
                continue
            for embed in message.get("embeds", []):
                footer = str((embed.get("footer") or {}).get("text", ""))
                for section in ("overview", "evidence", "history"):
                    if footer.startswith(f"case:{row.incident_id}:{section}"):
                        sections[section] = str(message["id"])
        if sections.get("overview"):
            found.append((str(thread["id"]), sections))
    unique = {thread: sections for thread, sections in found}
    return next(iter(unique.items())) if len(unique) == 1 else None


def find_message(client, channel_id, marker):
    me = str(_request(client, "get", "/users/@me")["id"])
    before = None
    found = []
    for _ in range(10):
        params = {"limit": 100, **({"before": before} if before else {})}
        messages = _request(
            client, "get", f"/channels/{channel_id}/messages", params=params
        )
        for message in messages:
            if str((message.get("author") or {}).get("id")) == me and any(
                str((e.get("footer") or {}).get("text", "")).startswith(marker)
                for e in message.get("embeds", [])
            ):
                found.append(str(message["id"]))
        if len(messages) < 100:
            break
        before = str(messages[-1]["id"])
    unique = set(found)
    return next(iter(unique)) if len(unique) == 1 else None


def upsert_section(session, row, section, channel, payload, client):
    marker = f"case:{row.incident_id}:{section}"
    if (
        row.section_pending.get(section)
        and not row.section_ids.get(section)
        and not client.settings.dry_run
    ):
        found = find_message(client, channel, marker)
        if not found:
            raise HTTPException(
                409, "Section creation outcome unknown; manual reconciliation required"
            )
        row.section_ids = {**row.section_ids, section: found}
    row.section_pending = {**row.section_pending, section: True}
    session.commit()
    nonce = hashlib.sha256(
        f"{row.installation_id}:{row.incident_id}:{section}".encode()
    ).hexdigest()[:24]
    try:
        message_id = client.upsert(
            channel,
            {**payload, "nonce": nonce, "enforce_nonce": True},
            row.section_ids.get(section),
        )
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code == 404 and row.section_ids.get(section):
            row.section_ids = {k: v for k, v in row.section_ids.items() if k != section}
            row.section_pending = {**row.section_pending, section: False}
            session.commit()
        elif 400 <= exc.response.status_code < 500:
            row.section_pending = {**row.section_pending, section: False}
            session.commit()
        raise
    row.section_ids = {**row.section_ids, section: message_id}
    row.section_pending = {**row.section_pending, section: False}
    session.commit()
    return message_id


def project(session, integration, envelope, legacy, client):
    """Lease commits BEFORE HTTP. An uncertain forum POST is never repeated."""
    config = envelope.incident["case_forum"]
    forum_id = str(config["forum_id"])
    if not forum_id.isdigit() or len(forum_id) > 32:
        raise HTTPException(400, "Invalid forum ID")
    query = select(ForumCase).where(
        ForumCase.installation_id == integration.installation_id,
        ForumCase.incident_id == envelope.incident_id,
    )
    row = session.scalar(query.with_for_update())
    if row is None:
        row = ForumCase(
            installation_id=integration.installation_id,
            incident_id=envelope.incident_id,
            forum_id=forum_id,
            server_number=envelope.server_number,
        )
        session.add(row)
        try:
            session.flush()
        except IntegrityError:
            session.rollback()
            raise HTTPException(429, "Case projection busy")
    if envelope.event_id < row.last_event_id:
        return row.thread_id, row.section_ids.get("overview")
    if row.lease_until > time.time():
        raise HTTPException(429, "Case projection busy")
    if row.forum_id != forum_id:
        raise HTTPException(409, "Existing case belongs to its original forum")
    row.lease_until = time.time() + 90
    session.commit()
    try:
        forum = validate_forum(
            client,
            forum_id,
            integration.guild_id,
            envelope.incident.get("admin_notification_role_ids", []),
        )
        messages = sections(envelope, legacy)
        state = case_state(envelope.incident)
        category = (
            (envelope.incident.get("assistance") or {}).get("category")
            or (envelope.incident.get("report_admin") or {}).get("rule")
            or "other"
        )
        if category not in CATEGORIES:
            category = "other"
        available = {str(tag["id"]) for tag in forum.get("available_tags", [])}
        priority = "priority_high" if category == "cheating" else "priority_normal"
        tags = [str(config.get("tags", {}).get(k)) for k in (state, category, priority)]
        tags = list(dict.fromkeys(t for t in tags if t in available))[:5]
        if not tags and str(config.get("tags", {}).get("default")) in available:
            tags = [str(config["tags"]["default"])]
        if not row.thread_id:
            if row.create_uncertain:
                recovered = reconcile(client, integration, row)
                if recovered:
                    row.thread_id, row.section_ids = recovered
                    row.create_uncertain = False
                    session.commit()
                else:
                    raise HTTPException(
                        409,
                        "Forum creation outcome unknown; reconcile case before retry",
                    )
        if not row.thread_id:
            row.create_uncertain = True
            session.commit()
            if client.settings.dry_run:
                thread = {
                    "id": hashlib.sha256(envelope.incident_id.encode()).hexdigest()[:18]
                }
            else:
                try:
                    thread = _request(
                        client,
                        "post",
                        f"/channels/{forum_id}/threads",
                        json={
                            "name": thread_title(envelope),
                            "message": messages["overview"],
                            "applied_tags": tags,
                            "auto_archive_duration": 1440,
                        },
                    )
                except httpx.HTTPStatusError as exc:
                    if 400 <= exc.response.status_code < 500:
                        row.create_uncertain = False
                        session.commit()
                    raise
            row.thread_id = str(thread["id"])
            row.section_ids = {
                "overview": str((thread.get("message") or {}).get("id") or thread["id"])
            }
            row.create_uncertain = False
            session.commit()
        elif not client.settings.dry_run:
            # Archival is a Discord presentation state, never business resolution.
            _request(
                client,
                "patch",
                f"/channels/{row.thread_id}",
                json={
                    "archived": False,
                    "applied_tags": tags,
                    "name": thread_title(envelope),
                },
            )
        for section, payload in messages.items():
            upsert_section(session, row, section, row.thread_id, payload, client)
        if state == "waiting_admin" and not row.attention:
            row.attention = True
            session.commit()  # A ping with an unknown outcome is not repeated.
            roles = [
                str(r)
                for r in envelope.incident.get("admin_notification_role_ids", [])
                if str(r).isdigit()
            ]
            try:
                client.upsert(
                    row.thread_id,
                    {
                        "content": " ".join(f"<@&{r}>" for r in roles)
                        + " Admin-Prüfung erforderlich.",
                        "allowed_mentions": {"parse": [], "roles": roles},
                        "nonce": hashlib.sha256(
                            f"attention:{envelope.incident_id}:{envelope.event_id}".encode()
                        ).hexdigest()[:24],
                        "enforce_nonce": True,
                    },
                )
            except httpx.HTTPStatusError as exc:
                if 400 <= exc.response.status_code < 500:
                    # A rejected/deferred ping was never delivered. Keep it due;
                    # unknown transport/5xx outcomes remain protected from replay.
                    row.attention = False
                    session.commit()
                raise
        row.attention = state == "waiting_admin"
        row.state, row.category = state, category
        row.layout = "forum"
        row.last_event_id = envelope.event_id
        session.commit()
        update_overview(session, integration, client)
        return row.thread_id, row.section_ids["overview"]
    finally:
        row.lease_until = 0
        session.commit()


def open_cases(session, integration, page=0):
    rows = session.scalars(
        select(ForumCase)
        .where(
            ForumCase.installation_id == integration.installation_id,
            ForumCase.state != "closed",
            or_(
                ForumCase.thread_id.is_not(None),
                ForumCase.section_ids["fallback"].as_string().is_not(None),
            ),
        )
        .order_by(ForumCase.category != "cheating", ForumCase.id)
    ).all()
    page = max(0, min(page, max(0, (len(rows) - 1) // 15)))
    lines = [
        f"• [{r.incident_id[:8]} · Server {r.server_number}](https://discord.com/channels/{integration.guild_id}/"
        + (
            f"{integration.channel_id}/{r.section_ids['fallback']}"
            if (r.layout == "legacy" or not r.thread_id)
            and r.section_ids.get("fallback")
            else r.thread_id
        )
        + f") · {STATES.get(r.state, r.state)}"
        for r in rows[page * 15 : (page + 1) * 15]
    ]
    buttons = [
        {
            "type": 2,
            "style": 2,
            "label": label,
            "custom_id": f"open-cases:{integration.installation_id}:{number}",
        }
        for number, label in ((page - 1, "Zurück"), (page + 1, "Weiter"))
        if number >= 0 and number * 15 < len(rows)
    ]
    payload = {
        "content": f"**Offene Fälle: {len(rows)} · Seite {page + 1}**\n"
        + ("\n".join(lines) or "Keine offenen Fälle."),
        "allowed_mentions": {"parse": []},
        "components": [{"type": 1, "components": buttons}] if buttons else [],
    }
    return payload, rows


def update_overview(session, integration, client):
    row = session.get(ForumOverview, integration.installation_id, with_for_update=True)
    if row is None:
        row = ForumOverview(installation_id=integration.installation_id)
        session.add(row)
        try:
            session.flush()
        except IntegrityError:
            session.rollback()
            raise HTTPException(429, "Overview busy; retry projection")
    if row.lease_until > time.time():
        raise HTTPException(429, "Overview busy; retry projection")
    row.lease_until = time.time() + 60
    session.commit()
    try:
        payload, _ = open_cases(session, integration)
        marker = f"open-cases:{integration.installation_id}"
        if row.create_uncertain and not row.message_id and not client.settings.dry_run:
            row.message_id = find_message(client, integration.channel_id, marker)
            if not row.message_id:
                raise HTTPException(409, "Overview creation outcome unknown")
        payload["embeds"] = [
            {
                "description": "Archivierte Discord-Beiträge bleiben hier sichtbar, solange der Fall offen ist.",
                "footer": {"text": marker},
            }
        ]
        payload.update(
            nonce=hashlib.sha256(
                f"overview:{integration.installation_id}".encode()
            ).hexdigest()[:24],
            enforce_nonce=True,
        )
        row.create_uncertain = True
        session.commit()
        try:
            row.message_id = client.upsert(
                integration.channel_id, payload, row.message_id
            )
        except httpx.HTTPStatusError as exc:
            if 400 <= exc.response.status_code < 500:
                row.create_uncertain = False
            raise
        row.create_uncertain = False
    finally:
        row.lease_until = 0
        session.commit()


def fallback(session, integration, row, payload, client, envelope):
    session.refresh(row, with_for_update=True)
    if row.lease_until > time.time():
        raise HTTPException(429, "Case projection busy")
    row.lease_until = time.time() + 90
    session.commit()
    payload = {**payload, "embeds": [dict(e) for e in payload.get("embeds", [])]}
    if payload["embeds"]:
        payload["embeds"][0]["footer"] = {"text": f"case:{row.incident_id}:fallback"}
    try:
        message = upsert_section(
            session, row, "fallback", integration.channel_id, payload, client
        )
        row.layout, row.state, row.last_event_id = (
            "legacy",
            case_state(envelope.incident),
            envelope.event_id,
        )
        session.commit()
        update_overview(session, integration, client)
        return message
    finally:
        row.lease_until = 0
        session.commit()
