"""Private, read-only message previews outside command forwarding and audit."""

import json

import requests
from django.views.decorators.cache import never_cache
from sqlalchemy import select

from rcon.models import MessageTemplate, enter_session
from rcon.player_language import preferred_language
from rcon.voice_language import normalize_language

from .auth import api_response, login_required
from .decorators import permission_required, require_http_methods
from .discord_capabilities import decrypt_capability
from .models import DiscordReportIntegration


def _configured_integration():
    integration = DiscordReportIntegration.objects.filter(pk=1, enabled=True).first()
    if not integration:
        return None
    config = integration.ai_config or {}
    if (
        config.get("player_translation_enabled") is not True
        or config.get("provider") not in {"api_key", "codex"}
        or not config.get("ai_model")
        or (config["provider"] == "api_key" and not integration.ai_api_key_ciphertext)
        or not integration.outbound_capability_ciphertext
        or not integration.service_url.startswith("https://")
    ):
        return None
    return integration


@never_cache
@login_required()
@permission_required("api.can_message_players", raise_exception=True)
@require_http_methods(["GET"])
def get_player_translation_options(request):
    """Offer only a target language, never a profile or message history."""
    enabled = _configured_integration() is not None
    player_id = request.GET.get("player_id", "")
    language = None
    if (
        enabled
        and 0 < len(player_id) <= 100
        and request.user.has_perm("api.can_view_player_profile")
    ):
        language = preferred_language(player_id)
    return api_response(
        command="get_player_translation_options",
        failed=False,
        result={"enabled": enabled, "language": language},
    )


def _is_template(text):
    with enter_session() as session:
        return (
            session.scalar(
                select(MessageTemplate.id)
                .where(
                    MessageTemplate.category.in_(["MESSAGE", "REASON"]),
                    MessageTemplate.content == text,
                )
                .limit(1)
            )
            is not None
        )


def _translate(integration, text, language):
    config = integration.ai_config
    provider = config["provider"]
    return requests.post(
        integration.service_url.rstrip("/") + "/v1/player-message-translations",
        headers={
            "Authorization": "Bearer "
            + decrypt_capability(integration.outbound_capability_ciphertext)
        },
        json={
            "installation_id": str(integration.installation_id),
            "ai_provider": provider,
            "ai_model": config["ai_model"],
            "api_key": (
                decrypt_capability(integration.ai_api_key_ciphertext)
                if provider == "api_key"
                else None
            ),
            "text": text,
            "language": language,
        },
        timeout=(3, 21),
        allow_redirects=False,
    )


@never_cache
@login_required()
@permission_required("api.can_message_players", raise_exception=True)
@require_http_methods(["POST"])
def translate_player_message(request):
    """Explicit preview only. Never echo draft arguments, exceptions or upstream bodies."""
    command = "translate_player_message"

    def failure(code, status):
        return api_response(command=command, failed=True, error=code, status_code=status)

    try:
        if request.content_type != "application/json" or len(request.body) > 8192:
            return failure("invalid_draft", 400)
        data = json.loads(request.body)
        if not isinstance(data, dict) or set(data) != {"language", "text"}:
            return failure("invalid_draft", 400)
        text, language = data["text"], data["language"]
        if (
            not isinstance(text, str)
            or not text.strip()
            or len(text) > 500
            or "\x00" in text
            or not language
            or normalize_language(language) != language
        ):
            return failure("invalid_draft", 400)
    except (ValueError, RecursionError):
        return failure("invalid_draft", 400)

    try:
        integration = _configured_integration()
        if not integration:
            return failure("unavailable", 503)
        if _is_template(text):
            return failure("template", 409)
        reply = _translate(integration, text, language)
        if reply.status_code == 429:
            return failure("limit", 429)
        if reply.status_code != 200:
            return failure("unavailable", 503)
        draft = reply.json()["text"]
        if not isinstance(draft, str) or not draft.strip() or len(draft) > 1000 or "\x00" in draft:
            return failure("unavailable", 503)
        return api_response(command=command, failed=False, result={"text": draft})
    except Exception:
        return failure("unavailable", 503)
