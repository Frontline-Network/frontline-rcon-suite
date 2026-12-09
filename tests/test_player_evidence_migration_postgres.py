"""Additive evidence upgrade and old-code retention against disposable PostgreSQL."""
import importlib.util
import json
import os
from pathlib import Path
from uuid import uuid4

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import create_engine, text


@pytest.fixture
def migrated():
    dsn = os.getenv('TEST_POSTGRES_DSN')
    if not dsn:
        pytest.skip('requires disposable PostgreSQL')
    schema = 'player_evidence_test_' + uuid4().hex
    root = create_engine(dsn)
    with root.begin() as connection:
        connection.execute(text(f'CREATE SCHEMA "{schema}"'))
    engine = create_engine(dsn, connect_args={'options': f'-csearch_path={schema}'})
    spec = importlib.util.spec_from_file_location('evidence_migration', Path(__file__).parents[1] / 'alembic/versions/p261208evidence01_player_evidence.py')
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    try:
        with engine.begin() as connection:
            connection.execute(text('CREATE TABLE admin_incident (id varchar(36) PRIMARY KEY, updated_at timestamptz NOT NULL, reason text NOT NULL)'))
            connection.execute(text("INSERT INTO admin_incident VALUES ('legacy-report', now() - interval '500 days', 'existing report')"))
            with Operations.context(MigrationContext.configure(connection)):
                migration.upgrade()
        yield engine, migration
    finally:
        engine.dispose()
        with root.begin() as connection:
            connection.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))
        root.dispose()


def test_upgrade_preserves_existing_reports_and_adds_evidence(migrated):
    engine, _ = migrated
    with engine.begin() as connection:
        assert connection.execute(text('SELECT reason, case_details FROM admin_incident')).one() == ('existing report', None)
        assert connection.scalar(text('SELECT count(*) FROM player_evidence')) == 0


@pytest.mark.parametrize("with_attachment", [False, True])
def test_old_retention_sql_preserves_cases_even_without_attachments(migrated, with_attachment):
    engine, _ = migrated
    with engine.begin() as connection:
        for case in ('permanent-empty', 'permanent-with-evidence'):
            connection.execute(text("INSERT INTO admin_incident (id, updated_at, reason, case_details) VALUES (:id, now() - interval '500 days', 'retained', CAST(:details AS json))"), {'id': case, 'details': json.dumps({'title': case})})
        if with_attachment:
            connection.execute(text("INSERT INTO player_evidence VALUES ('evidence', 'permanent-with-evidence', 'link', 'ready', '{\"url\":\"https://example.invalid/evidence\"}', 'Operator', now())"))
        # This is the old worker's predicate, with no case_details knowledge.
        result = connection.execute(text("DELETE FROM admin_incident WHERE updated_at < now() - interval '90 days'"))
        assert result.rowcount == 1
        assert set(connection.scalars(text('SELECT id FROM admin_incident'))) == {'permanent-empty', 'permanent-with-evidence'}
        assert connection.scalar(text('SELECT count(*) FROM player_evidence')) == int(with_attachment)


def test_destructive_downgrade_is_refused_without_losing_rows(migrated):
    engine, migration = migrated
    with engine.begin() as connection:
        with Operations.context(MigrationContext.configure(connection)):
            with pytest.raises(RuntimeError, match='archive'):
                migration.downgrade()
        assert connection.scalar(text('SELECT count(*) FROM admin_incident')) == 1
        assert connection.scalar(text('SELECT count(*) FROM player_evidence')) == 0


def test_legacy_serialization_blocks_concurrent_private_promotion(monkeypatch):
    from contextlib import contextmanager
    from threading import Thread
    from sqlalchemy.exc import OperationalError
    from sqlalchemy.orm import Session
    dsn = os.getenv('TEST_POSTGRES_DSN')
    if not dsn:
        pytest.skip('requires disposable PostgreSQL')
    monkeypatch.setenv('HLL_MAINTENANCE_CONTAINER', '1')
    from rcon import admin_incidents
    from rcon.models import AdminIncident, AdminIncidentEvent, AdminIncidentSubject
    schema = 'player_evidence_race_' + uuid4().hex
    root = create_engine(dsn)
    with root.begin() as connection:
        connection.execute(text(f'CREATE SCHEMA "{schema}"'))
    engine = create_engine(dsn, connect_args={'options': f'-csearch_path={schema}'})
    case_id = str(uuid4())
    @contextmanager
    def sessions():
        with Session(engine, expire_on_commit=False) as session:
            try:
                yield session
                session.commit()
            except BaseException:
                session.rollback()
                raise
    def promote(connection):
        connection.execute(text("UPDATE admin_incident SET case_details=CAST(:details AS json) WHERE id=:id"),
            {'id': case_id, 'details': json.dumps({'title': 'Private fixture'})})
        connection.execute(text("INSERT INTO admin_incident_event (incident_id, actor, event_type, payload, created_at) VALUES (:id, 'Admin', 'case_note', CAST(:payload AS json), now())"),
            {'id': case_id, 'payload': json.dumps({'text': 'Private concurrent note'})})
    try:
        for model in (AdminIncident, AdminIncidentSubject, AdminIncidentEvent):
            model.__table__.create(engine)
        with sessions() as session:
            session.add(AdminIncident(id=case_id, server_number=3, source='manual', reason='Public fixture'))
        monkeypatch.setattr(admin_incidents, 'enter_session', sessions)
        original = admin_incidents._report_access
        outcomes = []
        def guarded(incident, **kwargs):
            result = original(incident, **kwargs)
            def writer():
                try:
                    with engine.begin() as connection:
                        connection.execute(text("SET LOCAL lock_timeout='500ms'"))
                        promote(connection)
                except OperationalError as error:
                    outcomes.append(getattr(error.orig, 'pgcode', None))
                else:
                    outcomes.append('promoted-before-serialization')
            thread = Thread(target=writer, daemon=True)
            thread.start()
            thread.join(10)
            assert not thread.is_alive()
            return result
        monkeypatch.setattr(admin_incidents, '_report_access', guarded)
        public = admin_incidents.get_incident(case_id)
        assert outcomes == ['55P03'], 'The concurrent writer must time out on the read lock'
        assert 'Private concurrent note' not in str(public)
        # Promotion succeeds after serialization commits; future legacy reads fail.
        monkeypatch.setattr(admin_incidents, '_report_access', original)
        with engine.begin() as connection:
            promote(connection)
        with pytest.raises(admin_incidents.IncidentNotFound):
            admin_incidents.get_incident(case_id)
    finally:
        engine.dispose()
        with root.begin() as connection:
            connection.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))
        root.dispose()
