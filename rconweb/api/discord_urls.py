from django.urls import path

from . import discord_integration, voice_player_api, report_assistance

urlpatterns = [
    path("assistance/config", report_assistance.settings),
    path("assistance/forum", report_assistance.settings, {"operation": "forum"}),
    path("assistance/activation", report_assistance.settings, {"operation": "activation"}),
    path("assistance/profile-draft", report_assistance.settings, {"operation": "profile-draft"}),
    path("assistance/approve", report_assistance.settings, {"operation": "approve"}),
    path("incidents/dossier", report_assistance.dossier),
    path("incidents/note", report_assistance.dossier, {"operation": "note"}),
    path("player-reports", voice_player_api.player_reports, name="discord-player-reports"),
    path(
        "integration",
        discord_integration.integration_detail,
        name="discord-integration",
    ),
    path(
        "options",
        discord_integration.integration_options,
        name="discord-options",
    ),
    path(
        "status",
        discord_integration.integration_status,
        name="discord-status",
    ),
    path(
        "diagnostics",
        discord_integration.run_integration_diagnostics,
        name="discord-diagnostics",
    ),
    path(
        "diagnostics/ping",
        discord_integration.diagnostic_callback_ping,
        name="discord-diagnostic-ping",
    ),
    path(
        "pairings",
        discord_integration.create_discord_pairing,
        name="discord-pairing",
    ),
    path("connect", discord_integration.connect_integration, name="discord-connect"),
    path(
        "pairings/complete",
        discord_integration.complete_pairing,
        name="discord-pairing-complete",
    ),
    path(
        "pairings/verify",
        discord_integration.verify_pairing,
        name="discord-pairing-verify",
    ),
    path(
        "actions/prepare",
        discord_integration.prepare_action,
        name="discord-action-prepare",
    ),
    path(
        "action-templates",
        discord_integration.discord_action_templates,
        name="discord-action-templates",
    ),
    path(
        "incidents/transition",
        discord_integration.transition_incident,
        name="discord-incident-transition",
    ),
    path(
        "incidents/select-subject",
        discord_integration.select_incident_subject,
        name="discord-incident-select-subject",
    ),
    path(
        "incidents/logs",
        discord_integration.incident_logs,
        name="discord-incident-logs",
    ),
    path(
        "actions/<uuid:preparation_id>/execute",
        discord_integration.execute_action,
        name="discord-action-execute",
    ),
    path(
        "moderation-feedback",
        discord_integration.moderation_feedback,
        name="discord-moderation-feedback",
    ),
    path(
        "moderation-results",
        discord_integration.moderation_result,
        name="discord-moderation-result",
    ),
    path("usage", discord_integration.integration_usage, name="discord-usage"),
    path(
        "ai/status",
        discord_integration.ai_provider_status,
        name="discord-ai-provider-status",
    ),
    path(
        "ai/login",
        discord_integration.ai_provider_login,
        name="discord-ai-provider-login",
    ),
    path(
        "ai/logout",
        discord_integration.ai_provider_logout,
        name="discord-ai-provider-logout",
    ),
    path("test-message", discord_integration.test_message, name="discord-test-message"),
]
