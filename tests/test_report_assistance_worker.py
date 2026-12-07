from types import SimpleNamespace
from unittest.mock import Mock

import pytest

from tests.test_report_admin_api import setup, db
from tests.test_report_assistance import enabled, report, current
from tests.test_report_assistance import apply as apply_decision
from api import report_assistance_worker as worker
from rcon import report_assistance as service
from rcon.models import AdminIncident


@pytest.fixture
def connection(monkeypatch):
    integration = SimpleNamespace(
        service_url="https://discord.example",
        installation_id="test-installation",
        outbound_capability_ciphertext="outbound",
        ai_api_key_ciphertext="key",
        ai_config={"provider": "api_key", "ai_model": "configured-model"},
    )
    monkeypatch.setattr(
        worker.DiscordReportIntegration.objects,
        "filter",
        lambda **kw: SimpleNamespace(first=lambda: integration),
    )
    monkeypatch.setattr(worker, "decrypt_capability", lambda value: "SECRET-" + value)
    http = Mock()
    http.post.return_value.status_code = 200
    http.post.return_value.json.return_value = {
        "decision": {
            "schema_version": 1,
            "intent": "report",
            "category": "other",
            "next_step": "review",
            "reply": "",
            "question_kind": "none",
            "summary": "Human review",
            "target_text": "",
            "rule_id": "",
            "evidence_refs": [],
            "knowledge_refs": [],
            "uncertainties": [],
        }
    }
    return integration, http


def test_call_reserved_before_http_and_secret_not_saved(enabled, connection):
    database, *_ = enabled
    incident = report(enabled, "!admin help")
    _, http = connection
    response = http.post.return_value

    def inspect(*args, **kwargs):
        assert current(database, incident["id"])[1]["status"] == "sending"
        return response

    http.post.side_effect = inspect
    assert worker.process_one(http)
    assert not worker.process_one(http)
    assert http.post.call_count == 1
    assert "SECRET" not in str(current(database, incident["id"]))
    assert http.post.call_args.kwargs["allow_redirects"] is False


@pytest.mark.parametrize(
    "failure", ["timeout", "takeover", "config", "invalid", "budget"]
)
def test_failure_hands_off_or_discards_late_result(enabled, connection, failure):
    database, *_ = enabled
    incident = report(enabled, "!admin help")
    _, http = connection
    if failure == "timeout":
        http.post.side_effect = TimeoutError("SECRET")
    if failure == "invalid":
        http.post.return_value.json.return_value = {"decision": {"next_step": "ban"}}
    if failure == "budget":
        with database() as sess:
            event = service.state(sess.get(AdminIncident, incident["id"]))
            event.payload = {**event.payload, "calls": 6}
    if failure in {"takeover", "config"}:
        response = http.post.return_value

        def late(*args, **kwargs):
            from rcon.admin_incidents import mutate_incident

            if failure == "takeover":
                mutate_incident(
                    incident["id"],
                    actor="Admin",
                    expected_revision=incident["revision"],
                    operation="claim",
                )
            else:
                from sqlalchemy import select
                from rcon.models import UserConfig

                with database() as sess:
                    row = sess.scalar(
                        select(UserConfig).where(UserConfig.key == service.key(1))
                    )
                    row.value = {**row.value, "enabled": False}
            return response

        http.post.side_effect = late
    assert worker.process_one(http)
    case, p = current(database, incident["id"])
    assert case["status"] != "resolved"
    assert p["status"] != "answered"
    assert "SECRET" not in str(case)
    if failure == "budget":
        assert not http.post.called
