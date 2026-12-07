"""Both games must retain bans across the userName/username wire-field change."""

from types import SimpleNamespace
from unittest.mock import Mock, call

import pytest

from rcon.rcon import HLLRcon, HLLVRcon, Rcon


def ban_payload(name_field="userName"):
    return {
        "userId": "synthetic-player-id",
        name_field: "Test player",
        "timeOfBanning": "2026-12-07T12:34:56.789Z",
        "durationHours": 2,
        "banReason": "Test reason",
        "adminName": "Test admin",
    }


@pytest.mark.parametrize("controller_type", [HLLRcon, HLLVRcon])
@pytest.mark.parametrize("name_field", ["userName", "username"])
@pytest.mark.parametrize("ban_type", ["temp", "perma"])
def test_struct_ban_accepts_both_name_fields_without_losing_metadata(
    controller_type, name_field, ban_type
):
    controller = controller_type.__new__(controller_type)
    payload = ban_payload(name_field)

    assert controller._struct_ban(payload, ban_type) == {
        "type": ban_type,
        "name": "Test player",
        "player_id": payload["userId"],
        "timestamp": None,
        "ban_time": payload["timeOfBanning"],
        "reason": payload["banReason"],
        "by": payload["adminName"],
        "raw": 'synthetic-player-id : nickname "Test player" banned for 2 hours '
        'on 2026.12.07-12.34.56 for "Test reason" by admin "Test admin"',
    }


@pytest.mark.parametrize("controller_type", [HLLRcon, HLLVRcon])
@pytest.mark.parametrize("name_field", ["userName", "username"])
def test_combined_ban_reader_accepts_server_payload_and_keeps_all_bans(
    controller_type, name_field
):
    controller = controller_type.__new__(controller_type)
    temporary = ban_payload(name_field)
    permanent = {**ban_payload(name_field), "userId": "other-synthetic-id"}
    # Exercise the protocol readers without sharing deployment Redis cache keys.
    controller.get_temp_bans = Rcon.get_temp_bans.__wrapped__.__get__(controller)
    controller.get_perma_bans = Rcon.get_perma_bans.__wrapped__.__get__(controller)
    controller.exchange = Mock(side_effect=[
        SimpleNamespace(content_dict={"banList": [temporary]}),
        SimpleNamespace(content_dict={"banList": [permanent]}),
    ])

    bans = controller.get_bans()

    assert [(ban["player_id"], ban["type"], ban["name"]) for ban in bans] == [
        ("synthetic-player-id", "temp", "Test player"),
        ("other-synthetic-id", "perma", "Test player"),
    ]
    assert controller.exchange.call_args_list == [
        call("GetTemporaryBans", 2), call("GetPermanentBans", 2)
    ]


@pytest.mark.parametrize("name", ["Legacy name", ""])
def test_existing_name_field_keeps_precedence_even_when_empty(name):
    controller = HLLVRcon.__new__(HLLVRcon)
    payload = {**ban_payload(), "userName": name, "username": "Other name"}

    ban = controller._struct_ban(payload, "perma")

    assert ban["name"] == name
    assert f'nickname "{name}"' in ban["raw"]


@pytest.mark.parametrize("missing_field", ["userId", "timeOfBanning", "adminName"])
def test_required_ban_metadata_is_still_required(missing_field):
    controller = HLLVRcon.__new__(HLLVRcon)
    payload = ban_payload("username")
    del payload[missing_field]

    with pytest.raises(KeyError, match=missing_field):
        controller._struct_ban(payload, "perma")


def test_missing_both_name_fields_is_not_silently_discarded():
    controller = HLLVRcon.__new__(HLLVRcon)
    payload = ban_payload()
    del payload["userName"]

    with pytest.raises(KeyError):
        controller._struct_ban(payload, "perma")
