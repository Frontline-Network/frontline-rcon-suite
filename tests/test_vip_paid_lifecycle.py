from datetime import timedelta
from unittest.mock import Mock

import pytest
from rcon import vip_activity_messages as messages
from rcon import vip_activity_schedule as schedule
from rcon import vip_lifecycle as lifecycle
from rcon.user_config.auto_broadcast import VipLifecycleConfig
from tests.test_vip_reach import NOW, PLAYER, contact, pipeline, row


def status(**changes):
    value = {"player_id": PLAYER, "server_family": "hll_vietnam", "status_known": True,
             "verified": True, "vip_active": True, "grant_source": "paid",
             "expires_at": (NOW + timedelta(days=7)).isoformat(),
             "has_purchased_vip": True, "status_version": "v1"}
    value.update(changes)
    return value


def classify(value):
    return lifecycle.classify_status(value, now=NOW, expiry_window_hours=48)


@pytest.mark.parametrize("hours,active,expected", [
    (168, True, "paid_active"), (48, True, "paid_expiring"),
    (1, True, "paid_expiring"), (0, False, "paid_expired"),
    (-24, False, "paid_expired"),
])
def test_paid_states_are_classified_with_the_existing_expiry_window(hours, active, expected):
    result = classify(status(vip_active=active, expires_at=(NOW + timedelta(hours=hours)).isoformat()))
    assert result.rule == expected


@pytest.mark.parametrize("changes", [
    {"expires_at": None}, {"expires_at": "not-a-date"}, {"verified": False},
    {"status_known": False}, {"has_purchased_vip": False}, {"grant_source": "trial"},
    {"vip_active": False}, {"expires_at": (NOW - timedelta(days=1)).isoformat()},
])
def test_unknown_or_inconsistent_paid_state_is_never_messaged(changes):
    assert classify(status(**changes)) is None


def test_paid_and_trial_phases_stay_distinct():
    trial = status(grant_source="trial", has_purchased_vip=False)
    assert classify(trial).rule == "trial_active"
    assert classify(status()).rule == "paid_active"


def test_a_renewal_opens_a_new_period_without_repeating_same_period():
    first = classify(status())
    current = classify(status(status_version="changed-metadata"))
    renewed = classify(status(expires_at=(NOW + timedelta(days=37)).isoformat()))
    assert first == current
    assert first.status_fingerprint != renewed.status_fingerprint
    previous = contact(rule=first.rule, fingerprint="v2:live:" + first.status_fingerprint)
    config = VipLifecycleConfig(activity_model=True)
    assert lifecycle._scheduled_decision(current, row([previous]), config, NOW) is None
    assert lifecycle._scheduled_decision(renewed, row([previous]), config, NOW) == renewed


def test_the_same_paid_period_has_one_key_across_state_changes_and_timezones():
    original = status(expires_at="2026-12-10T12:00:00Z")
    same = status(expires_at="2026-12-10T13:00:00+01:00")
    keys = [lifecycle._fingerprint_status(value, rule)
            for value in (original, same) for rule in lifecycle.PAID_RULES]
    assert len(set(keys)) == 1


def test_expiring_and_expired_paid_notices_are_each_sent_once():
    prior = contact(rule="paid_expiring", fingerprint="v2:live:period")
    assert schedule.status_already_attempted([prior], "paid_expiring", "period")
    assert not schedule.status_already_attempted([prior], "paid_expired", "period")


def test_paid_history_cannot_be_followed_by_a_free_trial_invitation():
    assert schedule.invitation_key([contact(rule="paid_active")], True,
                                   NOW - timedelta(hours=2), NOW) is None


def test_existing_installations_do_not_automatically_enable_paid_notices():
    c = VipLifecycleConfig()
    assert not any(getattr(c.campaigns, rule).enabled for rule in lifecycle.PAID_RULES)


@pytest.mark.parametrize("rule,locale", [(r, l) for r in lifecycle.PAID_RULES for l in ("de", "en", "fr")])
def test_paid_copy_never_promises_a_free_trial(monkeypatch, rule, locale):
    monkeypatch.setattr(messages, "preferred_language", lambda player: locale)
    monkeypatch.setattr(messages, "_frontline_offer", lambda: True)
    c = getattr(VipLifecycleConfig().campaigns, rule)
    text = messages.render_activity_message(rule=rule, player_id=PLAYER, source=c.message,
        expires_at="2026-12-10T12:00:00Z")
    assert "fln.gg/vip" in text and "!vipads" not in text
    assert "{expires_at}" not in text
    assert not any(word in text.lower() for word in ("probe", "trial", "essai", "gratis", "free", "gratuit"))
    if rule != "paid_active":
        assert "2026-12-10 12:00 UTC" in text


@pytest.mark.parametrize("rule,native,stored_days,allowed", [
    ("paid_active", {PLAYER}, 7, True),
    ("paid_expiring", {PLAYER}, 7, True),
    ("paid_active", set(), 7, False),
    ("paid_active", {PLAYER}, None, False),
    ("paid_expiring", {PLAYER}, 30, False),
    ("paid_expired", set(), None, True),
    ("paid_expired", {PLAYER}, None, False),
    ("paid_expired", set(), 30, False),
])
def test_native_entitlements_confirm_active_and_prevent_false_expiry(monkeypatch, rule, native, stored_days, allowed):
    session = Mock()
    session.query.return_value.filter.return_value.first.return_value = None
    session.query.return_value.filter.return_value.scalar.return_value = (
        NOW + timedelta(days=stored_days) if stored_days is not None else None)
    monkeypatch.setattr(messages, "activity_message_allowed", lambda *a, **kw: True)
    state = status()
    decision = lifecycle.LifecycleDecision(rule, "period")
    assert lifecycle._can_contact(session, row=row(), player_id=PLAYER, server_number=3,
        config=VipLifecycleConfig(activity_model=True), decision=decision, status=state,
        native=native, now=NOW) is allowed


def test_paid_pipeline_sends_a_dedicated_paid_notice(pipeline):
    pipeline.statuses.return_value = {PLAYER: status()}
    pipeline.config.campaigns.paid_active.enabled = True
    result = lifecycle.process_once(pipeline.ctl, pipeline.config, now=NOW)
    assert result["sent"] == 1
    assert pipeline.claim.call_args.kwargs["decision"].rule == "paid_active"
    assert pipeline.ctl.message_player_info.call_args.kwargs["by"] == "VIP lifecycle: paid_active"


def test_a_renewal_during_status_recheck_cancels_the_stale_expiry_notice(pipeline):
    expiring = status(expires_at=(NOW + timedelta(hours=12)).isoformat())
    renewed = status(expires_at=(NOW + timedelta(days=30)).isoformat())
    pipeline.statuses.side_effect = [{PLAYER: expiring}, {PLAYER: renewed}]
    pipeline.config.campaigns.paid_expiring.enabled = True
    assert lifecycle.process_once(pipeline.ctl, pipeline.config, now=NOW)["sent"] == 0
    pipeline.claim.assert_not_called()
    pipeline.ctl.message_player_info.assert_not_called()


def test_disabled_paid_campaign_never_sends(pipeline):
    pipeline.statuses.return_value = {PLAYER: status()}
    assert lifecycle.process_once(pipeline.ctl, pipeline.config, now=NOW)["sent"] == 0
    pipeline.ctl.message_player_info.assert_not_called()
