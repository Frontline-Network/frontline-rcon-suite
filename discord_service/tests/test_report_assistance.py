from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

import pytest
from pydantic import ValidationError

from discord_service.tests.test_service import setup_function, _seed, TestClient, app
from discord_service.app import report_assistance as ai
from discord_service.app.codex_runtime import CodexRuntimeBusy
from discord_service.app.report_assistance_contract import (
    AssistanceRequest,
    AssistanceDecision,
    AssistanceProfile,
)


def decision():
    return AssistanceDecision(
        schema_version=1,
        intent="help",
        category="other",
        next_step="answer",
        reply="",
        question_kind="none",
        summary="Public rule help",
        target_text="",
        rule_id="",
        evidence_refs=[],
        knowledge_refs=["rules"],
        uncertainties=[],
    )


def job():
    return AssistanceRequest(
        installation_id="11111111-1111-1111-1111-111111111111",
        request_id="case:1",
        incident_id="22222222-2222-2222-2222-222222222222",
        server_number=3,
        messages=[{"role": "player", "text": "Where are the rules?"}],
        evidence=[],
        profile=AssistanceProfile(
            version=1,
            public_knowledge=[
                {
                    "id": "rules",
                    "question": "Where are the rules?",
                    "answer": "Read our website.",
                    "source": "Rules: website.",
                }
            ],
            internal_rules=[],
        ),
        ai_provider="api_key",
        ai_model="configured-model",
        api_key="SECRET-NOT-IN-PROMPT",
    )


def test_wire_contracts_remain_identical():
    root = Path(__file__).resolve().parents[2]
    assert (root / "rcon/report_assistance_contract.py").read_bytes() == (
        root / "discord_service/app/report_assistance_contract.py"
    ).read_bytes()


def test_existing_provider_no_retry_no_store_and_credentials_outside_prompt():
    client = Mock()
    client.__enter__ = Mock(return_value=client)
    client.__exit__ = Mock(return_value=False)
    client.responses.parse.return_value = SimpleNamespace(
        status="completed",
        output_parsed=decision(),
        usage=SimpleNamespace(input_tokens=10, output_tokens=20),
    )
    with patch.object(ai, "OpenAI", return_value=client) as factory:
        output, incoming, outgoing = ai.analyze(job())
    assert output.intent == "help" and (incoming, outgoing) == (10, 20)
    assert factory.call_args.kwargs["max_retries"] == 0
    call = client.responses.parse.call_args.kwargs
    assert call["store"] is False
    assert "SECRET-NOT-IN-PROMPT" not in str(call)
    assert job().installation_id not in str(call)


def test_capability_and_durable_receipt_prevent_duplicate_inference():
    _seed()
    data = {**job().model_dump(), "api_key": job().api_key}
    client = TestClient(app)
    assert client.post("/v1/report-assistance", json=data).status_code == 404
    with patch.object(ai, "analyze", return_value=(decision(), 2, 3)) as infer:
        headers = {"Authorization": "Bearer events-test"}
        assert (
            client.post("/v1/report-assistance", headers=headers, json=data).status_code
            == 200
        )
        assert (
            client.post("/v1/report-assistance", headers=headers, json=data).status_code
            == 409
        )
        assert infer.call_count == 1


def test_only_explicit_not_started_busy_can_retry():
    _seed()
    data = {**job().model_dump(), "api_key": job().api_key}
    headers = {"Authorization": "Bearer events-test"}
    with patch.object(
        ai, "analyze", side_effect=[CodexRuntimeBusy("codex_busy"), (decision(), 0, 0)]
    ):
        first = TestClient(app).post(
            "/v1/report-assistance", headers=headers, json=data
        )
        assert (
            first.status_code == 429
            and first.json()["detail"] == "assistance_not_started_busy"
        )
        assert (
            TestClient(app)
            .post("/v1/report-assistance", headers=headers, json=data)
            .status_code
            == 200
        )


def test_unknown_provider_outcome_is_not_replayed_or_logged():
    _seed()
    data = {**job().model_dump(), "api_key": job().api_key}
    headers = {"Authorization": "Bearer events-test"}
    with patch.object(
        ai, "analyze", side_effect=TimeoutError("SECRET-UPSTREAM")
    ) as infer:
        first = TestClient(app).post(
            "/v1/report-assistance", headers=headers, json=data
        )
        assert first.status_code == 503 and "SECRET" not in first.text
        assert (
            TestClient(app)
            .post("/v1/report-assistance", headers=headers, json=data)
            .status_code
            == 409
        )
        assert infer.call_count == 1


def test_requests_are_bounded_and_do_not_accept_arbitrary_evidence_fields():
    payload = job().model_dump()
    payload["evidence"] = [
        {"id": "1", "kind": "chat", "observed_at": 1, "text": "x", "command": "ban"}
    ]
    with pytest.raises(ValidationError):
        AssistanceRequest.model_validate(payload)
    payload["evidence"] = []
    payload["messages"][0]["text"] = "x" * 4001
    with pytest.raises(ValidationError):
        AssistanceRequest.model_validate(payload)


def test_full_reports_are_accepted_but_public_answers_must_fit_the_game():
    payload = job().model_dump()
    payload["messages"][0]["text"] = "x" * 3000
    assert len(AssistanceRequest.model_validate(payload).messages[0].text) == 3000
    payload["profile"]["public_knowledge"][0]["answer"] = "x" * 501
    with pytest.raises(ValidationError):
        AssistanceRequest.model_validate(payload)


def test_draft_has_its_own_longer_budget_without_changing_live_decisions():
    from discord_service.app.report_assistance_contract import ProfileDraftRequest

    draft = ProfileDraftRequest(
        installation_id=job().installation_id,
        request_id="draft",
        source="Synthetic rules",
        ai_provider="codex",
        ai_model="configured-model",
    )
    with patch.object(
        ai, "run_structured", return_value=job().profile.model_dump()
    ) as infer:
        ai.analyze(draft, True)
        assert infer.call_args.kwargs["timeout_seconds"] == 90
    live = job().model_copy(update={"ai_provider": "codex"})
    with patch.object(
        ai, "run_structured", return_value=decision().model_dump()
    ) as infer:
        ai.analyze(live)
        assert infer.call_args.kwargs["timeout_seconds"] == 35


def test_failure_code_is_useful_and_logs_do_not_contain_provider_content(caplog):
    _seed()
    data = {**job().model_dump(), "api_key": job().api_key}
    with patch.object(ai, "analyze", side_effect=TimeoutError("SECRET-SOURCE-TEXT")):
        response = TestClient(app).post(
            "/v1/report-assistance",
            headers={"Authorization": "Bearer events-test"},
            json=data,
        )
    assert response.json()["detail"] == "assistance_timeout"
    assert "assistance_timeout" in caplog.text and "SECRET" not in caplog.text
