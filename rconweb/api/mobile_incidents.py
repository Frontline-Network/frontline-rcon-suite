import logging
import os
import time
from datetime import datetime

from django.contrib.auth.models import User
from django.http import HttpResponse
from django.views.decorators.csrf import csrf_exempt

from rcon.admin_incidents import (
    IncidentConflict,
    IncidentNotFound,
    InvalidIncidentTransition,
    complete_incident_action,
    confirmed_action_subject,
    create_incident,
    flatten_team_view,
    get_incident,
    list_incidents,
    mutate_incident,
    mutate_incident_subject,
    parse_chat_report,
    reserve_incident_action,
)
from rcon.commands import HLLCommandFailedError
from rcon.connection import (
    HLLCommandError,
)
from rcon.connection import HLLCommandFailedError as HLLConnectionCommandFailedError
from rcon.types import GameEnum
from rcon.utils import get_server_number

from .auth import api_response, login_required
from .decorators import require_http_methods
from .mobile import _error, _json_body, _require_enabled
from .mobile_audit import record_mobile_audit
from .mobile_context import _rcon_api, incident_live_context
from .multi_servers import forward_mobile_request_to_server

logger = logging.getLogger("rconweb")

ACTION_PERMISSIONS = {
    "message": "api.can_message_players",
    "punish": "api.can_punish_players",
    "kick": "api.can_kick_players",
    "temp_ban": "api.can_temp_ban_players",
    "perma_ban": "api.can_perma_ban_players",
    "blacklist": "api.can_add_blacklist_records",
    "comment": "api.can_add_player_comments",
    "disband_squad": "api.can_disband_squad",
    "remove_from_squad": "api.can_remove_player_from_squad",
}

# This is the single CRCON-side contract for actions that the Discord Report
# Bot may offer. ``comment`` deliberately remains a Mobile/Admin-only action:
# Discord moderation always needs an incident subject and an auditable game
# operation. Keep this separate from ACTION_PERMISSIONS so a newly added
# permission cannot accidentally expose an unimplemented Discord button.
DISCORD_GAME_ACTIONS = (frozenset(ACTION_PERMISSIONS) - {"comment"}) | {"switch_team"}

# HLL Vietnam occasionally answers a correctly formed moderation command with
# a transient rejection even though the same command succeeds immediately
# afterwards. Only actions whose effect is safe to repeat are retried. A
# message or punish may already have reached the player despite the ambiguous
# response and must therefore never be sent a second time automatically.
HLLV_RETRYABLE_ACTIONS = {
    "kick",
    "temp_ban",
    "perma_ban",
    "remove_from_squad",
    "disband_squad",
}
HLLV_ACTION_RETRY_DELAY_SECONDS = 0.75
PUNISH_MESSAGE_FALLBACK_OUTCOME = "punish_not_confirmed_message_sent"


class GameServerActionRejected(ValueError):
    """A syntactically valid game action was rejected by the game server."""


def _is_hll_vietnam(rcon_api) -> bool:
    try:
        return GameEnum(rcon_api.config.game) == GameEnum.HLL_VIETNAM
    except (AttributeError, TypeError, ValueError):
        return False


def _contains_player_id(value, player_id: str) -> bool:
    """Inspect the stable public RCON result shapes without assuming one game."""

    if isinstance(value, dict):
        direct = value.get("player_id") or value.get("playerId") or value.get("id")
        if str(direct or "").strip() == player_id:
            return True
        return any(_contains_player_id(item, player_id) for item in value.values())
    if isinstance(value, (list, tuple, set)):
        return any(_contains_player_id(item, player_id) for item in value)
    return False


def _player_is_offline(rcon_api, player_id: str) -> bool:
    try:
        return not _contains_player_id(rcon_api.get_players(), player_id)
    except Exception:
        return False


def _player_has_ban(rcon_api, player_id: str, *, permanent: bool) -> bool:
    try:
        bans = rcon_api.get_perma_bans() if permanent else rcon_api.get_temp_bans()
        return _contains_player_id(bans, player_id)
    except Exception:
        return False


def _run_game_action(action: str, rcon_api, operation, *, verify=None):
    """Execute an action with the narrow HLLV retry policy.

    HLL keeps its existing one-shot semantics. For HLLV, retryable actions are
    first verified after an ambiguous response and are then attempted exactly
    once more. This fixes transient HLLV command rejections without risking
    duplicate messages or punishments.
    """

    retryable = _is_hll_vietnam(rcon_api) and action in HLLV_RETRYABLE_ACTIONS
    first_error = None
    try:
        result = operation()
    except (
        HLLCommandError,
        HLLCommandFailedError,
        HLLConnectionCommandFailedError,
    ) as exc:
        if not retryable:
            raise
        first_error = exc
        result = False

    if result is not False:
        return result
    if not retryable:
        raise GameServerActionRejected(
            "The game server rejected the action; the incident remains open"
        )
    if verify is not None and verify():
        return True

    time.sleep(HLLV_ACTION_RETRY_DELAY_SECONDS)
    try:
        result = operation()
    except (
        HLLCommandError,
        HLLCommandFailedError,
        HLLConnectionCommandFailedError,
    ):
        if first_error is not None:
            raise first_error
        raise
    if result is not False:
        return result
    if verify is not None and verify():
        return True
    logger.warning(
        "HLL Vietnam %s action was rejected after one controlled retry", action
    )
    raise GameServerActionRejected(
        "The game server rejected the action; the incident remains open"
    )


def _punish_with_message_fallback(
    rcon_api,
    *,
    player_id: str,
    player_name: str | None,
    reason: str,
    user_name: str,
):
    """Warn a player when the game cannot confirm an immediate punishment.

    HLL and HLL Vietnam can reject ``PunishPlayer`` with an internal error when
    the selected player is already dead. The RCON protocol does not expose a
    reliable alive/dead flag, so the error cannot be distinguished from every
    other transient server-side rejection. In that narrow situation we keep
    the moderation intent visible by sending the reason as a direct message.

    The structured result is deliberately not reported as a successful
    punishment. Discord uses it to show the fallback and keeps the incident
    open for an administrator to review.
    """

    try:
        return _run_game_action(
            "punish",
            rcon_api,
            lambda: rcon_api.punish(
                player_id,
                reason=reason,
                by=user_name,
                player_name=player_name,
            ),
        )
    except (
        HLLCommandError,
        HLLCommandFailedError,
        HLLConnectionCommandFailedError,
        GameServerActionRejected,
    ) as punish_error:
        # Authentication and other client-side protocol errors are not
        # evidence that the target was already dead. Surface those unchanged
        # instead of disguising a configuration problem as a useful fallback.
        if isinstance(punish_error, HLLCommandError) and punish_error.status_code < 500:
            raise
        fallback_message = f"Punish-Hinweis / Punishment notice: {reason}"
        try:
            _run_game_action(
                "message",
                rcon_api,
                lambda: rcon_api.message_player(
                    player_id,
                    message=fallback_message,
                    by=user_name,
                    save_message=True,
                    player_name=player_name,
                ),
            )
        except Exception as fallback_error:
            logger.warning(
                "PunishPlayer was rejected and its player-message fallback "
                "also failed (%s)",
                fallback_error.__class__.__name__,
            )
            raise punish_error from fallback_error

        logger.info(
            "PunishPlayer was not confirmed; sent the moderation reason to "
            "the player as a fallback"
        )
        return {
            "outcome": PUNISH_MESSAGE_FALLBACK_OUTCOME,
            "punished": False,
            "message_sent": True,
            "possible_reason": "player_not_alive",
        }


def _parse_csv(value: str | None) -> list[str]:
    return [item.strip() for item in (value or "").split(",") if item.strip()]


def _parse_datetime(value: str | None):
    if not value:
        return None
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def _manual_incident_context(reason: str) -> dict:
    context_mode = os.getenv("MOBILE_CONTEXT_V2", "disabled").strip().lower()
    if context_mode in {"1", "true", "on", "enabled"}:
        context_mode = "enabled"
    elif context_mode != "shadow":
        return {"subjects": [], "target_id": None, "target_name": None}
    try:
        api = _rcon_api()
        detailed = api.get_detailed_players()
        players = list((detailed.get("players") or {}).values())
        squads = flatten_team_view(api.get_team_view())
        parsed = parse_chat_report(
            f"!admin {reason}",
            current_players=players,
            current_squads=squads,
            reporter_context={},
            context_mode=context_mode,
        )
        if parsed:
            return {
                "subjects": parsed["subjects"],
                "target_id": parsed["target_id"],
                "target_name": parsed["target_name"],
            }
    except Exception:
        # A temporary RCON failure must not prevent a manual general incident.
        logger.exception("Unable to resolve context for manual mobile incident")
    return {"subjects": [], "target_id": None, "target_name": None}


@csrf_exempt
@login_required()
@require_http_methods(["GET", "POST"])
def incidents(request):
    command = "mobile_incidents"
    if disabled := _require_enabled(command):
        return disabled
    if request.method == "GET":
        if not request.user.has_perm("api.can_view_admin_incidents"):
            return _error(command, "Missing incident view permission", 403)
        try:
            result = list_incidents(
                statuses=_parse_csv(request.GET.get("status")),
                server_numbers=[
                    int(value) for value in _parse_csv(request.GET.get("server_number"))
                ],
                assigned_to=request.GET.get("assigned_to"),
                updated_after=_parse_datetime(request.GET.get("updated_after")),
                limit=int(request.GET.get("limit", 100)),
            )
        except (TypeError, ValueError) as exc:
            return _error(command, str(exc), 400)
        return api_response(command=command, failed=False, result=result)

    if not request.user.has_perm("api.can_create_admin_incidents"):
        return _error(command, "Missing incident create permission", 403)
    try:
        data = _json_body(request)
        server_number = int(data.get("server_number", get_server_number()))
        if server_number != int(get_server_number()) and not data.get("forwarded"):
            try:
                response = forward_mobile_request_to_server(
                    request,
                    server_number,
                    request.path,
                    data=data,
                    method="POST",
                )
            except ValueError as exc:
                return _error(command, str(exc), 503)
            return HttpResponse(
                content=response.content,
                status=response.status_code,
                content_type=response.headers.get("content-type", "application/json"),
            )
        reason = str(data["reason"])
        context = _manual_incident_context(reason)
        result, created = create_incident(
            server_number=server_number,
            source="manual",
            reason=reason,
            raw_message=reason,
            actor=request.user.username,
            reporter_id=data.get("reporter_id"),
            reporter_name=data.get("reporter_name"),
            target_id=data.get("target_id") or context["target_id"],
            target_name=data.get("target_name") or context["target_name"],
            subjects=context["subjects"],
            idempotency_key=request.headers.get("Idempotency-Key", ""),
        )
    except (KeyError, TypeError, ValueError) as exc:
        return _error(command, str(exc), 400)
    record_mobile_audit(
        username=request.user.username,
        command="mobile_incident_created",
        request=request,
        server_number=result["server_number"],
        incident_id=result["id"],
        arguments={"source": "manual"},
        result={"created": created, "revision": result["revision"]},
    )
    return api_response(
        command=command, failed=False, result={**result, "created": created}
    )


@csrf_exempt
@login_required()
@require_http_methods(["GET", "PATCH"])
def incident_detail(request, incident_id):
    command = "mobile_incident_detail"
    if disabled := _require_enabled(command):
        return disabled
    if not request.user.has_perm("api.can_view_admin_incidents"):
        return _error(command, "Missing incident view permission", 403)
    if request.method == "GET":
        try:
            result = get_incident(str(incident_id))
        except IncidentNotFound as exc:
            return _error(command, str(exc), 404)
        if int(result["server_number"]) != int(
            get_server_number()
        ) and not request.GET.get("forwarded"):
            try:
                response = forward_mobile_request_to_server(
                    request,
                    int(result["server_number"]),
                    request.path,
                    method="GET",
                    params=dict(request.GET),
                )
            except ValueError as exc:
                result["live_context"] = {
                    "available": False,
                    "reason": str(exc),
                    "reporter": None,
                    "subjects": {},
                }
            else:
                return HttpResponse(
                    content=response.content,
                    status=response.status_code,
                    content_type=response.headers.get(
                        "content-type", "application/json"
                    ),
                )
        else:
            result["live_context"] = incident_live_context(request, result)
        return api_response(command=command, failed=False, result=result)

    try:
        data = _json_body(request)
        operation = str(data["operation"])
        if operation in {"claim", "unclaim", "cancel_leadership_vote"} and not request.user.has_perm(
            "api.can_claim_admin_incidents"
        ):
            return _error(command, "Missing incident claim permission", 403)
        if operation in {
            "resolved",
            "dismissed",
            "reopen",
        } and not request.user.has_perm("api.can_resolve_admin_incidents"):
            return _error(command, "Missing incident resolve permission", 403)
        if operation == "reassign" and not request.user.has_perm(
            "api.can_reassign_admin_incidents"
        ):
            return _error(command, "Missing incident reassign permission", 403)
        if operation == "reassign":
            assigned_to = str(data.get("assigned_to") or "").strip()
            try:
                assignee = User.objects.get(username=assigned_to, is_active=True)
            except User.DoesNotExist:
                return _error(command, "Assignee is not an active CRCON user", 400)
            if not assignee.has_perm("api.can_claim_admin_incidents"):
                return _error(command, "Assignee cannot claim incidents", 400)
        if operation == "link_target" and not request.user.has_perm(
            "api.can_create_admin_incidents"
        ):
            return _error(command, "Missing incident update permission", 403)
        result = mutate_incident(
            str(incident_id),
            actor=request.user.username,
            expected_revision=int(data["revision"]),
            operation=operation,
            payload=data,
            idempotency_key=request.headers.get("Idempotency-Key", ""),
        )
    except IncidentNotFound as exc:
        return _error(command, str(exc), 404)
    except IncidentConflict as exc:
        return _error(command, str(exc), 409)
    except (InvalidIncidentTransition, KeyError, TypeError, ValueError) as exc:
        return _error(command, str(exc), 400)
    record_mobile_audit(
        username=request.user.username,
        command=f"mobile_incident_{operation}",
        request=request,
        server_number=result["server_number"],
        incident_id=str(incident_id),
        arguments={"expected_revision": data["revision"]},
        result={"status": result["status"], "revision": result["revision"]},
    )
    return api_response(command=command, failed=False, result=result)


@csrf_exempt
@login_required()
@require_http_methods(["POST"])
def incident_notes(request, incident_id):
    command = "mobile_incident_note"
    if disabled := _require_enabled(command):
        return disabled
    if not request.user.has_perm("api.can_create_admin_incidents"):
        return _error(command, "Missing incident create permission", 403)
    try:
        data = _json_body(request)
        result = mutate_incident(
            str(incident_id),
            actor=request.user.username,
            expected_revision=int(data["revision"]),
            operation="note",
            payload=data,
            idempotency_key=request.headers.get("Idempotency-Key", ""),
        )
    except IncidentNotFound as exc:
        return _error(command, str(exc), 404)
    except IncidentConflict as exc:
        return _error(command, str(exc), 409)
    except (KeyError, TypeError, ValueError) as exc:
        return _error(command, str(exc), 400)
    record_mobile_audit(
        username=request.user.username,
        command="mobile_incident_note_added",
        request=request,
        server_number=result["server_number"],
        incident_id=str(incident_id),
        arguments={"expected_revision": data["revision"]},
        result={"revision": result["revision"]},
    )
    return api_response(command=command, failed=False, result=result)


@csrf_exempt
@login_required()
@require_http_methods(["POST"])
def incident_subjects(request, incident_id):
    command = "mobile_incident_subject"
    if disabled := _require_enabled(command):
        return disabled
    if not request.user.has_perm("api.can_create_admin_incidents"):
        return _error(command, "Missing incident update permission", 403)
    try:
        data = _json_body(request)
        result = mutate_incident_subject(
            str(incident_id),
            actor=request.user.username,
            expected_revision=int(data["revision"]),
            operation="add",
            payload=data,
            idempotency_key=request.headers.get("Idempotency-Key", ""),
        )
    except IncidentNotFound as exc:
        return _error(command, str(exc), 404)
    except IncidentConflict as exc:
        return _error(command, str(exc), 409)
    except (KeyError, TypeError, ValueError) as exc:
        return _error(command, str(exc), 400)
    subject = result.get("primary_subject")
    record_mobile_audit(
        username=request.user.username,
        command="mobile_incident_subject_added",
        request=request,
        server_number=result["server_number"],
        incident_id=str(incident_id),
        arguments={"subject_id": subject.get("id") if subject else None},
        result={"revision": result["revision"]},
    )
    return api_response(command=command, failed=False, result=result)


@csrf_exempt
@login_required()
@require_http_methods(["PATCH"])
def incident_subject_detail(request, incident_id, subject_id):
    command = "mobile_incident_subject_detail"
    if disabled := _require_enabled(command):
        return disabled
    if not request.user.has_perm("api.can_create_admin_incidents"):
        return _error(command, "Missing incident update permission", 403)
    try:
        data = _json_body(request)
        operation = str(data["operation"])
        result = mutate_incident_subject(
            str(incident_id),
            actor=request.user.username,
            expected_revision=int(data["revision"]),
            operation=operation,
            payload=data,
            subject_id=str(subject_id),
            idempotency_key=request.headers.get("Idempotency-Key", ""),
        )
    except IncidentNotFound as exc:
        return _error(command, str(exc), 404)
    except IncidentConflict as exc:
        return _error(command, str(exc), 409)
    except (InvalidIncidentTransition, KeyError, TypeError, ValueError) as exc:
        return _error(command, str(exc), 400)
    record_mobile_audit(
        username=request.user.username,
        command=f"mobile_incident_subject_{operation}",
        request=request,
        server_number=result["server_number"],
        incident_id=str(incident_id),
        arguments={"subject_id": str(subject_id)},
        result={"revision": result["revision"]},
    )
    return api_response(command=command, failed=False, result=result)


def _switch_player(rcon_api, player_id: str) -> tuple[str, int]:
    """Resolve the current canonical game ID and side without the roster cache."""
    players = [
        row for row in rcon_api.get_all_player_info(strict=True, fresh=True)
        if player_id and row.get("iD") == player_id
    ]
    if len(players) != 1:
        raise IncidentConflict("Player is offline or ambiguous. Refresh the report.")
    team = players[0].get("team")
    if type(team) is not int or team not in (1, 2):
        raise IncidentConflict("Player is not assigned to a team")
    return str(players[0].get("name") or player_id), team


def _execute_action(action: str, data: dict, user_name: str, incident: dict):
    from . import views

    player_id = str(data.get("player_id") or incident.get("target_id") or "").strip()
    subject_id = str(data.get("subject_id") or "") or None
    if action == "disband_squad":
        subject = next(
            (
                item
                for item in incident.get("subjects") or []
                if item.get("id") == subject_id
                and item.get("kind") in {"player", "squad"}
                and item.get("state") == "confirmed"
            ),
            None,
        )
        if not subject:
            raise ValueError("Select a confirmed squad before disbanding it")
        reason = str(data.get("reason") or "").strip()
        if not reason or data.get("confirmed") is not True:
            raise ValueError("Disbanding a squad requires a reason and confirmation")
        team = str(subject.get("team") or "").strip()
        squad_name = str(subject.get("squad_name") or "").strip()
        if not team or not squad_name:
            raise ValueError("The confirmed squad has no team or squad name")
        return _run_game_action(
            action,
            views.rcon_api,
            lambda: views.rcon_api.disband_squad_by_name(team, squad_name, reason),
        )

    subject = confirmed_action_subject(
        incident,
        player_id=player_id,
        subject_id=subject_id,
        allow_reporter=data.get("reporter_action") is True,
    )
    if action == "switch_team":
        if data.get("confirmed") is not True:
            raise ValueError("Confirm the team switch first")
        _, current = _switch_player(views.rcon_api, player_id)
        if current != data.get("from_team"):
            raise IncidentConflict("Team changed since the preview. Refresh the report.")
        # A second toggle would undo a successful switch after a lost response.
        with views.rcon_api.without_retries():
            if views.rcon_api.switch_player_now(player_id) is not True:
                raise GameServerActionRejected("The game server did not confirm the team switch")
        return True
    player_name = str(
        data.get("player_name")
        or subject.get("display_name")
        or subject.get("leader_name")
        or incident.get("target_name")
        or ""
    ).strip()
    if action == "message":
        message = str(data.get("message") or "").strip()
        if not message:
            raise ValueError("Message is required")
        return _run_game_action(
            action,
            views.rcon_api,
            lambda: views.rcon_api.message_player(
                player_id,
                message=message,
                by=user_name,
                save_message=True,
                player_name=player_name or None,
            ),
        )
    if action in {"punish", "kick", "temp_ban", "perma_ban"}:
        reason = str(data.get("reason") or "").strip()
        if not reason:
            raise ValueError("A reason is required")
        if action == "punish":
            return _punish_with_message_fallback(
                views.rcon_api,
                player_id=player_id,
                reason=reason,
                user_name=user_name,
                player_name=player_name or None,
            )
        if action == "kick":
            if data.get("confirmed") is not True:
                raise ValueError("Kick requires explicit confirmation")
            return _run_game_action(
                action,
                views.rcon_api,
                lambda: views.rcon_api.kick(
                    player_id,
                    reason=reason,
                    by=user_name,
                    player_name=player_name or None,
                ),
                verify=lambda: _player_is_offline(views.rcon_api, player_id),
            )
        if action == "perma_ban":
            if data.get("confirmed") is not True:
                raise ValueError("Permanent ban requires explicit confirmation")
            return _run_game_action(
                action,
                views.rcon_api,
                lambda: views.rcon_api.perma_ban(
                    player_id,
                    reason=reason,
                    by=user_name,
                    player_name=player_name or None,
                ),
                verify=lambda: _player_has_ban(
                    views.rcon_api, player_id, permanent=True
                ),
            )
        duration_hours = int(data.get("duration_hours", 2))
        if data.get("confirmed") is not True or not 1 <= duration_hours <= 720:
            raise ValueError("Temp ban requires confirmation and 1-720 hours")
        return _run_game_action(
            action,
            views.rcon_api,
            lambda: views.rcon_api.temp_ban(
                player_id,
                duration_hours=duration_hours,
                reason=reason,
                by=user_name,
                player_name=player_name or None,
            ),
            verify=lambda: _player_has_ban(views.rcon_api, player_id, permanent=False),
        )
    if action == "blacklist":
        reason = str(data.get("reason") or "").strip()
        blacklist_id = int(data.get("blacklist_id", 0))
        if not reason or blacklist_id < 0 or data.get("confirmed") is not True:
            raise ValueError("Blacklist requires a reason and explicit confirmation")
        return _run_game_action(
            action,
            views.rcon_api,
            lambda: views.rcon_api.add_blacklist_record(
                player_id=player_id,
                blacklist_id=blacklist_id,
                reason=reason,
                admin_name=user_name,
            ),
        )
    if action == "comment":
        comment = str(data.get("comment") or "").strip()
        if not comment:
            raise ValueError("Comment is required")
        return views.rcon_api.post_player_comment(
            player_id=player_id, comment=comment, by=user_name
        )
    if action == "remove_from_squad":
        if subject.get("kind") not in {"player", "squad"} or not subject.get(
            "squad_name"
        ):
            raise ValueError("Select a player from a confirmed squad")
        reason = str(data.get("reason") or "").strip()
        if not reason or data.get("confirmed") is not True:
            raise ValueError(
                "Removing a player from a squad requires a reason and confirmation"
            )
        return _run_game_action(
            action,
            views.rcon_api,
            lambda: views.rcon_api.remove_player_from_squad(player_id, reason),
        )
    raise ValueError("Unsupported mobile action")


@csrf_exempt
@login_required()
@require_http_methods(["POST"])
def incident_actions(request, incident_id):
    command = "mobile_incident_action"
    if disabled := _require_enabled(command):
        return disabled
    try:
        data = _json_body(request)
        incident = get_incident(str(incident_id))
        action = str(data["action"])
        permission = ACTION_PERMISSIONS[action]
        server_number = int(data.get("server_number", incident["server_number"]))
    except IncidentNotFound as exc:
        return _error(command, str(exc), 404)
    except (KeyError, TypeError, ValueError) as exc:
        return _error(command, str(exc), 400)
    if not request.user.has_perm(permission):
        return _error(command, "Missing player action permission", 403)
    if server_number != int(incident["server_number"]):
        return _error(command, "Action server does not match the incident", 400)
    if incident["status"] == "new" and not request.user.has_perm(
        "api.can_claim_admin_incidents"
    ):
        return _error(command, "Missing incident claim permission", 403)
    if incident["assigned_to"] and incident["assigned_to"] != request.user.username:
        return _error(command, "Incident is already claimed by another admin", 409)

    if server_number != int(get_server_number()) and not data.get("forwarded"):
        try:
            response = forward_mobile_request_to_server(
                request, server_number, request.path, data
            )
        except ValueError as exc:
            return _error(command, str(exc), 503)
        return HttpResponse(
            content=response.content,
            status=response.status_code,
            content_type=response.headers.get("content-type", "application/json"),
        )

    idempotency_key = request.headers.get("Idempotency-Key", "")
    try:
        reservation, created = reserve_incident_action(
            str(incident_id),
            actor=request.user.username,
            action=action,
            arguments=data,
            idempotency_key=idempotency_key,
            confirm_subject_id=str(data.get("confirm_subject_id") or "") or None,
            validate_action_subject=True,
        )
    except IncidentNotFound as exc:
        return _error(command, str(exc), 404)
    except IncidentConflict as exc:
        return _error(command, str(exc), 409)
    except (InvalidIncidentTransition, ValueError) as exc:
        return _error(command, str(exc), 400)
    if not created:
        if reservation["event_type"] == "action_started":
            return _error(command, "Action with this key is still running", 409)
        return api_response(
            command=command,
            failed=reservation["event_type"] == "action_failed",
            result={"cached": True, "event": reservation},
        )

    try:
        result = _execute_action(
            action,
            data,
            request.user.username,
            get_incident(str(incident_id)),
        )
        updated_incident = complete_incident_action(
            idempotency_key, result=result, error=None
        )
        record_mobile_audit(
            username=request.user.username,
            command=f"mobile_player_{action}",
            request=request,
            server_number=server_number,
            incident_id=str(incident_id),
            arguments={**data, "subject_id": data.get("subject_id")},
            result=result,
        )
    except Exception as exc:
        complete_incident_action(idempotency_key, error=repr(exc))
        record_mobile_audit(
            username=request.user.username,
            command=f"mobile_player_{action}_failed",
            request=request,
            server_number=server_number,
            incident_id=str(incident_id),
            arguments=data,
            result={"error": repr(exc)},
        )
        return _error(command, repr(exc), 502)
    return api_response(
        command=command,
        failed=False,
        result={"action_result": result, "incident": updated_incident},
    )
