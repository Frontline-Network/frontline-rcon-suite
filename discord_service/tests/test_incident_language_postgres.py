"""Destructive only to the explicitly dedicated disposable PostgreSQL test DB."""
import os
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import inspect, text

from discord_service.app.db import Base, engine, migrate_incident_language, SessionLocal
from discord_service.app.discord_client import DiscordClient
from discord_service.app.main import app
from discord_service.app.models import IncidentMessage
from discord_service.tests.test_service import _event, _seed

pytestmark = pytest.mark.skipif(
    os.getenv("DISCORD_LANGUAGE_DEDICATED_TEST_DB") != "yes" or engine.dialect.name != "postgresql",
    reason="requires an explicitly designated disposable PostgreSQL test database",
)


def test_report_entry_cleanup_skips_locked_relays_and_releases_its_transaction():
    from datetime import datetime, timedelta, timezone
    from sqlalchemy import select
    from discord_service.app.main import _purge_expired_relays
    from discord_service.app.models import PreparedActionRelay

    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    now = datetime.now(timezone.utc)
    with SessionLocal.begin() as session:
        for handle, age in [("locked", -1), ("expired", -1), ("active", 10)]:
            session.add(PreparedActionRelay(handle=handle, installation_id="test", incident_id="test",
                preparation_id="test", confirmation_ciphertext="test", actor_id="1", guild_id="2",
                channel_id="3", actual_action="message", expires_at=now + timedelta(minutes=age)))
    with SessionLocal.begin() as owner, SessionLocal() as cleanup:
        owner.scalar(select(PreparedActionRelay).where(PreparedActionRelay.handle == "locked").with_for_update())
        cleanup.execute(text("SET LOCAL lock_timeout='1s'"))
        _purge_expired_relays(cleanup)
        assert not cleanup.in_transaction()
        assert owner.get(PreparedActionRelay, "expired") is None
    with SessionLocal() as cleanup:
        _purge_expired_relays(cleanup)
        assert cleanup.scalars(select(PreparedActionRelay.handle)).all() == ["active"]


def test_postgres_old_mapping_migration_and_concurrent_startup():
    Base.metadata.drop_all(engine)
    with engine.begin() as connection:
        connection.execute(text("CREATE TABLE discord_incident_message (id INTEGER PRIMARY KEY, incident_id VARCHAR(36))"))
        connection.execute(text("INSERT INTO discord_incident_message VALUES (1, 'old-case')"))
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(lambda _: migrate_incident_language(engine), range(4)))
    with engine.connect() as connection:
        assert connection.execute(text("SELECT incident_id, discord_language FROM discord_incident_message")).one() == ("old-case", "de")
        assert sum(c["name"] == "discord_language" for c in inspect(connection).get_columns("discord_incident_message")) == 1
    with engine.begin() as connection:
        connection.execute(text("DROP TABLE discord_incident_message"))
    Base.metadata.create_all(engine)


def test_concurrent_revisions_do_not_overwrite_newer_incident_language():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    capability = _seed()
    headers = {"Authorization": f"Bearer {capability}"}
    initial = _event()
    initial["incident"]["discord_language"] = "de"
    with patch.object(DiscordClient, "upsert", return_value="123"):
        assert TestClient(app).post("/v1/events", headers={**headers, "Idempotency-Key": "parallel-1"}, json=initial).status_code == 202
        def send(revision, language):
            event = _event()
            event["incident_revision"] = revision
            event["incident"]["discord_language"] = language
            return TestClient(app).post("/v1/events", headers={**headers, "Idempotency-Key": f"parallel-{revision}"}, json=event)
        with ThreadPoolExecutor(max_workers=2) as pool:
            responses = list(pool.map(lambda item: send(*item), [(2, "en"), (3, "fr")]))
        assert all(response.status_code == 202 for response in responses)
    with SessionLocal() as session:
        mapping = session.query(IncidentMessage).one()
        assert (mapping.last_revision, mapping.discord_language) == (3, "fr")


def test_additive_forum_schema_is_safe_during_concurrent_service_startup():
    from discord_service.app.db import initialize_schema
    Base.metadata.drop_all(engine)
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(lambda _: initialize_schema(engine), range(4)))
    assert {"discord_forum_case", "discord_forum_overview", "discord_incident_message"} <= set(inspect(engine).get_table_names())
    # Older readers ignore the additive tables and retain all existing columns.
    assert "discord_language" in {column["name"] for column in inspect(engine).get_columns("discord_incident_message")}


def test_concurrent_forum_delivery_has_one_case_and_retries_busy_projection():
    from threading import Event
    from unittest.mock import Mock
    from types import SimpleNamespace
    from discord_service.app.models import ForumCase
    from discord_service.tests.test_case_dossier import event
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    _seed()
    started, release = Event(), Event()
    calls = []
    def upsert(channel, payload, message=None):
        calls.append((channel, message))
        if len(calls) == 1:
            started.set()
            assert release.wait(10)
        return message or str(1000 + len(calls))
    client = SimpleNamespace(settings=SimpleNamespace(dry_run=True), upsert=upsert)
    data = event()
    def send(key):
        return TestClient(app).post("/v1/events", headers={"Authorization": "Bearer events-test", "Idempotency-Key": key}, json=data)
    with patch("discord_service.app.main.DiscordClient", return_value=client), ThreadPoolExecutor(max_workers=2) as pool:
        first = pool.submit(send, "forum-first")
        assert started.wait(10)
        try:
            assert send("forum-second").status_code == 429
        finally:
            release.set()
        assert first.result().status_code == 202
        assert send("forum-second").status_code == 202
    with SessionLocal() as session:
        assert session.query(ForumCase).count() == 1
        assert set(session.query(ForumCase).one().section_ids) == {"overview", "evidence", "history"}
