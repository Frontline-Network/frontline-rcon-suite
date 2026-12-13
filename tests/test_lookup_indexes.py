"""Verify the lookup migration on disposable data, including generic plans."""

import importlib.util
import os
from pathlib import Path
from uuid import uuid4

import pytest
import sqlalchemy as sa
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy.dialects import postgresql

from rcon import report_admin
from rcon.models import AdminIncidentEvent, PlayerID


def report_sql():
    query = sa.select(AdminIncidentEvent.id).where(
        report_admin.IS_REPORT_ADMIN, report_admin.REPORT_STATUS == "classifying"
    ).order_by(AdminIncidentEvent.id)
    compiled = query.compile(dialect=postgresql.dialect(paramstyle="numeric_dollar"),
                             compile_kwargs={"render_postcompile": True})
    assert list(compiled.params.values()) == ["classifying"]
    return str(compiled)


def test_lookup_metadata_and_fixed_report_predicate():
    assert "->> 'status'" in report_sql()
    assert "event_type = 'report_admin'" in report_sql()
    indexes = {idx.name for table in (PlayerID, AdminIncidentEvent)
               for idx in table.__table__.indexes}
    assert {"ix_report_status_id", "ix_player_id_lower", "ix_player_steam_link"} <= indexes


@pytest.mark.skipif(not os.getenv("TEST_POSTGRES_DSN"), reason="requires disposable PostgreSQL")
def test_lookup_plans_retry_and_rollback():
    path = Path(__file__).parents[1] / "alembic/versions/p261213look01_lookup_indexes.py"
    spec = importlib.util.spec_from_file_location("lookup_indexes", path)
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    schema = "test_lookup_" + uuid4().hex
    root = sa.create_engine(os.environ["TEST_POSTGRES_DSN"])
    db = sa.create_engine(root.url, connect_args={"options": f"-csearch_path={schema}"})
    try:
        with root.begin() as conn:
            conn.exec_driver_sql(f"CREATE SCHEMA {schema}")
        with db.connect() as conn:
            conn.exec_driver_sql("""
                CREATE TABLE admin_incident_event AS
                SELECT n AS id, CASE WHEN mod(n, 10) = 0 THEN 'report_admin'
                               ELSE 'other' END AS event_type,
                       json_build_object('status', CASE WHEN n <= 10 THEN 'classifying'
                                                    ELSE 'closed' END) AS payload
                FROM generate_series(1, 20000) n
            """)
            conn.exec_driver_sql("""
                CREATE TABLE steam_id_64 AS
                SELECT n AS id, upper(md5(n::text)) AS steam_id_64,
                       CASE WHEN mod(n, 2) = 0 THEN n::text END AS steam_id
                FROM generate_series(1, 20000) n
            """)
            conn.exec_driver_sql("CREATE UNIQUE INDEX identity_pk ON steam_id_64(steam_id_64)")
            conn.exec_driver_sql("SET plan_cache_mode = force_generic_plan")
            conn.exec_driver_sql("PREPARE reports(varchar) AS " + report_sql())
            queries = (
                ("EXECUTE reports('classifying')", [10]),
                ("SELECT id FROM steam_id_64 WHERE lower(steam_id_64) = md5('1')", [1]),
                ("SELECT id FROM steam_id_64 WHERE steam_id_64 = upper(md5('3')) "
                 "OR steam_id = '2' ORDER BY id", [2, 3]),
            )

            def check_results():
                for query, expected in queries:
                    assert conn.exec_driver_sql(query).scalars().all() == expected
                assert not conn.exec_driver_sql("EXECUTE reports('waiting')").all()

            check_results()
            conn.commit()
            ctx = MigrationContext.configure(conn)
            with Operations.context(ctx):
                for _ in range(2):
                    with ctx.begin_transaction():
                        migration.upgrade()
                with ctx.begin_transaction():
                    conn.exec_driver_sql("ANALYZE admin_incident_event")
                    conn.exec_driver_sql("ANALYZE steam_id_64")
                    check_results()
                    for (query, _), (name, *_) in zip(queries, migration.INDEXES, strict=True):
                        plan = conn.exec_driver_sql("EXPLAIN " + query).scalars().all()
                        assert any(name in line for line in plan), plan
                with ctx.begin_transaction():
                    migration.downgrade()
            check_results()
            assert conn.execute(sa.text(
                "SELECT indexname FROM pg_indexes WHERE schemaname = :schema"
            ), {"schema": schema}).scalars().all() == ["identity_pk"]
    finally:
        db.dispose()
        with root.begin() as conn:
            conn.exec_driver_sql(f"DROP SCHEMA {schema} CASCADE")
        root.dispose()
