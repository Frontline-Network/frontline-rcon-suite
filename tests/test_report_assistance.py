"""Synthetic cases and RCON only; no live messages, models or sanctions."""

from copy import deepcopy
from contextlib import nullcontext
from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from pydantic import ValidationError
from sqlalchemy import select

from rcon import report_assistance as service, admin_incidents
from rcon.models import AdminIncident, AdminIncidentEvent, UserConfig
from rcon.report_assistance_contract import AssistanceProfile, AssistanceDecision
from rcon.user_config.report_assistance import ReportAssistanceUserConfig as Config
from tests.test_report_admin import setup, db, report, roster, context, transport


def profile():
    return AssistanceProfile(
        version=1,
        public_knowledge=[
            {
                "id": "rules",
                "question": "Where are the rules?",
                "answer": "The server rules are on our website.",
                "source": "Rules: see our website.",
            }
        ],
        internal_rules=[],
    )


@pytest.fixture
def enabled(setup):
    database, players, ctx = setup
    approved = profile()
    cfg = Config(
        enabled=True,
        mode="active",
        profile=approved,
        approved_digest=approved.fingerprint(),
        approved_by="admin",
        approved_at=database.clock.now,
    )
    with database() as sess:
        from rcon import voice_language as lang

        for model in (
            lang.VoiceVerifiedIdentity,
            lang.VoiceLanguagePreference,
            lang.VoiceTranslationCache,
        ):
            model.__table__.create(sess.bind)
        sess.add(UserConfig(key=service.key(1), value=cfg.model_dump()))
    return setup


def apply(database, incident_id, **overrides):
    decision = {
        "schema_version": 1,
        "intent": "report",
        "category": "other",
        "next_step": "review",
        "reply": "",
        "question_kind": "details",
        "summary": "Admin review",
        "target_text": "",
        "rule_id": "",
        "evidence_refs": [],
        "knowledge_refs": [],
        "uncertainties": [],
    }
    decision.update(overrides)
    with database() as sess:
        event = service.state(sess.get(AdminIncident, incident_id))
        event.payload = {**event.payload, "status": "sending"}
        return service.apply_decision(sess, event, decision, database.clock.now)


def current(database, incident_id):
    with database() as sess:
        incident = sess.get(AdminIncident, incident_id)
        return incident.to_dict(include_events=True), deepcopy(
            service.state(incident).payload
        )


def fake_api(result=True):
    return SimpleNamespace(
        message_player=Mock(return_value=result), without_retries=nullcontext
    )


def test_separate_defaults_and_explicit_approval():
    assert not Config().enabled
    with pytest.raises(ValidationError):
        Config(enabled=True)
    cfg = Config(
        enabled=True,
        profile=profile(),
        approved_by="admin",
        approved_digest=profile().fingerprint(),
    )
    edited = cfg.model_dump()
    edited["profile"]["public_knowledge"][0]["answer"] = "Changed"
    with pytest.raises(ValidationError):
        Config.model_validate(edited)


def test_no_bans_in_contract():
    with pytest.raises(ValidationError):
        AssistanceDecision.model_validate(
            {
                "schema_version": 1,
                "intent": "report",
                "category": "cheating",
                "next_step": "ban",
            }
        )


def test_receipt_is_queued_before_ai_and_no_legacy_owner(enabled):
    database, *_ = enabled
    incident = report(enabled, "!admin help")
    case, p = current(database, incident["id"])
    assert p["status"] == "queued_ai"
    assert not any(e["event_type"] == "report_admin" for e in case["events"])
    receipt = next(e for e in case["events"] if e["event_type"] == "assistance_message")
    assert receipt["payload"]["purpose"] == "receipt"
    assert receipt["payload"]["text"]


def test_approved_help_sends_exact_public_answer_then_resolves(enabled):
    database, *_ = enabled
    incident = report(enabled, "!admin where rules")
    api = fake_api()
    service._send_one(api, 1)
    apply(
        database,
        incident["id"],
        intent="help",
        next_step="answer",
        knowledge_refs=["rules"],
        reply="INTERNAL SECRET",
    )
    assert current(database, incident["id"])[0]["status"] == "new"
    service._send_one(api, 1)
    case, p = current(database, incident["id"])
    assert case["status"] == "resolved" and p["status"] == "answered"
    assert api.message_player.call_args.args[1] == profile().public_knowledge[0].answer
    assert "INTERNAL SECRET" not in str(api.message_player.call_args_list)
    assert api.message_player.call_args.kwargs["save_message"] is False


@pytest.mark.parametrize("refs", [[], ["unknown"], ["rules", "unknown"]])
def test_missing_or_unapproved_knowledge_hands_off(enabled, refs):
    database, *_ = enabled
    incident = report(enabled, "!admin help")
    apply(
        database, incident["id"], intent="help", next_step="answer", knowledge_refs=refs
    )
    case, p = current(database, incident["id"])
    assert case["status"] == "new" and p["status"] == "waiting_admin"


def test_question_deadline_starts_after_delivery_and_plain_reply_needs_no_number(
    enabled,
):
    database, *_ = enabled
    incident = report(enabled, "!admin someone")
    api = fake_api()
    service._send_one(api, 1)
    apply(database, incident["id"], next_step="ask", reply="Which player?")
    _, p = current(database, incident["id"])
    assert p["status"] == "awaiting_delivery" and "deadline" not in p
    database.clock.now += 20
    service._send_one(api, 1)
    _, p = current(database, incident["id"])
    assert p["deadline"] == database.clock.now + 120
    log = {
        "player_id_1": "v0",
        "sub_content": "BattlefieldHero",
        "timestamp_ms": (database.clock.now + 1) * 1000,
    }
    database.clock.now += 1
    assert service.handle_chat(api, log, 1)
    assert (
        current(database, incident["id"])[1]["messages"][-1]["text"]
        == "BattlefieldHero"
    )
    assert not service.handle_chat(
        api, log, 1
    )  # The same late log cannot answer twice.


@pytest.mark.parametrize("result", [False, None])
def test_unknown_question_delivery_stays_open_without_retry(enabled, result):
    database, *_ = enabled
    incident = report(enabled, "!admin someone")
    service._send_one(fake_api(), 1)
    apply(database, incident["id"], next_step="ask", reply="Which player?")
    api = fake_api(result)
    service._send_one(api, 1)
    case, p = current(database, incident["id"])
    assert case["status"] == "new" and p["status"] == "waiting_admin"
    assert "deadline" not in p
    assert api.message_player.call_count == 1


def test_timeout_reminder_and_single_waiting_update_never_resolve(enabled):
    database, *_ = enabled
    incident = report(enabled, "!admin someone")
    api = fake_api()
    service._send_one(api, 1)
    apply(database, incident["id"], next_step="ask", reply="Which player?")
    service._send_one(api, 1)
    database.clock.now += 60
    service.tick(api, 1)
    assert api.message_player.call_count == 3
    service.tick(api, 1)
    assert api.message_player.call_count == 3
    database.clock.now += 61
    service.tick(api, 1)
    assert current(database, incident["id"])[1]["status"] == "waiting_admin"
    database.clock.now += 300
    service.tick(api, 1)
    count = api.message_player.call_count
    database.clock.now += 300
    service.tick(api, 1)
    assert api.message_player.call_count == count
    assert current(database, incident["id"])[0]["status"] == "new"


def test_notes_preserve_revision_and_automation_but_claim_cancels(enabled):
    database, *_ = enabled
    incident = report(enabled, "!admin help")
    updated = admin_incidents.mutate_incident(
        incident["id"],
        actor="admin",
        expected_revision=incident["revision"],
        operation="note",
        payload={"note": "Checked evidence"},
        idempotency_key="note-test",
    )
    assert updated["revision"] == incident["revision"]
    assert current(database, incident["id"])[1]["status"] == "queued_ai"
    admin_incidents.mutate_incident(
        incident["id"],
        actor="admin",
        expected_revision=updated["revision"],
        operation="claim",
    )
    assert current(database, incident["id"])[1]["status"] == "cancelled"
    assert not apply(database, incident["id"], next_step="ask", reply="Late question?")


def test_question_budget_and_uncertainty_hand_off(enabled):
    database, *_ = enabled
    incident = report(enabled, "!admin someone")
    with database() as sess:
        event = service.state(sess.get(AdminIncident, incident["id"]))
        event.payload = {**event.payload, "questions": 2}
    apply(database, incident["id"], next_step="ask", reply="Third question?")
    assert current(database, incident["id"])[1]["status"] == "waiting_admin"


def test_delegation_passes_full_dialogue_and_original_roster_without_overwriting_report(
    enabled,
):
    from rcon.user_config.report_admin import ReportAdminUserConfig

    database, *_ = enabled
    service.admin.configure(
        1, ReportAdminUserConfig(enabled=True, reason_mode="ai", mode="active")
    )
    original = "!admin someone not talking"
    incident = report(enabled, original)
    api = fake_api()
    service._send_one(api, 1)
    apply(database, incident["id"], next_step="ask", question_kind="target")
    service._send_one(api, 1)
    database.clock.now += 1
    assert service.handle_chat(
        api,
        {
            "player_id_1": "v0",
            "sub_content": "BattlefieldHero",
            "timestamp_ms": database.clock.now * 1000,
        },
        1,
    )
    apply(
        database,
        incident["id"],
        next_step="delegate",
        category="communication",
        target_text="BattlefieldHero",
    )
    service.tick(api, 1)
    with database() as sess:
        case = sess.get(AdminIncident, incident["id"])
        legacy = next(e for e in case.events if e.event_type == "report_admin")
        assert (
            case.raw_message == original
            and legacy.payload["original_message"] == original
        )
        assert "BattlefieldHero" in legacy.payload["analysis_message"]
        assert legacy.payload["assistance_origin_time"] < database.clock.now
        assert legacy.payload["reason_request"]["roster"]


def test_confirmed_action_checks_preview_revision_before_taking_over(enabled):
    database, *_ = enabled
    incident = report(enabled, "!admin BattlefieldHero test")
    with pytest.raises(admin_incidents.IncidentConflict):
        admin_incidents.reserve_incident_action(
            incident["id"],
            actor="Admin",
            action="message",
            arguments={},
            idempotency_key="stale-preview",
            expected_revision=incident["revision"] - 1,
        )
    assert current(database, incident["id"])[1]["status"] == "queued_ai"


@pytest.mark.parametrize("age", [31, -1, None])
def test_stale_future_or_missing_report_time_never_starts_automatic_work(enabled, age):
    database, _, context = enabled
    context["event_time"] = None if age is None else database.clock.now - age
    incident = report(enabled, "!admin BattlefieldHero test")
    case, p = current(database, incident["id"])
    assert case["status"] == "new" and p["status"] == "waiting_admin"
    assert p["calls"] == 0 and p["intent"] == "report"


def test_original_session_anchor_uses_game_event_time(enabled):
    database, _, context = enabled
    context["event_time"] = database.clock.now - 10
    incident = report(enabled, "!admin BattlefieldHero test")
    assert current(database, incident["id"])[1]["created_at"] == database.clock.now - 10
