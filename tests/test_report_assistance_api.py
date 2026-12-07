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
