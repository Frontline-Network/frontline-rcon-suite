"""Approved evidence, confirmed warning and fresh repeat are separate gates."""

from contextlib import nullcontext
from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from sqlalchemy import select

from tests.test_report_assistance import enabled, setup, db, profile, apply, current
from tests.test_report_admin import report, chat
from rcon import report_assistance as service, report_assistance_actions as actions
from rcon.models import AdminIncident, UserConfig
from rcon.user_config.report_assistance import ReportAssistanceUserConfig as Config


@pytest.fixture
def rules(enabled, monkeypatch):
    database, *_ = enabled
    approved = profile()
    approved.internal_rules = [
        {
            "id": "chat-rule",
            "category": "chat",
            "title": "Test rule",
            "source": "TEST-VIOLATION is prohibited. Notice then kick on repetition.",
            "instruction": "Check exact full chat text.",
            "allowed_actions": ["message", "kick"],
            "evidence_mode": "exact_chat",
            "match_text": "TEST-VIOLATION",
            "player_notice": "Please follow our chat rules. Another violation may lead to removal.",
        }
    ]
    # Validate assignment through the shared contract as provider input would.
    approved = type(approved).model_validate(approved.model_dump())
    cfg = Config(
        enabled=True,
        mode="active",
        new_actions_enabled=True,
        profile=approved,
        approved_digest=approved.fingerprint(),
        approved_by="admin",
        approved_at=database.clock.now,
    )
    with database() as sess:
        row = sess.scalar(select(UserConfig).where(UserConfig.key == service.key(1)))
        row.value = cfg.model_dump()
    monkeypatch.setattr(actions, "action_allowed", lambda *a: True)
    return enabled


def game():
    return SimpleNamespace(
        message_player=Mock(return_value=True),
        kick=Mock(return_value=True),
        without_retries=nullcontext,
    )


def proposal(database, iid, step):
    with database() as sess:
        event = service.state(sess.get(AdminIncident, iid))
        refs = [f["id"] for f in actions.collect(sess, event, database.clock.now)]
    apply(
        database,
        iid,
        category="chat",
        next_step=step,
        rule_id="chat-rule",
        evidence_refs=refs,
    )


def test_warning_then_new_observation_can_kick_once(rules):
    database, *_ = rules
    chat(rules, "TEST-VIOLATION", age=1)
    incident = report(rules, "!admin BattlefieldHero TEST-VIOLATION")
    api = game()
    proposal(database, incident["id"], "propose_warning")
    service.tick(api, 1)
    _, state = current(database, incident["id"])
    assert state["status"] == "monitoring"
    api.kick.assert_not_called()
    warning_at = state["warning"]["at"]
    database.clock.now += 3
    chat(rules, "TEST-VIOLATION", age=0)
    proposal(database, incident["id"], "propose_kick")
    service.tick(api, 1)
    assert current(database, incident["id"])[0]["status"] == "resolved"
    assert warning_at < database.clock.now
    api.kick.assert_called_once()
    service.tick(api, 1)
    api.kick.assert_called_once()


@pytest.mark.parametrize(
    "condition",
    [
        "no_warning",
        "same_observation",
        "uncertain_warning",
        "missing_evidence",
        "revoked_action",
    ],
)
def test_allegation_timer_and_unconfirmed_notice_never_authorize_kick(
    rules, monkeypatch, condition
):
    database, *_ = rules
    chat(rules, "TEST-VIOLATION", age=1)
    incident = report(rules, "!admin BattlefieldHero TEST-VIOLATION")
    api = game()
    if condition != "no_warning":
        with database() as sess:
            event = service.state(sess.get(AdminIncident, incident["id"]))
            event.payload = {
                **event.payload,
                "warning": {
                    "status": "unknown" if condition == "uncertain_warning" else "sent",
                    "at": database.clock.now,
                    "session": service.admin.session_token(
                        sess, 1, incident["target_id"], database.clock.now
                    ),
                    "rule_id": "chat-rule",
                },
            }
    if condition == "missing_evidence":
        monkeypatch.setattr(actions, "collect", lambda *a: [])
    if condition == "revoked_action":
        monkeypatch.setattr(actions, "action_allowed", lambda *a: False)
    proposal(database, incident["id"], "propose_kick")
    service.tick(api, 1)
    api.kick.assert_not_called()
    assert current(database, incident["id"])[0]["status"] == "new"


def test_unknown_game_action_is_not_replayed(rules):
    database, *_ = rules
    chat(rules, "TEST-VIOLATION", age=1)
    incident = report(rules, "!admin BattlefieldHero TEST-VIOLATION")
    proposal(database, incident["id"], "propose_warning")
    api = game()
    # Receipt succeeds, the actual notice response is uncertain.
    api.message_player.side_effect = [True, None]
    service.tick(api, 1)
    assert current(database, incident["id"])[1]["status"] == "waiting_admin"
    service.tick(api, 1)
    assert api.message_player.call_count == 3  # waiting-admin update, no notice retry
    api.kick.assert_not_called()


def test_duplicate_report_links_existing_case_without_extra_action(rules):
    database, *_ = rules
    first = report(rules, "!admin BattlefieldHero TEST-VIOLATION")
    apply(database, first["id"], category="chat")
    second = report(rules, "!admin BattlefieldHero TEST-VIOLATION again")
    apply(database, second["id"], category="chat")
    assert current(database, second["id"])[1]["duplicate_of"] == first["id"]
    first_case, _ = current(database, first["id"])
    assert any(
        e["event_type"] == "duplicate_report" and e["payload"]["allegation_only"]
        for e in first_case["events"]
    )
