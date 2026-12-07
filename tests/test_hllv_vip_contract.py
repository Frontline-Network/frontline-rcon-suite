"""VIP metadata must follow the server contract without replaying writes."""

from types import SimpleNamespace
from unittest.mock import Mock, call

import pytest

from rcon.commands import HLLCommandFailedError, HLLServerCtl, HLLVServerCtl
from rcon.types import GameEnum, ServerInfo


def controller(fields):
    ctl = HLLVServerCtl(ServerInfo(game=GameEnum.HLL_VIETNAM), Mock())
    ctl.exchange = Mock(return_value=SimpleNamespace(content_dict={
        "dialogueParameters": [{"iD": name} for name in fields]
    }))
    ctl.exchange_success = Mock(return_value=True)
    return ctl


@pytest.mark.parametrize("field", ["Description", "Comment"])
@pytest.mark.parametrize("text", ["", 'A "quoted" description\\path\nnext line'])
def test_vietnam_vip_uses_advertised_description_field(field, text):
    ctl = controller(["PlayerId", field])

    assert ctl.add_vip("synthetic-player-id", text) is True

    ctl.exchange.assert_called_once_with("GetClientReferenceData", 2, "AddVip")
    ctl.exchange_success.assert_called_once_with(
        "AddVip", 2, {"PlayerId": "synthetic-player-id", field: text}
    )


def test_current_description_field_takes_precedence():
    ctl = controller(["PlayerId", "Comment", "Description"])
    ctl.add_vip("synthetic-player-id", "Test")
    assert ctl.exchange_success.call_args == call(
        "AddVip", 2, {"PlayerId": "synthetic-player-id", "Description": "Test"}
    )


@pytest.mark.parametrize("fields", [[], ["PlayerId"], ["Description"], ["OtherId", "Comment"]])
def test_unknown_vip_contract_stops_before_a_write(fields):
    ctl = controller(fields)
    with pytest.raises(HLLCommandFailedError):
        ctl.add_vip("synthetic-player-id", "Test")
    ctl.exchange_success.assert_not_called()


def test_reference_failure_stops_before_a_write():
    ctl = controller(["PlayerId", "Description"])
    ctl.exchange.side_effect = HLLCommandFailedError("Reference unavailable")
    with pytest.raises(HLLCommandFailedError):
        ctl.add_vip("synthetic-player-id", "Test")
    ctl.exchange_success.assert_not_called()


@pytest.mark.parametrize("result", [True, False])
def test_vip_write_result_is_preserved_without_replay(result):
    ctl = controller(["PlayerId", "Description"])
    ctl.exchange_success.return_value = result
    assert ctl.add_vip("synthetic-player-id", "Test") is result
    assert ctl.exchange_success.call_count == 1


def test_vip_write_exception_is_not_replayed_with_another_field():
    ctl = controller(["PlayerId", "Description"])
    ctl.exchange_success.side_effect = TimeoutError("Unknown write result")
    with pytest.raises(TimeoutError):
        ctl.add_vip("synthetic-player-id", "Test")
    assert ctl.exchange_success.call_count == 1


def test_ww2_vip_wire_format_is_unchanged():
    ctl = HLLServerCtl(ServerInfo(game=GameEnum.HLL_WW2), Mock())
    ctl.exchange_success = Mock(return_value=True)
    assert ctl.add_vip("synthetic-player-id", "Test") is True
    ctl.exchange_success.assert_called_once_with(
        "AddVip", 2, {"PlayerId": "synthetic-player-id", "Comment": "Test"}
    )
