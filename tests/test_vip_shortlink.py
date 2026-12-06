import pytest
from rcon import vip_activity_messages as messages
from rcon.user_config.auto_broadcast import VIP_LIFECYCLE_DEFAULT_MESSAGES, VipLifecycleCampaign

COPY = {
    "de": "Server voll? Hol dir 7 Tage VIP gratis – ohne Abo. Jetzt aktivieren: fln.gg/vip/start",
    "en": "Server full? Get 7 days of VIP free, with no subscription. Activate now: fln.gg/vip/start",
    "fr": "Serveur complet ? Profite de 7 jours de VIP gratuits, sans abonnement. Active-le : fln.gg/vip/start",
}


@pytest.mark.parametrize("locale", ["de", "en", "fr"])
@pytest.mark.parametrize("reminder", [False, True])
def test_custom_short_invitation_is_used_for_initial_and_repeat_contacts(monkeypatch, locale, reminder):
    monkeypatch.setattr(messages, "preferred_language", lambda player: locale)
    monkeypatch.setattr(messages, "_frontline_offer", lambda: True)
    text = messages.render_activity_message(rule="unverified", player_id="test", source=COPY["de"],
        translations=COPY, reminder=reminder)
    assert text.startswith(COPY[locale] + "\n")
    assert text.count("fln.gg/vip/start") == 1
    assert "spielidentitaeten" not in text
    assert "!vipads off" in text


def test_stock_reminder_is_preserved_for_unmodified_stock_campaign(monkeypatch):
    monkeypatch.setattr(messages, "preferred_language", lambda player: "en")
    monkeypatch.setattr(messages, "_frontline_offer", lambda: True)
    text = messages.render_activity_message(rule="unverified", player_id="test",
        source=VIP_LIFECYCLE_DEFAULT_MESSAGES["unverified"], reminder=True)
    assert text.startswith(messages.COPY["reminder"]["en"])


def test_short_copy_validates_with_all_current_translations():
    campaign = VipLifecycleCampaign(message=COPY["de"], translations=COPY)
    assert campaign.translations == COPY


def test_bilingual_preference_uses_the_same_address_in_both_languages(monkeypatch):
    monkeypatch.setattr(messages, "preferred_language", lambda player: "de+en")
    monkeypatch.setattr(messages, "_frontline_offer", lambda: True)
    text = messages.render_activity_message(rule="unverified", player_id="test", source=COPY["de"],
        translations=COPY, reminder=True)
    assert text.startswith(COPY["de"] + "\n" + COPY["en"])
    assert text.count("fln.gg/vip/start") == 2
