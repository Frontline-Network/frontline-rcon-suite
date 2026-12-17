import inspect
import logging
import os
import sys
import time
import traceback
from functools import wraps
from typing import Any, Callable

import pydantic
from django.http import (
    HttpRequest,
    HttpResponse,
    HttpResponseBadRequest,
    HttpResponseNotAllowed,
)
from django.views.decorators.csrf import csrf_exempt
from django_ratelimit.decorators import ratelimit

from discord.utils import escape_markdown
from rcon.api_commands import get_rcon_api
from rcon.commands import HLLCommandFailedError
from rcon.blacklist import InvalidBlacklistExpiration
from rcon.connection import HLLCommandError, HLLServerError
from rcon.game_standby import GameServerPaused, check_game_access
from rcon.discord import send_to_discord_audit
from rcon.operational_health import rcon_latency_tracker
from rcon.system_usage import system_usage_sampler
from rcon.types import (
    PublicInfoMapType,
    PublicInfoNameType,
    PublicInfoPlayerType,
    PublicInfoScoreType,
    PublicInfoType,
)
from rcon.user_config.rcon_server_settings import RconServerSettingsUserConfig
from rcon.user_config.utils import InvalidKeysConfigurationError
from rcon.utils import MapsHistory, get_server_number
from rcon.vip_dates import InvalidVipExpiration
from rconweb.settings import TAG_VERSION

from .audit_log import auto_record_audit, record_audit
from .auth import AUTHORIZATION, RconJsonResponse, api_response, login_required
from .decorators import permission_required, require_content_type, require_http_methods
from .forwarding import (
    forward_command,
    forwarding_unavailable_results,
    normalize_forward_server_numbers,
)
from .ratelimits import request_rate_limit_key
from .utils import _get_data

logger = logging.getLogger("rconweb")

rcon_api = get_rcon_api()


@csrf_exempt
@login_required()
@permission_required("api.can_restart_webserver", raise_exception=True)
@record_audit
@require_http_methods(["POST"])
def restart_gunicorn(request):
    """Restart gunicorn workers which reconnects Rcon endpoint instances"""
    exit_code = os.system(f"cat /code/rconweb/gunicorn.pid | xargs kill -HUP")
    error_msg = None
    if exit_code == 0:
        result = "Web server restarted successfully"
        failed = False
    else:
        result = "Web server failed to restart"
        failed = True
        error_msg = exit_code

    return api_response(result=result, failed=failed, error=error_msg)


def set_temp_msg(request, func, name):
    data = _get_data(request)
    failed = False
    error = None
    try:
        func(rcon_api, data["msg"], data["seconds"])
    except Exception as e:
        failed = True
        error = repr(e)

    return api_response(failed=failed, error=error, result=None, command=name)


@csrf_exempt
@require_http_methods(["GET"])
@ratelimit(key=request_rate_limit_key, rate="30/m", block=True)
def get_version(request):
    return api_response(TAG_VERSION, failed=False, command="get_version")


@csrf_exempt
@require_http_methods(["GET"])
@ratelimit(key=request_rate_limit_key, rate="60/m", block=True)
def get_public_info(request):
    try:
        check_game_access()
    except GameServerPaused:
        return api_response(
            failed=True, error="game_server_unavailable",
            command="get_public_info", status_code=503,
        )
    cached_cur_map = MapsHistory().get_current_map()
    if not cached_cur_map:
        logger.error("Can't get current map time, map_recorder is probably offline")
        current_map_start = None
        cap_flips = None
        match_time = 0
    else:
        current_map_start = cached_cur_map["start"]
        cap_flips = cached_cur_map["cap_flips"]
        match_time = cached_cur_map["match_time"]

    config = RconServerSettingsUserConfig.load_from_db()
    try:
        # Public polling should report an unavailable game server without
        # exposing transport details or fabricating live match information.
        with rcon_api.without_retries():
            gamestate = rcon_api.get_gamestate()
            slots = rcon_api.get_slots()
            server_config = rcon_api.get_server_config()
            vote_status = rcon_api.get_votemap_status()
            server_name = rcon_api.get_name()
    except (OSError, UnicodeDecodeError, HLLServerError, HLLCommandFailedError):
        logger.info("Public server overview unavailable: game server did not respond")
        return api_response(
            failed=True,
            error="game_server_unavailable",
            command="get_public_info",
            status_code=503,
        )
    current_players = slots["current_players"]
    max_players = slots["max_players"]

    current_map: PublicInfoMapType = {
        "map": gamestate["current_map"],
        "start": current_map_start,
    }

    next_map: PublicInfoMapType = {
        "map": gamestate["next_map"],
        "start": None,
    }

    score: PublicInfoScoreType = {
        "allied": gamestate["allied_score"],
        "axis": gamestate["axis_score"],
    }
    players: PublicInfoPlayerType = {
        "allied": gamestate["num_allied_players"],
        "axis": gamestate["num_axis_players"],
    }
    public_stats_port = os.getenv("PUBLIC_STATS_PORT", None)
    public_stats_port_https = os.getenv("PUBLIC_STATS_PORT_HTTPS", None)
    name: PublicInfoNameType = {
        "name": server_name,
        "short_name": config.short_name,
        "public_stats_port": int(public_stats_port) if public_stats_port else None,
        "public_stats_port_https": (
            int(public_stats_port_https) if public_stats_port_https else None
        ),
    }

    res: PublicInfoType = {
        "current_map": current_map,
        "next_map": next_map,
        "player_count": current_players,
        "max_player_count": max_players,
        "player_count_by_team": players,
        "score": score,
        "cap_flips": cap_flips,
        "match_time": match_time,
        "time_remaining": gamestate["time_remaining"].total_seconds(),
        "vote_status": vote_status,
        "name": name,
        "config": server_config,
    }

    return api_response(
        result=res,
        failed=False,
        command="get_public_info",
    )


@login_required()
@csrf_exempt
@require_http_methods(["GET"])
def get_system_usage(request):
    from rcon.instance_presentation import host_resources_enabled
    if not host_resources_enabled():
        return api_response(error="Host resources are restricted to operator installations",
                            command="get_system_usage", failed=True, status_code=403)
    try:
        window_minutes = int(request.GET.get("window_minutes", "15"))
    except ValueError:
        window_minutes = 15
    if window_minutes not in {5, 15, 60}:
        return api_response(
            error="window_minutes must be one of 5, 15 or 60",
            command="get_system_usage",
            failed=True,
            status_code=400,
        )
    return api_response(
        result=system_usage_sampler.get_snapshot(window_seconds=window_minutes * 60),
        failed=False,
        command="get_system_usage",
    )


def audit(func_name, request, arguments):
    # A few get_ methods can be called w/ POST but don't modify anything
    # so filtering like this should work since this is only for the RconAPI exposed
    # endpoints, manually defined endpoints use the @record_audit endpoint
    dont_audit = ["get_", "validate_"]

    try:
        if any(func_name.startswith(s) for s in dont_audit):
            return
        args = dict(**arguments)
        try:
            del args["by"]
        except KeyError:
            pass
        arguments = " ".join(
            [f"{k}: `{escape_markdown(str(v))}`" for k, v in args.items()]
        )
        send_to_discord_audit(
            message=f"{arguments}",
            command_name=func_name,
            by=request.user.username,
            md_escape_message=False,
        )
    except:
        logger.exception("Can't send audit log")


# This is were all the RCON commands are turned into HTTP endpoints
def expose_api_endpoint(
    func: Callable,
    command_name: str,
    permissions: list[str] | set[str] | str,
    endpoint_allowed_http_methods: dict[Callable, list[str]],
):
    @csrf_exempt
    @login_required()
    @auto_record_audit(command_name)
    @permission_required(permissions, raise_exception=True)
    @require_http_methods(endpoint_allowed_http_methods[func])
    @wraps(func)
    def wrapper(request: HttpRequest):
        request_started = time.monotonic()
        parameters = inspect.signature(func).parameters
        aliases = getattr(func, "_parameter_aliases", {})
        arguments = {}
        failure = False
        rcon_unavailable = False
        upstream_status = None
        others = None
        error: str | None = None
        errors_as_json: bool = False
        res: Any = None
        data = _get_data(request)
        if not isinstance(data, dict):
            return RconJsonResponse(
                {"result": None, "command": command_name, "arguments": {},
                 "failed": True, "error": "Expected a JSON object",
                 "forward_results": None, "version": TAG_VERSION},
                status=400,
            )

        if isinstance(data, dict) and (
            data.get("forward") or "forward_server_numbers" in data
        ):
            try:
                forward_server_numbers = normalize_forward_server_numbers(
                    data.get("forward_server_numbers")
                )
            except ValueError as exc:
                return RconJsonResponse(
                    {
                        "result": None,
                        "command": command_name,
                        "arguments": data,
                        "failed": True,
                        "error": str(exc),
                        "forward_results": None,
                        "version": TAG_VERSION,
                    },
                    status=400,
                )
            if forward_server_numbers is not None:
                data["forward_server_numbers"] = list(forward_server_numbers)

        json_invalid_content_type_error = f"InvalidContentType: {request.method} {request.path} was called with {request.content_type}, expected one of {','.join(['application/json'])}"
        if request.method not in endpoint_allowed_http_methods[func]:
            return HttpResponseNotAllowed([request.method])
        # There's nothing in RconAPI that will accept file uploads or any other weird content types
        # but if we added that we would have to update this
        elif request.method == "POST" and request.content_type != "application/json":
            logger.info(json_invalid_content_type_error)

        # This is a total hack to avoid having to name every single parameter for
        # every single user config endpoint
        if "kwargs" in parameters.keys():
            if data.pop("errors_as_json", None):
                errors_as_json = True
            arguments = data
            arguments["by"] = request.user.username
        else:
            # Scrape out special case parameters, like the author of a request is the user name making the request
            # This does not cast argument types, so things that come in from GET parameters are all going to be strings
            # so we need to handle this properly inside methods if the types matter
            for alias, pname in aliases.items():
                if alias in data:
                    data[pname] = data.pop(alias)
            for pname, param in parameters.items():
                if pname in ("by", "admin_name"):
                    arguments[pname] = request.user.username
                elif param.default != inspect._empty:
                    arguments[pname] = data.get(pname, param.default)
                else:
                    try:
                        arguments[pname] = data[pname]
                    except KeyError:
                        logger.error(
                            f"Bad request for {request.method} {request.path} {pname=} {param=}"
                        )
                        return HttpResponseBadRequest(
                            f"Missing mandatory parameter: {pname}"
                        )

        safe_arguments = dict(arguments)
        safe_response_data = dict(data)
        if command_name == "send_frontline_vip_verification_code":
            if "code" in safe_arguments:
                safe_arguments["code"] = "[redacted]"
            if "code" in safe_response_data:
                safe_response_data["code"] = "[redacted]"

        try:
            logger.debug("API command %s", command_name)
            res = func(**arguments)
            if command_name == "add_vip" and res is False:
                raise HLLCommandFailedError("The game server rejected the VIP grant")
            if command_name == "remove_vip" and res is False:
                raise HLLCommandFailedError("VIP removal was not confirmed; the stored entitlement was kept")

            # A few get_ methods can be called w/ POST but don't modify anything
            # so filtering like this should work since this is only for the RconAPI exposed
            # endpoints, manually defined endpoints use the @record_audit endpoint
            # also skip auditing user config endpoints, those are handled in RconAPI
            if (
                not command_name.startswith("get_")
                and not command_name.startswith("validate_")
                and not command_name.endswith("_config")
                and command_name != "preview_player_message"
            ):
                audit(command_name, request, safe_arguments)

        # This is a bit janky but catch any UserConfig validation errors that have bubbled up and convert
        # the error message as required
        except pydantic.ValidationError as e:
            failure = True
            if errors_as_json:
                error = e.json()
            else:
                error = str(e)
        except InvalidKeysConfigurationError as e:
            failure = True
            if errors_as_json:
                error = e.asdict()
            else:
                error = str(e)
        except (InvalidVipExpiration, InvalidBlacklistExpiration) as exc:
            return api_response(command=command_name, arguments=safe_response_data, failed=True,
                                error=str(exc), status_code=400)
        except HLLCommandFailedError as e:
            failure = True
            error = e.args[0] if e.args else None
        except GameServerPaused:
            return api_response(
                command=command_name, arguments=safe_response_data, failed=True,
                error="game_server_unavailable", status_code=503,
            )
        except HLLServerError as exc:
            # A game/protocol failure is not an unexpected application bug.
            # The command may have taken effect, so preserve an unknown outcome
            # and never replay it or turn it into a successful response.
            failure = True
            upstream_status = (
                504 if isinstance(exc, HLLCommandError) and exc.status_code == 504 else 502
            )
            logger.warning(
                "Game server did not confirm RCON command %s (%s)",
                command_name, type(exc).__name__,
            )
            error = (
                "The game server did not confirm the command. Its outcome is unknown; "
                "check the current state before trying again."
            )
        except (TimeoutError, OSError):
            logger.exception(
                "RCON command %s timed out or could not reach the game server",
                command_name,
            )
            failure = True
            rcon_unavailable = True
            error = "The game server did not respond in time. Please try again shortly."

        # Handle all the special cases of forwarding commands here so we don't
        # have to pass in HTTP requests, sessionids, auth headers, etc. to RconAPI
        # using forward_command and not forward_request so that the `forwarded`parameter
        # is passed to avoid infinite loops of forwarding
        config = RconServerSettingsUserConfig.load_from_db()
        if config.broadcast_unbans and func == rcon_api.unban:
            try:
                others = forward_command(
                    path=request.path,
                    sessionid=request.COOKIES.get("sessionid"),
                    auth_header=request.headers.get(AUTHORIZATION),
                    json=data,
                )
            except Exception as e:
                logger.warning("Unexpected forwarding error (%s)", type(e).__name__)
                others = forwarding_unavailable_results(
                    data.get("forward_server_numbers")
                )
        # Handle all the other non special case forwarding
        elif data.get("forward"):
            try:
                others = forward_command(
                    path=request.path,
                    sessionid=request.COOKIES.get("sessionid"),
                    auth_header=request.headers.get(AUTHORIZATION),
                    json=data,
                )
            except Exception as e:
                logger.warning("Unexpected forwarding error (%s)", type(e).__name__)
                others = forwarding_unavailable_results(
                    data.get("forward_server_numbers")
                )

        response = RconJsonResponse(
            dict(
                result=res,
                command=command_name,
                arguments=safe_response_data,
                failed=failure,
                error=error,
                forward_results=others,
                version=TAG_VERSION,
            ),
            status=upstream_status or (
                504 if rcon_unavailable else (400 if error is not None else 200)
            ),
        )

        rcon_latency_tracker.record(
            time.monotonic() - request_started,
            failed=failure or rcon_unavailable or error is not None,
        )
        return response

    return wrapper


@login_required()
@permission_required("api.can_view_connection_info", raise_exception=True)
@csrf_exempt
@require_http_methods(["GET"])
def get_connection_info(request):
    config = RconServerSettingsUserConfig.load_from_db()
    # This endpoint reports RCON availability even for archive-only instances.
    # Suppress cached live names and tell the UI to suspend its game queries.
    standby = None
    try:
        check_game_access()
        name = rcon_api.get_name()
    except GameServerPaused as pause:
        name = config.short_name
        standby = pause.reason
    return api_response(
        {
            "name": name,
            **({"game_server_standby": standby} if standby else {}),
            "port": os.getenv("RCONWEB_PORT"),
            "link": str(config.server_url) if config.server_url else config.server_url,
            "server_number": int(get_server_number()),
            "game": rcon_api.config.game.value,
        },
        failed=False,
        command="get_connection_info",
    )


@csrf_exempt
@login_required()
@permission_required(["api.can_run_raw_commands", "api.can_view_live_map"], raise_exception=True)
# Specifically allow GET requests because some raw commands are very simple
# and can be used with query parameters in your browser
@require_http_methods(["GET", "POST"])
@require_content_type()
def run_raw_command(request):
    data = _get_data(request)
    command = data.get("command")
    if not command:
        res = 'Parameter "command" must not be none'
    else:
        try:
            check_game_access()
            res = rcon_api._str_request(command, can_fail=True, log_info=True)
        except GameServerPaused:
            return HttpResponse("game_server_unavailable", status=503, content_type="text/plain")
        except HLLCommandFailedError:
            res = "Command returned FAIL"
        except:
            logging.exception("Internal error when executing raw command")
            res = "Internal error!\n\n" + traceback.format_exc()
    return HttpResponse(res, content_type="text/plain")


ENDPOINT_PERMISSIONS: dict[Callable, list[str] | set[str] | str] = {
    rcon_api.message_all_players: "api.can_message_players",
    rcon_api.edit_player_soldier: "api.can_edit_player_soldier",
    rcon_api.edit_player_account: "api.can_edit_player_account",
    rcon_api.disband_squad: "api.can_disband_squad",
    rcon_api.disband_squad_by_name: "api.can_disband_squad",
    rcon_api.remove_player_from_squad: "api.can_remove_player_from_squad",
    rcon_api.set_warmup_timer: "api.can_set_warmup_timer",
    rcon_api.set_match_timer: "api.can_set_match_timer",
    rcon_api.remove_match_timer: "api.can_remove_match_timer",
    rcon_api.remove_warmup_timer: "api.can_remove_warmup_timer",
    rcon_api.set_dynamic_weather_enabled: "api.can_set_dynamic_weather_enabled",
    rcon_api.add_admin: "api.can_add_admin_roles",
    rcon_api.add_map_to_rotation: "api.can_add_map_to_rotation",
    rcon_api.add_map_to_votemap_whitelist: "api.can_add_map_to_whitelist",
    rcon_api.add_maps_to_rotation: "api.can_add_maps_to_rotation",
    rcon_api.add_maps_to_votemap_whitelist: "api.can_add_maps_to_whitelist",
    rcon_api.add_message_template: "api.can_add_message_templates",
    rcon_api.add_vip: "api.can_add_vip",
    rcon_api.ban_profanities: "api.can_ban_profanities",
    rcon_api.clear_cache: "api.can_clear_crcon_cache",
    rcon_api.delete_message_template: "api.can_delete_message_templates",
    rcon_api.edit_message_template: "api.can_edit_message_templates",
    rcon_api.flag_player: "api.can_flag_player",
    rcon_api.kick: "api.can_kick_players",
    rcon_api.message_player: "api.can_message_players",
    rcon_api.send_frontline_vip_verification_code: "api.can_message_players",
    rcon_api.test_player_campaign: "api.can_message_players",
    rcon_api.test_vip_lifecycle_message: "api.can_message_players",
    rcon_api.perma_ban: {
        "api.can_perma_ban_players",
    },
    rcon_api.punish: "api.can_punish_players",
    rcon_api.remove_admin: "api.can_remove_admin_roles",
    rcon_api.remove_all_vips: "api.can_remove_all_vips",
    rcon_api.remove_map_from_rotation: "api.can_remove_map_from_rotation",
    rcon_api.remove_map_from_votemap_whitelist: "api.can_remove_map_from_whitelist",
    rcon_api.remove_maps_from_rotation: "api.can_remove_maps_from_rotation",
    rcon_api.remove_maps_from_votemap_whitelist: "api.can_remove_maps_from_whitelist",
    rcon_api.remove_perma_ban: "api.can_remove_perma_bans",
    rcon_api.remove_temp_ban: "api.can_remove_temp_bans",
    rcon_api.remove_vip: "api.can_remove_vip",
    rcon_api.reset_map_votemap_whitelist: "api.can_reset_map_whitelist",
    rcon_api.reset_votekick_thresholds: "api.can_reset_votekick_threshold",
    rcon_api.set_votemap_whitelist: "api.can_set_map_whitelist",
    rcon_api.switch_player_now: "api.can_switch_players_immediately",
    rcon_api.switch_player_on_death: "api.can_switch_players_on_death",
    rcon_api.temp_ban: "api.can_temp_ban_players",
    rcon_api.unban_profanities: "api.can_unban_profanities",
    rcon_api.unban: {
        "api.can_remove_temp_bans",
        "api.can_remove_perma_bans",
    },
    rcon_api.unflag_player: "api.can_unflag_player",
    rcon_api.unwatch_player: "api.can_remove_player_watch",
    rcon_api.watch_player: "api.can_add_player_watch",
    rcon_api.get_admin_groups: "api.can_view_admin_groups",
    rcon_api.get_admin_ids: "api.can_view_admin_ids",
    rcon_api.get_admin_pings_discord_webhooks_config: "api.can_view_admin_pings_discord_webhooks_config",
    rcon_api.get_audit_discord_webhooks_config: "api.can_view_audit_discord_webhooks_config",
    rcon_api.get_auto_broadcasts_config: "api.can_view_auto_broadcast_config",
    rcon_api.get_campaign_delivery_status: "api.can_view_auto_broadcast_config",
    rcon_api.get_vip_lifecycle_status: "api.can_view_auto_broadcast_config",
    rcon_api.preview_vip_lifecycle: "api.can_view_auto_broadcast_config",
    rcon_api.get_auto_mod_level_config: "api.can_view_auto_mod_level_config",
    rcon_api.get_auto_mod_no_leader_config: "api.can_view_auto_mod_no_leader_config",
    rcon_api.get_auto_mod_seeding_config: "api.can_view_auto_mod_seeding_config",
    rcon_api.get_geofence_config: "api.can_manage_geofences",
    rcon_api.get_geofence_activity: "api.can_manage_geofences",
    rcon_api.set_geofence_objective: "api.can_manage_geofences",
    rcon_api.set_geofence_config: "api.can_manage_geofences",
    rcon_api.get_available_weapons: "api.can_view_auto_mod_seeding_config",
    # The catalogue contains only distinct flag labels and aggregate counts.
    # Every authenticated CRCON user may use it in the settings forms; no
    # player identities or comments are exposed.
    rcon_api.get_available_player_flags: set(),
    rcon_api.get_auto_mod_solo_tank_config: "api.can_view_auto_mod_solo_tank_config",
    rcon_api.get_autobalance_enabled: "api.can_view_autobalance_enabled",
    rcon_api.get_autobalance_threshold: "api.can_view_autobalance_threshold",
    rcon_api.get_ban: "api.can_view_player_bans",
    rcon_api.get_bans: {"api.can_view_temp_bans", "api.can_view_perma_bans"},
    rcon_api.get_broadcast_message: "api.can_view_broadcast_message",
    rcon_api.get_camera_discord_webhooks_config: "api.can_view_camera_discord_webhooks_config",
    rcon_api.get_camera_notification_config: "api.can_view_camera_config",
    rcon_api.get_chat_commands_config: "api.can_view_chat_commands_config",
    rcon_api.get_rcon_chat_commands_config: "api.can_view_rcon_chat_commands_config",
    rcon_api.get_chat_discord_webhooks_config: "api.can_view_chat_discord_webhooks_config",
    rcon_api.get_map_sequence: "api.can_view_current_map_sequence",
    rcon_api.get_detailed_player_info: "api.can_view_detailed_player_info",
    rcon_api.get_detailed_players: "api.can_view_detailed_players",
    rcon_api.get_expired_vip_config: "api.get_expired_vip_config",
    rcon_api.get_gamestate: "api.can_view_gamestate",
    rcon_api.get_historical_logs: "api.can_view_historical_logs",
    rcon_api.get_idle_autokick_time: "api.can_view_idle_autokick_time",
    rcon_api.get_ingame_mods: "api.can_view_ingame_admins",
    rcon_api.get_kills_discord_webhooks_config: "api.can_view_kills_discord_webhooks_config",
    rcon_api.get_log_line_webhook_config: "api.can_view_log_line_discord_webhook_config",
    rcon_api.get_logs: "api.can_view_game_logs",
    rcon_api.get_map_rotation: "api.can_view_map_rotation",
    rcon_api.get_map_shuffle_enabled: "api.can_view_map_shuffle_enabled",
    rcon_api.get_votemap_whitelist: "api.can_view_map_whitelist",
    rcon_api.get_map: "api.can_view_current_map",
    rcon_api.get_maps: "api.can_view_all_maps",
    rcon_api.get_message_templates: "api.can_view_message_templates",
    rcon_api.get_message_template_categories: "api.can_view_message_templates",
    rcon_api.get_message_template: "api.can_view_message_templates",
    rcon_api.get_all_message_templates: "api.can_view_message_templates",
    rcon_api.get_max_ping_autokick: "api.can_view_max_ping_autokick",
    rcon_api.get_name_kick_config: "api.can_view_name_kick_config",
    rcon_api.get_name: "api.can_view_server_name",
    rcon_api.get_next_map: "api.can_view_next_map",
    rcon_api.get_online_mods: "api.can_view_online_admins",
    rcon_api.get_perma_bans: "api.can_view_perma_bans",
    rcon_api.get_player_info: "api.can_view_player_info",
    rcon_api.get_player_profile: "api.can_view_player_profile",
    rcon_api.get_pending_session_events: "api.can_view_player_profile",
    rcon_api.get_pending_automod_actions: "api.can_view_player_profile",
    rcon_api.review_pending_automod_action: ["api.can_view_player_profile", "api.can_run_raw_commands"],
    rcon_api.resolve_pending_session_event: ["api.can_view_player_profile", "api.can_run_raw_commands"],
    rcon_api.get_player_ids: "api.can_view_playerids",
    rcon_api.get_player_comments: "api.can_view_player_comments",
    rcon_api.post_player_comment: "api.can_add_player_comments",
    rcon_api.get_player_messages: "api.can_view_player_messages",
    rcon_api.get_players_history: "api.can_view_player_history",
    rcon_api.get_players: "api.can_view_get_players",
    rcon_api.get_profanities: "api.can_view_profanities",
    rcon_api.get_queue_length: "api.can_view_queue_length",
    rcon_api.get_rcon_connection_settings_config: "api.can_view_rcon_connection_settings_config",
    rcon_api.get_rcon_server_settings_config: "api.can_view_rcon_server_settings_config",
    rcon_api.get_real_vip_config: "api.can_view_real_vip_config",
    rcon_api.get_recent_logs: "api.can_view_recent_logs",
    rcon_api.get_recent_logs_summary: "api.can_view_recent_logs",
    rcon_api.get_round_time_remaining: "api.can_view_round_time_remaining",
    rcon_api.get_scoreboard_config: "api.can_view_scorebot_config",
    rcon_api.get_scorebot_config: "api.can_view_scorebot_config",
    rcon_api.get_server_name_change_config: "api.can_view_server_name_change_config",
    rcon_api.get_server_settings: {
        "api.can_view_team_switch_cooldown",
        "api.can_view_autobalance_threshold",
        "api.can_view_autobalance_enabled",
        "api.can_view_idle_autokick_time",
        "api.can_view_max_ping_autokick",
        "api.can_view_queue_length",
        "api.can_view_vip_slots",
        "api.can_view_votekick_enabled",
        "api.can_view_votekick_threshold",
    },
    rcon_api.get_slots: "api.can_view_player_slots",
    rcon_api.get_standard_broadcast_messages: "api.can_view_standard_broadcast_messages",
    rcon_api.get_standard_punishments_messages: "api.can_view_standard_punishment_messages",
    rcon_api.get_standard_welcome_messages: "api.can_view_standard_welcome_messages",
    rcon_api.get_status: "api.can_view_get_status",
    rcon_api.get_steam_config: "api.can_view_steam_config",
    rcon_api.get_structured_logs: "api.can_view_structured_logs",
    rcon_api.get_team_objective_scores: "api.can_view_team_objective_scores",
    rcon_api.get_team_switch_cooldown: "api.can_view_team_switch_cooldown",
    rcon_api.get_team_view: "api.can_view_team_view",
    rcon_api.get_temp_bans: "api.can_view_temp_bans",
    rcon_api.get_tk_ban_on_connect_config: "api.can_view_tk_ban_on_connect_config",
    rcon_api.get_vac_game_bans_config: "api.can_view_vac_game_bans_config",
    rcon_api.get_vip_ids: "api.can_view_vip_ids",
    rcon_api.get_live_vip_ids: "api.can_view_vip_ids",
    rcon_api.get_vip_slots_num: "api.can_view_vip_slots",
    rcon_api.get_vips_count: "api.can_view_vip_count",
    rcon_api.get_votekick_autotoggle_config: "api.can_view_votekick_autotoggle_config",
    rcon_api.get_votekick_enabled: "api.can_view_votekick_enabled",
    rcon_api.get_votekick_thresholds: "api.can_view_votekick_threshold",
    rcon_api.get_votemap_config: "api.can_view_votemap_config",
    rcon_api.get_votemap_status: "api.can_view_votemap_status",
    rcon_api.get_votemap_results: "api.can_view_votemap_status",
    rcon_api.remove_map_from_votemap: "api.can_remove_map_from_votemap",
    rcon_api.add_map_to_votemap: "api.can_add_map_to_votemap",
    rcon_api.set_votemap_winner: "api.can_set_votemap_winner",
    rcon_api.add_votemap_vote: "api.can_add_votemap_vote",
    rcon_api.get_watchlist_discord_webhooks_config: "api.can_view_watchlist_discord_webhooks_config",
    rcon_api.get_watch_killrate_config: "api.can_view_watch_killrate_config",
    rcon_api.get_welcome_message: "api.can_view_welcome_message",
    # TODO: update this name
    rcon_api.reset_votemap_state: "api.can_reset_votemap_state",
    rcon_api.send_votemap_reminder: "api.can_send_votemap_reminder",
    rcon_api.set_admin_pings_discord_webhooks_config: "api.can_change_admin_pings_discord_webhooks_config",
    rcon_api.set_audit_discord_webhooks_config: "api.can_change_audit_discord_webhooks_config",
    rcon_api.set_auto_broadcasts_config: "api.can_change_auto_broadcast_config",
    rcon_api.set_auto_mod_level_config: "api.can_change_auto_mod_level_config",
    rcon_api.set_auto_mod_no_leader_config: "api.can_change_auto_mod_no_leader_config",
    rcon_api.set_auto_mod_seeding_config: "api.can_change_auto_mod_seeding_config",
    rcon_api.set_auto_mod_solo_tank_config: "api.can_change_auto_mod_solo_tank_config",
    rcon_api.set_autobalance_enabled: "api.can_change_autobalance_enabled",
    rcon_api.set_autobalance_threshold: "api.can_change_autobalance_threshold",
    rcon_api.set_broadcast: "api.can_change_broadcast_message",
    rcon_api.set_camera_discord_webhooks_config: "api.can_change_camera_discord_webhooks_config",
    rcon_api.set_camera_notification_config: "api.can_change_camera_config",
    rcon_api.set_chat_commands_config: "api.can_change_chat_commands_config",
    rcon_api.set_rcon_chat_commands_config: "api.can_change_rcon_chat_commands_config",
    rcon_api.set_chat_discord_webhooks_config: "api.can_change_chat_discord_webhooks_config",
    rcon_api.set_expired_vip_config: "api.can_change_expired_vip_config",
    rcon_api.set_idle_autokick_time: "api.can_change_idle_autokick_time",
    rcon_api.set_kills_discord_webhooks_config: "api.can_change_kills_discord_webhooks_config",
    rcon_api.set_log_line_webhook_config: "api.can_change_log_line_discord_webhook_config",
    rcon_api.set_map_shuffle_enabled: "api.can_change_map_shuffle_enabled",
    rcon_api.set_map: "api.can_change_current_map",
    rcon_api.set_map_rotation: {
        "api.can_add_map_to_rotation",
        "api.can_remove_map_from_rotation",
        "api.can_view_map_rotation",
    },
    rcon_api.set_map_sequence: {
        "api.can_add_map_to_rotation",
        "api.can_remove_map_from_rotation",
        "api.can_view_current_map_sequence",
    },
    rcon_api.set_max_ping_autokick: "api.can_change_max_ping_autokick",
    rcon_api.set_name_kick_config: "api.can_change_name_kick_config",
    rcon_api.set_profanities: {
        "api.can_view_profanities",
        "api.can_ban_profanities",
        "api.can_unban_profanities",
    },
    rcon_api.set_queue_length: "api.can_change_queue_length",
    rcon_api.set_rcon_connection_settings_config: "api.can_change_rcon_connection_settings_config",
    rcon_api.set_rcon_server_settings_config: "api.can_change_rcon_server_settings_config",
    rcon_api.set_real_vip_config: "api.can_change_real_vip_config",
    rcon_api.set_scoreboard_config: "api.can_change_scorebot_config",
    rcon_api.set_server_name_change_config: "api.can_change_server_name_change_config",
    rcon_api.set_server_name: "api.can_change_server_name",
    rcon_api.set_standard_broadcast_messages: "api.can_change_standard_broadcast_messages",
    rcon_api.set_standard_punishments_messages: "api.can_change_standard_punishment_messages",
    rcon_api.set_standard_welcome_messages: "api.can_change_standard_welcome_messages",
    rcon_api.set_steam_config: "api.can_change_steam_config",
    rcon_api.set_team_switch_cooldown: "api.can_change_team_switch_cooldown",
    rcon_api.set_tk_ban_on_connect_config: "api.can_change_tk_ban_on_connect_config",
    rcon_api.set_vac_game_bans_config: "api.can_change_vac_game_bans_config",
    rcon_api.set_vip_slots_num: "api.can_change_vip_slots",
    rcon_api.set_votekick_autotoggle_config: "api.can_change_votekick_autotoggle_config",
    rcon_api.set_votekick_enabled: "api.can_change_votekick_enabled",
    rcon_api.set_votekick_thresholds: "api.can_change_votekick_threshold",
    rcon_api.set_votemap_config: "api.can_change_votemap_config",
    rcon_api.set_watchlist_discord_webhooks_config: "api.can_change_watchlist_discord_webhooks_config",
    rcon_api.set_watch_killrate_config: "api.can_change_watch_killrate_config",
    rcon_api.set_welcome_message: "api.can_change_welcome_message",
    rcon_api.validate_admin_pings_discord_webhooks_config: "api.can_change_admin_pings_discord_webhooks_config",
    rcon_api.validate_audit_discord_webhooks_config: "api.can_change_audit_discord_webhooks_config",
    rcon_api.validate_auto_broadcasts_config: "api.can_change_auto_broadcast_config",
    rcon_api.validate_auto_mod_level_config: "api.can_change_auto_mod_level_config",
    rcon_api.validate_auto_mod_no_leader_config: "api.can_change_auto_mod_no_leader_config",
    rcon_api.validate_auto_mod_seeding_config: "api.can_change_auto_mod_seeding_config",
    rcon_api.validate_auto_mod_solo_tank_config: "api.can_change_auto_mod_solo_tank_config",
    rcon_api.validate_camera_discord_webhooks_config: "api.can_change_camera_discord_webhooks_config",
    rcon_api.validate_camera_notification_config: "api.can_change_camera_config",
    rcon_api.validate_chat_commands_config: "api.can_change_chat_commands_config",
    rcon_api.validate_rcon_chat_commands_config: "api.can_change_rcon_chat_commands_config",
    rcon_api.validate_chat_discord_webhooks_config: "api.can_change_chat_discord_webhooks_config",
    rcon_api.validate_expired_vip_config: "api.can_change_expired_vip_config",
    rcon_api.validate_kills_discord_webhooks_config: "api.can_change_kills_discord_webhooks_config",
    rcon_api.validate_log_line_webhook_config: "api.can_change_log_line_discord_webhook_config",
    rcon_api.validate_name_kick_config: "api.can_change_name_kick_config",
    rcon_api.validate_rcon_connection_settings_config: "api.can_change_rcon_connection_settings_config",
    rcon_api.validate_rcon_server_settings_config: "api.can_change_rcon_server_settings_config",
    rcon_api.validate_real_vip_config: "api.can_change_real_vip_config",
    rcon_api.validate_scoreboard_config: "api.can_change_scorebot_config",
    rcon_api.validate_server_name_change_config: "api.can_change_server_name_change_config",
    rcon_api.validate_standard_broadcast_messages: "api.can_change_standard_broadcast_messages",
    rcon_api.validate_standard_punishments_messages: "api.can_change_standard_punishment_messages",
    rcon_api.validate_standard_welcome_messages: "api.can_change_standard_welcome_messages",
    rcon_api.validate_steam_config: "api.can_change_steam_config",
    rcon_api.validate_tk_ban_on_connect_config: "api.can_change_tk_ban_on_connect_config",
    rcon_api.validate_vac_game_bans_config: "api.can_change_vac_game_bans_config",
    rcon_api.validate_votekick_autotoggle_config: "api.can_change_votekick_autotoggle_config",
    rcon_api.validate_votemap_config: "api.can_change_votemap_config",
    rcon_api.validate_watchlist_discord_webhooks_config: "api.can_change_watchlist_discord_webhooks_config",
    rcon_api.validate_watch_killrate_config: "api.can_change_watch_killrate_config",
    rcon_api.get_log_stream_config: "api.can_view_log_stream_config",
    rcon_api.set_log_stream_config: "api.can_change_log_stream_config",
    rcon_api.validate_log_stream_config: "api.can_change_log_stream_config",
    rcon_api.get_date_scoreboard: "api.can_view_date_scoreboard",
    rcon_api.get_blacklists: "api.can_view_blacklists",
    rcon_api.get_blacklist_sync_reviews: "api.can_view_blacklists",
    rcon_api.get_barricade_scan_reviews: "api.can_view_blacklists",
    rcon_api.get_barricade_scan_status: "api.can_view_blacklists",
    rcon_api.resolve_barricade_scan_review: "api.can_change_blacklists",
    rcon_api.acknowledge_blacklist_sync_review: "api.can_change_blacklists",
    rcon_api.get_blacklist: "api.can_view_blacklists",
    rcon_api.create_blacklist: "api.can_create_blacklists",
    rcon_api.edit_blacklist: "api.can_change_blacklists",
    rcon_api.delete_blacklist: "api.can_delete_blacklists",
    rcon_api.get_blacklist_records: "api.can_view_blacklists",
    rcon_api.get_blacklist_snapshot: "api.can_view_blacklists",
    rcon_api.add_blacklist_record: "api.can_add_blacklist_records",
    rcon_api.edit_blacklist_record: "api.can_change_blacklist_records",
    rcon_api.delete_blacklist_record: "api.can_delete_blacklist_records",
    rcon_api.unblacklist_player: {
        "api.can_delete_blacklist_records",
        "api.can_remove_temp_bans",
        "api.can_remove_perma_bans",
    },
    rcon_api.get_objective_rows: "api.can_view_current_map",
    rcon_api.set_game_layout: "api.can_change_game_layout",
    rcon_api.get_seed_vip_config: "api.can_view_seed_vip_config",
    rcon_api.get_vip_rewards_config: "api.can_view_seed_vip_config",
    rcon_api.get_end_match_stats_config: "api.can_view_auto_broadcast_config",
    rcon_api.get_player_message_catalog: "api.can_view_message_templates",
    rcon_api.set_player_language_settings: "api.can_edit_message_templates",
    rcon_api.set_player_message_translations: "api.can_edit_message_templates",
    rcon_api.get_player_language: "api.can_view_player_profile",
    rcon_api.set_player_language: "api.can_edit_player_account",
    rcon_api.preview_player_message: "api.can_view_message_templates",
    rcon_api.set_end_match_stats_config: "api.can_change_auto_broadcast_config",
    rcon_api.validate_end_match_stats_config: "api.can_change_auto_broadcast_config",
    rcon_api.get_vip_rewards_weapons: "api.can_view_seed_vip_config",
    rcon_api.set_vip_rewards_config: "api.can_change_seed_vip_config",
    rcon_api.validate_vip_rewards_config: "api.can_change_seed_vip_config",
    rcon_api.get_vip_rewards_status: "api.can_view_vip_ids",
    rcon_api.get_vip_rewards_progress: "api.can_view_vip_ids",
    rcon_api.get_vip_rewards_journal: "api.can_view_vip_ids",
    rcon_api.acknowledge_vip_reward_review: "api.can_add_vip",
    rcon_api.get_seed_vip_journal: "api.can_view_vip_ids",
    rcon_api.acknowledge_seed_vip_review: "api.can_add_vip",
    rcon_api.set_seed_vip_config: "api.can_change_seed_vip_config",
    rcon_api.validate_seed_vip_config: "api.can_change_seed_vip_config",
    rcon_api.get_webhook_queue_overview: "api.can_view_webhook_queues",
    rcon_api.get_all_webhook_queues: "api.can_view_webhook_queues",
    rcon_api.get_webhook_service_summary: "api.can_view_webhook_queues",
    rcon_api.get_webhook_dead_letters: "api.can_view_webhook_queues",
    rcon_api.retry_webhook_dead_letter: "api.can_change_webhook_queues",
    rcon_api.reset_webhook_queues: "api.can_change_webhook_queues",
    rcon_api.reset_all_webhook_queues_for_server_number: "api.can_change_webhook_queues",
    rcon_api.reset_webhook_queue: "api.can_change_webhook_queues",
    rcon_api.reset_webhook_queue_type: "api.can_change_webhook_queues",
    rcon_api.reset_webhook_message_type: "api.can_change_webhook_queues",
}

PREFIXES_TO_EXPOSE = [
    "get_",
    "set_",
    "do_",
    "reset_",
    "validate_",
]

# TODO: remove deprecated endpoints
DEPRECATED_ENDPOINTS = (
    "date_scoreboard",
    "flag_player",
    "unflag_player",
    "player",
    "unban",
)

RCON_ENDPOINT_HTTP_METHODS: dict[Callable, list[str]] = {
    rcon_api.message_all_players: ["POST"],
    rcon_api.edit_player_account: ["POST"],
    rcon_api.edit_player_soldier: ["POST"],
    rcon_api.disband_squad: ["POST"],
    rcon_api.disband_squad_by_name: ["POST"],
    rcon_api.remove_player_from_squad: ["POST"],
    rcon_api.set_warmup_timer: ["POST"],
    rcon_api.set_match_timer: ["POST"],
    rcon_api.remove_match_timer: ["POST"],
    rcon_api.remove_warmup_timer: ["POST"],
    rcon_api.set_dynamic_weather_enabled: ["POST"],
    rcon_api.add_admin: ["POST"],
    rcon_api.add_map_to_rotation: ["POST"],
    rcon_api.add_map_to_votemap_whitelist: ["POST"],
    rcon_api.add_maps_to_rotation: ["POST"],
    rcon_api.add_maps_to_votemap_whitelist: ["POST"],
    rcon_api.add_message_template: ["POST"],
    rcon_api.add_vip: ["POST"],
    rcon_api.ban_profanities: ["POST"],
    rcon_api.clear_cache: ["POST"],
    rcon_api.delete_message_template: ["POST"],
    rcon_api.edit_message_template: ["POST"],
    rcon_api.flag_player: ["POST"],
    rcon_api.get_admin_groups: ["GET"],
    rcon_api.get_admin_ids: ["GET"],
    rcon_api.get_admin_pings_discord_webhooks_config: ["GET"],
    rcon_api.get_audit_discord_webhooks_config: ["GET"],
    rcon_api.get_auto_broadcasts_config: ["GET"],
    rcon_api.get_campaign_delivery_status: ["GET"],
    rcon_api.get_vip_lifecycle_status: ["GET"],
    rcon_api.preview_vip_lifecycle: ["GET"],
    rcon_api.get_auto_mod_level_config: ["GET"],
    rcon_api.get_auto_mod_no_leader_config: ["GET"],
    rcon_api.get_auto_mod_seeding_config: ["GET"],
    rcon_api.get_geofence_config: ["GET"],
    rcon_api.get_geofence_activity: ["GET"],
    rcon_api.set_geofence_objective: ["POST"],
    rcon_api.set_geofence_config: ["POST"],
    rcon_api.get_available_weapons: ["GET"],
    rcon_api.get_available_player_flags: ["GET"],
    rcon_api.get_auto_mod_solo_tank_config: ["GET"],
    rcon_api.get_autobalance_enabled: ["GET"],
    rcon_api.get_autobalance_threshold: ["GET"],
    rcon_api.get_ban: ["GET"],
    rcon_api.get_bans: ["GET"],
    rcon_api.get_broadcast_message: ["GET"],
    rcon_api.get_camera_discord_webhooks_config: ["GET"],
    rcon_api.get_camera_notification_config: ["GET"],
    rcon_api.get_chat_commands_config: ["GET"],
    rcon_api.get_rcon_chat_commands_config: ["GET"],
    rcon_api.get_chat_discord_webhooks_config: ["GET"],
    rcon_api.get_map_sequence: ["GET"],
    rcon_api.get_detailed_player_info: ["GET"],
    rcon_api.get_detailed_players: ["GET"],
    rcon_api.get_expired_vip_config: ["GET"],
    rcon_api.get_gamestate: ["GET"],
    rcon_api.get_objective_rows: ["GET"],
    rcon_api.get_historical_logs: ["GET", "POST"],
    rcon_api.get_idle_autokick_time: ["GET"],
    rcon_api.get_ingame_mods: ["GET"],
    rcon_api.get_kills_discord_webhooks_config: ["GET"],
    rcon_api.get_log_line_webhook_config: ["GET"],
    rcon_api.get_log_stream_config: ["GET"],
    rcon_api.get_logs: ["GET"],
    rcon_api.get_map_rotation: ["GET"],
    rcon_api.get_map_shuffle_enabled: ["GET"],
    rcon_api.get_votemap_whitelist: ["GET"],
    rcon_api.get_map: ["GET"],
    rcon_api.get_maps: ["GET"],
    rcon_api.get_max_ping_autokick: ["GET"],
    rcon_api.get_message_templates: ["GET"],
    rcon_api.get_message_template_categories: ["GET"],
    rcon_api.get_message_template: ["GET"],
    rcon_api.get_all_message_templates: ["GET"],
    rcon_api.get_name_kick_config: ["GET"],
    rcon_api.get_name: ["GET"],
    rcon_api.get_next_map: ["GET"],
    rcon_api.get_online_mods: ["GET"],
    rcon_api.get_perma_bans: ["GET"],
    rcon_api.get_player_info: ["GET"],
    rcon_api.get_player_profile: ["GET"],
    rcon_api.get_pending_session_events: ["GET"],
    rcon_api.get_pending_automod_actions: ["GET"],
    rcon_api.review_pending_automod_action: ["POST"],
    rcon_api.resolve_pending_session_event: ["POST"],
    rcon_api.get_player_ids: ["GET"],
    rcon_api.get_player_comments: ["GET"],
    rcon_api.post_player_comment: ["POST"],
    rcon_api.get_player_messages: ["GET"],
    rcon_api.get_players_history: ["GET", "POST"],
    rcon_api.get_players: ["GET"],
    rcon_api.get_profanities: ["GET"],
    rcon_api.get_queue_length: ["GET"],
    rcon_api.get_rcon_connection_settings_config: ["GET"],
    rcon_api.get_rcon_server_settings_config: ["GET"],
    rcon_api.get_real_vip_config: ["GET"],
    rcon_api.get_recent_logs: ["GET", "POST"],
    rcon_api.get_recent_logs_summary: ["GET", "POST"],
    rcon_api.get_round_time_remaining: ["GET"],
    rcon_api.get_scoreboard_config: ["GET"],
    rcon_api.get_scorebot_config: ["GET"],
    rcon_api.get_seed_vip_config: ["GET"],
    rcon_api.get_vip_rewards_config: ["GET"],
    rcon_api.get_end_match_stats_config: ["GET"],
    rcon_api.get_player_message_catalog: ["GET"],
    rcon_api.set_player_language_settings: ["POST"],
    rcon_api.set_player_message_translations: ["POST"],
    rcon_api.get_player_language: ["GET"],
    rcon_api.set_player_language: ["POST"],
    rcon_api.preview_player_message: ["POST"],
    rcon_api.set_end_match_stats_config: ["POST"],
    rcon_api.validate_end_match_stats_config: ["POST"],
    rcon_api.get_vip_rewards_weapons: ["GET"],
    rcon_api.set_vip_rewards_config: ["POST"],
    rcon_api.validate_vip_rewards_config: ["POST"],
    rcon_api.get_vip_rewards_status: ["GET"],
    rcon_api.get_vip_rewards_progress: ["GET"],
    rcon_api.get_vip_rewards_journal: ["GET"],
    rcon_api.acknowledge_vip_reward_review: ["POST"],
    rcon_api.get_seed_vip_journal: ["GET"],
    rcon_api.acknowledge_seed_vip_review: ["POST"],
    rcon_api.get_server_name_change_config: ["GET"],
    rcon_api.get_server_settings: ["GET"],
    rcon_api.get_slots: ["GET"],
    rcon_api.get_standard_broadcast_messages: ["GET"],
    rcon_api.get_standard_punishments_messages: ["GET"],
    rcon_api.get_standard_welcome_messages: ["GET"],
    rcon_api.get_status: ["GET"],
    rcon_api.get_steam_config: ["GET"],
    rcon_api.get_structured_logs: ["GET"],
    rcon_api.get_team_objective_scores: ["GET"],
    rcon_api.get_team_switch_cooldown: ["GET"],
    rcon_api.get_team_view: ["GET"],
    rcon_api.get_temp_bans: ["GET"],
    rcon_api.get_tk_ban_on_connect_config: ["GET"],
    rcon_api.get_vac_game_bans_config: ["GET"],
    rcon_api.get_vip_ids: ["GET"],
    rcon_api.get_live_vip_ids: ["GET"],
    rcon_api.get_vip_slots_num: ["GET"],
    rcon_api.get_vips_count: ["GET"],
    rcon_api.get_votekick_autotoggle_config: ["GET"],
    rcon_api.get_votekick_enabled: ["GET"],
    rcon_api.get_votekick_thresholds: ["GET"],
    rcon_api.get_votemap_config: ["GET"],
    rcon_api.get_votemap_status: ["GET"],
    rcon_api.get_votemap_results: ["GET"],
    rcon_api.remove_map_from_votemap: ["POST"],
    rcon_api.add_map_to_votemap: ["POST"],
    rcon_api.set_votemap_winner: ["POST"],
    rcon_api.add_votemap_vote: ["POST"],
    rcon_api.get_watchlist_discord_webhooks_config: ["GET"],
    rcon_api.get_watch_killrate_config: ["GET"],
    rcon_api.get_welcome_message: ["GET"],
    rcon_api.kick: ["POST"],
    rcon_api.message_player: ["POST"],
    rcon_api.send_frontline_vip_verification_code: ["POST"],
    rcon_api.test_player_campaign: ["POST"],
    rcon_api.test_vip_lifecycle_message: ["POST"],
    rcon_api.perma_ban: ["POST"],
    rcon_api.punish: ["POST"],
    rcon_api.remove_admin: ["POST"],
    rcon_api.remove_all_vips: ["POST"],
    rcon_api.remove_map_from_rotation: ["POST"],
    rcon_api.remove_map_from_votemap_whitelist: ["POST"],
    rcon_api.remove_maps_from_rotation: ["POST"],
    rcon_api.remove_maps_from_votemap_whitelist: ["POST"],
    rcon_api.remove_perma_ban: ["POST"],
    rcon_api.remove_temp_ban: ["POST"],
    rcon_api.remove_vip: ["POST"],
    rcon_api.reset_map_votemap_whitelist: ["POST"],
    rcon_api.reset_votekick_thresholds: ["POST"],
    rcon_api.reset_votemap_state: ["POST"],
    rcon_api.send_votemap_reminder: ["POST"],
    rcon_api.set_admin_pings_discord_webhooks_config: ["POST"],
    rcon_api.set_audit_discord_webhooks_config: ["POST"],
    rcon_api.set_auto_broadcasts_config: ["POST"],
    rcon_api.set_auto_mod_level_config: ["POST"],
    rcon_api.set_auto_mod_no_leader_config: ["POST"],
    rcon_api.set_auto_mod_seeding_config: ["POST"],
    rcon_api.set_auto_mod_solo_tank_config: ["POST"],
    rcon_api.set_autobalance_enabled: ["POST"],
    rcon_api.set_autobalance_threshold: ["POST"],
    rcon_api.set_broadcast: ["POST"],
    rcon_api.set_camera_discord_webhooks_config: ["POST"],
    rcon_api.set_camera_notification_config: ["POST"],
    rcon_api.set_chat_commands_config: ["POST"],
    rcon_api.set_rcon_chat_commands_config: ["POST"],
    rcon_api.set_chat_discord_webhooks_config: ["POST"],
    rcon_api.set_expired_vip_config: ["POST"],
    rcon_api.set_game_layout: ["POST"],
    rcon_api.set_idle_autokick_time: ["POST"],
    rcon_api.set_kills_discord_webhooks_config: ["POST"],
    rcon_api.set_log_line_webhook_config: ["POST"],
    rcon_api.set_log_stream_config: ["POST"],
    rcon_api.set_map_shuffle_enabled: ["POST"],
    rcon_api.set_votemap_whitelist: ["POST"],
    rcon_api.set_map: ["POST"],
    rcon_api.set_map_rotation: ["POST"],
    rcon_api.set_map_sequence: ["POST"],
    rcon_api.set_max_ping_autokick: ["POST"],
    rcon_api.set_name_kick_config: ["POST"],
    rcon_api.set_profanities: ["POST"],
    rcon_api.set_queue_length: ["POST"],
    rcon_api.set_rcon_connection_settings_config: ["POST"],
    rcon_api.set_rcon_server_settings_config: ["POST"],
    rcon_api.set_real_vip_config: ["POST"],
    rcon_api.set_scoreboard_config: ["POST"],
    rcon_api.set_seed_vip_config: ["POST"],
    rcon_api.set_server_name_change_config: ["POST"],
    rcon_api.set_server_name: ["POST"],
    rcon_api.set_standard_broadcast_messages: ["POST"],
    rcon_api.set_standard_punishments_messages: ["POST"],
    rcon_api.set_standard_welcome_messages: ["POST"],
    rcon_api.set_steam_config: ["POST"],
    rcon_api.set_team_switch_cooldown: ["POST"],
    rcon_api.set_tk_ban_on_connect_config: ["POST"],
    rcon_api.set_vac_game_bans_config: ["POST"],
    rcon_api.set_vip_slots_num: ["POST"],
    rcon_api.set_votekick_autotoggle_config: ["POST"],
    rcon_api.set_votekick_enabled: ["POST"],
    rcon_api.set_votekick_thresholds: ["POST"],
    rcon_api.set_votemap_config: ["POST"],
    rcon_api.set_watchlist_discord_webhooks_config: ["POST"],
    rcon_api.set_watch_killrate_config: ["POST"],
    rcon_api.set_welcome_message: ["POST"],
    rcon_api.switch_player_now: ["POST"],
    rcon_api.switch_player_on_death: ["POST"],
    rcon_api.temp_ban: ["POST"],
    rcon_api.unban_profanities: ["POST"],
    rcon_api.unban: ["POST"],
    rcon_api.unflag_player: ["POST"],
    rcon_api.unwatch_player: ["POST"],
    rcon_api.validate_admin_pings_discord_webhooks_config: ["POST"],
    rcon_api.validate_audit_discord_webhooks_config: ["POST"],
    rcon_api.validate_auto_broadcasts_config: ["POST"],
    rcon_api.validate_auto_mod_level_config: ["POST"],
    rcon_api.validate_auto_mod_no_leader_config: ["POST"],
    rcon_api.validate_auto_mod_seeding_config: ["POST"],
    rcon_api.validate_auto_mod_solo_tank_config: ["POST"],
    rcon_api.validate_camera_discord_webhooks_config: ["POST"],
    rcon_api.validate_camera_notification_config: ["POST"],
    rcon_api.validate_chat_commands_config: ["POST"],
    rcon_api.validate_rcon_chat_commands_config: ["POST"],
    rcon_api.validate_chat_discord_webhooks_config: ["POST"],
    rcon_api.validate_expired_vip_config: ["POST"],
    rcon_api.validate_kills_discord_webhooks_config: ["POST"],
    rcon_api.validate_log_line_webhook_config: ["POST"],
    rcon_api.validate_log_stream_config: ["POST"],
    rcon_api.validate_name_kick_config: ["POST"],
    rcon_api.validate_rcon_connection_settings_config: ["POST"],
    rcon_api.validate_rcon_server_settings_config: ["POST"],
    rcon_api.validate_real_vip_config: ["POST"],
    rcon_api.validate_scoreboard_config: ["POST"],
    rcon_api.validate_seed_vip_config: ["POST"],
    rcon_api.validate_server_name_change_config: ["POST"],
    rcon_api.validate_standard_broadcast_messages: ["POST"],
    rcon_api.validate_standard_punishments_messages: ["POST"],
    rcon_api.validate_standard_welcome_messages: ["POST"],
    rcon_api.validate_steam_config: ["POST"],
    rcon_api.validate_tk_ban_on_connect_config: ["POST"],
    rcon_api.validate_vac_game_bans_config: ["POST"],
    rcon_api.validate_votekick_autotoggle_config: ["POST"],
    rcon_api.validate_votemap_config: ["POST"],
    rcon_api.validate_watchlist_discord_webhooks_config: ["POST"],
    rcon_api.validate_watch_killrate_config: ["POST"],
    rcon_api.watch_player: ["POST"],
    rcon_api.get_date_scoreboard: ["GET"],
    rcon_api.get_blacklists: ["GET"],
    rcon_api.get_blacklist_sync_reviews: ["GET"],
    rcon_api.get_barricade_scan_reviews: ["GET"],
    rcon_api.get_barricade_scan_status: ["GET"],
    rcon_api.resolve_barricade_scan_review: ["POST"],
    rcon_api.acknowledge_blacklist_sync_review: ["POST"],
    rcon_api.get_blacklist: ["GET"],
    rcon_api.create_blacklist: ["POST"],
    rcon_api.edit_blacklist: ["POST"],
    rcon_api.delete_blacklist: ["POST"],
    rcon_api.get_blacklist_records: ["GET"],
    rcon_api.get_blacklist_snapshot: ["GET"],
    rcon_api.add_blacklist_record: ["POST"],
    rcon_api.edit_blacklist_record: ["POST"],
    rcon_api.delete_blacklist_record: ["POST"],
    rcon_api.unblacklist_player: ["POST"],
    rcon_api.get_webhook_queue_overview: ["GET"],
    rcon_api.get_all_webhook_queues: ["GET"],
    rcon_api.get_webhook_service_summary: ["GET"],
    rcon_api.get_webhook_dead_letters: ["GET"],
    rcon_api.retry_webhook_dead_letter: ["POST"],
    rcon_api.reset_webhook_queues: ["POST"],
    rcon_api.reset_all_webhook_queues_for_server_number: ["POST"],
    rcon_api.reset_webhook_queue: ["POST"],
    rcon_api.reset_webhook_queue_type: ["POST"],
    rcon_api.reset_webhook_message_type: ["POST"],
}

# Check to make sure that ENDPOINT_HTTP_METHODS and ENDPOINT_PERMISSIONS have the same endpoints
MISSING_ENDPOINTS = set(
    k for k in RCON_ENDPOINT_HTTP_METHODS.keys()
).symmetric_difference(set(k for k in ENDPOINT_PERMISSIONS))

if len(MISSING_ENDPOINTS) > 0:
    logger.error(f"{MISSING_ENDPOINTS=}")
    sys.exit(1)

# Some get_ and deprecated endpoints accept POST requests
# TODO: remove deprecated endpoints
ALLOWED_METHODS_SPECIAL_CASES: dict[Callable, list[str]] = {
    rcon_api.get_players_history: ["GET", "POST"],
    rcon_api.get_historical_logs: ["GET", "POST"],
    rcon_api.get_recent_logs: ["GET", "POST"],
    rcon_api.get_recent_logs_summary: ["GET", "POST"],
    rcon_api.unflag_player: ["POST"],
    rcon_api.clear_cache: ["POST"],
    rcon_api.unban: ["POST"],
}

commands = [
    ("get_version", get_version),
    ("get_connection_info", get_connection_info),
    ("get_public_info", get_public_info),
    ("run_raw_command", run_raw_command),
    ("get_system_usage", get_system_usage),
]

if not os.getenv("HLL_MAINTENANCE_CONTAINER") and not os.getenv(
    "HLL_WH_SERVICE_CONTAINER"
):
    logger.info("Initializing endpoints")

    # Dynamically register all the methods from ServerCtl
    # TODO: remove deprecated endpoints check once endpoints are removed
    for func in ENDPOINT_PERMISSIONS.keys():
        try:
            name = func.__name__
            commands.append(
                (
                    name,
                    expose_api_endpoint(
                        func=func,
                        command_name=name,
                        permissions=ENDPOINT_PERMISSIONS[func],
                        endpoint_allowed_http_methods=RCON_ENDPOINT_HTTP_METHODS,
                    ),
                ),
            )
        except:
            logger.exception(
                "Failed to initialized endpoint for %r - Most likely bad configuration",
                func,
            )
            raise
    logger.info("Done Initializing endpoints")
