"""Prepublication images carry reviewed notes without inventing publication."""
import json
from pathlib import Path
from unittest.mock import patch

import pytest
from scripts import sync_release_notes as sync
from scripts import verify_bundled_release as verifier
from tests.test_release_channel import channel, release, highlight_body, highlights


VERSION = "v0.9.41"
NOW = "2026-12-01T00:00:00+00:00"


def prepared_snapshot():
    body = (Path(__file__).parents[1] / "docs/releases/v0.9.41.md").read_text(encoding="utf-8")
    return {"checked_at": NOW, "releases": [release("v0.9.36")],
            "prepared_release": {"tag_name": VERSION, "body": body, "prepared_at": NOW}}


def test_exact_installed_pair_can_read_prepared_notes_without_a_publication_date(tmp_path):
    snapshot = prepared_snapshot()
    snapshot["prepared_release"]["body"] += highlight_body(highlights())
    path = tmp_path / "snapshot.json"
    path.write_text(json.dumps(snapshot), encoding="utf-8")
    with patch.object(channel, "SNAPSHOT_PATH", path), patch.object(channel, "release_token", return_value=""):
        result = channel.get_channel(VERSION, VERSION, None)
        assert result["status"] == "ready"
        current = result["releases"][0]
        assert current["prepared"] is True
        assert current["published_at"] is None
        assert current["highlights"] is None
        assert "crcon-highlights" not in current["body"]
        assert [r["tag_name"] for r in result["releases"]] == [VERSION, "v0.9.36"]
        assert channel.get_channel(VERSION, "v0.9.36", None)["status"] == "version_mismatch"
        assert "prepared" not in json.dumps(channel.get_channel("v0.9.36", "v0.9.36", None)["releases"])
        assert channel.select_bundled_releases(snapshot, "v0.9.42") == []
        assert channel.select_releases(snapshot["releases"], VERSION) == []


@pytest.mark.parametrize("field,value", [("tag_name", "../secret"), ("prepared_at", None),
    ("prepared_at", "bad"), ("prepared_at", "2999-01-01T00:00:00+00:00"),
    ("prepared_at", "2026-12-01"), ("body", ""), ("body", "x" * 100001)],
    ids=["wrong-tag", "missing-time", "bad-time", "future-time", "naive-time", "empty-body", "oversized-body"])
def test_invalid_or_future_prepared_notes_fail_closed(field, value):
    snapshot = prepared_snapshot()
    snapshot["prepared_release"][field] = value
    assert channel.select_bundled_releases(snapshot, VERSION) == []


def test_aurora_notes_and_artwork_follow_the_publication_state():
    version = "v0.9.47"
    prepared = sync.prepare_reviewed_notes([], version, NOW)
    snapshot = {"checked_at": NOW, "releases": [], "prepared_release": prepared}
    pending, = channel.select_bundled_releases(snapshot, version)
    assert pending["prepared"] and pending["published_at"] is None
    assert pending["highlights"] is None and "crcon-highlights" not in pending["body"]
    snapshot["releases"].append(release(version, body=prepared["body"]))
    published, = channel.select_bundled_releases(snapshot, version)
    assert published["body"] == pending["body"]
    assert "<!-- rcon-localized -->" in published["body"]
    content = published["highlights"]
    assert content["image"] == "aurora-mobile"
    for language, heading in (("de", "Deutsch"), ("en", "English"), ("fr", "Français")):
        assert f"## {heading}" in published["body"]
        assert content["title"][language] and content["description"][language]
        assert content["action"]["label"][language] and content["image_alt"][language]
        assert all(item["title"][language] and item["description"][language] for item in content["items"])
        assert (Path(__file__).parents[1] / f"assets/rcongui/updates/aurora-mobile-{language}.jpg").is_file()


@pytest.mark.parametrize("version", ["v0.9.48", "v0.9.49", "v0.9.50"])
def test_geofence_notes_show_upgrade_steps_in_each_language_and_publish_highlights_once(version):
    prepared = sync.prepare_reviewed_notes([], version, NOW)
    snapshot = {"checked_at": NOW, "releases": [], "prepared_release": prepared}
    pending, = channel.select_bundled_releases(snapshot, version)
    assert pending["prepared"] and pending["published_at"] is None
    assert pending["highlights"] is None and "crcon-highlights" not in pending["body"]
    snapshot["releases"].append(release(version, body=prepared["body"]))
    published, = channel.select_bundled_releases(snapshot, version)
    assert published["body"] == pending["body"]
    assert "<!-- rcon-localized -->" in published["body"]
    content = published["highlights"]
    assert len(content["items"]) == 2
    if version == "v0.9.49":
        previous = sync.prepare_reviewed_notes([], "v0.9.48", NOW)
        assert content == channel.extract_highlights(previous["body"])[1]
    for language, heading in (("de", "Deutsch"), ("en", "English"), ("fr", "Français")):
        section = published["body"].split(f"## {heading}\n", 1)[1].split("\n## ", 1)[0]
        if version == "v0.9.50":
            assert all(mode in section for mode in ("Warfare", "Domination", "Offensive"))
            assert "Domination" in content["description"][language]
            assert "4:1" in content["items"][1]["title"][language]
        else:
            assert "api.can_manage_geofences" in section
            assert "HLL_OPERATOR_RESOURCES=true" in section
            assert "combined" in section
        if version == "v0.9.49":
            assert "Redis" in section and "Offensive" in section
        assert content["title"][language] and content["description"][language]
        assert all(item["title"][language] and item["description"][language] for item in content["items"])


def test_live_map_and_campaign_notes_replace_the_previous_spotlight_only_after_publish():
    version = "v0.9.51"
    previous = sync.prepare_reviewed_notes([], "v0.9.50", NOW)
    current = sync.prepare_reviewed_notes([], version, NOW)
    releases = [release("v0.9.50", body=previous["body"])]
    snapshot = {"checked_at": NOW, "releases": releases, "prepared_release": current}
    pending = channel.select_bundled_releases(snapshot, version)[0]
    assert pending["prepared"] and pending["highlights"] is None
    releases.insert(0, release(version, body=current["body"]))
    published = channel.select_bundled_releases(snapshot, version)[0]
    assert published["body"] == pending["body"]
    content = published["highlights"]
    assert content != channel.extract_highlights(previous["body"])[1]
    for locale, heading, points, variants in (
        ("de", "Deutsch", "Mögliche Caps", "Sprachvarianten"),
        ("en", "English", "Possible points", "Language variants"),
        ("fr", "Français", "Points possibles", "Variantes linguistiques"),
    ):
        section = published["body"].split(f"## {heading}\n", 1)[1].split("\n## ", 1)[0]
        assert all(term in section for term in ("HLL Vietnam", "Warfare", points, variants))
        assert points in content["items"][0]["description"][locale]
        assert variants in content["items"][1]["description"][locale]


def test_hq_filter_release_describes_the_optional_repair_in_all_languages():
    reviewed = sync.prepare_reviewed_notes([], "v0.9.52", NOW)
    body, highlights = channel.extract_highlights(reviewed["body"])
    for locale, language in (("de", "Deutsch"), ("en", "English"), ("fr", "Français")):
        section = body.split(f"## {language}\n", 1)[1].split("\n## ", 1)[0]
        assert highlights["title"][locale] in section
        assert "rcon.repair_hllv_history" in section
        assert "Skirmish" in section


def test_vietnam_node_access_and_dynamic_hq_release_in_all_languages():
    reviewed = sync.prepare_reviewed_notes([], "v0.9.53", NOW)
    body, highlights = channel.extract_highlights(reviewed["body"])
    for locale, language in (("de", "Deutsch"), ("en", "English"), ("fr", "Français")):
        section = body.split(f"## {language}\n", 1)[1].split("\n## ", 1)[0]
        assert highlights["title"][locale] in section
        assert all(item["title"][locale] in section for item in highlights["items"])
        assert all(term in section for term in ("HLL Vietnam", "4:1", "1:4", "node_roles"))


def test_published_notes_take_priority_and_drafts_never_enter_history():
    snapshot = prepared_snapshot()
    snapshot["releases"] += [release(VERSION, body="Published"), release("v0.9.38", draft=True)]
    current, old = channel.select_bundled_releases(snapshot, VERSION)
    assert current["body"] == "Published" and "prepared" not in current
    assert old["tag_name"] == "v0.9.36"


def test_sync_keeps_prepared_notes_separate_and_never_uses_a_draft_body(tmp_path, monkeypatch):
    target = tmp_path / "snapshot.json"
    monkeypatch.setenv("CRCON_PREPARE_RELEASE_VERSION", VERSION)
    with patch.object(sync.channel, "SNAPSHOT_PATH", target), patch.object(sync.channel, "release_token", return_value="private-secret"), patch.object(sync.channel, "github_json", return_value=[release("v0.9.36"), release(VERSION, draft=True, body="DRAFT MUST NOT SHIP")]):
        sync.main()
    raw = target.read_text(encoding="utf-8")
    snapshot = json.loads(raw)
    assert [r["tag_name"] for r in snapshot["releases"]] == ["v0.9.36"]
    assert snapshot["prepared_release"]["tag_name"] == VERSION
    assert "published_at" not in snapshot["prepared_release"]
    assert "private-secret" not in raw and "DRAFT MUST NOT SHIP" not in raw
    with patch.object(verifier.channel, "SNAPSHOT_PATH", target):
        verifier.verify(VERSION)
        with pytest.raises(AssertionError, match="no valid"):
            verifier.verify(VERSION, require_highlights=True)


@pytest.mark.parametrize("version", ["../secret", "v0.9.41/secret", "unknown", "0.9.41"])
def test_prepare_rejects_noncanonical_versions_before_reading_files(version):
    with pytest.raises(ValueError):
        sync.prepare_reviewed_notes([], version, NOW)


def test_published_body_must_equal_reviewed_file_and_failed_sync_preserves_snapshot(tmp_path, monkeypatch):
    body = prepared_snapshot()["prepared_release"]["body"]
    assert sync.prepare_reviewed_notes([release(VERSION, body=body.replace("\n", "\r\n"))], VERSION, NOW) is None
    target = tmp_path / "snapshot.json"
    target.write_text("previous", encoding="utf-8")
    monkeypatch.setenv("CRCON_PREPARE_RELEASE_VERSION", VERSION)
    with patch.object(sync.channel, "SNAPSHOT_PATH", target), patch.object(sync.channel, "release_token", return_value="private-secret"), patch.object(sync.channel, "github_json", return_value=[release(VERSION, body="Different")]):
        with pytest.raises(SystemExit, match="prepare reviewed"):
            sync.main()
    assert target.read_text(encoding="utf-8") == "previous"
