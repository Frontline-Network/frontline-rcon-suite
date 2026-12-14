"""Coalesce connect jobs inside one synchronous log poll, never across servers."""

import logging
from contextlib import contextmanager
from contextvars import ContextVar
from threading import Lock, Timer

logger = logging.getLogger(__name__)
MAX_PLAYERS = 20
MAX_WAIT = 1.0
_current = ContextVar("steam_poll", default=None)


class _Poll:
    def __init__(self):
        self.lock = Lock()
        self.pending = []
        self.timer = None

    def add(self, get_queue, red, name, player_id, marker):
        with self.lock:
            if not self.pending:
                self.queue, self.red = get_queue(), red
                # A subsequent hook can block on RCON. Flush even in that case.
                self.timer = Timer(MAX_WAIT, self.flush)
                self.timer.start()
            self.pending.append((name, player_id, marker))
            full = len(self.pending) >= MAX_PLAYERS
        if full:
            self.flush()

    def flush(self):
        with self.lock:
            if not self.pending:
                return
            self.timer.cancel()
            items, self.pending = self.pending, []
            queue, red = self.queue, self.red
        try:
            from rcon.steam_jobs import (
                update_player_steaminfo_on_connect_worker,
                update_steam_batch,
            )

            players = [(name, player_id) for name, player_id, _ in items]
            if len(players) == 1:
                queue.enqueue(update_player_steaminfo_on_connect_worker, *players[0], job_timeout=60)
            else:
                queue.enqueue(update_steam_batch, players, job_timeout=60 * len(players))
        except Exception:
            logger.exception("Could not enqueue %d Steam updates", len(items))
            try:
                red.delete(*(key for _, _, key in items))
            except Exception:
                logger.exception("Could not release Steam deduplication markers")


@contextmanager
def collect_steam_jobs():
    poll = _Poll()
    token = _current.set(poll)
    try:
        yield
    finally:
        _current.reset(token)
        poll.flush()


def current_poll():
    return _current.get()
