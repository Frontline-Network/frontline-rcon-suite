import inspect
import json
import os
from contextlib import nullcontext
from datetime import timedelta
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest

os.environ.setdefault("HLL_MAINTENANCE_CONTAINER", "1")
os.environ.setdefault("RCONWEB_TEST_MODE", "1")
os.environ.setdefault("SERVER_NUMBER", "1")
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "rconweb.rconweb.test_settings")

import django
django.setup()
from django.test import RequestFactory
from api import views
from api import services
from rcon import api_commands, game_standby
from rcon.connection import HLLBrokenConnectionError


@pytest.fixture
def api(monkeypatch):
    fake = MagicMock()
    fake.without_retries.side_effect = nullcontext
    fake.get_gamestate.return_value = {
        "current_map": "map1", "next_map": "map2", "allied_score": 2,
        "axis_score": 1, "num_allied_players": 10, "num_axis_players": 11,
        "time_remaining": timedelta(minutes=30),
    }
    fake.get_slots.return_value = {"current_players": 21, "max_players": 100}
    fake.get_server_config.return_value = {}
    fake.get_votemap_status.return_value = {}
    fake.get_name.return_value = "Test server"
    monkeypatch.setattr(views, "rcon_api", fake)
    monkeypatch.setattr(views, "MapsHistory", lambda: SimpleNamespace(get_current_map=lambda: None))
    monkeypatch.setattr(views.RconServerSettingsUserConfig, "load_from_db",
                        lambda: SimpleNamespace(short_name="Test"))
    return fake


def request():
    return inspect.unwrap(views.get_public_info)(RequestFactory().get("/api/get_public_info"))


def test_standby_does_not_consult_cached_public_info(monkeypatch, api):
    unavailable = MagicMock(side_effect=game_standby.GameServerPaused())
    monkeypatch.setattr(views, "check_game_access", unavailable)
    response = request()
    assert response.status_code == 503
    assert json.loads(response.content)["error"] == "game_server_unavailable"
    api.get_gamestate.assert_not_called()


@pytest.mark.parametrize("reason", [game_standby.OFFLINE, game_standby.MANUAL])
def test_rcon_metadata_stays_online_in_standby(monkeypatch, api, reason):
    unavailable = MagicMock(side_effect=game_standby.GameServerPaused(reason))
    monkeypatch.setattr(views, "check_game_access", unavailable)
    monkeypatch.setattr(views.RconServerSettingsUserConfig, "load_from_db",
                        lambda: SimpleNamespace(short_name="Archive", server_url=None))
    api.config.game.value = "hll"
    response = inspect.unwrap(views.get_connection_info)(RequestFactory().get("/api/get_connection_info"))
    assert response.status_code == 200
    data = json.loads(response.content)["result"]
    assert data["name"] == "Archive"
    assert data["game_server_standby"] == reason
    api.get_name.assert_not_called()


def test_standby_preserves_dossier_and_unknown_live_bans(monkeypatch):
    history = MagicMock()
    history.get_player_profile.return_value = {
        "player_id": "main",
        "identity": {"linked_accounts": [{"player_id": "linked"}]},
    }
    history.get_player_comments.return_value = [{"comment": "saved"}]
    monkeypatch.setattr(api_commands, "player_history", history)
    controller = MagicMock()
    controller.get_ban.side_effect = game_standby.GameServerPaused()
    profile = api_commands.RconAPI.get_player_profile(controller, "main")
    assert profile["live_bans_available"] is False
    assert profile["identity"]["linked_accounts"][0]["is_banned"] is None
    assert profile["comments"] == [{"comment": "saved"}]
    controller.get_ban.assert_called_once_with(player_id="main")


def test_standby_returns_unavailable_for_live_bans_instead_of_an_empty_list():
    def get_bans():
        raise game_standby.GameServerPaused()

    endpoint = views.expose_api_endpoint(
        get_bans, "get_bans", "api.can_view_temp_bans", {get_bans: ["GET"]}
    )
    wrapper = inspect.unwrap(endpoint, stop=lambda f: getattr(f, "__wrapped__", None) is get_bans)
    response = wrapper(RequestFactory().get("/api/get_bans"))
    assert response.status_code == 503
    assert json.loads(response.content)["error"] == "game_server_unavailable"


@pytest.mark.parametrize("reason", [game_standby.MANUAL, game_standby.OFFLINE])
def test_standby_services_preserve_disabled_and_unrelated_services(monkeypatch, reason):
    redis = MagicMock()
    redis.get.return_value = reason.encode()
    redis.hgetall.return_value = {b"automod:desired": b"STOPPED", b"automod:state": b"RUNNING"}
    monkeypatch.setattr(services, "get_redis_client", lambda: redis)
    processes = services._expand_shared_runtime([
        {"name": "frontline_runtime", "statename": "RUNNING", "start": 10, "stop": 0, "pid": 42},
        {"name": "cron", "statename": "RUNNING"},
    ])
    result = {p["name"]: p for p in processes}
    assert result["automod"]["statename"] == "STOPPED"
    assert result["cron"]["statename"] == "RUNNING"
    assert result["live_map"]["statename"] == "STANDBY"
    assert result["live_map"]["standby_reason"] == reason
    assert result["live_map"]["pid"] == 0


@pytest.mark.parametrize("method", ["get_gamestate", "get_slots", "get_server_config",
                                   "get_votemap_status", "get_name"])
@pytest.mark.parametrize("error", [ConnectionRefusedError("secret host"),
                                  TimeoutError("secret host"),
                                  HLLBrokenConnectionError("secret host")])
def test_unavailable_game_server_returns_structured_503_without_secrets(api, method, error):
    getattr(api, method).side_effect = error
    response = request()
    body = json.loads(response.content)
    assert response.status_code == 503
    assert body["failed"] is True and body["result"] is None
    assert body["error"] == "game_server_unavailable"
    assert b"secret host" not in response.content
    api.without_retries.assert_called_once()


def test_endpoint_recovers_when_game_server_returns(api):
    api.get_gamestate.side_effect = [ConnectionRefusedError(), api.get_gamestate.return_value]
    assert request().status_code == 503
    response = request()
    body = json.loads(response.content)
    assert response.status_code == 200 and body["failed"] is False
    assert body["result"]["player_count"] == 21
    assert body["result"]["current_map"]["map"] == "map1"


def test_unexpected_programming_error_is_not_reported_as_offline(api):
    api.get_gamestate.side_effect = ValueError("unexpected")
    with pytest.raises(ValueError, match="unexpected"):
        request()
