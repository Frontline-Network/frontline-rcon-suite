"""One live reader's progress. Never retain a decoded Redis page or ORM row."""

from dataclasses import dataclass, field

from rcon.utils import LogsHistory, LogsHistorySnapshot


@dataclass
class SessionBounds:
    identity: tuple
    # Moving the integer playtime cutoff within this gap changes no membership.
    excluded: float
    included: float = float("inf")

    def accepts(self, identity, cutoff):
        return self.identity == identity and self.excluded < cutoff <= self.included


@dataclass
class StatsProgress:
    # Each reader has its own cursor. Both use the same per-refresh snapshot.
    head: dict | None = None
    tail: dict | None = None
    count: int = 0
    totals: dict = field(default_factory=dict)
    sessions: dict = field(default_factory=dict)
    round_start: float | None = None
    latest_players: dict = field(default_factory=dict)
    times: dict = field(default_factory=dict)

    def reset(self):
        self.head = self.tail = self.round_start = None
        self.count = 0
        self.totals.clear()
        self.sessions.clear()
        self.latest_players.clear()
        self.times.clear()

    def advance(self, snapshot: LogsHistorySnapshot):
        """Return the new prefix newest first, or None to request a rebuild.

        The log producer rejects older timestamps. Don't guess offsets from
        seconds alone: more than one line can have the same timestamp.
        """
        if self.head is None:
            return None
        delta = []
        for row in snapshot.iter_range(stop=500):
            if row == self.head:
                if self.count + len(delta) > 100_000:
                    break
                if not self._matches(snapshot, self.count + len(delta) - 1, self.tail):
                    break
                self.count += len(delta)
                if delta:
                    self.head = delta[0]
                return delta
            if row["timestamp_ms"] < self.head["timestamp_ms"]:
                break
            delta.append(row)
        self.reset()
        return None

    @staticmethod
    def _matches(snapshot, index, expected):
        source = snapshot.history
        if not isinstance(source, LogsHistory):
            return False
        try:
            return source[index] == expected
        except IndexError:
            return False

    def remember(self, snapshot, logs):
        # LPUSH during a paged rebuild shifts offsets. Only carry a verified
        # prefix forward. A failed refresh also discards its cursor in the loop.
        if (
            not logs
            or len(logs) >= 100_000
            or not self._matches(snapshot, 0, logs[0])
            or not self._matches(snapshot, len(logs) - 1, logs[-1])
        ):
            self.reset()
            return
        self.head, self.tail, self.count = logs[0], logs[-1], len(logs)
