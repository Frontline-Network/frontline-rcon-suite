from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from pydantic import ValidationError

from rcon import vip_activity_messages as messages
from rcon import vip_activity_schedule as schedule
from rcon import vip_lifecycle as lifecycle
from rcon import campaign_delivery as delivery_loop
from rcon.user_config.auto_broadcast import VipLifecycleConfig

NOW = datetime(2026, 12, 6, 10, tzinfo=timezone.utc)
PLAYER = "1" * 32


def contact(*, key=1, session=1, rule="unverified", fingerprint="v2:live:invitation", ago=2):
    return schedule.Contact(key, session, rule, fingerprint, NOW - timedelta(days=ago))


def row(contacts=(), *, minutes=30):
    return {"start": NOW - timedelta(minutes=minutes), "session_id": 10,
            "player_db_id": 1, "server_number": 3, "contacts": list(contacts),
            "prior_day": False}


def config(**overrides):
    return VipLifecycleConfig(enabled=True, activity_model=True, **overrides)


def decision(rule="unverified", fingerprint="period"):
    return lifecycle.LifecycleDecision(rule, fingerprint)


def test_monthly_quota_does_not_exclude_daily_players():
    history = [contact(key=i, session=i, ago=i) for i in range(1, 21)]
    assert schedule.budget_available(history, 100, NOW)
    assert schedule.invitation_key(history, False, NOW - timedelta(minutes=15), NOW) == "after-1"


def test_one_contact_per_visit_still_applies():
    assert not schedule.budget_available([contact(session=10)], 10, NOW)
    assert lifecycle._scheduled_decision(decision(), row([contact(session=10)]), config(), NOW) is None


@pytest.mark.parametrize("hours,allowed", [(0, False), (23.99, False), (24, True), (48, True)])
def test_daily_invitation_boundary(hours, allowed):
    previous = contact(ago=hours / 24)
    result = schedule.invitation_key([previous], False, NOW - timedelta(minutes=30), NOW)
    assert bool(result) is allowed


def test_configured_longer_cooldown_is_honoured():
    c = config(invitation_cooldown_hours=48)
    assert lifecycle._scheduled_decision(decision(), row([contact(ago=1)]), c, NOW) is None
    assert lifecycle._scheduled_decision(decision(), row([contact(ago=2)]), c, NOW)


def test_configured_minimum_applies_to_first_time_players():
    c = config()
    c.campaigns.unverified.min_session_minutes = 15
    assert lifecycle._scheduled_decision(decision(), row(minutes=14), c, NOW) is None
    assert lifecycle._scheduled_decision(decision(), row(minutes=15), c, NOW)


def test_trial_history_prevents_a_misleading_free_trial_invitation():
    assert schedule.invitation_key([contact(rule="trial_active")], True,
                                   NOW - timedelta(hours=2), NOW) is None


@pytest.mark.parametrize("rule", ["trial_active", "trial_expiring", "trial_expired"])
def test_every_trial_state_is_scheduled_once_for_its_period(rule):
    state = decision(rule)
    assert lifecycle._scheduled_decision(state, row(), config(), NOW) == state
    previous = contact(rule=rule, fingerprint="v2:live:period")
    assert lifecycle._scheduled_decision(state, row([previous]), config(), NOW) is None
    assert lifecycle._scheduled_decision(decision(rule, "new-period"), row([previous]), config(), NOW)


def test_expired_notice_is_not_consumed_by_expiring_notice():
    previous = contact(rule="trial_expiring", fingerprint="v2:live:period")
    state = decision("trial_expired", "expired-period")
    assert lifecycle._scheduled_decision(state, row([previous]), config(), NOW) == state


@pytest.mark.parametrize("fingerprint", ["v2:live:period", "a1:sim:period", "legacy-ambiguous", "v2:live:single"])
def test_legacy_and_current_status_attempts_are_not_duplicated(fingerprint):
    assert schedule.status_already_attempted([contact(rule="trial_active", fingerprint=fingerprint)],
                                             "trial_active", "period")


@pytest.mark.parametrize("overrides", [{"invitation_cooldown_hours": 0}, {"invitation_cooldown_hours": 23}])
def test_daily_limit_cannot_be_disabled_accidentally(overrides):
    with pytest.raises(ValidationError):
        config(**overrides)


@pytest.mark.parametrize("event,age,stats,squads,expected", [
    (None, 0, False, False, True),
    ("MATCH START", 15, False, False, True),
    ("MATCH ENDED", 19, False, False, False),
    ("MATCH ENDED", 20, False, False, True),
    ("MATCH ENDED", 39, True, False, False),
    ("MATCH ENDED", 40, True, False, True),
    ("MATCH ENDED", 99, True, True, False),
    ("MATCH ENDED", 100, True, True, True),
])
def test_live_play_allowed_and_scoreboard_messages_have_space(monkeypatch, event, age, stats, squads, expected):
    wall = datetime.fromtimestamp(NOW.timestamp())
    latest = SimpleNamespace(type=event, event_time=wall - timedelta(seconds=age)) if event else None
    session = Mock()
    session.execute.return_value.first.return_value = latest
    monkeypatch.setattr(messages.EndMatchStatsUserConfig, "load_from_db",
                        lambda **kw: SimpleNamespace(enabled=stats, include_players=True, include_squads=squads))
    assert messages.activity_window_open(session, server_number=3, now=NOW) is expected


@pytest.mark.parametrize("rule,native,stored_delta,allowed", [
    ("trial_active", set(), None, True),
    ("trial_active", {PLAYER}, 0, True),
    ("trial_expiring", {PLAYER}, 0, True),
    ("unverified", {PLAYER}, 0, False),
    ("trial_active", {PLAYER}, None, False),
    ("trial_active", {PLAYER}, 1, False),
    ("trial_expiring", {PLAYER}, 1, False),
])
def test_trial_vips_receive_status_copy_but_longer_grants_remain_excluded(monkeypatch, rule, native, stored_delta, allowed):
    end = NOW + timedelta(days=5)
    session = Mock()
    session.query.return_value.filter.return_value.first.return_value = None
    stored = end + timedelta(days=stored_delta) if stored_delta is not None else None
    session.query.return_value.filter.return_value.scalar.return_value = stored
    monkeypatch.setattr(messages, "activity_message_allowed", lambda *a, **kw: True)
    actual = lifecycle._can_contact(session, row=row(), player_id=PLAYER, server_number=3,
        config=config(), decision=decision(rule), status={"expires_at": end.isoformat()}, native=native, now=NOW)
    assert actual is allowed


def test_opt_out_and_other_contact_gates_are_still_obeyed(monkeypatch):
    session = Mock()
    session.query.return_value.filter.return_value.first.return_value = None
    session.query.return_value.filter.return_value.scalar.return_value = None
    gate = Mock(return_value=False)
    monkeypatch.setattr(messages, "activity_message_allowed", gate)
    assert not lifecycle._can_contact(session, row=row(), player_id=PLAYER, server_number=3,
        config=config(), decision=decision(), status={}, native=set(), now=NOW)
    gate.assert_called_once()


@pytest.fixture
def pipeline(monkeypatch):
    c = config()
    ctl = Mock()
    ctl.message_player_info.return_value = True
    status = {"player_id": PLAYER, "server_family": "hll_vietnam", "status_known": True,
              "verified": False, "vip_active": False, "grant_source": "none",
              "expires_at": None, "has_purchased_vip": False, "status_version": "v1"}

    @contextmanager
    def session():
        value = Mock()
        value.execute.return_value.first.return_value = None
        yield value

    monkeypatch.setattr(lifecycle, "enter_session", session)
    monkeypatch.setattr(lifecycle, "feature_enabled", lambda: True)
    monkeypatch.setattr(lifecycle, "_local_server_family", lambda: "hll_vietnam")
    monkeypatch.setattr(lifecycle, "get_server_number", lambda: 3)
    monkeypatch.setattr(lifecycle, "_online_players", lambda ctl: {PLAYER: "Test"})
    monkeypatch.setattr(lifecycle, "_blocked_player_ids", lambda *a: set())
    statuses = Mock(return_value={PLAYER: status})
    monkeypatch.setattr(lifecycle, "fetch_statuses", statuses)
    monkeypatch.setattr(lifecycle, "_audience_sessions", lambda *a: {PLAYER: row()})
    monkeypatch.setattr(lifecycle, "_native_vip_members", lambda *a: set())
    monkeypatch.setattr(lifecycle, "_can_contact", lambda *a, **kw: True)
    monkeypatch.setattr(lifecycle, "_server_interval_due", lambda *a: True)
    monkeypatch.setattr(lifecycle, "_activity_message", lambda *a: "VIP invitation")
    monkeypatch.setattr(lifecycle, "format_message", lambda ctl, source, **kw: source)
    claim = Mock(return_value=123)
    finish = Mock()
    monkeypatch.setattr(lifecycle, "_prepare_delivery", claim)
    monkeypatch.setattr(lifecycle, "_finish_delivery", finish)
    return SimpleNamespace(config=c, ctl=ctl, statuses=statuses, status=status, claim=claim, finish=finish)


def test_pipeline_sends_during_live_play_after_a_fresh_status_check(pipeline):
    result = lifecycle.process_once(pipeline.ctl, pipeline.config, now=NOW)
    assert result["sent"] == 1
    assert pipeline.statuses.call_count == 2
    pipeline.ctl.message_player_info.assert_called_once()
    assert pipeline.finish.call_args.kwargs["status"] == "sent"


def test_simulation_never_sends(pipeline):
    pipeline.config.test_mode = True
    assert lifecycle.process_once(pipeline.ctl, pipeline.config, now=NOW)["simulated"] == 1
    pipeline.ctl.message_player_info.assert_not_called()


def test_paid_purchase_between_cache_and_claim_stops_delivery(pipeline):
    paid = {**pipeline.status, "verified": True, "has_purchased_vip": True}
    pipeline.statuses.side_effect = [{PLAYER: pipeline.status}, {PLAYER: paid}]
    assert lifecycle.process_once(pipeline.ctl, pipeline.config, now=NOW)["sent"] == 0
    pipeline.claim.assert_not_called()
    pipeline.ctl.message_player_info.assert_not_called()


def test_unknown_status_never_sends(pipeline):
    pipeline.statuses.return_value = {}
    assert lifecycle.process_once(pipeline.ctl, pipeline.config, now=NOW)["sent"] == 0
    pipeline.ctl.message_player_info.assert_not_called()


def test_lost_delivery_claim_never_sends(pipeline):
    pipeline.claim.return_value = None
    assert lifecycle.process_once(pipeline.ctl, pipeline.config, now=NOW)["sent"] == 0
    pipeline.ctl.message_player_info.assert_not_called()


def test_rejected_rcon_message_is_recorded_as_failed(pipeline):
    pipeline.ctl.message_player_info.return_value = False
    assert lifecycle.process_once(pipeline.ctl, pipeline.config, now=NOW)["sent"] == 0
    assert pipeline.finish.call_args.kwargs["status"] == "failed"


def test_disabled_trial_campaign_still_does_not_send(pipeline):
    pipeline.status.update(verified=True, vip_active=True, grant_source="trial",
                           expires_at=(NOW + timedelta(days=5)).isoformat())
    pipeline.config.campaigns.trial_active.enabled = False
    assert lifecycle.process_once(pipeline.ctl, pipeline.config, now=NOW)["sent"] == 0
    pipeline.ctl.message_player_info.assert_not_called()


@pytest.mark.parametrize("direct,vip,expected", [
    (None, None, False),
    (NOW, None, True),
    (NOW, NOW - timedelta(minutes=1), True),
    (NOW - timedelta(minutes=1), NOW, False),
    (NOW.replace(tzinfo=None), NOW - timedelta(minutes=1), True),
    (NOW - timedelta(minutes=1), NOW.replace(tzinfo=None), False),
])
def test_busy_direct_queue_and_vip_alternate_slots(monkeypatch, direct, vip, expected):
    session = Mock()
    session.query.return_value.filter.return_value.scalar.side_effect = [direct, vip]

    @contextmanager
    def enter():
        yield session

    monkeypatch.setattr(delivery_loop, "enter_session", enter)
    assert delivery_loop._lifecycle_turn_due(3) is expected


@pytest.mark.parametrize("vip_sent,expected_order", [(1, ["vip"]), (0, ["vip", "direct"])])
def test_actual_loop_reserves_vip_turn_and_reuses_an_empty_turn(monkeypatch, vip_sent, expected_order):
    from rcon.rcon import get_rcon

    order = []
    conf = SimpleNamespace(enabled=True, vip_lifecycle=config(),
                           player_message_interval_sec=60, player_message_gap_sec=60)
    campaign = SimpleNamespace(pause_during_seeding=False)
    monkeypatch.setattr(delivery_loop.AutoBroadcastUserConfig, "load_from_db", lambda: conf)
    monkeypatch.setattr("rcon.rcon.get_rcon", lambda: Mock())
    monkeypatch.setattr(delivery_loop, "get_server_number", lambda: 3)
    monkeypatch.setattr(delivery_loop, "_recover_interrupted_deliveries", lambda *a: None)
    monkeypatch.setattr(delivery_loop, "expire_old_deliveries", lambda *a: None)
    monkeypatch.setattr(delivery_loop, "_all_direct_campaigns", lambda *a: [campaign])
    monkeypatch.setattr(delivery_loop, "_direct_campaigns", lambda *a: [campaign])
    monkeypatch.setattr(delivery_loop, "_lifecycle_turn_due", lambda *a, **kw: True)
    monkeypatch.setattr(lifecycle, "feature_enabled", lambda: True)
    monkeypatch.setattr(lifecycle, "process_once", lambda *a, **kw: order.append("vip") or {"sent": vip_sent, "simulated": 0})
    monkeypatch.setattr(delivery_loop, "_online_players", lambda *a: {})
    monkeypatch.setattr(delivery_loop, "_active_sessions", lambda *a: {})
    monkeypatch.setattr(delivery_loop, "enqueue_eligible_deliveries", lambda **kw: None)
    monkeypatch.setattr(delivery_loop, "claim_next_delivery", lambda **kw: order.append("direct"))
    monkeypatch.setattr(delivery_loop, "wait", lambda *a: True)
    delivery_loop.run()
    assert order == expected_order
