"""Disposable PostgreSQL fixture for the Barricade operator browser regression."""
import json
import os
from pathlib import Path
import re
import sys
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
# Never inherit the running application's databases in a disposable fixture.
for name in ("HLL_DB_URL", "HLL_REDIS_URL"):
    os.environ.pop(name, None)
os.environ.update(HLL_MAINTENANCE_CONTAINER="1", RCONWEB_TEST_MODE="1", SERVER_NUMBER="3",
                  DJANGO_SETTINGS_MODULE="rconweb.rconweb.test_settings")


def main():
    dsn = os.environ["BARRICADE_BROWSER_TEST_DSN"]
    schema = os.environ["BARRICADE_BROWSER_TEST_SCHEMA"]
    if not re.fullmatch(r"barricade_browser_[0-9a-f]{32}", schema):
        raise ValueError("Expected an owned disposable browser-test schema")
    action = sys.argv[1]
    if action not in {"init", "cleanup", "get", "status", "post", "audit"}:
        raise ValueError("Unknown browser fixture action")

    from sqlalchemy import create_engine, select, text
    from sqlalchemy.orm import sessionmaker

    root = create_engine(dsn)
    if action == "cleanup":
        try:
            with root.begin() as connection:
                connection.execute(text(f'DROP SCHEMA IF EXISTS "{schema}" CASCADE'))
        finally:
            root.dispose()
        return {"cleaned": True}
    if action == "init":
        with root.begin() as connection:
            connection.execute(text(f'CREATE SCHEMA "{schema}"'))
    root.dispose()
    engine = create_engine(dsn, connect_args={"options": f"-csearch_path={schema}"})
    maker = sessionmaker(bind=engine, expire_on_commit=False)
    try:
        from rcon import barricade_scan_journal as journal
        from tests.test_blacklist_sync_api_postgres import invoke

        with (
            patch.object(journal, "get_session_maker", return_value=maker),
            patch("rcon.models.get_engine", return_value=engine),
            patch("rcon.api_commands.get_server_number", return_value="3"),
            patch("rcon.barricade_scan_dispatch.dispatch", side_effect=AssertionError("No external scan in browser fixture")),
        ):
            if action == "init":
                from rcon.models import PlayerID, PlayerSession
                for table in (PlayerID.__table__, PlayerSession.__table__,
                              journal.BarricadeScanDelivery.__table__,
                              journal.BarricadeScanIntegration.__table__,
                              journal.BarricadeScanReviewAudit.__table__):
                    table.create(engine)
                with journal.delivery_scope(3, "integration-browser-fixture"):
                    assert journal.reserve(3, "integration-browser-fixture", 88,
                                           "synthetic-eos", "HLLV") is not None
                return {"ready": True}
            if action == "audit":
                with maker() as session:
                    row = session.scalar(select(journal.BarricadeScanDelivery))
                    audit = session.scalar(select(journal.BarricadeScanReviewAudit))
                    return {"status": row.status, "decision": audit.decision, "actor": audit.actor}
            permissions = {"api.can_view_blacklists", "api.can_change_blacklists"}
            command = {"get": "get_barricade_scan_reviews", "status": "get_barricade_scan_status",
                       "post": "resolve_barricade_scan_review"}[action]
            payload = json.loads(sys.stdin.read() or "{}") if action == "post" else None
            response = invoke(command, "POST" if action == "post" else "GET", permissions, payload)
            return {"status": response.status_code, "body": json.loads(response.content)}
    finally:
        engine.dispose()


if __name__ == "__main__":
    print(json.dumps(main()))
