"""Use the translation editor's real data model and a simulated game transport."""

import json
from pathlib import Path
from unittest.mock import Mock

import pytest
from sqlalchemy import text

from tests.test_player_languages import EOS, database
from tests.test_admin_incidents import incident_database
from rcon import incident_notifications as notices
from rcon import player_language, player_message_catalog, player_messages
from rcon import admin_incidents, report_admin, report_chat_intake, report_messages, voice_language


@pytest.fixture
def reports(database, monkeypatch):
    monkeypatch.setattr(notices, "enter_session", database)
    with database() as sess:
        sess.execute(
            text(
                "CREATE TABLE api_discordreportintegration "
                "(id INTEGER PRIMARY KEY, enabled BOOLEAN, reporter_templates JSON, language TEXT)"
            )
        )
        sess.execute(text("INSERT INTO api_discordreportintegration VALUES (1, true, '{}', 'de')"))
    return database


def templates():
    return {t["key"]: t for t in player_message_catalog.catalog() if t["group"] == "reports"}


def save(item, translations):
    player_messages.save_translation(
        key=item["key"],
        source=item["source"],
        translations=translations,
        expected_revision=item["revision"],
        by="admin",
    )


def test_report_catalog_and_demo_match_for_all_nine_messages(reports):
    demo = Path(__file__).parents[1] / "rcongui/src/mirage/data/report-messages.json"
    items = templates()
    assert len(items) == 9
    assert json.loads(demo.read_text(encoding="utf-8")) == {
        key.removeprefix("reports."): {field: item[field] for field in ("source", "defaults")}
        for key, item in items.items()
    }
    for item in items.values():
        assert {"de", "en", "fr"} <= item["defaults"].keys()
        player_messages.validate_translations(item["source"], item["defaults"])


@pytest.mark.parametrize("key", ["received", "claimed", "resolved", "dismissed"])
def test_only_reporter_receives_status_in_verified_language(reports, key):
    with reports() as sess:
        voice_language.link_verified(sess, game_id=EOS, discord_id="123")
        voice_language.set_language(sess, "fr", discord_id="123")
    player_language.set_language("target", "de")
    incident = {"reporter_id": EOS, "reporter_name": "A", "target_id": "target", "source": "chat"}
    api = Mock()
    api.message_player.return_value = True
    source = report_messages.DEFAULT_REPORTER_TEMPLATES[key]
    message = notices.player_status_text(incident, key, source)
    assert message == report_messages.STATUS[key]["fr"]
    assert message.template_key == "reports." + key
    assert notices.notify_incident_reporter(api, incident, message=message)
    api.message_player.assert_called_once_with(player_id=EOS, player_name="A", message=message)
    with reports() as sess:
        assert sess.scalar(text("SELECT language FROM api_discordreportintegration")) == "de"


def test_editor_uses_saved_server_original_and_invalidates_old_translation(reports):
    def configure(original, enabled):
        with reports() as sess:
            sess.execute(
                text(
                    "UPDATE api_discordreportintegration SET reporter_templates=:value, enabled=:enabled"
                ),
                {"value": json.dumps({"received": original}), "enabled": enabled},
            )

    def receive():
        return notices.player_status_text(
            {"reporter_id": EOS}, "received", notices.received_reporter_template()
        )

    player_language.set_language(EOS, "fr")
    configure("Danke, bitte warte.", False)
    assert notices.received_reporter_template() is None
    item = templates()["reports.received"]
    assert item["source"] == "Danke, bitte warte." and item["translations"] == {}
    configure(item["source"], True)
    assert receive() == item["source"]
    save(item, {"fr": "Merci de patienter."})
    assert receive() == "Merci de patienter."
    configure("Bitte nutze Discord.", True)
    assert receive() == "Bitte nutze Discord."
    updated = templates()["reports.received"]
    assert updated["needs_review"] and updated["translations"] == {}
    assert updated["saved_translations"] == {"fr": "Merci de patienter."}


@pytest.mark.parametrize("key", ["kicked", "review"])
def test_custom_receipt_requires_target_and_uses_reporter_preference(reports, key):
    player_language.set_language(EOS, "fr")
    item = templates()["reports." + key]
    with pytest.raises(ValueError, match="placeholders"):
        save(item, {"fr": "Merci."})
    save(item, {"fr": "Merci pour le signalement de {target_name}."})
    message = report_admin.reporter_receipt("Foo\n Bar", review=key == "review", reporter_id=EOS)
    assert message == "Merci pour le signalement de Foo Bar."


def test_fallback_explicit_bilingual_and_disabled_routing(reports, monkeypatch):
    render = report_messages.render
    assert render("received", EOS) == report_messages.STATUS["received"]["en"]
    player_language.set_language(EOS, "de+en")
    assert (
        render("claimed", EOS)
        == "Dein Admin-Report wird jetzt bearbeitet. / An admin is reviewing your report."
    )
    monkeypatch.setattr(player_messages, "routing_enabled", lambda: False)
    assert render("resolved", EOS, source="Eigener Text {{A}}") == "Eigener Text {{A}}"
    assert render("explicit_prompt", EOS) == report_messages.PROMPTS["explicit_prompt"]["en"]
    assert report_admin.reporter_receipt("A", reporter_id=EOS) == report_admin.reporter_receipt("A")
    monkeypatch.setattr(player_messages, "routing_enabled", lambda: True)
    monkeypatch.setattr(player_messages, "enter_session", Mock(side_effect=RuntimeError))
    assert report_admin.reporter_receipt(
        "A", reporter_id=EOS, language="fr"
    ) == report_admin.reporter_receipt("A", language="fr")


def test_private_voice_cases_keep_their_own_delivery_and_closure(reports):
    player_language.set_language(EOS, "de")
    event = {"event_type": "report_admin", "payload": {"voice": {"reporter_language": "fr"}}}
    incident = {"reporter_id": EOS, "source": "discord", "events": [event]}
    assert notices.player_status_text(incident, "resolved", "default") is None
    incident["source"] = "chat"
    with reports() as sess:
        closed = voice_language.render(sess, "closed", "fr")
    for key in ("resolved", "dismissed"):
        assert notices.player_status_text(incident, key, "default") == closed


@pytest.mark.parametrize("token,key", [(None, "explicit_prompt"), (41, "prompt")])
def test_admin_questions_follow_the_reporter_even_if_the_chat_language_differs(
    reports, incident_database, monkeypatch, token, key
):
    player_language.set_language(EOS, "fr")
    save(templates()["reports.detail"], {"fr": "Que s’est-il passé exactement ?"})
    monkeypatch.setattr(admin_incidents, "get_server_number", lambda: 1)
    monkeypatch.setattr(report_admin, "session_token", lambda *_: token)
    api = Mock()
    api.message_player.return_value = True
    log = {
        "sub_content": "!admin",
        "player_id_1": EOS,
        "timestamp_ms": int(report_chat_intake.time.time() * 1000),
    }
    case, created = admin_incidents.create_incident_from_chat(log)
    assert created
    report_chat_intake.ask(api, case, log)
    assert api.message_player.call_args.kwargs["message"] == report_messages.PROMPTS[key]["fr"]
    if token:
        reply = {**log, "sub_content": "Hilfe!", "timestamp_ms": log["timestamp_ms"] + 1000}
        assert report_chat_intake.ask_for_detail(api, case["id"], reply)
        assert api.message_player.call_args.kwargs["message"] == "Que s’est-il passé exactement ?"
        assert api.message_player.call_count == 2
