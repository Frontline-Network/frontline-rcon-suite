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
