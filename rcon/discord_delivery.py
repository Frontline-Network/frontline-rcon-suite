"""Shared, expiring outbox admission; never replay a Discord write here."""

import hashlib
import math
import uuid
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

from redis.exceptions import WatchError

from rcon.cache_utils import get_redis_client


def retry_after_seconds(response, default=60):
    value = response.headers.get("Retry-After") if response is not None else None
    try:
        seconds = float(value)
    except (TypeError, ValueError):
        try:
            date = parsedate_to_datetime(value)
            seconds = (date - datetime.now(timezone.utc)).total_seconds()
        except (TypeError, ValueError, OverflowError):
            seconds = default
    if not math.isfinite(seconds):
        seconds = default
    return max(1, min(86400, math.ceil(seconds)))


class EventPacer:
    # One lease covers the complete (at most 30 second) central HTTP operation.
    # A worker crash leaves a bounded pause; another worker cannot flood ahead.
    LEASE_MS = 90000
    INTERVAL_MS = 1500

    def __init__(self, installation_id, redis=None):
        self.redis = redis if redis is not None else get_redis_client(global_pool=True)
        self.key = (
            "discord:outbox:pace:"
            + hashlib.sha256(str(installation_id).encode()).hexdigest()
        )

    def acquire(self):
        token = uuid.uuid4().hex
        return (
            token
            if self.redis.set(self.key, token, nx=True, px=self.LEASE_MS)
            else None
        )

    def finish(self, token, retry_after=0, local_only=False):
        # Never shorten a newer worker's lease or another process's cooldown.
        with self.redis.pipeline() as pipe:
            while True:
                try:
                    pipe.watch(self.key)
                    value = pipe.get(self.key)
                    if isinstance(value, bytes):
                        value = value.decode()
                    if value != token:
                        return
                    delay = max(
                        100 if local_only else self.INTERVAL_MS, int(retry_after * 1000)
                    )
                    pipe.multi()
                    pipe.pexpire(self.key, delay)
                    pipe.execute()
                    return
                except WatchError:
                    continue
