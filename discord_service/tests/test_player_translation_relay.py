from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock, Mock

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from discord_service.app import player_translation as relay
from discord_service.app import voice_translation as voice
from discord_service.app.models import Integration, TechnicalUsageMetric

PATH = "/v1/player-message-translations"
JOB = {
    "installation_id": "i",
    "ai_provider": "codex",
    "ai_model": "test",
    "language": "fr",
    "text": "Private message",
}


@pytest.fixture
def client(monkeypatch):
    engine = create_engine(
        "sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False}
    )
    for table in (Integration, TechnicalUsageMetric):
        table.__table__.create(engine)
    sessions = sessionmaker(engine, expire_on_commit=False)
    with sessions.begin() as s:
        s.add(
            Integration(
                installation_id="i",
                crcon_base_url="unused",
                guild_id="1",
                channel_id="2",
                event_capability_digest="unused",
                action_capability_ciphertext="unused",
            )
        )

    def dependency():
        with sessions() as session:
            yield session

    def check(session, installation, token):
        if token != "Bearer allowed" or installation != "i":
            raise HTTPException(404)

    app = FastAPI()
    app.include_router(relay.build_player_translation_router(check, Mock(), dependency))
    client = TestClient(app, headers={"Authorization": "Bearer allowed"})
    client.sessions = sessions
    client.provider = Mock(return_value={"text": "Message privé"})
    monkeypatch.setattr(voice, "run_structured", client.provider)
    return client


def test_validated_draft_without_metadata_or_history(client):
    response = client.post(PATH, json=JOB)
    assert response.json() == {"text": "Message privé"}
    assert response.headers["cache-control"] == "no-store"
    client.provider.assert_called_once()
    options = client.provider.call_args.kwargs
    assert options["timeout_seconds"] == 18
    assert options["prompt"].endswith('{"language": "fr", "text": "Private message"}')
    with client.sessions() as session:
        metric = session.scalars(select(TechnicalUsageMetric)).one()
        assert metric.kind == "player_translation" and metric.success
        assert "Private message" not in repr(vars(metric))


def test_api_key_only_from_job_no_retry_or_storage(client, monkeypatch):
    openai = MagicMock()
    monkeypatch.setattr(voice, "OpenAI", openai)
    parse = openai.return_value.__enter__.return_value.responses.parse
    parse.return_value = Mock(
        status="completed",
        output_parsed=relay.Draft(text="Hello"),
        usage=Mock(input_tokens=8, output_tokens=2),
    )
    key = "sk-test-credential-never-log"
    data = {**JOB, "ai_provider": "api_key", "api_key": key, "language": "de+en"}
    assert client.post(PATH, json=data).json() == {"text": "Hello"}
    openai.assert_called_once_with(api_key=key, timeout=18, max_retries=0)
    assert parse.call_args.kwargs["store"] is False
    assert parse.call_args.kwargs["max_output_tokens"] == 1024
    assert key not in str(parse.call_args.kwargs["input"])
    with client.sessions() as session:
        metric = session.scalars(select(TechnicalUsageMetric)).one()
        assert (metric.input_tokens, metric.output_tokens) == (8, 2)


def test_rejects_bad_capability_and_untrusted_arguments(client):
    assert client.post(PATH, json=JOB, headers={"Authorization": "bad"}).status_code == 404
    for extra in (
        {"ai_provider": "managed"},
        {"ai_provider": "api_key"},
        {"api_key": "secret"},
        {"player_id": "private"},
        {"text": "x" * 501},
        {"language": "ignore instructions"},
    ):
        response = client.post(PATH, json={**JOB, **extra})
        assert response.status_code == 422
        assert "secret" not in response.text and JOB["text"] not in response.text
    client.provider.assert_not_called()


def test_failed_calls_count_across_requests_and_never_echo_provider_errors(client):
    client.provider.side_effect = RuntimeError("private provider details")
    for _ in range(6):
        response = client.post(PATH, json=JOB)
        assert response.status_code == 503 and "private" not in response.text
    assert client.post(PATH, json=JOB).status_code == 429
    assert client.provider.call_count == 6


def test_concurrent_reservations_cannot_overspend(tmp_path):
    engine = create_engine("sqlite:///" + str(tmp_path / "budget.sqlite"))
    for table in (Integration, TechnicalUsageMetric):
        table.__table__.create(engine)
    sessions = sessionmaker(engine)
    with sessions.begin() as s:
        s.add(
            Integration(
                installation_id="i",
                crcon_base_url="unused",
                guild_id="1",
                channel_id="2",
                event_capability_digest="unused",
                action_capability_ciphertext="unused",
            )
        )

    def attempt(_):
        with sessions() as session:
            session.get(Integration, "i")
            try:
                relay._reserve(session, relay.DraftJob.model_validate(JOB))
                return True
            except HTTPException as error:
                assert error.status_code == 429
                return False

    with ThreadPoolExecutor(max_workers=8) as pool:
        assert sum(pool.map(attempt, range(12))) == 6
    engine.dispose()


def test_rolling_daily_budget_is_scoped_to_installation_and_kind(client):
    with client.sessions.begin() as session:

        def add(installation="i", kind=relay.KIND, hours=2):
            session.add(
                TechnicalUsageMetric(
                    installation_id=installation,
                    kind=kind,
                    success=False,
                    created_at=datetime.now(timezone.utc) - timedelta(hours=hours),
                )
            )

        for _ in range(59):
            add()
        add("other")
        add(kind="voice_translation")
        add(hours=25)
    assert client.post(PATH, json=JOB).status_code == 200
    assert client.post(PATH, json=JOB).status_code == 429
    client.provider.assert_called_once()
