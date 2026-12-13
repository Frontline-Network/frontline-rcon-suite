"""Rehearse the delivery indexes on an isolated PostgreSQL schema."""

import importlib.util
import os
from pathlib import Path
from uuid import uuid4

import pytest
import sqlalchemy as sa
from alembic.migration import MigrationContext
from alembic.operations import Operations


@pytest.mark.skipif(not os.getenv("TEST_POSTGRES_DSN"), reason="requires disposable PostgreSQL")
def test_delivery_indexes_survive_retry_and_rollback():
    path = Path(__file__).parents[1] / "alembic/versions/p261213send01_delivery_attempt_indexes.py"
    spec = importlib.util.spec_from_file_location("delivery_indexes", path)
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    schema = "test_delivery_" + uuid4().hex
    root = sa.create_engine(os.environ["TEST_POSTGRES_DSN"])
    db = sa.create_engine(root.url, connect_args={"options": f"-csearch_path={schema}"})
    try:
        with root.begin() as conn:
            conn.exec_driver_sql(f"CREATE SCHEMA {schema}")
        with db.begin() as conn:
            conn.exec_driver_sql("""
                CREATE TABLE campaign_deliveries AS
                SELECT mod(n, 3) AS server_number, timestamp '2026-01-01' + n * interval '1 minute' AS last_attempt_at
                FROM generate_series(1, 12000) n
            """)
            conn.exec_driver_sql("""
                CREATE TABLE vip_lifecycle_deliveries AS
                SELECT server_number, last_attempt_at AS created_at,
                       CASE WHEN server_number = 1 THEN NULL ELSE last_attempt_at END AS last_attempt_at,
                       false AS test_mode, 'sent'::varchar(16) AS status
                FROM campaign_deliveries
            """)
            conn.exec_driver_sql("ANALYZE campaign_deliveries")
            conn.exec_driver_sql("ANALYZE vip_lifecycle_deliveries")

        queries = [
            "SELECT max(last_attempt_at) FROM campaign_deliveries WHERE server_number = 1",
            "SELECT max(last_attempt_at) FROM vip_lifecycle_deliveries WHERE server_number = 2 AND test_mode IS FALSE",
            "SELECT max(coalesce(last_attempt_at, created_at)) FROM vip_lifecycle_deliveries "
            "WHERE server_number = 1 AND test_mode IS FALSE AND status <> 'test'",
        ]
        with db.connect() as conn:
            original = [conn.exec_driver_sql(q).scalar_one() for q in queries]
            conn.commit()
            ctx = MigrationContext.configure(conn)
            with Operations.context(ctx):
                for _ in range(2):
                    with ctx.begin_transaction():
                        migration.upgrade()
                with ctx.begin_transaction():
                    for query, value, (name, *_) in zip(queries, original, migration.INDEXES):
                        assert conn.exec_driver_sql(query).scalar_one() == value
                        plan = conn.exec_driver_sql("EXPLAIN " + query)
                        assert any(name in line for line, in plan)
                with ctx.begin_transaction():
                    migration.downgrade()
            assert [conn.exec_driver_sql(q).scalar_one() for q in queries] == original
            assert not conn.execute(sa.text(
                "SELECT 1 FROM pg_indexes WHERE schemaname = :schema"
            ), {"schema": schema}).first()
    finally:
        db.dispose()
        with root.begin() as conn:
            conn.exec_driver_sql(f"DROP SCHEMA {schema} CASCADE")
        root.dispose()
