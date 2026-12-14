"""Collector failures must not stop fresh snapshots for uncalibrated maps."""
import copy
import importlib
import json
from types import SimpleNamespace
from unittest.mock import Mock

import pytest

from rcon.live_map import service, storage


@pytest.mark.parametrize("start,now", [(9650, 10000), (1000, 10550)])
def test_window_includes_boundary_and_does_not_fetch_older_pages(start, now):
    from rcon.utils import LogsHistory

    history = object.__new__(LogsHistory)
    history.key = "logs_history"
    history.red = Mock()
    history.deserializer = lambda value: value
    rows = [{"timestamp_ms": (10000 - index) * 1000} for index in range(5000)]
    history.red.lrange.side_effect = lambda key, a, b: rows[a:b + 1]
    assert list(service._window_logs(history, start, now)) == rows[:351]
    assert history.red.lrange.call_count == 2
    history.red.lrange.assert_called_with("logs_history", 250, 499)


@pytest.mark.parametrize("bad", [None, {}, {"timestamp_ms": "bad"}, {"timestamp_ms": 10001000}])
def test_window_keeps_searching_after_invalid_or_unordered_history(bad):
    rows = [{"timestamp_ms": (10000 - index) * 1000} for index in range(501)]
    rows[50] = bad
    rows[-1] = {"timestamp_ms": 9999999}
    history = SimpleNamespace(iter_range=lambda **_: iter(rows))
    result = list(service._window_logs(history, 1000, 10800))
    assert result[-1] == rows[-1]


def test_window_keeps_equal_timestamps_across_pages():
    rows = [{"timestamp_ms": 9100000}] * 251 + [{"timestamp_ms": 9099999}] * 249
    history = SimpleNamespace(iter_range=lambda **_: iter(rows))
    assert list(service._window_logs(history, 9000, 10000)) == rows[:251]


class TwoSamples:
    def __init__(self):
        self.samples = 0

    def is_set(self):
        return self.samples >= 2

    def wait(self, _timeout):
        self.samples += 1


@pytest.mark.parametrize("calibration", [None, {}, {"verified": False}, {"verified": True}])
@pytest.mark.parametrize("malformed_logs", [False, True])
def test_collector_keeps_publishing_without_verified_calibration_or_valid_logs(
    monkeypatch, caplog, calibration, malformed_logs
):
    stop = TwoSamples()
    lease = SimpleNamespace(acquire=Mock(return_value=True), owned=lambda: True,
                            extend=Mock(), release=Mock())
    redis = SimpleNamespace(lock=Mock(return_value=lease), get=Mock(return_value=None),
                            set=Mock(), delete=Mock())
    settings = copy.deepcopy(storage.DEFAULT_SETTINGS)
    settings.update(enabled=True, detection_enabled=True, monitor_enabled=False)
    frames = [{"captured_at": now, "round_start": 900, "round_id": "3:hllv:wdevg:900",
               "calibration": calibration, "players": [], "events": [], "signals": [],
               "quality": {"round_confirmed": True}} for now in (10000, 10002)]
    kill = {"action": "KILL", "timestamp_ms": 10_000_000, "player_id_1": "a",
            "player_id_2": "b", "weapon": "fixture"}
    logs = [{**kill, "timestamp_ms": 9_000_000}, kill, kill]
    if malformed_logs:
        logs = [None, [], "invalid", {}, {**kill, "timestamp_ms": "invalid"},
                {**kill, "timestamp_ms": None}, *logs]
    monkeypatch.setattr("rcon.cache_utils.get_redis_client", lambda: redis)
    monkeypatch.setattr(importlib.import_module("rcon.rcon"), "get_rcon", lambda: object())
    monkeypatch.setattr("rcon.utils.get_server_number", lambda: "3")
    monkeypatch.setattr("rcon.utils.LogsHistory", lambda: SimpleNamespace(iter_range=lambda **_: iter(logs)))
    monkeypatch.setattr(storage, "history", lambda *_: [])
    monkeypatch.setattr(storage, "round_events", lambda *_: ([], {}))
    monkeypatch.setattr(storage, "get_settings", lambda _: settings)
    monkeypatch.setattr(storage, "cleanup", Mock())
    monkeypatch.setattr(storage, "save_block", Mock())
    monkeypatch.setattr(storage, "upsert_detections", Mock())
    monkeypatch.setattr(service, "capture", Mock(side_effect=frames))
    detector = Mock(return_value=[])
    monkeypatch.setattr(service, "evaluate_gameplay_patterns", detector)

    service.run(stop)

    snapshots = [json.loads(call.args[1]) for call in redis.set.call_args_list
                 if call.args[0] == service.key(3, "snapshot")]
    assert [frame["captured_at"] for frame in snapshots] == [10000, 10002]
    assert snapshots[0]["calibration"] == calibration
    assert len(snapshots[0]["events"]) == 1
    assert snapshots[1]["events"] == []  # no duplicate kills on the next sample
    assert detector.call_count == 2
    assert all(call.args[-1] is bool(calibration and calibration.get("verified") is True)
               for call in detector.call_args_list)
    assert storage.upsert_detections.call_count == 2
    assert not [record for record in caplog.records if record.exc_info]
    lease.release.assert_called_once()


def test_disabled_collector_defers_history_and_recovers_on_reenable(monkeypatch):
    stop = TwoSamples()
    lease = SimpleNamespace(acquire=Mock(return_value=True), owned=lambda: True,
                            extend=Mock(), release=Mock())
    redis = SimpleNamespace(lock=Mock(return_value=lease), get=Mock(return_value=None),
                            set=Mock(), delete=Mock())
    settings = copy.deepcopy(storage.DEFAULT_SETTINGS)
    monkeypatch.setattr("rcon.cache_utils.get_redis_client", lambda: redis)
    monkeypatch.setattr(importlib.import_module("rcon.rcon"), "get_rcon", lambda: object())
    monkeypatch.setattr("rcon.utils.get_server_number", lambda: "3")
    monkeypatch.setattr(storage, "get_settings", Mock(side_effect=[settings, {**settings, "enabled": True}]))
    monkeypatch.setattr(storage, "cleanup", Mock())
    monkeypatch.setattr(storage, "save_block", Mock())
    monkeypatch.setattr(storage, "history", Mock(return_value=[]))
    monkeypatch.setattr(storage, "round_events", Mock(return_value=([], {})))
    monkeypatch.setattr(service, "capture", Mock(return_value={
        "round_id": "r", "captured_at": 500, "round_start": 100,
        "quality": {"round_confirmed": True}, "players": [], "events": [],
    }))
    monkeypatch.setattr("rcon.utils.LogsHistory", lambda: SimpleNamespace(iter_range=lambda **_: []))
    service.run(stop)
    storage.history.assert_called_once()
    storage.round_events.assert_called_once_with(3, "r")
    assert redis.set.call_count == 2
