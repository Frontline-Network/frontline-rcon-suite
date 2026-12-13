"""Use synthetic records only. No broker requests may leave this test."""
import os
from unittest.mock import Mock, call

import django
import pytest
from django.core.management.base import CommandError
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

os.environ.setdefault("HLL_MAINTENANCE_CONTAINER", "1")
os.environ.setdefault("RCONWEB_TEST_MODE", "1")
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "rconweb.rconweb.test_settings")
django.setup()

from api import player_evidence
from api.management.commands import frontline_background_worker as combined
from api.management.commands import player_evidence_worker as worker


@pytest.mark.parametrize("value", ["", "0", "-1", "3,4", "all", "2147483648"])
def test_invalid_scope_cannot_widen_cleanup(monkeypatch, value):
    monkeypatch.setenv("PLAYER_EVIDENCE_CLEANUP_SERVER", value)
    with pytest.raises(CommandError):
        worker.cleanup_query()


def test_shared_worker_scopes_cleanup_and_retries_only_pending(monkeypatch):
    monkeypatch.setenv("SERVER_NUMBER", "1")
    monkeypatch.setenv("PLAYER_EVIDENCE_ENABLED", "true")
    monkeypatch.setenv("PLAYER_EVIDENCE_CLEANUP_SERVER", "3")
    monkeypatch.setattr(combined, "mobile_integration_enabled", lambda: False)
    monkeypatch.setattr(combined, "discord_reports_enabled", lambda: False)
    [(name, command, _)] = combined.Command()._worker_specs()
    assert name == "player-evidence"
    engine = create_engine("sqlite://")
    with engine.begin() as conn:
        conn.exec_driver_sql("CREATE TABLE admin_incident (id TEXT PRIMARY KEY, server_number INT)")
        conn.exec_driver_sql("INSERT INTO admin_incident VALUES ('one',1),('three',3)")
        conn.exec_driver_sql("CREATE TABLE player_evidence (id TEXT, incident_id TEXT, state TEXT, details JSON)")
        conn.execute(text("INSERT INTO player_evidence VALUES (:id,:incident,:state,:details)"), [
            dict(id=key, incident=incident, state=state, details='{"cleanup_pending": true}')
            for key, incident, state in [
                ('other','one','deleted'), ('retry','three','deleted'), ('ready','three','ready')
            ]
        ])
    factory = sessionmaker(engine)
    monkeypatch.setattr(worker, "enter_session", factory)
    broker = Mock(side_effect=[player_evidence.BrokerError(503, "retry"), None])
    complete = Mock()
    monkeypatch.setattr(player_evidence, "broker", broker)
    monkeypatch.setattr(worker.store, "cleanup_complete", complete)
    command.handle(once=True)
    complete.assert_not_called()
    command.handle(once=True)
    complete.assert_called_once_with("retry")
    assert broker.call_args_list == [call("DELETE", "files/retry")] * 2
    monkeypatch.delenv("PLAYER_EVIDENCE_CLEANUP_SERVER")
    with factory() as s:
        assert set(s.scalars(worker.cleanup_query())) == {"other", "retry"}
    engine.dispose()
