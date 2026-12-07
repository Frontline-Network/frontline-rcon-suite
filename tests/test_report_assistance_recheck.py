from tests.test_report_assistance_actions import (
    rules,
    enabled,
    setup,
    db,
    report,
    chat,
    game,
    proposal,
)
from tests.test_report_assistance import current
from rcon import report_assistance as service


def test_confirmed_notice_and_fresh_complete_recheck_can_close_without_kick(rules):
    database, _, context = rules
    chat(rules, "TEST-VIOLATION", age=1)
    incident = report(rules, "!admin BattlefieldHero TEST-VIOLATION")
    api = game()
    proposal(database, incident["id"], "propose_warning")
    service.tick(api, 1)
    database.clock.now += 301
    context["captured_at"] = database.clock.now
    service.tick(api, 1)
    case, p = current(database, incident["id"])
    assert case["status"] == "resolved" and p["status"] == "completed"
    api.kick.assert_not_called()


def test_elapsed_time_without_fresh_context_stays_open(rules):
    database, _, _ = rules
    chat(rules, "TEST-VIOLATION", age=1)
    incident = report(rules, "!admin BattlefieldHero TEST-VIOLATION")
    api = game()
    proposal(database, incident["id"], "propose_warning")
    service.tick(api, 1)
    database.clock.now += 301
    service.tick(api, 1)
    assert current(database, incident["id"])[0]["status"] == "new"
    assert current(database, incident["id"])[1]["status"] == "waiting_admin"
    api.kick.assert_not_called()


def test_incomplete_live_logs_do_not_close_case(rules, monkeypatch):
    database, _, context = rules
    chat(rules, "TEST-VIOLATION", age=1)
    incident = report(rules, "!admin BattlefieldHero TEST-VIOLATION")
    api = game()
    proposal(database, incident["id"], "propose_warning")
    service.tick(api, 1)
    database.clock.now += 301
    context["captured_at"] = database.clock.now
    monkeypatch.setattr(
        service.admin.evidence_rules,
        "fresh_logs",
        lambda _: {"captured_at": database.clock.now, "logs": []},
    )
    service.tick(api, 1)
    assert current(database, incident["id"])[0]["status"] == "new"
    assert current(database, incident["id"])[1]["status"] == "waiting_admin"
