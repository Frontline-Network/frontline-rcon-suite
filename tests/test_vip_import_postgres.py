"""Exercise the multipart VIP replacement and its PostgreSQL-backed worker together."""
import json
import os
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import Mock

import django
import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import RequestFactory
from sqlalchemy import select

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "rconweb.rconweb.test_settings")
django.setup()
from api import audit_log, auth, decorators, views, vips
from rcon import api_commands, models, vip_import, workers
from rcon.expiring_vips.service import remove_expired_vips, restore_missing_vips
from rcon.expiring_vips import service as expiry_service
from rcon.rcon import ServerCtl
from rcon.types import GameEnum
from rcon.utils import INDEFINITE_VIP_DATE
from tests.test_vip_restore_race_postgres import database, vip_admin

ALPHA = "0002000000000000000000000000000a"
BRAVO = "0002000000000000000000000000000b"
END = datetime(2050, 10, 3, 8, 30, tzinfo=timezone.utc)


@pytest.fixture
def scenario(database, vip_admin, monkeypatch):
    api, members, _, remove, _ = vip_admin
    api.config = SimpleNamespace(game=GameEnum.HLL_VIETNAM)
    with database.begin() as db:
        models.AuditLog.__table__.create(db.get_bind())
        db.scalar(select(models.PlayerID)).player_id = ALPHA
        db.scalar(select(models.PlayerVIP)).expiration = END
        bravo = models.PlayerID(player_id=BRAVO)
        db.add(bravo)
        db.flush()
        db.add_all(models.PlayerVIP(player_id_id=bravo.id, server_number=n, expiration=END) for n in (3, 4))
    members.clear()
    members.update({ALPHA: "Alpha", BRAVO: "Bravo"})
    enqueue = Mock()
    monkeypatch.setattr(auth, "check_api_key", lambda req: None)
    monkeypatch.setattr(audit_log, "enter_session", database.begin)
    monkeypatch.setattr(vip_import, "enter_session", database.begin)
    monkeypatch.setattr(vips, "rcon_api", api)
    monkeypatch.setattr(vips, "send_to_discord_audit", Mock())
    monkeypatch.setattr(vips, "worker_bulk_vip", enqueue)
    monkeypatch.setattr(api_commands, "get_rcon_api", lambda: api)

    def request(content=None):
        factory = RequestFactory()
        if content is None:
            req = factory.get("/api/download_vips")
        else:
            req = factory.post("/api/upload_vips", {"file": SimpleUploadedFile("vip.txt", content)})
        req.user = SimpleNamespace(username="admin", is_authenticated=True, has_perms=lambda _: True)
        return req

    def submit(content):
        return json.loads(vips.upload_vips(request(content)).content)

    def run_job():
        rows, = enqueue.call_args.args
        return workers.bulk_vip(rows, mode=enqueue.call_args.kwargs["mode"])

    def stored(server=3):
        with database() as db:
            return dict(db.execute(select(models.PlayerID.player_id, models.PlayerVIP.expiration)
                        .join(models.PlayerVIP, models.PlayerVIP.player_id_id == models.PlayerID.id)
                        .where(models.PlayerVIP.server_number == server)).all())
    return SimpleNamespace(api=api, members=members, remove=remove, enqueue=enqueue, submit=submit, request=request,
                           run=run_job, stored=stored, export=lambda: vips.download_vips(request()).content)


def line(pid, name, expiry=END):
    return f"{pid} {name} {expiry.isoformat()}\n".encode()


@pytest.mark.parametrize("bad", ["2030-02-30", "2030-02", "Monday", "09:30", "bad-date", "   "])
def test_bad_single_grant_never_sends_or_overwrites(scenario, monkeypatch, bad):
    send = Mock(return_value=True)
    monkeypatch.setattr(ServerCtl, "add_vip", send)
    with pytest.raises(ValueError, match="Invalid VIP expiration"):
        scenario.api.add_vip(ALPHA, "Changed", bad)
    send.assert_not_called()
    assert scenario.stored() == {ALPHA: END, BRAVO: END}
    assert scenario.members[ALPHA] == "Alpha"


def test_invalid_single_grant_returns_client_error_before_forwarding(scenario, monkeypatch):
    grant = scenario.api.add_vip
    monkeypatch.setattr(decorators, "ENDPOINT_HTTP_METHODS", {})
    monkeypatch.setattr(decorators, "ENDPOINT_PERMISSIONS_LOOKUP", {})
    forward = Mock()
    monkeypatch.setattr(views, "forward_command", forward)
    endpoint = views.expose_api_endpoint(grant, "add_vip", "api.can_add_vip", {grant: ["POST"]})
    request = RequestFactory().post("/api/add_vip", {
        "player_id": ALPHA, "description": "Changed", "expiration": "2030-02-30", "forward": True,
    }, content_type="application/json")
    request.user = scenario.request().user
    response = endpoint(request)
    assert response.status_code == 400
    result = json.loads(response.content)
    assert result["failed"] and "Invalid VIP expiration" in result["error"]
    assert scenario.members[ALPHA] == "Alpha" and scenario.stored()[ALPHA] == END
    forward.assert_not_called()


@pytest.mark.parametrize("expiry,expected", [
    (None, INDEFINITE_VIP_DATE), ("", INDEFINITE_VIP_DATE),
    ("2050-10-03 10:30:00+02:00", END), ("2050-10-03T08:30:00Z", END),
    ("Oct 3, 2050 08:30", END), ("2052-02-29", datetime(2052, 2, 29, tzinfo=timezone.utc)),
])
def test_valid_single_grant(scenario, expiry, expected):
    assert scenario.api.add_vip(ALPHA, "Alpha", expiry) is True
    assert scenario.stored() == {ALPHA: expected, BRAVO: END}


@pytest.mark.parametrize("name", ["Captain May", "Captain Monday", "May", "Alpha 240101"])
def test_undated_names_survive_import_export_and_expiry_cleanup(scenario, name):
    assert not scenario.submit(f"{ALPHA} {name}\n".encode() + line(BRAVO, "Bravo"))["failed"]
    assert scenario.run() == ["ALL OK"]
    exported = scenario.export()
    assert line(ALPHA, name, INDEFINITE_VIP_DATE).rstrip() in exported.splitlines()
    assert not scenario.submit(exported)["failed"]
    assert scenario.run() == ["ALL OK"]
    remove_expired_vips(scenario.api)
    assert scenario.members == {ALPHA: name, BRAVO: "Bravo"}
    assert scenario.stored() == {ALPHA: INDEFINITE_VIP_DATE, BRAVO: END}
    scenario.remove.assert_not_called()


@pytest.mark.parametrize("stamp", ["2050-10-03T10:30:00+02:00", "2050-10-03 08:30:00Z"])
def test_dated_name_ending_in_month(scenario, stamp):
    assert not scenario.submit(f"{ALPHA} Captain May {stamp}".encode() + b"\n" + line(BRAVO, "Bravo"))["failed"]
    assert scenario.run() == ["ALL OK"]
    assert scenario.members[ALPHA] == "Captain May"
    assert scenario.stored()[ALPHA] == END


@pytest.mark.parametrize("bad", [b"truncated", b"bad-id Bravo", b"\xff", b"", b"duplicate",
                                 b"76561198000000001 Steam", line(BRAVO, "Bravo").replace(b"2050-10", b"2050-99")])
def test_invalid_file_never_enqueues_a_partial_replacement(scenario, bad):
    first = line(ALPHA, "Alpha")
    content = first + (first if bad == b"duplicate" else bad) if bad else b""
    response = scenario.submit(content)
    assert response["failed"] and response["error"]
    scenario.enqueue.assert_not_called()
    assert scenario.stored() == {ALPHA: END, BRAVO: END}


@pytest.mark.parametrize("missing", [False, True])
def test_replacement_and_export_include_stored_only_rights(scenario, monkeypatch, missing):
    if missing:
        del scenario.members[BRAVO]
    exported = scenario.export().decode()
    assert BRAVO in exported and END.isoformat() in exported
    add = Mock(side_effect=AssertionError("unchanged VIP must not be regranted"))
    monkeypatch.setattr(ServerCtl, "add_vip", add)
    assert not scenario.submit(line(ALPHA, "Alpha"))["failed"]
    assert scenario.run() == ["ALL OK"]
    assert scenario.stored() == {ALPHA: END}
    assert scenario.stored(4) == {BRAVO: END}
    assert scenario.members == {ALPHA: "Alpha"}
    add.assert_not_called()
    assert restore_missing_vips(scenario.api) == 0
    assert scenario.run() == ["ALL OK"]
    assert scenario.remove.call_count == (0 if missing else 1)


@pytest.mark.parametrize("operation", ["grant", "removal"])
@pytest.mark.parametrize("outcome", ["rejected", "timeout"])
def test_worker_reports_partial_outcomes(scenario, monkeypatch, operation, outcome):
    change = Mock(return_value=False, side_effect=TimeoutError() if outcome == "timeout" else None)
    if operation == "grant":
        monkeypatch.setattr(ServerCtl, "add_vip", change)
        content = line(ALPHA, "Alpha", END + timedelta(days=2))
    else:
        scenario.remove.side_effect = change
        content = line(ALPHA, "Alpha")
    assert not scenario.submit(content)["failed"]
    results = scenario.run()
    assert results and "ALL OK" not in results
    assert any((ALPHA if operation == "grant" else BRAVO) in msg for msg in results)
    change.assert_called_once()
    assert scenario.stored() == {ALPHA: END, BRAVO: END}
    assert set(scenario.members) == {ALPHA, BRAVO}


def test_profile_name_does_not_replace_vip_comment_on_export(scenario, database):
    scenario.members[BRAVO] = BRAVO
    with database.begin() as db:
        player = db.scalar(select(models.PlayerID).where(models.PlayerID.player_id == BRAVO))
        db.add(models.PlayerSoldier(player=player, name="Bravo Profile"))

    row = next(item for item in scenario.api.get_live_vip_ids() if item["player_id"] == BRAVO)
    assert row["display_name"] == "Bravo Profile"
    assert row["name"] == BRAVO
    assert line(BRAVO, BRAVO).rstrip() in scenario.export().splitlines()


def test_valid_roundtrip_and_in_place_update(scenario):
    del scenario.members[BRAVO]
    assert not scenario.submit(scenario.export())["failed"]
    assert scenario.run() == ["ALL OK"]
    assert scenario.members == {ALPHA: "Alpha", BRAVO: BRAVO}
    new_end = END + timedelta(days=3)
    assert not scenario.submit(line(ALPHA.upper(), "Alpha One", new_end) + line(BRAVO, BRAVO))["failed"]
    assert scenario.run() == ["ALL OK"]
    assert scenario.members[ALPHA] == "Alpha One"
    assert scenario.stored() == {ALPHA: new_end, BRAVO: END}
    scenario.remove.assert_not_called()


@pytest.mark.parametrize("existing", [False, True], ids=["grant", "extension"])
@pytest.mark.parametrize("outcome,status", [("confirmed", 200), ("rejected", 400), ("timeout", 504)])
def test_single_vip_grant_response(scenario, monkeypatch, existing, outcome, status):
    if not existing:
        assert scenario.api.remove_vip(ALPHA)
    before = scenario.stored()
    members = dict(scenario.members)
    grant = scenario.api.add_vip
    monkeypatch.setattr(decorators, "ENDPOINT_HTTP_METHODS", {})
    monkeypatch.setattr(decorators, "ENDPOINT_PERMISSIONS_LOOKUP", {})
    monkeypatch.setattr(views.RconServerSettingsUserConfig, "load_from_db", lambda: SimpleNamespace(broadcast_unbans=False))
    audit = Mock()
    monkeypatch.setattr(views, "audit", audit)
    if outcome != "confirmed":
        monkeypatch.setattr(ServerCtl, "add_vip", Mock(
            return_value=False, side_effect=TimeoutError() if outcome == "timeout" else None,
        ))
    endpoint = views.expose_api_endpoint(grant, "add_vip", "api.can_add_vip", {grant: ["POST"]})
    new_end = END + timedelta(days=7)
    request = RequestFactory().post("/api/add_vip", {
        "player_id": ALPHA, "description": "Updated", "expiration": new_end.isoformat(),
    }, content_type="application/json")
    request.user = scenario.request().user
    response = endpoint(request)
    body = json.loads(response.content)
    assert response.status_code == status
    assert body["failed"] is (outcome != "confirmed")
    if outcome == "confirmed":
        assert body["result"] is True and not body["error"]
        assert scenario.stored() == {**before, ALPHA: new_end}
        assert scenario.members == {**members, ALPHA: "Updated"}
        audit.assert_called_once()
    else:
        assert body["error"] and body["result"] is not True
        assert scenario.stored() == before and scenario.members == members
        audit.assert_not_called()


@pytest.mark.parametrize("requested_id", [BRAVO.lower(), BRAVO.upper()])
@pytest.mark.parametrize("state,code", [("listed", 200), ("stored_only", 200), ("rejected", 400), ("read_timeout", 504)])
def test_single_revoke_endpoint_distinguishes_absence_from_failure(scenario, monkeypatch, state, code, requested_id):
    revoke = scenario.api.remove_vip
    monkeypatch.setattr(decorators, "ENDPOINT_HTTP_METHODS", {})
    monkeypatch.setattr(decorators, "ENDPOINT_PERMISSIONS_LOOKUP", {})
    monkeypatch.setattr(views.RconServerSettingsUserConfig, "load_from_db", lambda: SimpleNamespace(broadcast_unbans=False))
    monkeypatch.setattr(views, "audit", Mock())
    endpoint = views.expose_api_endpoint(revoke, "remove_vip", "api.can_remove_vip", {revoke: ["POST"]})
    if state == "stored_only":
        del scenario.members[BRAVO]
    elif state == "rejected":
        scenario.remove.side_effect = None
        scenario.remove.return_value = False
    elif state == "read_timeout":
        monkeypatch.setattr(ServerCtl, "get_vip_ids", Mock(side_effect=TimeoutError()))
    req = RequestFactory().post("/api/remove_vip", {"player_id": requested_id}, content_type="application/json")
    req.user = scenario.request().user
    response = endpoint(req)
    result = json.loads(response.content)
    assert response.status_code == code
    assert result["failed"] == (code != 200)
    assert scenario.stored(4) == {BRAVO: END}
    if code == 200:
        assert result["result"] is True
        assert scenario.remove.call_count == int(state == "listed")
        assert restore_missing_vips(scenario.api) == 0
        assert scenario.members == {ALPHA: "Alpha"} and scenario.stored() == {ALPHA: END}
    else:
        assert result["error"]
        assert scenario.stored() == {ALPHA: END, BRAVO: END}


def test_vietnam_revoke_uses_each_sources_original_spelling(scenario, database):
    with database.begin() as db:
        db.scalar(select(models.PlayerID).where(models.PlayerID.player_id == BRAVO)).player_id = BRAVO.upper()
    assert scenario.api.remove_vip(BRAVO.lower()) is True
    scenario.remove.assert_called_once_with(BRAVO.lower())
    assert restore_missing_vips(scenario.api) == 0
    assert scenario.members == {ALPHA: "Alpha"} and scenario.stored() == {ALPHA: END}
    assert scenario.stored(4) == {BRAVO.upper(): END}


@pytest.mark.parametrize("second_profile", [False, True])
@pytest.mark.parametrize("uppercase_live", [False, True])
def test_expiry_removes_mixed_case_once_and_never_restores(scenario, database, monkeypatch, second_profile, uppercase_live):
    audit = Mock()
    monkeypatch.setattr(expiry_service, "send_to_discord_audit", audit)
    stored_id, live_id = (BRAVO, BRAVO.upper()) if uppercase_live else (BRAVO.upper(), BRAVO)
    scenario.members[live_id] = scenario.members.pop(BRAVO)
    expired = datetime.now(timezone.utc) - timedelta(hours=1)
    with database.begin() as db:
        player = db.scalar(select(models.PlayerID).where(models.PlayerID.player_id == BRAVO))
        player.player_id = stored_id
        db.flush()
        db.scalar(select(models.PlayerVIP).where(models.PlayerVIP.player_id_id == player.id,
                                                models.PlayerVIP.server_number == 3)).expiration = expired
        if second_profile:
            db.add(models.PlayerID(player_id=live_id))

    assert next(row for row in scenario.api.get_live_vip_ids() if row["player_id"] == live_id)["vip_expiration"] == expired
    for _ in range(2):
        remove_expired_vips(scenario.api)
        assert restore_missing_vips(scenario.api) == 0
    scenario.remove.assert_called_once_with(live_id)
    audit.assert_called_once()
    assert scenario.stored() == {ALPHA: END} and scenario.members == {ALPHA: "Alpha"}
    scenario.members.clear()
    assert restore_missing_vips(scenario.api) == 1
    assert set(scenario.members) == {ALPHA}
    assert scenario.stored(4) == {stored_id: END}


def test_stale_expiry_and_backfill_preserve_mixed_case_extension(scenario, database):
    with database.begin() as db:
        player = db.scalar(select(models.PlayerID).where(models.PlayerID.player_id == BRAVO))
        player.player_id = BRAVO.upper()
        db.flush()
        db.add(models.PlayerID(player_id=BRAVO))
    past = datetime.now(timezone.utc) - timedelta(hours=1)
    assert expiry_service._resolve_expired_vip(scenario.api, BRAVO.upper(), past) == "changed"
    expiry_service._backfill_vip_expiration(scenario.api, BRAVO, None)
    assert restore_missing_vips(scenario.api) == 0
    assert set(scenario.members) == {ALPHA, BRAVO}
    assert scenario.stored() == {ALPHA: END, BRAVO.upper(): END}
    scenario.remove.assert_not_called()


@pytest.mark.parametrize("outcome", ["rejected", "lost_reply"])
def test_mixed_case_expiry_reconciles_unconfirmed_removal(scenario, database, monkeypatch, outcome):
    audit = Mock()
    monkeypatch.setattr(expiry_service, "send_to_discord_audit", audit)
    expired = datetime.now(timezone.utc) - timedelta(hours=1)
    scenario.members[BRAVO.upper()] = scenario.members.pop(BRAVO)
    with database.begin() as db:
        player = db.scalar(select(models.PlayerID).where(models.PlayerID.player_id == BRAVO))
        db.scalar(select(models.PlayerVIP).where(models.PlayerVIP.player_id_id == player.id,
                                                models.PlayerVIP.server_number == 3)).expiration = expired

    def unconfirmed(live_id):
        if outcome == "rejected":
            return False
        del scenario.members[live_id]
        raise TimeoutError("simulated lost reply")

    scenario.remove.side_effect = unconfirmed
    remove_expired_vips(scenario.api)
    audit.assert_not_called()
    assert scenario.stored()[BRAVO] == expired
    assert restore_missing_vips(scenario.api) == 0
    if outcome == "lost_reply":
        remove_expired_vips(scenario.api)
        assert BRAVO not in scenario.stored()
        assert BRAVO.upper() not in scenario.members
    else:
        assert BRAVO.upper() in scenario.members
    scenario.remove.assert_called_once_with(BRAVO.upper())


@pytest.mark.parametrize("conflict", ["live", "stored", "stored_after_restart"])
def test_expiry_leaves_ambiguous_rights_for_review(scenario, database, monkeypatch, conflict):
    audit = Mock()
    monkeypatch.setattr(expiry_service, "send_to_discord_audit", audit)
    with database.begin() as db:
        player = db.scalar(select(models.PlayerID).where(models.PlayerID.player_id == BRAVO))
        db.scalar(select(models.PlayerVIP).where(models.PlayerVIP.player_id_id == player.id,
                                                models.PlayerVIP.server_number == 3)).expiration = datetime.now(timezone.utc) - timedelta(days=1)
        if conflict != "live":
            db.add(models.PlayerVIP(player=models.PlayerID(player_id=BRAVO.upper()), server_number=3, expiration=END))
    if conflict == "live":
        scenario.members[BRAVO.upper()] = "Alternate"
    elif conflict == "stored_after_restart":
        del scenario.members[BRAVO]
    stored, members = scenario.stored(), dict(scenario.members)
    remove_expired_vips(scenario.api)
    assert restore_missing_vips(scenario.api) == 0
    assert scenario.stored() == stored and scenario.members == members
    scenario.remove.assert_not_called()
    audit.assert_not_called()


@pytest.mark.parametrize("duplicates", ["game", "database"])
def test_vietnam_ambiguous_vip_spelling_stops_before_removal(scenario, database, duplicates):
    from rcon.commands import HLLCommandFailedError

    if duplicates == "game":
        scenario.members[BRAVO.upper()] = "Other entry"
    else:
        with database.begin() as db:
            player = models.PlayerID(player_id=BRAVO.upper())
            db.add(models.PlayerVIP(player=player, server_number=3, expiration=END))
    before = scenario.stored()
    with pytest.raises(HLLCommandFailedError, match="Multiple VIP entries"):
        scenario.api.remove_vip(BRAVO.upper())
    scenario.remove.assert_not_called()
    assert scenario.stored() == before


def test_retry_after_lost_removal_reply_checks_both_sources(scenario):
    def applied_with_lost_reply(pid):
        scenario.members.pop(pid)
        raise TimeoutError("reply lost")

    scenario.remove.side_effect = applied_with_lost_reply
    assert not scenario.submit(line(ALPHA, "Alpha"))["failed"]
    assert "ALL OK" not in scenario.run()
    assert BRAVO not in scenario.members and BRAVO in scenario.stored()
    assert scenario.run() == ["ALL OK"]
    scenario.remove.assert_called_once_with(BRAVO)
    assert restore_missing_vips(scenario.api) == 0
    assert scenario.stored(4) == {BRAVO: END}


def test_tracked_jobs_have_independent_status(scenario, monkeypatch):
    get_job = Mock(return_value={"status": "finished", "result": ["ALL OK"]})
    monkeypatch.setattr(vips, "get_job_results", get_job)
    keys = []
    for _ in range(2):
        req = scenario.request(line(ALPHA, "Alpha"))
        req.POST = req.POST.copy()
        req.POST["track_job"] = "1"
        result = json.loads(vips.upload_vips(req).content)["result"]
        status = scenario.request()
        status.GET = {"upload_id": result["upload_id"]}
        vips.upload_vips_result(status)
        key = scenario.enqueue.call_args.kwargs["job_key"]
        get_job.assert_called_with(key)
        keys.append(key)
    assert len(set(keys)) == 2


def test_classic_steam_id_and_legacy_empty_description(scenario):
    scenario.api.config.game = GameEnum.HLL_WW2
    steam = "76561198000000001"
    assert not scenario.submit(f"{steam}  {END.isoformat()}".encode())["failed"]
    assert scenario.enqueue.call_args.args[0] == [(steam, steam, END)]
