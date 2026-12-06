"""Game-server failures retain an explicit, safe API failure envelope."""
import json
import os
from contextlib import contextmanager, nullcontext
from types import SimpleNamespace
from unittest.mock import Mock, patch

import pytest

os.environ.setdefault("HLL_MAINTENANCE_CONTAINER", "1")
os.environ.setdefault("RCONWEB_TEST_MODE", "1")
os.environ.setdefault("SERVER_NUMBER", "1")
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "rconweb.rconweb.test_settings")

import django
django.setup()
from django.test import RequestFactory
from api import auth, decorators, views
from rcon.commands import HLLCommandFailedError
from rcon.connection import HLLBrokenConnectionError, HLLCommandError


def call(error, *, name="message_player", forward=False, persist_audit=False):
    send = Mock(side_effect=error)

    def command(player_id, message, by):
        return send(player_id, message, by)

    request = RequestFactory().post(
        "/api/" + name,
        data=json.dumps({"player_id": "synthetic-player", "message": "test", "forward": forward}),
        content_type="application/json",
    )
    request.user = SimpleNamespace(username="tester", is_authenticated=True,
                                   is_active=True, has_perms=lambda _: True)
    with patch.object(auth, "check_api_key"), \
         (nullcontext() if persist_audit else patch.object(views, "auto_record_audit", lambda name: lambda func: func)), \
         patch.object(views, "audit") as audit, \
         patch.object(views, "forward_command", return_value={"2": {"failed": False}}) as forwarding, \
         patch.object(views.RconServerSettingsUserConfig, "load_from_db", return_value=SimpleNamespace(broadcast_unbans=False)), \
         patch.object(views.rcon_latency_tracker, "record") as latency, \
         patch.dict(decorators.ENDPOINT_HTTP_METHODS, {}, clear=True), \
         patch.dict(decorators.ENDPOINT_PERMISSIONS_LOOKUP, {}, clear=True):
        endpoint = views.expose_api_endpoint(command, name, "api.can_message_players", {command: ["POST"]})
        response = endpoint(request)
    return response.status_code, json.loads(response.content), send, audit, forwarding, latency


@pytest.mark.parametrize("name", ["message_player", "punish", "get_slots"])
@pytest.mark.parametrize("game_status,http_status", [(500, 502), (504, 504)])
def test_game_error_is_upstream_failure_without_replaying_or_claiming_success(name, game_status, http_status, caplog):
    secret = "private-server-response-token"
    status, body, send, audit, forwarding, latency = call(HLLCommandError(game_status, secret), name=name)
    assert status == http_status
    assert body["failed"] is True and body["result"] is None
    assert body["command"] == name
    assert "not confirm" in body["error"]
    assert secret not in json.dumps(body) and secret not in caplog.text
    send.assert_called_once()
    audit.assert_not_called()
    forwarding.assert_not_called()
    latency.assert_called_once()
    assert latency.call_args.kwargs["failed"] is True


def test_broken_protocol_is_upstream_failure_without_exposing_response(caplog):
    secret = "private-server-response-token"
    status, body, send, audit, _, _ = call(HLLBrokenConnectionError(secret))
    assert status == 502 and body["failed"] is True
    assert secret not in json.dumps(body) and secret not in caplog.text
    send.assert_called_once()
    audit.assert_not_called()


def test_upstream_error_preserves_explicit_forward_results_without_local_retry():
    status, body, send, audit, forwarding, _ = call(HLLCommandError(500, "internal error"), forward=True)
    assert status == 502 and body["failed"] is True
    assert body["forward_results"] == {"2": {"failed": False}}
    send.assert_called_once()
    forwarding.assert_called_once()
    audit.assert_not_called()


def test_known_command_rejection_keeps_existing_validation_response():
    status, body, send, _, _, _ = call(HLLCommandFailedError("Command rejected"))
    assert status == 400 and body["failed"] is True
    assert body["error"] == "Command rejected"
    send.assert_called_once()


def test_unexpected_application_bug_remains_an_internal_error():
    status, body, send, _, _, _ = call(RuntimeError("synthetic application bug"))
    assert status == 500 and body["failed"] is True
    send.assert_called_once()


def test_upstream_failure_is_preserved_in_the_durable_admin_audit(monkeypatch):
    from sqlalchemy import create_engine, select
    from sqlalchemy.orm import Session
    from api import audit_log
    from rcon.models import AuditLog

    engine = create_engine("sqlite://")
    AuditLog.__table__.create(engine)

    @contextmanager
    def session():
        with Session(engine) as sess:
            yield sess
            sess.commit()

    monkeypatch.setattr(audit_log, "enter_session", session)
    status, _, send, _, _, _ = call(HLLCommandError(500, "private upstream text"), persist_audit=True)
    assert status == 502
    with session() as sess:
        row = sess.scalar(select(AuditLog))
        result = json.loads(row.command_result)
        assert row.command == "message_player"
        assert result["failed"] is True and result["result"] is None
        assert "private upstream text" not in row.command_result
    send.assert_called_once()
