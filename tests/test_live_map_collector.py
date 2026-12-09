"""Collector failures must not stop fresh snapshots for uncalibrated maps."""
import copy
import importlib
import json
from types import SimpleNamespace
from unittest.mock import Mock

import pytest

from rcon.live_map import service, storage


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
