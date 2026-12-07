from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from sqlalchemy import select

from tests.test_voice_player_api import panel, pilot, setup, db, transport
from tests.test_report_assistance import profile, apply, current
from rcon import report_assistance as service
from rcon.models import AdminIncident, AdminIncidentEvent, UserConfig
from rcon.user_config.report_assistance import ReportAssistanceUserConfig as Config
from api import voice_player_api as api, voice_player_worker as worker


@pytest.fixture
def general(panel, monkeypatch):
    setup, _, _ = panel
    database, *_ = setup
    approved = profile()
    cfg = Config(
        enabled=True,
        mode="active",
        profile=approved,
        approved_digest=approved.fingerprint(),
        approved_by="Admin",
    )
    with database() as sess:
        sess.add(UserConfig(key=service.key(1), value=cfg.model_dump()))
    monkeypatch.setattr(api.ReportAssistanceUserConfig, "load_from_db", lambda: cfg)
    monkeypatch.setattr(worker, "enter_session", database)
    monkeypatch.setattr(
        worker.DiscordReportIntegration.objects,
        "filter",
        lambda **kw: SimpleNamespace(
            first=lambda: SimpleNamespace(
                installation_id="11111111-1111-1111-1111-111111111111",
                service_url="https://discord.example",
                outbound_capability_ciphertext="fake",
            )
        ),
    )
    monkeypatch.setattr(worker, "decrypt_capability", lambda value: "fake-capability")
    return setup


def http():
    client = Mock()
    client.post.return_value.json.return_value = {
        "accepted": True,
        "ephemeral_updated": True,
        "dm_sent": False,
    }
    return client


def test_unlinked_player_can_report_without_target_and_answer_only_current_question(
    general,
):
    database, *_ = general
    created = api._handle(1, "1234", "400", "report", {"message": "Something happened"})
    iid = created["incident_id"]
    case, p = current(database, iid)
    assert case["target_id"] is None and p["status"] == "queued_ai"
    apply(
        database,
        iid,
        next_step="ask",
        question_kind="details",
        reply="MUST NEVER LEAK INTERNAL POLICY",
    )
    assert worker.deliver_one(http())  # receipt
    assert current(database, iid)[1]["status"] == "awaiting_delivery"
    assert worker.deliver_one(http())  # question confirmed by Discord
    p = current(database, iid)[1]
    assert (
        p["status"] == "awaiting_answer" and p["deadline"] == database.clock.now + 120
    )
    args = {
        "incident_id": iid,
        "message": "The truck was blocked",
        "question_id": str(p["question_message_id"]),
    }
    with pytest.raises(ValueError):
        api._handle(1, "9999", "401", "reply", args)
    with pytest.raises(ValueError):
        api._handle(1, "1234", "401", "reply", {**args, "question_id": "0"})
    api._handle(1, "1234", "402", "reply", args)
    with pytest.raises(ValueError):
        api._handle(1, "1234", "402", "reply", args)
    assert current(database, iid)[1]["status"] == "queued_ai"
    with database() as sess:
        text = " ".join(
            e.payload.get("text", "")
            for e in sess.get(AdminIncident, iid).events
            if e.event_type == "assistance_message"
        )
        assert "INTERNAL POLICY" not in text


def test_private_help_resolves_only_after_confirmed_delivery_and_stays_out_of_admin_cases(
    general,
):
    database, *_ = general
    iid = api._handle(1, "1234", "410", "report", {"message": "Where are the rules?"})[
        "incident_id"
    ]
    apply(database, iid, intent="help", next_step="answer", knowledge_refs=["rules"])
    assert current(database, iid)[0]["status"] == "new"
    assert worker.deliver_one(http())
    assert current(database, iid)[0]["status"] == "new"
    assert worker.deliver_one(http())
    assert current(database, iid)[0]["status"] == "resolved"
    with database() as sess:
        own = api._list(sess, 1, "1234", "en")
        other = api._list(sess, 1, "9999", "en")
        assert profile().public_knowledge[0].answer in own["content"]
        assert profile().public_knowledge[0].answer not in other["content"]
