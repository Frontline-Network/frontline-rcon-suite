"""Synthetic outbox pressure, no game/Discord/network calls."""

from datetime import datetime, timezone
from contextlib import contextmanager
import os
import uuid
from types import SimpleNamespace
from unittest.mock import Mock

import fakeredis
import pytest
import requests
from sqlalchemy import select, create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from tests.test_report_admin_api import setup, db
from api.management.commands import discord_report_worker as worker
from rcon import discord_delivery
from rcon.models import (
    AdminIncident,
    AdminIncidentEvent,
    AdminIncidentDiscordDelivery,
    ModerationAnalysisRecord,
)


@pytest.fixture
def outbox(db, monkeypatch):
    with db() as session:
        engine = session.bind
    admin_engine = None
    schema = None
    if dsn := os.getenv("REPORT_OUTBOX_TEST_DSN"):
        target = make_url(dsn)
        assert target.host == "127.0.0.1" and target.database == "backpressure_test"
        from tests.test_leadership_vote import TABLES

        admin_engine = create_engine(dsn)
        schema = "outbox_test_" + uuid.uuid4().hex
        with admin_engine.begin() as conn:
            conn.execute(text('CREATE SCHEMA "' + schema + '"'))
        engine = admin_engine.execution_options(schema_translate_map={None: schema})
        for model in TABLES:
            model.__table__.create(engine)
    with engine.begin() as conn:
        for cls in (AdminIncidentDiscordDelivery, ModerationAnalysisRecord):
            cls.__table__.create(conn)
    integration = SimpleNamespace(
        installation_id="11111111-1111-1111-1111-111111111111",
        service_url="https://discord.example",
        outbound_capability_ciphertext=b"test",
        delivery_started_at=datetime(2000, 1, 1, tzinfo=timezone.utc),
        ai_config={},
        language="de",
        policy={},
        moderator_role_ids=[],
        allowed_actions=[],
    )

    @contextmanager
    def worker_session():
        # Match production: HTTP dispatch explicitly commits before network I/O.
        with Session(engine, expire_on_commit=False) as session:
            try:
                yield session
                session.commit()
            except Exception:
                session.rollback()
                raise

    monkeypatch.setattr(worker, "enter_session", worker_session)
    monkeypatch.setattr(worker, "discord_reports_enabled", lambda: True)
    monkeypatch.setattr(worker, "ai_moderation_enabled", lambda: False)
    monkeypatch.setattr(worker, "decrypt_capability", lambda _: "not-a-real-secret")
    monkeypatch.setattr(
        worker.DiscordReportIntegration.objects,
        "filter",
        lambda **kw: SimpleNamespace(first=lambda: integration),
    )
    red = fakeredis.FakeRedis(decode_responses=True)
    monkeypatch.setattr(discord_delivery, "get_redis_client", lambda **kw: red)
    command = worker.Command()
    response = requests.Response()
    response.status_code = 202
    command._http.post = Mock(return_value=response)
    try:
        yield worker_session, red, command
    finally:
        if admin_engine is not None:
            with admin_engine.begin() as conn:
                conn.execute(text('DROP SCHEMA "' + schema + '" CASCADE'))
            admin_engine.dispose()


def incident(database, types):
    with database() as session:
        row = AdminIncident(server_number=1, source="manual", reason="Synthetic report")
        session.add(row)
        session.flush()
        events = []
        for kind in types:
            event = AdminIncidentEvent(
                incident_id=row.id, actor="test", event_type=kind, payload={}
            )
            session.add(event)
            session.flush()
            events.append(event.id)
        return row.id, events


def test_1221_layout_updates_collapse_without_losing_journal_or_new_reports(outbox):
    database, red, command = outbox
    old = [incident(database, ["assistance_layout"] * 3) for _ in range(407)]
    fresh, _ = incident(database, ["created"])
    command._deliver_batch(deliver_moderation=False)
    assert command._http.post.call_count == 1
    assert command._http.post.call_args.kwargs["json"]["incident_id"] == fresh
    # Cleanup is bounded, so repeat without bypassing the delivery throttle.
    command._deliver_batch(deliver_moderation=False)
    with database() as session:
        events = session.scalars(select(AdminIncidentEvent)).all()
        deliveries = session.scalars(select(AdminIncidentDiscordDelivery)).all()
        assert len(events) == 1222
        retired = [
            d
            for d in deliveries
            if (d.last_error or "").startswith("superseded_layout:")
        ]
        assert len(retired) == 814
        assert not any(
            d.event_id == ids[-1] and d.delivered_at
            for _, ids in old
            for d in deliveries
        )
    assert command._http.post.call_count == 1


def test_429_stops_sending_and_shares_provider_pause_with_a_new_worker(outbox):
    database, red, command = outbox
    incident(database, ["created"])
    incident(database, ["created"])
    response = requests.Response()
    response.status_code = 429
    response.headers["Retry-After"] = "91.2"
    command._http.post.return_value = response
    assert command._deliver_batch(deliver_moderation=False) == 0
    assert command._http.post.call_count == 1
    new = worker.Command()
    new._http.post = Mock()
    assert new._deliver_batch(deliver_moderation=False) == 0
    new._http.post.assert_not_called()
    assert red.pttl(next(iter(red.scan_iter()))) > 90000
    with database() as session:
        sent = session.scalar(
            select(AdminIncidentDiscordDelivery).where(
                AdminIncidentDiscordDelivery.attempts == 1
            )
        )
        assert sent.delivered_at is None and sent.last_error == "HTTPError:status=429"


def test_cooldown_does_not_replace_a_new_owners_lease():
    red = fakeredis.FakeRedis(decode_responses=True)
    pacer = discord_delivery.EventPacer("same", red)
    first = pacer.acquire()
    assert first
    assert discord_delivery.EventPacer("same", red).acquire() is None
    red.set(pacer.key, "new-owner", px=5000)
    pacer.finish(first, 60)
    assert red.get(pacer.key) == "new-owner" and red.pttl(pacer.key) <= 5000


@pytest.mark.parametrize(
    "value,expected",
    [("3.4", 4), ("0", 1), ("nan", 60), ("inf", 60), ("bad", 60), (None, 60)],
)
def test_retry_delay_is_bounded_and_finite(value, expected):
    response = requests.Response()
    if value is not None:
        response.headers["Retry-After"] = value
    assert discord_delivery.retry_after_seconds(response) == expected
