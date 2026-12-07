"""Read and note interactions never take ownership of an automated case."""

from .security import decrypt


def modal(custom_id, title, label, value="", required=True, limit=4000):
    return {
        "type": 9,
        "data": {
            "custom_id": custom_id,
            "title": title,
            "components": [
                {
                    "type": 1,
                    "components": [
                        {
                            "type": 4,
                            "custom_id": "text",
                            "label": label,
                            "style": 2,
                            "required": required,
                            "max_length": limit,
                            "value": value,
                        }
                    ],
                }
            ],
        },
    }


def handle(
    operation,
    payload,
    integration,
    incident_id,
    revision,
    actor,
    post,
    page=0,
    values=None,
):
    if operation not in {"note", "note_save", "history", "finish", "trash"}:
        return None
    data = {
        "guild_id": integration.guild_id,
        "channel_id": integration.channel_id,
        "incident_id": incident_id,
        "incident_revision": int(revision),
        "interaction_id": str(payload["id"]),
        "actor": actor,
        "page": page,
    }
    saving = operation == "note_save"
    if saving:
        data["text"] = (values or {}).get("text", "")
    response = post(
        integration.crcon_base_url
        + "/api/discord/v1/incidents/"
        + ("note" if saving else "dossier"),
        headers={
            "Authorization": "Bearer "
            + decrypt(integration.action_capability_ciphertext)
        },
        json=data,
        timeout=10,
    )
    response.raise_for_status()
    result = response.json().get("result", response.json())
    if operation == "note":
        return modal(
            f"note-modal:{incident_id}:{revision}", "Admin-Notiz", "Notiz zur Fallakte"
        )
    if operation in {"finish", "trash"}:
        return modal(
            f"close-modal:{operation}:{incident_id}:{revision}",
            "Fall abschließen",
            "Rückmeldung an den Spieler (optional)",
            str(result.get("feedback", ""))[:500],
            False,
            500,
        )
    if saving:
        return {
            "type": 4,
            "data": {
                "content": "Notiz gespeichert. Die Fallbearbeitung läuft weiter.",
                "flags": 64,
            },
        }
    buttons = []
    for next_page, label in ((page - 1, "Zurück"), (page + 1, "Weiter")):
        if next_page >= 0 and (next_page < page or result.get("has_more")):
            buttons.append(
                {
                    "type": 2,
                    "style": 2,
                    "label": label,
                    "custom_id": f"history:{incident_id}:{revision}:{next_page}",
                }
            )
    return {
        "type": 4,
        "data": {
            "content": str(result.get("content") or "Keine Einträge.")[:1800],
            "allowed_mentions": {"parse": []},
            "flags": 64,
            "components": [{"type": 1, "components": buttons}] if buttons else [],
        },
    }
