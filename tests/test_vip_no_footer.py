import pytest
from rcon import vip_activity_messages as messages
from rcon import vip_lifecycle as lifecycle


@pytest.mark.parametrize("rule", lifecycle.RULES)
@pytest.mark.parametrize("locale", ["de", "en", "fr", "de+en"])
def test_vip_messages_contain_only_the_configured_copy(monkeypatch, rule, locale):
    monkeypatch.setattr(messages, "preferred_language", lambda player: locale)
    monkeypatch.setattr(messages, "_frontline_offer", lambda: True)
    variants = {language: "VIP " + language for language in ("de", "en", "fr")}
    if rule.endswith(("_expiring", "_expired")):
        variants = {language: text + " {expires_at}" for language, text in variants.items()}
    actual = messages.render_activity_message(
        rule=rule, player_id="diagnostic-no-player", source="Custom VIP message",
        translations=variants, expires_at="2026-12-10T18:00:00Z",
    )
    languages = ("de", "en") if locale == "de+en" else (locale,)
    expected = "\n".join(variants[language] for language in languages).replace(
        "{expires_at}", "2026-12-10 18:00 UTC"
    )
    assert actual == expected
    assert "!vipads" not in actual
    assert "Discord" not in actual
