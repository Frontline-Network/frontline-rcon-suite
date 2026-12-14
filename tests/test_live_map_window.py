import gc
import weakref
from unittest.mock import Mock

from rcon.live_map import service, storage
from rcon.live_map.domain import evaluate_gameplay_patterns, observed_death_totals
from rcon.live_map.window import PlayerWindow


def sample(t, pid="v"):
    pos = {"x": t * 80.0, "y": 2.0, "z": 0.0}
    return dict(
        round_id="r",
        captured_at=t,
        events=[],
        players=[
            dict(
                player_id=pid,
                name=f"sample-{t}",
                team="allies",
                role="test",
                unit_name="test",
                session_id="s",
                deaths=0,
                deaths_valid=True,
                position=pos,
                position_valid=True,
                position_m=pos,
                map_position=pos,
            )
        ],
    )


def test_window_retains_delayed_positions_and_evicts_absent_players():
    window = PlayerWindow(limit=3)
    window.append(sample(1))
    window.append(sample(4, "a"))
    window.append(sample(7, "a"))
    assert all(isinstance(f["players"], bytes) for f in window.frames)
    event = dict(round_id="r", time=3, victim="v", attacker="a")
    service.attach_event_position(event, window.event_frames(event))
    assert event["position_sample_at"] == 1
    assert not window.event_frames({**event, "round_id": "other"})
    assert [p["name"] for p in window.detection_frames()[0]["players"]] == [
        "sample-1",
        "sample-7",
    ]
    window.append(sample(10, "a"))
    assert not window.event_frames(event)
    assert list(window.latest) == ["a"]
    window.clear()
    assert not window.frames and not window.latest


def test_recalibration_and_monitors_recover_the_original_window():
    window = PlayerWindow()
    frames = [sample(t) for t in range(0, 901, 10)]
    for frame in frames:
        window.append(frame)

    def evaluate(items, metric):
        return evaluate_gameplay_patterns(
            [], items, 900, "r", {"v": 0}, storage.DETECTION_PROFILE, metric
        )

    assert evaluate(window.detection_frames(), False) == evaluate(frames, False)
    window.set_compact(False)
    assert evaluate(frames, True)
    assert evaluate(window.detection_frames(), True) == evaluate(frames, True)
    assert observed_death_totals(window.frames, {"v"}, 900, "r") == {"v": 0}
    window.set_compact(True)
    window.set_compact(False)
    assert [f["players"] for f in window.frames] == [f["players"] for f in frames]


def test_restore_releases_startup_list_and_prefers_pending(monkeypatch):
    class Frame(dict):
        pass

    original = Frame(sample(1))
    ref = weakref.ref(original)
    saved = [{**sample(0, "old"), "round_id": "previous"}, original, sample(3)]
    del original
    monkeypatch.setattr(storage, "history", lambda *_: saved.copy())
    monkeypatch.setattr(
        storage, "round_events", Mock(return_value=([{"id": "e"}], {"v": 0}))
    )
    window = PlayerWindow()
    window.append(sample(-1))
    events, first = service._restore(
        3,
        dict(round_id="r", quality=dict(round_confirmed=True)),
        [sample(3, "new")],
        window,
        10,
    )
    saved.clear()
    gc.collect()
    assert ref() is None
    assert list(events) == ["e"] and first == {"v": 0, "new": 3}
    assert [f["captured_at"] for f in window.frames] == [1, 3]
    assert window.latest["v"][0] == 1
