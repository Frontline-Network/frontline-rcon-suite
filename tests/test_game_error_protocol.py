"""Replay game-server acknowledgements without a socket or player action."""
import json
from contextlib import nullcontext
from unittest.mock import Mock

import pytest

from rcon.commands import HLLServerCtl
from rcon.connection import HLLCommandError, Request, Response, ResponseStatus
from rcon.types import ServerInfo


@pytest.mark.parametrize("method,command,field", [
    ("message_player", "MessagePlayer", "Message"),
    ("punish", "PunishPlayer", "Reason"),
])
@pytest.mark.parametrize("status", [200, 400, 500, 504])
@pytest.mark.parametrize("text", ["Follow the rules", "Bitte beachte die Regeln – Größe", "Respectez les règles"])
def test_wire_payload_and_game_acknowledgement(method, command, field, status, text):
    ctl = HLLServerCtl(ServerInfo(host="127.0.0.1", port=1, password="synthetic"), Mock())
    connection = Mock()
    ctl.with_connection = Mock(return_value=nullcontext(connection))
    handle = connection.send.return_value
    handle.request = Request(command, 2, None, {"PlayerId": "synthetic-player", field: text})
    handle.receive.return_value = Response(1, command, 2, ResponseStatus(status), "synthetic game response", "")
    if status >= 500:
        with pytest.raises(HLLCommandError) as raised:
            getattr(ctl, method)("synthetic-player", text)
        assert raised.value.status_code == status
    else:
        assert getattr(ctl, method)("synthetic-player", text) is (status == 200)
    connection.send.assert_called_once_with(command, 2, {"PlayerId": "synthetic-player", field: text})
    connection.exchange.assert_not_called()
    _, wire = handle.request.to_bytes()
    content = json.loads(json.loads(wire)["contentBody"])
    assert content == {"PlayerId": "synthetic-player", field: text}
