from inspect import _empty, getdoc, signature, unwrap
from logging import getLogger
from typing import Callable

from django.urls import path
from django.views.decorators.csrf import csrf_exempt

from . import (
    autobalancer,
    appearance,
    audit_log,
    auth,
    auto_settings,
    history,
    legacy_stats,
    live_view,
    multi_servers,
    population,
    player_translation,
    release_updates,
    scoreboards,
    services,
    setting_effects,
    user_settings,
    views,
    vips,
)
from .auth import api_response
from .api_descriptions import describe_api_endpoints
from .decorators import ENDPOINT_HTTP_METHODS, ENDPOINT_PERMISSIONS_LOOKUP

logger = getLogger("rconweb")


def _get_empty(value):
    """Return None for inspect._empty values or the value as a string"""
    if value is _empty:
        return None
    else:
        return str(value)


@csrf_exempt
def get_api_documentation(request):
    """Combine endpoint introspection with reviewed operator descriptions."""
    api_docs = []
    for name, func in endpoints:
        item = {}
        arguments = {}

        sig = signature(unwrap(func))
        for k, v in sig.parameters.items():
            if k == "request":
                continue
            elif k == "self":
                continue
            expanded_args = {
                "default": _get_empty(v.default),
                "annotation": _get_empty(v.annotation),
            }
            arguments[k] = expanded_args

        item["endpoint"] = name
        item["arguments"] = arguments
        item["return_type"] = _get_empty(sig.return_annotation)
        item["doc_string"] = getdoc(func)
        # This is a bit of a hack but I'm not sure of a better way to do this
        # There shouldn't be any overlap between endpoints from RconAPI and any
        # manually created endpoints (there could be, if they were defined with different names)
        # but almost all of our endpoints share the name with functions, and those that don't map
        # to entirely different things like `login -> do_login` that are out of scope of RconAPI
        item["auto_settings_capable"] = name in dir(type(views.rcon_api))

        try:
            item["permissions_required"] = ENDPOINT_PERMISSIONS_LOOKUP[func.__name__]
        except KeyError:
            # Not all endpoints require a permission
            item["permissions_required"] = []

        try:
            item["allowed_http_methods"] = ENDPOINT_HTTP_METHODS[func.__name__]
        except KeyError:
            raise ValueError(f"ENDPOINT_HTTP_METHODS key error {func.__name__=}")

        api_docs.append(item)

    from .mobile_urls import MOBILE_API_DOCUMENTATION

    for item in MOBILE_API_DOCUMENTATION:
        api_docs.append(
            {
                "endpoint": item["endpoint"],
                "arguments": {},
                "return_type": "RconResponse",
                "doc_string": item["description"],
                "auto_settings_capable": False,
                "permissions_required": item["permissions_required"],
                "allowed_http_methods": item["allowed_http_methods"],
            }
        )

    return api_response(
        result=describe_api_endpoints(sorted(api_docs, key=lambda x: x["endpoint"])),
        command="get_api_documentation",
        failed=False,
    )


# Each explicitly exposed API endpoint and auto-exposed Rcon endpoints
endpoints: list[tuple[str, Callable]] = [
    ("get_player_translation_options", player_translation.get_player_translation_options),
    ("translate_player_message", player_translation.translate_player_message),
    ("get_update_channel", release_updates.get_update_channel),
    ("set_own_release_highlight_state", release_updates.set_own_release_highlight_state),
    ("get_player_count_history", population.get_player_count_history),
    ("get_seeding_sessions", population.get_seeding_sessions),
    ("mark_seeding_session", population.mark_seeding_session),
    ("login", auth.do_login),
    ("logout", auth.do_logout),
    ("get_historical_logs_csv", history.get_historical_logs_csv),
    ("describe_autobalancer_config", autobalancer.describe_autobalancer_config),
    ("get_autobalancer_config", autobalancer.get_autobalancer_config),
    ("validate_autobalancer_config", autobalancer.validate_autobalancer_config),
    ("set_autobalancer_config", autobalancer.set_autobalancer_config),
    ("get_autobalancer_status", autobalancer.get_autobalancer_status),
    (
        "execute_autobalancer_squad_switch",
        autobalancer.execute_autobalancer_squad_switch,
    ),
    (
        "approve_autobalancer_proposal",
        autobalancer.approve_autobalancer_proposal,
    ),
    (
        "cancel_autobalancer_incident",
        autobalancer.cancel_autobalancer_incident,
    ),
    ("get_autobalancer_history", autobalancer.get_autobalancer_history),
    (
        "get_autobalancer_shadow_overview",
        autobalancer.get_autobalancer_shadow_overview,
    ),
    (
        "get_autobalancer_round_archive",
        autobalancer.get_autobalancer_round_archive,
    ),
    (
        "get_autobalancer_history_dashboard",
        autobalancer.get_autobalancer_history_dashboard,
    ),
    (
        "review_autobalancer_shadow_decision",
        autobalancer.review_autobalancer_shadow_decision,
    ),
    ("is_logged_in", auth.is_logged_in),
    ("get_own_user_permissions", auth.get_own_user_permissions),
    ("get_own_user_appearance", appearance.get_own_user_appearance),
    ("set_own_user_appearance", appearance.set_own_user_appearance),
    ("get_own_user_live_view", live_view.get_own_user_live_view),
    ("set_own_user_live_view", live_view.set_own_user_live_view),
    ("get_services", services.get_services),
    ("get_operational_health", services.get_operational_health),
    ("get_instance_status", services.get_instance_status),
    ("get_support_diagnostics_preview", services.get_support_diagnostics_preview),
    ("download_support_diagnostics", services.download_support_diagnostics),
    ("do_service", services.do_service),
    ("get_server_list", multi_servers.get_server_list),
    ("get_general_setting_effects", setting_effects.get_general_setting_effects),
    ("apply_queue_length", setting_effects.apply_queue_length),
    ("apply_vip_slots_num", setting_effects.apply_vip_slots_num),
    ("upload_vips", vips.upload_vips),
    ("upload_vips_result", vips.upload_vips_result),
    ("download_vips", vips.download_vips),
    ("get_live_scoreboard", scoreboards.get_live_scoreboard),
    ("get_player_list", legacy_stats.get_player_list),
    ("get_scoreboard", legacy_stats.get_scoreboard),
    ("get_scoreboard_maps", scoreboards.get_scoreboard_maps),
    ("get_map_scoreboard", scoreboards.get_map_scoreboard),
    ("get_map_history", scoreboards.get_map_history),
    ("get_map_history_summary", scoreboards.get_map_history_summary),
    ("get_previous_map", scoreboards.get_previous_map),
    ("get_live_game_stats", scoreboards.get_live_game_stats),
    ("describe_votemap_config", user_settings.describe_votemap_config),
    ("get_auto_settings", auto_settings.get_auto_settings),
    ("preview_auto_settings", auto_settings.preview_auto_settings),
    ("set_auto_settings", auto_settings.set_auto_settings),
    ("get_audit_logs", audit_log.get_audit_logs),
    ("get_audit_logs_autocomplete", audit_log.get_audit_logs_autocomplete),
    ("describe_auto_broadcasts_config", user_settings.describe_auto_broadcasts_config),
    (
        "describe_votekick_autotoggle_config",
        user_settings.describe_votekick_autotoggle_config,
    ),
    ("describe_auto_mod_level_config", user_settings.describe_auto_mod_level_config),
    (
        "describe_auto_mod_no_leader_config",
        user_settings.describe_auto_mod_no_leader_config,
    ),
    (
        "describe_auto_mod_seeding_config",
        user_settings.describe_auto_mod_seeding_config,
    ),
    (
        "describe_auto_mod_solo_tank_config",
        user_settings.describe_auto_mod_solo_tank_config,
    ),
    (
        "describe_tk_ban_on_connect_config",
        user_settings.describe_tk_ban_on_connect_config,
    ),
    (
        "describe_camera_notification_config",
        user_settings.describe_camera_notification_config,
    ),
    ("describe_expired_vip_config", user_settings.describe_expired_vip_config),
    (
        "describe_server_name_change_config",
        user_settings.describe_server_name_change_config,
    ),
    (
        "describe_log_line_webhook_config",
        user_settings.describe_log_line_webhook_config,
    ),
    ("describe_name_kick_config", user_settings.describe_name_kick_config),
    (
        "describe_rcon_connection_settings_config",
        user_settings.describe_rcon_connection_settings_config,
    ),
    (
        "describe_rcon_server_settings_config",
        user_settings.describe_rcon_server_settings_config,
    ),
    ("describe_scoreboard_config", user_settings.describe_scoreboard_config),
    (
        "describe_standard_broadcast_messages",
        user_settings.describe_standard_broadcast_messages,
    ),
    (
        "describe_standard_punishments_messages",
        user_settings.describe_standard_punishments_messages,
    ),
    (
        "describe_standard_welcome_messages",
        user_settings.describe_standard_welcome_messages,
    ),
    ("describe_steam_config", user_settings.describe_steam_config),
    ("describe_vac_game_bans_config", user_settings.describe_vac_game_bans_config),
    (
        "describe_admin_pings_discord_webhooks_config",
        user_settings.describe_admin_pings_discord_webhooks_config,
    ),
    (
        "describe_audit_discord_webhooks_config",
        user_settings.describe_audit_discord_webhooks_config,
    ),
    (
        "describe_camera_discord_webhooks_config",
        user_settings.describe_camera_discord_webhooks_config,
    ),
    (
        "describe_chat_discord_webhooks_config",
        user_settings.describe_chat_discord_webhooks_config,
    ),
    ("get_chat_webhook_diagnostics", user_settings.get_chat_webhook_diagnostics),
    ("diagnose_chat_webhooks", user_settings.diagnose_chat_webhooks),
    ("test_chat_webhooks", user_settings.test_chat_webhooks),
    (
        "describe_kills_discord_webhooks_config",
        user_settings.describe_kills_discord_webhooks_config,
    ),
    (
        "describe_watchlist_discord_webhooks_config",
        user_settings.describe_watchlist_discord_webhooks_config,
    ),
    (
        "describe_chat_commands_config",
        user_settings.describe_chat_commands_config,
    ),
    (
        "describe_rcon_chat_commands_config",
        user_settings.describe_rcon_chat_commands_config,
    ),
    ("describe_real_vip_config", user_settings.describe_real_vip_config),
    ("describe_log_stream_config", user_settings.describe_log_stream_config),
    ("describe_seed_vip_config", user_settings.describe_seed_vip_config),
    ("describe_watch_killrate_config", user_settings.describe_watch_killrate_config),
    ("get_all_discord_webhooks_config", user_settings.get_all_discord_webhooks_config),
    ("get_all_standard_message_config", user_settings.get_all_standard_message_config),
    ("reconnect_gameserver", views.restart_gunicorn),
] + [(name, func) for name, func in views.commands]

# Expose endpoints though Django
urlpatterns = [path(name, func, name=name) for name, func in endpoints] + [
    path("get_api_documentation", get_api_documentation, name="get_api_documentation")
]
