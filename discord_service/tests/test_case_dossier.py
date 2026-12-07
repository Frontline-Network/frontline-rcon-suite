"""Forum HTTP is simulated. Storage assertions enforce content-free metadata."""

from copy import deepcopy
from types import SimpleNamespace
from unittest.mock import Mock, patch

import httpx
import pytest
from fastapi import HTTPException
from sqlalchemy import select

from discord_service.tests.test_service import (
    setup_function,
    _seed,
    _event,
    app,
    TestClient,
)
from discord_service.app import case_dossier as dossier
from discord_service.app.db import SessionLocal
from discord_service.app.models import ForumCase, IncidentMessage
from discord_service.app.contracts import IncidentEventEnvelope


def event():
    data = _event()
    data["incident"].update(
        case_forum={"enabled": True, "forum_id": "800", "tags": {"waiting_admin": "5"}},
        assistance={
            "status": "waiting_admin",
            "category": "chat",
            "summary": "Human review",
        },
        raw_message="UNTRUSTED ORIGINAL @everyone",
        reporter_name="PrivateReporter",
        target_name="PrivateTarget",
        admin_notification_role_ids=["42"],
        events=[
            {
                "event_type": "note",
                "actor": "Admin",
                "created_at": "now",
                "payload": {"note": "PrivateNote"},
            }
        ],
    )
    return data


@pytest.fixture
def network(monkeypatch):
    fake = SimpleNamespace(
        settings=SimpleNamespace(dry_run=False),
        upsert=Mock(
            side_effect=lambda channel, payload, mid=None: mid
            or str(1000 + fake.upsert.call_count)
        ),
    )
    posts = []

    def request(client, method, path, **kwargs):
        if method == "post" and path == "/channels/800/threads":
            posts.append(deepcopy(kwargs["json"]))
            return {"id": "900", "message": {"id": "901"}}
        if method == "patch" and path == "/channels/900":
            return {}
        raise AssertionError((method, path))

    monkeypatch.setattr(
        dossier, "validate_forum", lambda *a: {"available_tags": [{"id": "5"}]}
    )
    monkeypatch.setattr(dossier, "_request", request)
    monkeypatch.setattr("discord_service.app.main.DiscordClient", lambda: fake)
    return fake, posts


def send(data, key):
    return TestClient(app).post(
        "/v1/events",
        headers={"Authorization": "Bearer events-test", "Idempotency-Key": key},
        json=data,
    )


def test_one_post_three_fixed_sections_edits_tags_and_no_content_storage(network):
    _seed()
    fake, posts = network
    data = event()
    assert send(data, "case-1").status_code == 202
    assert len(posts) == 1 and posts[0]["applied_tags"] == ["5"]
    with SessionLocal() as session:
        row = session.scalar(select(ForumCase))
        assert set(row.section_ids) == {"overview", "evidence", "history"}
        section_ids = dict(row.section_ids)
        assert session.scalar(select(IncidentMessage)).channel_id == "900"
        stored = {
            column.name: getattr(row, column.name) for column in row.__table__.columns
        }
        assert not any(
            word in str(stored)
            for word in ("PrivateReporter", "PrivateTarget", "PrivateNote", "UNTRUSTED")
        )
    data["event_id"] += 1
    data["incident_revision"] += 1
    assert send(data, "case-2").status_code == 202
    assert len(posts) == 1
    with SessionLocal() as session:
        assert session.scalar(select(ForumCase)).section_ids == section_ids
    assert sum("Admin-Prüfung" in str(c) for c in fake.upsert.call_args_list) == 1
    assert not any("@everyone" in str(c) for c in fake.upsert.call_args_list)
    assert send(data, "case-2").json()["cached"]


def test_equal_revision_late_notes_do_not_overwrite_newer_sections(network):
    _seed()
    data = event()
    data["event_id"] = 100
    assert send(data, "latest").status_code == 202
    calls = network[0].upsert.call_count
    data["event_id"] = 99
    assert send(data, "old-note").status_code == 202
    assert network[0].upsert.call_count == calls


def test_deferred_admin_ping_remains_due_and_retry_keeps_one_forum_thread(network):
    _seed()
    fake, posts = network
    original = fake.upsert.side_effect
    delivered_pings = []
    first = True

    def upsert(channel, payload, mid=None):
        nonlocal first
        if str(payload.get("content", "")).endswith(" Admin-Prüfung erforderlich."):
            if first:
                first = False
                response = httpx.Response(
                    429,
                    headers={"Retry-After": "3"},
                    request=httpx.Request(
                        "POST", "https://discord.com/api/v10/channels/900/messages"
                    ),
                )
                raise httpx.HTTPStatusError(
                    "deferred", request=response.request, response=response
                )
            delivered_pings.append(payload)
        return original(channel, payload, mid)

    fake.upsert.side_effect = upsert
    data = event()
    assert send(data, "deferred-ping").status_code == 429
    with SessionLocal() as session:
        assert not session.scalar(select(ForumCase)).attention
    assert send(data, "deferred-ping").status_code == 202
    assert send(data, "deferred-ping").json()["cached"]
    assert len(posts) == 1 and len(delivered_pings) == 1


def test_setup_does_not_migrate_or_edit_old_text_cards(network):
    _seed()
    data = event()
    data["incident"].pop("case_forum")
    assert send(data, "legacy").status_code == 202
    data = event()
    data["event_id"] = 2
    data["event_type"] = "assistance_layout"
    calls = network[0].upsert.call_count
    assert send(data, "migration").json()["layout_unchanged"]
    assert len(network[1]) == 0
    assert network[0].upsert.call_count == calls
    assert send(data, "migration").json()["cached"]
    assert len(network[1]) == 0
    with SessionLocal() as session:
        assert session.scalar(select(IncidentMessage)).channel_id == "456"


def test_upstream_retry_after_reaches_outbox_without_repeating_write(network):
    _seed()
    fake, _ = network
    response = httpx.Response(
        429,
        headers={"Retry-After": "13.2"},
        json={"retry_after": 13.2},
        request=httpx.Request(
            "PATCH", "https://discord.com/api/v10/channels/1/messages/2"
        ),
    )
    fake.upsert.side_effect = httpx.HTTPStatusError(
        "rate limit", request=response.request, response=response
    )
    data = event()
    data["incident"].pop("case_forum")
    result = send(data, "limited")
    assert result.status_code == 429 and result.headers["Retry-After"] == "14"
    assert fake.upsert.call_count == 1


def test_unknown_thread_creation_never_repeats_post(network, monkeypatch):
    _seed()
    attempts = []

    def timeout(*args, **kwargs):
        attempts.append(1)
        raise httpx.ReadTimeout("uncertain")

    monkeypatch.setattr(dossier, "_request", timeout)
    with SessionLocal() as session:
        from discord_service.app.models import Integration

        integration = session.query(Integration).one()
        envelope = IncidentEventEnvelope.model_validate(event())
        with pytest.raises(httpx.ReadTimeout):
            dossier.project(session, integration, envelope, {}, network[0])
        assert session.scalar(select(ForumCase)).create_uncertain
        monkeypatch.setattr(dossier, "reconcile", lambda *args: None)
        with pytest.raises(HTTPException):
            dossier.project(session, integration, envelope, {}, network[0])
        assert len(attempts) == 1


def test_unknown_thread_creation_recovers_confirmed_bot_post(network, monkeypatch):
    _seed()
    with SessionLocal() as session:
        from discord_service.app.models import Integration

        integration = session.query(Integration).one()
        envelope = IncidentEventEnvelope.model_validate(event())
        session.add(
            ForumCase(
                installation_id=integration.installation_id,
                incident_id=envelope.incident_id,
                forum_id="800",
                server_number=3,
                create_uncertain=True,
            )
        )
        session.commit()
        monkeypatch.setattr(
            dossier, "reconcile", lambda *args: ("900", {"overview": "901"})
        )
        dossier.project(session, integration, envelope, {}, network[0])
        assert not session.scalar(select(ForumCase)).create_uncertain
    assert not network[1]


@pytest.mark.parametrize(
    "overwrites",
    [
        [],
        [
            {"id": "123", "deny": "1024", "allow": "0"},
            {"id": "999", "allow": "1024", "deny": "0"},
        ],
    ],
)
def test_private_forum_denies_public_and_unapproved_access(overwrites, monkeypatch):
    client = SimpleNamespace(settings=SimpleNamespace(dry_run=False))

    def request(client, method, path):
        if path.endswith("/roles"):
            return []
        return (
            {"id": "bot"}
            if path == "/users/@me"
            else {"type": 15, "guild_id": "123", "permission_overwrites": overwrites}
        )

    monkeypatch.setattr(dossier, "_request", request)
    with pytest.raises(HTTPException):
        dossier.validate_forum(client, "800", "123", ["42"])


@pytest.mark.parametrize(
    "managed,owner,permitted",
    [
        (True, "bot", True),
        (False, "bot", False),
        (True, "other-bot", False),
        (True, None, False),
    ],
)
def test_private_forum_accepts_only_its_own_managed_bot_role(
    monkeypatch, managed, owner, permitted
):
    client = SimpleNamespace(settings=SimpleNamespace(dry_run=False))
    forum = {
        "type": 15,
        "guild_id": "123",
        "permission_overwrites": [
            {"id": "123", "type": 0, "deny": "1024", "allow": "0"},
            {"id": "777", "type": 0, "deny": "0", "allow": "1024"},
        ],
    }

    def request(client, method, path):
        if path == "/users/@me":
            return {"id": "bot"}
        if path.endswith("/roles"):
            return [{"id": "777", "managed": managed, "tags": {"bot_id": owner}}]
        return forum

    monkeypatch.setattr(dossier, "_request", request)
    if permitted:
        assert dossier.validate_forum(client, "800", "123", ["42"]) == forum
    else:
        with pytest.raises(HTTPException):
            dossier.validate_forum(client, "800", "123", ["42"])


def test_archived_case_remains_open_and_overview_is_paginated(network):
    _seed()
    assert send(event(), "new-case").status_code == 202
    with SessionLocal() as session:
        from discord_service.app.models import Integration

        integration = session.query(Integration).one()
        payload, rows = dossier.open_cases(session, integration)
        assert len(rows) == 1 and "900" in payload["content"]
        row = rows[0]
        row.state = "closed"
        session.commit()
        assert dossier.open_cases(session, integration)[1] == []


def test_wrong_thread_or_wrong_case_cannot_relay_action(network):
    _seed()
    assert send(event(), "case-bind").status_code == 202
    base = {
        "id": "1538274085513994250",
        "type": 3,
        "guild_id": "123",
        "channel_id": "900",
        "member": {"user": {"id": "789", "username": "Admin"}, "roles": ["42"]},
        "data": {"custom_id": "logs:22222222-2222-2222-2222-222222222222:1"},
    }
    with (
        patch("discord_service.app.main._verify_discord_signature"),
        patch("discord_service.app.main._crcon_post") as post,
    ):
        for channel in ("456", "999"):
            response = TestClient(app).post(
                "/v1/discord/interactions", json={**base, "channel_id": channel}
            )
            assert "nicht gefunden" in response.json()["data"]["content"]
        assert not post.called


def test_forum_history_reads_without_claim_and_normalizes_paired_channel(network):
    _seed()
    assert send(event(), "case-bind").status_code == 202
    payload = {
        "id": "1538274085513994250",
        "type": 3,
        "guild_id": "123",
        "channel_id": "900",
        "member": {"user": {"id": "789", "username": "Admin"}, "roles": ["42"]},
        "data": {"custom_id": "history:22222222-2222-2222-2222-222222222222:1"},
    }
    result = httpx.Response(
        200,
        request=httpx.Request("POST", "https://crcon.example/dossier"),
        json={"result": {"content": "History", "has_more": True}},
    )
    with (
        patch("discord_service.app.main._verify_discord_signature"),
        patch("discord_service.app.main._crcon_post", return_value=result) as post,
    ):
        response = TestClient(app).post("/v1/discord/interactions", json=payload)
        assert response.json()["data"]["content"] == "History"
        assert (
            post.call_count == 1
            and post.call_args.kwargs["json"]["channel_id"] == "456"
        )
        assert post.call_args.args[0].endswith("incidents/dossier")


def test_fallback_preserves_forum_history_and_rebinds_legacy_channel(network):
    _seed()
    data = event()
    assert send(data, "forum").status_code == 202
    data["incident"]["case_forum"]["enabled"] = False
    data["event_id"] += 1
    data["incident_revision"] += 1
    assert send(data, "fallback").status_code == 202
    with SessionLocal() as session:
        assert session.scalar(select(IncidentMessage)).channel_id == "456"
        assert session.scalar(select(ForumCase)).thread_id == "900"


def test_case_title_and_priority_tag_make_suspicions_findable_without_deciding_guilt(
    network, monkeypatch
):
    _seed()
    data = event()
    data["incident"]["assistance"]["category"] = "cheating"
    data["incident"]["case_forum"]["tags"]["priority_high"] = "6"
    monkeypatch.setattr(
        dossier,
        "validate_forum",
        lambda *a: {"available_tags": [{"id": "5"}, {"id": "6"}]},
    )
    assert send(data, "priority-case").status_code == 202
    title = network[1][0]["name"]
    assert "Cheat-Verdacht" in title and "PrivateTarget" in title
    assert data["incident_id"][:8] in title and len(title) <= 100
    assert network[1][0]["applied_tags"] == ["5", "6"]
    with SessionLocal() as session:
        assert session.scalar(select(ForumCase)).state == "waiting_admin"
