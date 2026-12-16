"""Game connection policy scoped to one RCON server, never to its player count."""

from __future__ import annotations

import logging
import os
import threading
import time
from dataclasses import dataclass, field

from rcon.connection import HLLConnection, HLLServerError

logger = logging.getLogger(__name__)
MANUAL = "no_game_server"
OFFLINE = "offline"
CONFIG_INTERVAL = 5
PROBE_DELAYS = (5, 15, 30, 60, 120, 300)
PAUSE_TTL = 120


class GameServerPaused(HLLServerError):
    """No command was sent. Never schedule an automatic retry of this error."""

    def __init__(self, reason: str = OFFLINE):
        super().__init__("Game server polling is paused")
        self.reason = reason


def status_key() -> str:
    return "frontline:game-standby:" + os.environ.get("SERVER_NUMBER", "1")


def disconnected() -> bool:
    from rcon.user_config.rcon_connection_settings import RconConnectionSettingsUserConfig

    if not os.getenv("HLL_DB_URL"):
        return False
    return RconConnectionSettingsUserConfig.load_from_db(
        default_on_validation_error=False
    ).no_game_server


def read_status(red) -> str | None:
    reason = red.get(status_key())
    if isinstance(reason, bytes):
        reason = reason.decode()
    return reason if reason in (MANUAL, OFFLINE) else None


# A single short-lived decision per process avoids one Redis lookup per packet.
# The explicit switch is also checked in split mode and after Redis restarts.
_check_lock = threading.Lock()
_checked_until = 0.0
_pause_reason: str | None = None


def invalidate_access() -> None:
    global _checked_until
    with _check_lock:
        _checked_until = 0.0


def check_game_access() -> None:
    global _checked_until, _pause_reason
    if time.monotonic() >= _checked_until:
        with _check_lock:
            if time.monotonic() >= _checked_until:
                from rcon.cache_utils import get_redis_client

                reason = MANUAL if disconnected() else None
                if reason is None and os.getenv("HLL_REDIS_URL"):
                    reason = read_status(get_redis_client())
                _pause_reason = reason
                _checked_until = time.monotonic() + 2
    if _pause_reason:
        raise GameServerPaused(_pause_reason)


@dataclass
class Outage:
    """Observe real connection attempts. A single failure never stops a server."""

    first: float | None = None
    failures: int = 0
    lock: threading.Lock = field(default_factory=threading.Lock)

    def failed(self) -> None:
        with self.lock:
            if self.first is None:
                self.first = time.monotonic()
            self.failures += 1

    def succeeded(self) -> None:
        with self.lock:
            self.first = None
            self.failures = 0

    def sustained(self) -> bool:
        with self.lock:
            return (
                self.failures >= 3
                and self.first is not None
                and time.monotonic() - self.first >= 30
            )


def probe() -> bool:
    """One fresh, authenticated, read-only request. No pool, retries or cached data."""
    from rcon.settings import get_server_info

    try:
        config = get_server_info()
    except (ValueError, TypeError):
        return False
    if not config.host or not config.port or not config.password:
        return False
    conn = None
    try:
        conn = HLLConnection()
        conn.connect(config.host, config.port, config.password)
        response = conn.exchange(
            "GetServerInformation", 2, {"Name": "session", "Value": ""}
        )
        response.raise_for_status()
        return isinstance(response.content_dict.get("serverName"), str)
    except (OSError, HLLServerError, ValueError, TypeError, KeyError):
        return False
    finally:
        if conn is not None:
            conn.close()


def wait_until_ready(red, *, sleep=time.sleep) -> None:
    """Remain a small monitor without importing the gameplay service modules."""
    reason = None
    index = 0
    next_probe = refresh = 0.0
    while True:
        manual = disconnected()
        now = time.monotonic()
        current = MANUAL if manual else OFFLINE
        if not manual and (reason == MANUAL or now >= next_probe):
            if probe():
                if disconnected():
                    continue
                red.delete(status_key())
                invalidate_access()
                if reason:
                    logger.info("Game server connected, resuming services")
                return
            next_probe = time.monotonic() + PROBE_DELAYS[index]
            index = min(index + 1, len(PROBE_DELAYS) - 1)
        if manual:
            index = 0
        if current != reason or now >= refresh:
            red.set(status_key(), current, ex=PAUSE_TTL)
            refresh = now + PAUSE_TTL // 3
        if current != reason:
            logger.info("Game services on standby (%s)", current)
            reason = current
        sleep(CONFIG_INTERVAL)
