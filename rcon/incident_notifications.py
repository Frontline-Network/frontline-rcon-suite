from __future__ import annotations

import json

from sqlalchemy import text as sql_text

from rcon import report_messages
from rcon.models import enter_session

DEFAULT_RECEIVED_TEMPLATE = report_messages.DEFAULT_REPORTER_TEMPLATES["received"]


def player_status_text(incident, key, default, players=()):
    """Keep the private voice flow separate from normal report status messages."""
    event = next((e for e in incident.get("events", ()) if e.get("event_type") == "report_admin"), {})
    payload = event.get("payload") or {}
    if not (payload.get("voice_pilot") or payload.get("voice")):
        return report_messages.render(key, incident.get("reporter_id"), source=default)
    if incident.get("source") != "chat":
        # A Discord submission has its own private case and outbox.
        return None
    from rcon import voice_language
    with enter_session() as sess:
        locale = (payload.get("voice") or {}).get("reporter_language")
        if not locale:
            locale = voice_language.report_language(
                sess, incident.get("raw_message") or "", game_id=incident.get("reporter_id"),
                handles=[p.get("name") or p.get("player_name") or "" for p in players],
            )
        voice_key = "closed" if key in {"resolved", "dismissed"} else key
        return voice_language.render(sess, voice_key, locale)


def notify_incident_reporter(
    rcon_api,
    incident: dict,
    *,
    message: str,
    by: str | None = None,
    save_message: bool | None = None,
) -> bool | None:
    """Send incident status only to the player who submitted the report.

    Keeping this routing in one helper prevents report subjects from ever being
    used as recipients when Discord actions update an incident.
    """

    reporter_id = str(incident.get("reporter_id") or "").strip()
    if not reporter_id or not message:
        return False

    kwargs = {
        "player_id": reporter_id,
        "message": message,
        "player_name": incident.get("reporter_name"),
    }
    if by is not None:
        kwargs["by"] = by
    if save_message is not None:
        kwargs["save_message"] = save_message
    result = rcon_api.message_player(**kwargs)
    if result is True:
        return True
    if result is False:
        return False
    # An unconfirmed result must not be represented as delivery or retried.
    return None


def reporter_templates(*, require_enabled=False) -> dict | None:
    """Read the installation's originals without initializing Django in the log loop."""

    try:
        with enter_session() as session:
            row = (
                session.execute(
                    sql_text(
                        "SELECT enabled, reporter_templates "
                        "FROM api_discordreportintegration WHERE id = 1"
                    )
                )
                .mappings()
                .one_or_none()
            )
    except Exception:
        return None
    if not row or (require_enabled and not row["enabled"]):
        return None
    templates = row["reporter_templates"] or {}
    if isinstance(templates, str):
        try:
            templates = json.loads(templates)
        except ValueError:
            templates = {}
    return templates if isinstance(templates, dict) else {}


def received_reporter_template() -> str | None:
    templates = reporter_templates(require_enabled=True)
    if templates is None:
        return None
    return str(templates.get("received") or DEFAULT_RECEIVED_TEMPLATE)[:500]
