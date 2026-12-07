"""Authenticated configuration, explicit profile approval and case details."""

import time
import uuid

import requests
from django.views.decorators.http import require_http_methods
from sqlalchemy import select, func

from api.auth import api_response, login_required
from api.discord_capabilities import decrypt_capability
from api.mobile import _error, _json_body
from api import discord_integration as integration_api
from rcon import report_admin as admin, report_assistance as service
from rcon.admin_incidents import (
    get_incident,
    mutate_incident,
    IncidentConflict,
    IncidentNotFound,
)
from rcon.models import AdminIncident, UserConfig
from rcon.moderation import DiscordActor
from rcon.report_assistance_contract import AssistanceProfile, ProfileDraftRequest
from rcon.user_config.report_assistance import ReportAssistanceUserConfig as Config
from rcon.user_config.utils import _invalidate_user_config_cache
from rcon.utils import get_server_number


def store(sess, server, cfg):
    row = sess.scalar(
        select(UserConfig)
        .where(UserConfig.key == service.key(server))
        .with_for_update()
    )
    if row:
        row.value = cfg.model_dump()
    else:
        sess.add(UserConfig(key=service.key(server), value=cfg.model_dump()))


FORUM_FIELDS = {"forum_enabled", "forum_id", "forum_tags"}


class ForumConfigurationError(Exception):
    def __init__(self, message, status=503):
        super().__init__(message)
        self.status = status


def check_forum_configuration(cfg, server):
    integration = integration_api._integration()
    if not integration.outbound_capability_ciphertext:
        raise ForumConfigurationError(
            "Connect Discord before setting up case files", 409
        )
    try:
        response = requests.post(
            integration.service_url.rstrip("/") + "/v1/report-assistance/forum-check",
            headers={
                "Authorization": "Bearer "
                + decrypt_capability(integration.outbound_capability_ciphertext)
            },
            json={
                "installation_id": str(integration.installation_id),
                "server_number": server,
                "enabled": cfg.forum_enabled,
                "forum_id": cfg.forum_id,
                "tags": cfg.forum_tags,
                "moderator_role_ids": integration.moderator_role_ids or [],
            },
            timeout=(3, 25),
            allow_redirects=False,
        )
        if not response.ok:
            raise ForumConfigurationError(
                integration_api._service_error(
                    response, "Discord forum checks are unavailable"
                ),
                response.status_code if 400 <= response.status_code < 500 else 503,
            )
        data = response.json()
        ids = data["projected_incident_ids"]
        if (
            data.get("ready") is not True
            or not isinstance(ids, list)
            or len(ids) > 5000
            or any(not isinstance(value, str) for value in ids)
        ):
            raise ValueError("Invalid forum-check response")
        return {str(uuid.UUID(value)) for value in ids}
    except (requests.RequestException, ValueError, KeyError, TypeError) as exc:
        raise ForumConfigurationError(
            "Discord forum checks are unavailable; settings were not changed"
        ) from exc


@login_required()
@require_http_methods(["GET", "PUT", "POST"])
def settings(request, operation="config"):
    command = "report_assistance_" + operation
    if denied := integration_api._require_manager(request, command):
        return denied
    server = int(get_server_number())
    try:
        if request.method == "GET" and operation == "config":
            with admin.enter_session() as sess:
                cfg = service.config(sess, server)
                states = sess.scalars(
                    select(AdminIncident).where(
                        AdminIncident.server_number == server,
                        AdminIncident.status.in_(["new", "claimed"]),
                    )
                ).all()
                counts = {}
                for incident in states:
                    summary = service.summary(incident)
                    if summary:
                        status = summary["status"]
                        counts[status] = counts.get(status, 0) + 1
                return api_response(
                    command=command,
                    failed=False,
                    result={
                        "config": cfg.model_dump(),
                        "can_enable_actions": request.user.has_perm(
                            "api.can_kick_players"
                        ),
                        "open_states": counts,
                    },
                )
        if request.content_type != "application/json" or len(request.body) > 160000:
            raise ValueError("Bounded JSON body required")
        data = _json_body(request)
        projection_ids = set()
        if operation in {"forum", "config"} and request.method == "PUT":
            with admin.enter_session() as sess:
                previous = service.config(sess, server)
                if operation == "forum":
                    if set(data) - FORUM_FIELDS:
                        raise ValueError("Only forum settings can be changed here")
                    candidate = Config.model_validate({**previous.model_dump(), **data})
                else:
                    candidate = Config.model_validate(data)
                forum_changed = any(
                    getattr(candidate, key) != getattr(previous, key)
                    for key in FORUM_FIELDS
                )
            # No database transaction is held during the read-only Discord check.
            if forum_changed or operation == "forum":
                projection_ids = check_forum_configuration(candidate, server)
        if operation == "profile-draft" and request.method == "POST":
            integration = integration_api._integration()
            ai = dict(integration.ai_config or {})
            job = ProfileDraftRequest(
                installation_id=str(integration.installation_id),
                request_id=str(uuid.uuid4()),
                source=data["source"],
                ai_provider=ai.get("provider"),
                ai_model=ai.get("ai_model"),
            )
            api_key = (
                decrypt_capability(integration.ai_api_key_ciphertext)
                if job.ai_provider == "api_key" and integration.ai_api_key_ciphertext
                else None
            )
            response = requests.post(
                integration.service_url.rstrip("/")
                + "/v1/report-assistance/profile-draft",
                headers={
                    "Authorization": "Bearer "
                    + decrypt_capability(integration.outbound_capability_ciphertext)
                },
                json={**job.model_dump(), "api_key": api_key},
                timeout=(3, 100),
                allow_redirects=False,
            )
            response.raise_for_status()
            profile = AssistanceProfile.model_validate(response.json()["decision"])
            return api_response(
                command=command,
                failed=False,
                result={"profile": profile.model_dump(), "approved": False},
            )
        with admin.enter_session() as sess:
            admin.votes.lock(sess, server)
            old = service.config(sess, server)
            if operation in {"forum", "config"} and request.method == "PUT":
                if any(
                    getattr(old, key) != getattr(previous, key) for key in FORUM_FIELDS
                ):
                    raise IncidentConflict(
                        "Forum settings changed; reload before saving"
                    )
            if operation == "approve" and request.method == "POST":
                if data.get("expected_digest", "") != old.approved_digest:
                    raise ValueError("Profile changed; reload before approving")
                profile = AssistanceProfile.model_validate(data["profile"])
                if not profile.public_knowledge and not profile.internal_rules:
                    raise ValueError(
                        "An empty profile cannot be approved; add public answers or internal rules first"
                    )
                # Versions are assigned by the server, never approved by AI.
                latest_version = (
                    sess.scalar(
                        select(
                            func.max(
                                UserConfig.value["profile"]["version"].as_integer()
                            )
                        ).where(
                            UserConfig.key.like(
                                f"{server}_ReportAssistanceProfileRevision_%"
                            )
                        )
                    )
                    or 0
                )
                profile.version = (
                    max(latest_version, old.profile.version if old.profile else 0) + 1
                )
                if any(
                    "kick" in rule.allowed_actions for rule in profile.internal_rules
                ) and not request.user.has_perm("api.can_kick_players"):
                    raise PermissionError(
                        "Kick permission required to approve kick rules"
                    )
                cfg = Config.model_validate(
                    {
                        **old.model_dump(),
                        "profile": profile.model_dump(),
                        "approved_digest": profile.fingerprint(),
                        "approved_by": request.user.username,
                        "approved_at": time.time(),
                    }
                )
                sess.add(
                    UserConfig(
                        key=f"{server}_ReportAssistanceProfileRevision_{profile.version}",
                        value={
                            "profile": profile.model_dump(),
                            "digest": cfg.approved_digest,
                            "approved_by": cfg.approved_by,
                            "approved_at": cfg.approved_at,
                        },
                    )
                )
            elif operation == "config" and request.method == "PUT":
                # Approval metadata cannot be supplied through ordinary settings.
                for field in (
                    "approved_digest",
                    "approved_by",
                    "approved_at",
                    "profile",
                ):
                    if data.get(field) != old.model_dump().get(field):
                        raise ValueError(
                            "Use explicit profile approval for rule changes"
                        )
                cfg = Config.model_validate(data)
                if cfg.new_actions_enabled and not request.user.has_perm(
                    "api.can_kick_players"
                ):
                    raise PermissionError(
                        "Kick permission required to enable new actions"
                    )
            elif operation == "forum" and request.method == "PUT":
                cfg = Config.model_validate({**old.model_dump(), **data})
            elif operation == "activation" and request.method == "PUT":
                if set(data) - {"enabled", "mode", "new_actions_enabled"}:
                    raise ValueError(
                        "Only assistance activation settings can be changed here"
                    )
                cfg = Config.model_validate({**old.model_dump(), **data})
                if cfg.new_actions_enabled and not request.user.has_perm(
                    "api.can_kick_players"
                ):
                    raise PermissionError(
                        "Kick permission required to enable new actions"
                    )
            else:
                raise ValueError("Unsupported method or operation")
            if (
                operation in {"config", "activation"}
                and cfg.enabled
                and (
                    not cfg.profile
                    or not (cfg.profile.public_knowledge or cfg.profile.internal_rules)
                )
            ):
                raise ValueError("An empty profile cannot enable player assistance")
            store(sess, server, cfg)
            if old.model_dump(exclude=FORUM_FIELDS) != cfg.model_dump(
                exclude=FORUM_FIELDS
            ):
                for incident in sess.scalars(
                    select(AdminIncident).where(
                        AdminIncident.server_number == server,
                        AdminIncident.status.in_(["new", "claimed"]),
                    )
                ):
                    assistance = service.state(incident)
                    if assistance and assistance.payload.get("status") not in {
                        "completed",
                        "answered",
                        "duplicate",
                        "cancelled",
                    }:
                        admin.cancel_incident(sess, incident, request.user.username)
                        service.change(
                            assistance,
                            "cancelled",
                            summary="Assistenz-Konfiguration geändert; Admin-Prüfung erforderlich.",
                        )
            if old.forum_enabled != cfg.forum_enabled and projection_ids:
                for incident in sess.scalars(
                    select(AdminIncident).where(
                        AdminIncident.server_number == server,
                        AdminIncident.id.in_(projection_ids),
                        AdminIncident.status.in_(["new", "claimed"]),
                    )
                ):
                    service.journal(
                        incident, "assistance_layout", enabled=cfg.forum_enabled
                    )
        _invalidate_user_config_cache(service.key(server))
        from api.mobile_audit import record_mobile_audit

        record_mobile_audit(
            username=request.user.username,
            command=command,
            server_number=server,
            arguments={
                "profile_digest": cfg.approved_digest,
                "enabled": cfg.enabled,
                "mode": cfg.mode,
                "forum_enabled": cfg.forum_enabled,
            },
        )
        return api_response(
            command=command, failed=False, result={"config": cfg.model_dump()}
        )
    except ForumConfigurationError as exc:
        return _error(command, str(exc), exc.status)
    except PermissionError as exc:
        return _error(command, str(exc), 403)
    except IncidentConflict as exc:
        return _error(command, str(exc), 409)
    except requests.RequestException as exc:
        # Only expose our central service's allowlisted technical outcomes.
        # Provider response text may contain the administrator's source rules.
        detail = None
        if exc.response is not None:
            try:
                detail = exc.response.json().get("detail")
            except (ValueError, AttributeError):
                pass
        if not isinstance(detail, str):
            detail = None
        messages = {
            "assistance_timeout": "AI draft timed out; profile was not approved",
            "assistance_invalid_output": "AI draft did not match the required format; profile was not approved",
            "assistance_not_started_busy": "AI service is busy; profile was not approved",
        }
        return _error(
            command,
            messages.get(detail, "AI service unavailable; profile was not approved"),
            503,
        )
    except (ValueError, KeyError, TypeError) as exc:
        return _error(command, str(exc), 400)


@integration_api.csrf_exempt
@require_http_methods(["POST"])
def dossier(request, operation="read"):
    command = "discord_case_" + operation
    integration, denied = integration_api._authorized_integration(request, command)
    if denied:
        return denied
    try:
        data = _json_body(request)
        actor = DiscordActor.model_validate(data["actor"])
        integration_api._validate_binding(
            integration,
            guild_id=str(data["guild_id"]),
            channel_id=str(data["channel_id"]),
            actor=actor,
        )
        incident = get_incident(str(data["incident_id"]))
        if forwarded := integration_api._forward_discord_incident_request(
            request, command, incident, data
        ):
            return forwarded
        if operation == "note":
            text = str(data["text"]).strip()
            if not text or len(text) > 4000:
                raise ValueError("Note must contain 1–4000 characters")
            interaction_id = str(data["interaction_id"])
            if not interaction_id.isdigit() or len(interaction_id) > 32:
                raise ValueError("Invalid interaction ID")
            incident = mutate_incident(
                incident["id"],
                actor=f"discord:{actor.discord_id}:{actor.display_name}"[:150],
                expected_revision=int(data["incident_revision"]),
                operation="note",
                payload={"note": text},
                idempotency_key="note:" + interaction_id,
            )
        page = max(0, min(10000, int(data.get("page", 0))))
        events = incident.get("events", [])
        events = [
            e
            for e in events
            if e["event_type"] not in {"report_assistance", "report_admin"}
        ]
        history = []
        for event in events:
            payload = event.get("payload") or {}
            text = (
                payload.get("text")
                or payload.get("note")
                or payload.get("result")
                or payload.get("message")
                or ""
            )
            history.append(
                f"{event.get('created_at')} · {event.get('actor')} · {event['event_type']} · {payload.get('status', '')}\n{text}"
            )
        full = "\n\n".join(history) or "Keine Einträge."
        return api_response(
            command=command,
            failed=False,
            result={
                "content": full[page * 1500 : (page + 1) * 1500],
                "page": page,
                "has_more": (page + 1) * 1500 < len(full),
                "incident_revision": incident["revision"],
                "feedback": "Deine Meldung wurde geprüft und abgeschlossen. Danke für deine Mithilfe.",
            },
        )
    except PermissionError as exc:
        return _error(command, str(exc), 403)
    except IncidentConflict as exc:
        return _error(command, str(exc), 409)
    except (LookupError, IncidentNotFound) as exc:
        return _error(command, str(exc), 404)
    except (ValueError, KeyError, TypeError) as exc:
        return _error(command, str(exc), 400)
