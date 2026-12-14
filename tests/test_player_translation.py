"""Exercise the Django boundary and the real one-shot RCON dispatch, all offline."""

import json
import os
from types import SimpleNamespace
from unittest.mock import Mock

import pytest

from tests.test_player_languages import database, EOS

SEND = "api.can_message_players"
PROFILE = "api.can_view_player_profile"
DRAFT = {"text": "Private draft", "language": "fr"}


@pytest.fixture
def api(database, monkeypatch):
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "rconweb.rconweb.test_settings")
    import django

    django.setup()
    from django.test import RequestFactory
    from api import auth, player_translation as views

    integration = SimpleNamespace(
        installation_id="instance",
        service_url="https://relay.example/",
        outbound_capability_ciphertext="cap",
        ai_api_key_ciphertext="key",
        ai_config={"provider": "codex", "ai_model": "local", "player_translation_enabled": True},
    )
    integrations = Mock()
    integrations.return_value.first.return_value = integration
    monkeypatch.setattr(views.DiscordReportIntegration.objects, "filter", integrations)
    monkeypatch.setattr(views, "decrypt_capability", lambda value: "decoded-" + value)
    monkeypatch.setattr(views, "enter_session", database)
    monkeypatch.setattr(auth, "check_api_key", lambda request: None)
    post = Mock()
    post.return_value.status_code = 200
    post.return_value.json.return_value = {"text": "Brouillon"}
    monkeypatch.setattr(views.requests, "post", post)

    def call(data=DRAFT, permissions=(SEND,), *, options=False, method=None, authenticated=True):
        endpoint = (
            views.get_player_translation_options if options else views.translate_player_message
        )
        verb = method or ("get" if options else "post")
        request = getattr(RequestFactory(), verb)(
            "/api/" + endpoint.__name__,
            data=json.dumps(data) if verb == "post" else data,
            content_type="application/json",
        )
        request.user = SimpleNamespace(
            is_authenticated=authenticated,
            is_active=True,
            has_perm=lambda p: p in permissions,
            has_perms=lambda ps: all(p in permissions for p in ps),
        )
        return endpoint(request)

    call.integration, call.post = integration, post
    return call


def test_post_route_is_registered_and_requires_csrf(api):
    from django.middleware.csrf import CsrfViewMiddleware
    from django.test import RequestFactory
    from django.urls import resolve
    from api import decorators, player_translation

    route = resolve("/translate_player_message", urlconf="api.urls")
    assert route.func == player_translation.translate_player_message
    assert decorators.ENDPOINT_PERMISSIONS_LOOKUP[route.func.__name__] == [SEND]
    request = RequestFactory().post(
        "/translate_player_message", DRAFT, content_type="application/json"
    )
    middleware = CsrfViewMiddleware(lambda request: None)
    assert middleware.process_view(request, route.func, (), {}).status_code == 403
    api.post.assert_not_called()


def test_permissions_and_private_profile_default(api):
    from rcon.player_language import set_language

    set_language(EOS, "fr")
    assert api(authenticated=False).status_code == 401
    assert api(permissions=[PROFILE]).status_code == 403
    assert api(method="get").status_code == 405
    player = {"player_id": EOS}
    assert api(player, [], options=True).status_code == 403
    assert json.loads(api(player, options=True).content)["result"] == {
        "enabled": True,
        "language": None,
    }
    options = api(player, [SEND, PROFILE], options=True)
    assert json.loads(options.content)["result"] == {"enabled": True, "language": "fr"}
    assert "no-store" in options["Cache-Control"]
    api.post.assert_not_called()


def test_explicit_opt_in_and_no_legacy_provider(api):
    from api.discord_integration import _config_payload, _normalized_ai_config

    key = "player_translation_enabled"
    assert _config_payload({})["ai_config"][key] is False
    assert _normalized_ai_config({"provider": "managed", key: True})[key] is False
    with pytest.raises(ValueError):
        _config_payload({"ai_config": {key: "false"}})
    for config in (
        {key: False},
        {key: "true"},
        {key: True, "provider": "managed"},
        {"provider": "api_key"},
    ):
        api.integration.ai_config.update(config)
        api.integration.ai_api_key_ciphertext = None
        assert api().status_code == 503
    api.integration.ai_config["provider"] = "codex"
    api.integration.service_url = "http://insecure.invalid"
    assert api().status_code == 503
    api.post.assert_not_called()


@pytest.mark.parametrize(
    "extra",
    [
        {"language": "xx"},
        {"language": "French"},
        {"language": None},
        {"text": "  "},
        {"text": "x" * 501},
        {"text": "x\x00"},
        {"player_id": EOS},
        {"forward": True},
        {"ai_model": "other"},
        {"api_key": "client"},
    ],
)
def test_bad_arguments_never_trigger_provider(api, extra):
    assert api({**DRAFT, **extra}).status_code == 400
    api.post.assert_not_called()


@pytest.mark.parametrize("provider", ["codex", "api_key"])
def test_only_draft_and_configured_provider_leave_crcon(api, provider):
    api.integration.ai_config["provider"] = provider
    reply = api()
    assert reply.status_code == 200 and "no-store" in reply["Cache-Control"]
    assert json.loads(reply.content)["result"] == {"text": "Brouillon"}
    assert b"Private draft" not in reply.content and b"decoded" not in reply.content
    api.post.assert_called_once_with(
        "https://relay.example/v1/player-message-translations",
        headers={"Authorization": "Bearer decoded-cap"},
        json={
            **DRAFT,
            "installation_id": "instance",
            "ai_model": "local",
            "ai_provider": provider,
            "api_key": "decoded-key" if provider == "api_key" else None,
        },
        timeout=(3, 21),
        allow_redirects=False,
    )


def test_errors_never_leak_or_replay(api, caplog):
    api.post.side_effect = TimeoutError("secret upstream data")
    response = api()
    assert response.status_code == 503
    assert b"secret" not in response.content and "secret upstream data" not in caplog.text
    api.post.assert_called_once()
    api.post.side_effect = None
    api.post.return_value.json.return_value = {"text": " "}
    assert api().status_code == 503
    api.post.return_value.status_code = 429
    assert api().status_code == 429
    api.post.return_value.status_code = 307
    assert api().status_code == 503


def test_template_is_local_and_reviewed_collision_is_delivered_once(api, database, monkeypatch):
    from rcon import player_language, player_messages, player_message_catalog
    from rcon.commands import ServerCtl
    from rcon.models import MessageTemplate
    from rcon.rcon import Rcon
    from rcon.user_config.rcon_server_settings import RconServerSettingsUserConfig

    with database() as session:
        session.add(
            MessageTemplate(title="Rule", content=DRAFT["text"], category="MESSAGE", updated_by="a")
        )
    assert api().status_code == 409
    api.post.assert_not_called()
    item = next(t for t in player_message_catalog.catalog() if t["key"].startswith("manual:"))
    player_messages.save_translation(
        key=item["key"],
        source=item["source"],
        translations={"fr": "Règle"},
        expected_revision=item["revision"],
        by="a",
    )
    player_language.set_language(EOS, "fr")
    settings = RconServerSettingsUserConfig()
    settings.message_enhancements.enabled = True
    settings.message_enhancements.message_header = "Header"
    settings.message_enhancements.message_footer = "Footer"
    monkeypatch.setattr(RconServerSettingsUserConfig, "load_from_db", lambda: settings)
    transport = Mock(return_value=True)
    monkeypatch.setattr(ServerCtl, "message_player", transport)
    rcon = Rcon.__new__(Rcon)
    assert rcon.message_player(EOS, DRAFT["text"])
    transport.assert_called_once_with(EOS, "Header\n\nRègle\n\nFooter")
    transport.reset_mock()
    from rcon.rcon import HLLCommandFailedError

    with pytest.raises(HLLCommandFailedError):
        rcon.message_player(EOS, "  ", reviewed_translation=True)
    with pytest.raises(HLLCommandFailedError):
        rcon.message_player(EOS, DRAFT["text"], reviewed_translation="false")
    assert rcon.message_player(EOS, DRAFT["text"], reviewed_translation=True)
    transport.assert_called_once_with(EOS, "Header\n\nPrivate draft\n\nFooter")
