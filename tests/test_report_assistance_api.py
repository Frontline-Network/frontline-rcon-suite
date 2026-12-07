import json
from types import SimpleNamespace

import pytest
from django.test import RequestFactory

from tests.test_report_admin_api import setup, db, auth
from tests.test_report_assistance import profile
from api import report_assistance as api

MANAGE = "api.can_manage_discord_report_bot"
KICK = "api.can_kick_players"


@pytest.fixture
def call(setup, monkeypatch):
    monkeypatch.setattr(auth, "check_api_key", lambda r: None)
    monkeypatch.setattr(api, "get_server_number", lambda: 1)

    def invoke(
        method="GET", data=None, operation="config", perms=(MANAGE,), authenticated=True
    ):
        req = getattr(RequestFactory(), method.lower())(
            "/api/discord/v1/assistance/" + operation,
            data=json.dumps(data or {}) if method != "GET" else {},
            content_type="application/json",
        )
        req.user = SimpleNamespace(
            username="Admin",
            is_authenticated=authenticated,
            is_active=True,
            has_perm=lambda p: p in perms,
        )
        return api.settings(req, operation=operation)

    return invoke


def result(response):
    return json.loads(response.content)["result"]


def test_approval_is_explicit_versioned_and_does_not_enable_assistance(call):
    assert call(perms=[]).status_code == 403
    assert call(authenticated=False).status_code == 401
    response = call(
        "POST", {"profile": profile().model_dump(), "expected_digest": ""}, "approve"
    )
    assert response.status_code == 200
    config = result(response)["config"]
    assert config["approved_by"] == "Admin" and config["profile"]["version"] == 1
    assert not config["enabled"] and not config["new_actions_enabled"]
    response = call(
        "POST",
        {
            "profile": profile().model_dump(),
            "expected_digest": config["approved_digest"],
        },
        "approve",
    )
    assert result(response)["config"]["profile"]["version"] == 2
    assert (
        call(
            "POST",
            {"profile": profile().model_dump(), "expected_digest": "stale"},
            "approve",
        ).status_code
        == 400
    )


@pytest.mark.parametrize(
    "field,value",
    [
        ("enabled", True),
        ("approved_by", "forged"),
        ("approved_digest", "forged"),
        ("profile", profile().model_dump()),
    ],
)
def test_settings_cannot_forge_approval(call, field, value):
    config = result(call())["config"]
    config[field] = value
    assert call("PUT", config).status_code == 400


def test_new_action_activation_requires_kick_permission(call):
    config = result(call("POST", {"profile": profile().model_dump()}, "approve"))[
        "config"
    ]
    config.update(enabled=True, new_actions_enabled=True)
    assert call("PUT", config).status_code == 403
    assert call("PUT", config, perms=[MANAGE, KICK]).status_code == 200


def test_empty_profile_cannot_be_approved_or_create_a_revision(call, setup):
    from rcon.models import UserConfig

    before = result(call())["config"]
    empty = {"version": 1, "public_knowledge": [], "internal_rules": []}
    response = call("POST", {"profile": empty}, "approve")
    assert response.status_code == 400
    assert "empty profile" in response.content.decode()
    assert result(call())["config"] == before
    with setup[0]() as session:
        assert (
            not session.query(UserConfig)
            .filter(UserConfig.key.like("1_ReportAssistanceProfileRevision_%"))
            .count()
        )


def test_legacy_empty_approval_stays_readable_and_forum_can_be_configured(
    call, setup, monkeypatch
):
    from rcon.report_assistance_contract import AssistanceProfile
    from rcon.user_config.report_assistance import ReportAssistanceUserConfig as Config

    empty = AssistanceProfile(version=1, public_knowledge=[], internal_rules=[])
    legacy = Config(
        profile=empty, approved_by="Old admin", approved_digest=empty.fingerprint()
    )
    with setup[0]() as session:
        api.store(session, 1, legacy)
    assert result(call())["config"]["approved_by"] == "Old admin"
    monkeypatch.setattr(api, "check_forum_configuration", lambda *a: set())
    assert (
        call("PUT", {"forum_enabled": True, "forum_id": "800"}, "forum").status_code
        == 200
    )
    before = result(call())["config"]
    assert call("PUT", {"enabled": True}, "activation").status_code == 400
    assert call("PUT", {**before, "enabled": True}).status_code == 400
    assert result(call())["config"] == before


def test_activation_preserves_forum_and_profile_and_requires_action_permission(
    call, monkeypatch
):
    monkeypatch.setattr(api, "check_forum_configuration", lambda *a: set())
    call("POST", {"profile": profile().model_dump()}, "approve")
    call("PUT", {"forum_enabled": True, "forum_id": "800"}, "forum")
    before = result(call())["config"]
    activation = {"enabled": True, "mode": "active", "new_actions_enabled": True}
    assert call("PUT", activation, "activation").status_code == 403
    assert result(call())["config"] == before
    response = call("PUT", activation, "activation", perms=[MANAGE, KICK])
    assert response.status_code == 200
    after = result(response)["config"]
    assert after == {**before, **activation}
    assert (
        call(
            "PUT", {"enabled": False, "new_actions_enabled": False}, "activation"
        ).status_code
        == 200
    )


@pytest.mark.parametrize(
    "field,value",
    [
        ("profile", profile().model_dump()),
        ("approved_by", "forged"),
        ("approved_digest", "forged"),
        ("forum_enabled", True),
        ("forum_id", "999"),
    ],
)
def test_activation_rejects_unrelated_or_forged_settings(call, field, value):
    before = result(call())["config"]
    assert call("PUT", {field: value}, "activation").status_code == 400
    assert result(call())["config"] == before


def test_settings_are_csrf_protected():
    from django.middleware.csrf import CsrfViewMiddleware
    from django.http import HttpResponse

    req = RequestFactory().put(
        "/api/discord/v1/assistance/config", data="{}", content_type="application/json"
    )
    assert (
        CsrfViewMiddleware(lambda r: HttpResponse())
        .process_view(req, api.settings, (), {})
        .status_code
        == 403
    )


@pytest.mark.parametrize(
    "detail,expected",
    [
        ("assistance_timeout", "timed out"),
        ("assistance_invalid_output", "required format"),
        ({"private": "SECRET"}, "unavailable"),
        ("SECRET-UPSTREAM", "unavailable"),
    ],
)
def test_draft_errors_are_allowlisted_and_use_the_separate_budget(
    call, monkeypatch, detail, expected
):
    import requests
    from unittest.mock import Mock

    integration = SimpleNamespace(
        ai_config={"provider": "codex", "ai_model": "configured-model"},
        installation_id="test-installation",
        outbound_capability_ciphertext=b"test",
        ai_api_key_ciphertext=b"",
        service_url="https://discord.example",
    )
    monkeypatch.setattr(api.integration_api, "_integration", lambda: integration)
    monkeypatch.setattr(api, "decrypt_capability", lambda _: "not-a-real-secret")
    response = requests.Response()
    response.status_code = 503
    response._content = json.dumps({"detail": detail}).encode()
    post = Mock(side_effect=requests.HTTPError(response=response))
    monkeypatch.setattr(api.requests, "post", post)
    output = call("POST", {"source": "Synthetic rules"}, "profile-draft")
    assert output.status_code == 503
    assert expected in json.loads(output.content)["error"]
    assert "SECRET" not in output.content.decode()
    assert post.call_args.kwargs["timeout"] == (3, 100)


def test_forum_save_does_not_enqueue_old_cases_or_change_ai_approval(
    call, setup, monkeypatch
):
    from rcon.models import AdminIncident, AdminIncidentEvent
    from unittest.mock import Mock

    with setup[0]() as session:
        session.add_all(
            [
                AdminIncident(server_number=1, source="manual", reason="Old case")
                for _ in range(10)
            ]
        )
    checked = Mock(return_value=set())
    monkeypatch.setattr(api, "check_forum_configuration", checked)
    cfg = result(call())["config"]
    response = call(
        "PUT", {"forum_enabled": True, "forum_id": "800", "forum_tags": {}}, "forum"
    )
    assert response.status_code == 200
    saved = result(response)["config"]
    assert not saved["enabled"] and not saved["new_actions_enabled"]
    assert (
        saved["approved_digest"] == cfg["approved_digest"]
        and saved["profile"] == cfg["profile"]
    )
    checked.assert_called_once()
    with setup[0]() as session:
        assert (
            not session.query(AdminIncidentEvent)
            .filter_by(event_type="assistance_layout")
            .all()
        )
    assert call("PUT", {"enabled": True}, "forum").status_code == 400


def test_forum_validation_failure_preserves_previous_configuration(call, monkeypatch):
    def reject(*args):
        raise api.ForumConfigurationError("Bot needs Send Messages in Threads", 409)

    monkeypatch.setattr(api, "check_forum_configuration", reject)
    before = result(call())["config"]
    assert (
        call(
            "PUT", {"forum_enabled": True, "forum_id": "800", "forum_tags": {}}, "forum"
        ).status_code
        == 409
    )
    assert result(call())["config"] == before


def test_forum_changes_only_update_confirmed_forum_cases(call, setup, monkeypatch):
    from rcon.models import AdminIncident, AdminIncidentEvent

    with setup[0]() as session:
        rows = [
            AdminIncident(server_number=1, source="manual", reason="Old case")
            for _ in range(10)
        ]
        session.add_all(rows)
        session.flush()
        projected = rows[0].id
    monkeypatch.setattr(api, "check_forum_configuration", lambda *a: {projected})
    assert (
        call(
            "PUT", {"forum_enabled": True, "forum_id": "800", "forum_tags": {}}, "forum"
        ).status_code
        == 200
    )
    with setup[0]() as session:
        updates = (
            session.query(AdminIncidentEvent)
            .filter_by(event_type="assistance_layout")
            .all()
        )
        assert [event.incident_id for event in updates] == [projected]


def test_forum_save_rejects_configuration_changed_during_remote_check(
    call, setup, monkeypatch
):
    from rcon.user_config.report_assistance import ReportAssistanceUserConfig as Config

    def concurrent_change(*args):
        with setup[0]() as session:
            api.store(session, 1, Config(forum_id="999"))
        return set()

    monkeypatch.setattr(api, "check_forum_configuration", concurrent_change)
    assert (
        call(
            "PUT", {"forum_enabled": True, "forum_id": "800", "forum_tags": {}}, "forum"
        ).status_code
        == 409
    )
    assert result(call())["config"]["forum_id"] == "999"
