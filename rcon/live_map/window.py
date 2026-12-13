"""Bounded player history for the collector, independent of stored evidence."""

from collections import deque
import zlib

import orjson


class PlayerWindow:
    def __init__(self, limit=512):
        self.frames = deque(maxlen=limit)
        self.latest = {}
        self.compact = True

    def clear(self):
        self.frames.clear()
        self.latest.clear()

    @staticmethod
    def _expand(frame):
        if isinstance(frame["players"], bytes):
            return {**frame, "players": orjson.loads(zlib.decompress(frame["players"]))}
        return frame

    def set_compact(self, enabled):
        if enabled == self.compact:
            return
        # A settings or calibration change must not truncate an active window.
        previous = self.frames
        self.frames = deque(maxlen=previous.maxlen)
        self.latest.clear()
        self.compact = enabled
        for frame in previous:
            self.append(self._expand(frame))

    def append(self, frame):
        captured = frame["captured_at"]
        players = frame.get("players", [])
        if self.compact:
            packed = zlib.compress(orjson.dumps(players), 1)
            for player in players:
                self.latest[player.get("player_id")] = (captured, player)
            players = packed
        # No references to detections, events or other derived frame data.
        self.frames.append(
            dict(captured_at=captured, round_id=frame["round_id"], players=players)
        )
        if self.compact:
            cutoff = self.frames[0]["captured_at"]
            self.latest = {k: v for k, v in self.latest.items() if v[0] >= cutoff}

    def detection_frames(self):
        if not self.compact:
            return self.frames
        # With no metric movement analysis the evaluator only uses the most
        # recent occurrence of each player, including players who have left.
        return [{"players": [player for _, player in self.latest.values()]}]

    def event_frames(self, event):
        # Late-arriving events may need an older position. Expand only samples
        # eligible for attach_event_position, keeping their original order.
        return [
            self._expand(frame)
            for frame in self.frames
            if frame["round_id"] == event["round_id"]
            and 0 <= event["time"] - frame["captured_at"] <= 3
        ]
