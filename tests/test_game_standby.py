"""Standby must never need a real game server, Redis or a wall-clock delay."""

from types import SimpleNamespace
from unittest.mock import Mock, call

import pytest
from pydantic import ValidationError

from rcon import cache_utils, commands, game_standby as standby, supervisor_runtime as runtime
from rcon.connection import HLLCommandError, Response, ResponseStatus
from rcon.types import ServerInfo
from rcon.user_config import rcon_connection_settings as settings

Config = settings.RconConnectionSettingsUserConfig


@pytest.fixture(autouse=True)
def isolate(monkeypatch):
    monkeypatch.setenv("SERVER_NUMBER", "7")
    monkeypatch.delenv("HLL_DB_URL", raising=False)
    monkeypatch.delenv("HLL_REDIS_URL", raising=False)
    standby.invalidate_access()
    yield
    standby.invalidate_access()


@pytest.fixture
def clock(monkeypatch):
    clock = SimpleNamespace(now=0)
    clock.monotonic = lambda: clock.now

    def advance(seconds):
        clock.now += seconds
        assert clock.now < 2000, "monitor did not wake up"

    clock.sleep = advance
    monkeypatch.setattr(standby, "time", clock)
    return clock


def test_legacy_config_defaults_to_active_but_cannot_reconnect_by_omission(monkeypatch):
    old = Config().model_dump(exclude={"no_game_server"})
    assert not Config.model_validate(old).no_game_server
    save = Mock()
    monkeypatch.setattr(settings, "set_user_config", save)
    monkeypatch.setattr(Config, "load_from_db", lambda **kw: Config(no_game_server=True))
    Config.save_to_db(old)
    assert save.call_args.args[1].no_game_server
    Config.save_to_db({**old, "no_game_server": False})
    assert not save.call_args.args[1].no_game_server
    with pytest.raises(ValidationError):
        Config.save_to_db({**old, "no_game_server": "false"})
    assert save.call_count == 2


def test_manual_setting_inhibits_pool_and_supplied_sockets_even_without_redis(monkeypatch):
    monkeypatch.setenv("HLL_DB_URL", "unused")
    state = Config()
    monkeypatch.setattr(Config, "load_from_db", lambda **kw: state)
    monkeypatch.setattr(settings, "set_user_config", lambda key, conf: setattr(
        state, "no_game_server", conf.no_game_server
    ))
    factory = Mock()
    monkeypatch.setattr(commands, "HLLConnection", factory)
    ctl = commands.ServerCtl(ServerInfo("example.invalid", 100, "password"), Mock())
    conn = Mock()
    standby.check_game_access()
    Config.save_to_db({**state.model_dump(), "no_game_server": True})
    for supplied in (None, conn):
        with pytest.raises(standby.GameServerPaused):
            ctl.send("MessagePlayer", 2, conn=supplied)
    factory.assert_not_called()
    conn.send.assert_not_called()


def test_pause_is_scoped_and_expires_after_recovery(monkeypatch, clock):
    monkeypatch.setenv("HLL_REDIS_URL", "unused")
    redis = Mock()
    redis.get.return_value = b"offline"
    monkeypatch.setattr(cache_utils, "get_redis_client", lambda: redis)
    with pytest.raises(standby.GameServerPaused):
        standby.check_game_access()
    redis.get.assert_called_once_with("frontline:game-standby:7")
    redis.get.return_value = None
    clock.sleep(3)
    standby.check_game_access()


def test_only_sustained_failed_connections_pause_a_running_server(monkeypatch, clock):
    factory = Mock()
    factory.return_value.connect.side_effect = ConnectionRefusedError()
    monkeypatch.setattr(commands, "HLLConnection", factory)
    ctl = commands.ServerCtl(ServerInfo("example.invalid", 100, "password"), Mock(), auto_retry=False)
    ctl.outage = standby.Outage()
    for _ in range(3):
        with pytest.raises(ConnectionRefusedError):
            ctl.send("GetServerInformation", 2)
    assert factory.return_value.close.call_count == 3
    clock.sleep(29)
    assert not ctl.outage.sustained()
    clock.sleep(1)
    assert ctl.outage.sustained()
    ctl._record_command_success("GetServerInformation")
    clock.sleep(90)
    assert not ctl.outage.sustained()
    ctl.outage.failed()
    clock.sleep(90)
    assert not ctl.outage.sustained()


@pytest.mark.parametrize("method", ["receive", "receive_optional"])
def test_stalled_reads_count_but_game_action_rejections_do_not(method, clock):
    ctl = commands.ServerCtl(ServerInfo(), Mock(), auto_retry=False)
    ctl.outage = standby.Outage()
    handle = Mock()
    handle.receive.side_effect = HLLCommandError(400, "rejected")
    with pytest.raises(HLLCommandError):
        getattr(ctl, method)(handle)
    assert ctl.outage.failures == 0
    handle.receive.side_effect = TimeoutError()
    for _ in range(3):
        with pytest.raises(TimeoutError):
            getattr(ctl, method)(handle)
    clock.sleep(30)
    assert ctl.outage.sustained()


@pytest.mark.parametrize("game", ["hll", "hllv"])
def test_empty_server_is_active_and_bad_responses_do_not_wake_services(monkeypatch, game):
    import rcon.settings

    monkeypatch.setattr(rcon.settings, "get_server_info", lambda: ServerInfo("host", 123, "key", game))
    conn = Mock()
    monkeypatch.setattr(standby, "HLLConnection", lambda: conn)
    conn.exchange.side_effect = [
        Response(1, "GetServerInformation", 2, ResponseStatus.OK, "", '{"serverName":"Test","playerCount":0}'),
        Response(2, "GetServerInformation", 2, ResponseStatus.OK, "", '{}'),
        Response(3, "GetServerInformation", 2, ResponseStatus.UNAUTHORIZED, "", '{}'),
        TimeoutError(),
    ]
    assert standby.probe()
    conn.exchange.assert_called_once_with("GetServerInformation", 2, {"Name": "session", "Value": ""})
    for _ in range(3):
        assert not standby.probe()
    assert conn.close.call_count == 4


def test_one_probe_at_a_time_with_bounded_backoff_and_automatic_wake(monkeypatch, clock):
    times = []

    def probe():
        times.append(clock.now)
        return len(times) == 9

    monkeypatch.setattr(standby, "probe", probe)
    redis = Mock()
    standby.wait_until_ready(redis, sleep=clock.sleep)
    assert times == [0, 5, 20, 50, 110, 230, 530, 830, 1130]
    assert all(c == call(standby.status_key(), standby.OFFLINE, ex=standby.PAUSE_TTL)
               for c in redis.set.call_args_list)
    redis.delete.assert_called_once_with(standby.status_key())


def test_manual_mode_silences_even_scheduled_probes_and_wakes_immediately(monkeypatch, clock):
    monkeypatch.setattr(standby, "disconnected", lambda: 60 <= clock.now < 605)
    times = []

    def probe():
        times.append(clock.now)
        return clock.now >= 605

    monkeypatch.setattr(standby, "probe", probe)
    redis = Mock()
    standby.wait_until_ready(redis, sleep=clock.sleep)
    assert times == [0, 5, 20, 50, 605]
    redis.set.assert_called_with(standby.status_key(), standby.MANUAL, ex=standby.PAUSE_TTL)
    redis.delete.assert_called_once()


def test_combined_runtime_initializes_binary_cache_before_standby(monkeypatch):
    # Probe the first connection pool before any Redis I/O or game imports.
    monkeypatch.setenv("HLL_REDIS_URL", "redis://localhost:6379/7")
    monkeypatch.setattr(cache_utils, "_REDIS_POOL", None)

    class CheckedPool(Exception):
        pass

    def check_pool(red, services):
        client = cache_utils.get_redis_client()
        assert client.connection_pool is red.connection_pool
        encoder = client.get_encoder()
        assert encoder.decode(b"\x80\x04") == b"\x80\x04"
        assert encoder.decode(b"wdev_g").decode() == "wdev_g"
        assert runtime.redis_text(encoder.decode(b"RUNNING")) == runtime.RUNNING
        raise CheckedPool()

    monkeypatch.setattr(runtime, "prepare_shared_state", check_pool)
    with pytest.raises(CheckedPool):
        runtime.run()


@pytest.mark.parametrize("reason", [standby.OFFLINE, standby.MANUAL])
def test_shutdown_retains_explicitly_stopped_services(monkeypatch, reason):
    import rcon.rcon

    redis = Mock()
    redis.get.return_value = runtime.SHARED_MODE
    redis.hmget.return_value = [b"RUNNING", None, b"STOPPED", None]
    redis.hget.side_effect = [b"RUNNING", b"STOPPED"]
    monkeypatch.setattr(cache_utils, "get_redis_client", lambda **kwargs: redis)
    monkeypatch.setattr(standby, "wait_until_ready", Mock())
    monkeypatch.setattr(standby, "disconnected", lambda: reason == standby.MANUAL)
    monkeypatch.setattr(standby.Outage, "sustained", lambda self: reason == standby.OFFLINE)
    monkeypatch.setattr(rcon.rcon, "get_rcon", Mock())
    monkeypatch.setattr(runtime, "time", SimpleNamespace(monotonic=Mock(side_effect=[0, 5, 5]), time=lambda: 1))
    monkeypatch.setattr(runtime, "MONITOR_INTERVAL_SECONDS", 0)
    start = Mock()
    monkeypatch.setattr(runtime, "_start_service", start)
    services = [runtime.ServiceSpec(name, Mock()) for name in ("active", "disabled")]
    assert runtime.run(services) is True
    start.assert_called_once()
    spec, stop = start.call_args.args
    assert spec.name == "active" and stop.is_set()
    start.return_value.join.assert_called_once()
    redis.set.assert_called_with(standby.status_key(), reason, ex=standby.PAUSE_TTL)
    assert all(":desired" not in str(c) for c in redis.hset.call_args_list)


def test_cli_replaces_only_a_pausing_runtime(monkeypatch):
    import os
    import sys
    from rcon.supervisor_cli import run_combined_runtime

    replace = Mock()
    monkeypatch.setattr(os, "execv", replace)
    monkeypatch.setattr(runtime, "run", Mock(side_effect=[False, True]))
    run_combined_runtime.callback()
    replace.assert_not_called()
    run_combined_runtime.callback()
    replace.assert_called_once_with(sys.executable, [sys.executable, *sys.argv])
