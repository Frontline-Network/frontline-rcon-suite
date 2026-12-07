"""Pace Discord I/O and honor provider budgets without replaying requests."""

import hashlib
import math
import re
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from threading import Lock
from time import monotonic, sleep

import httpx


def retry_after(response, default=60):
    values = []
    for name in ("Retry-After", "X-RateLimit-Reset-After"):
        try:
            value = float(response.headers.get(name, ""))
            if math.isfinite(value) and value >= 0:
                values.append(value)
        except (TypeError, ValueError):
            if name == "Retry-After":
                try:
                    value = (
                        parsedate_to_datetime(response.headers[name])
                        - datetime.now(timezone.utc)
                    ).total_seconds()
                    if math.isfinite(value) and value >= 0:
                        values.append(value)
                except (KeyError, TypeError, ValueError, OverflowError):
                    pass
    if response.status_code == 429:
        try:
            response.read()
            value = float(response.json().get("retry_after", ""))
            if math.isfinite(value) and value >= 0:
                values.append(value)
        except (TypeError, ValueError, AttributeError):
            pass
    return max(1, min(86400, math.ceil(max(values) if values else default)))


class DiscordRateLimiter:
    def __init__(self, clock=monotonic, wait=sleep):
        self.clock, self.wait = clock, wait
        self.lock = Lock()
        self.global_next = {}
        self.channel_next = {}

    @staticmethod
    def keys(request):
        if request.url.host != "discord.com" or not request.url.path.startswith(
            "/api/"
        ):
            return None
        token = hashlib.sha256(
            request.headers.get("Authorization", "").encode()
        ).hexdigest()
        major = re.search(r"/channels/([0-9]+)(?:/|$)", request.url.path)
        return token, (token, major[1]) if major else None

    def before(self, request):
        keys = self.keys(request)
        if keys is None:
            return
        token, channel = keys
        deadline = self.clock() + 2
        while True:
            with self.lock:
                now = self.clock()
                ready = max(
                    self.global_next.get(token, 0), self.channel_next.get(channel, 0)
                )
                delay = ready - now
                if delay <= 0:
                    # Conservative starting budgets; response headers can only
                    # delay the next call further. Shared across request clients.
                    self.global_next[token] = now + 0.55
                    if channel:
                        self.channel_next[channel] = now + 1.1
                    for entries in (self.global_next, self.channel_next):
                        if len(entries) > 10000:
                            for key in [
                                k for k, until in entries.items() if until < now
                            ]:
                                entries.pop(key, None)
                    return
            if self.clock() + delay > deadline:
                # Defer BEFORE network I/O; no uncertain write and no blind retry.
                response = httpx.Response(
                    429,
                    headers={"Retry-After": str(max(1, math.ceil(delay)))},
                    request=request,
                )
                raise httpx.HTTPStatusError(
                    "Discord delivery deferred", request=request, response=response
                )
            self.wait(delay)

    def after(self, response):
        keys = self.keys(response.request)
        if keys is None:
            return
        if (
            response.status_code != 429
            and response.headers.get("X-RateLimit-Remaining") != "0"
        ):
            return
        token, channel = keys
        delay = retry_after(response)
        is_global = response.headers.get("X-RateLimit-Global", "").lower() == "true"
        if response.status_code == 429:
            try:
                is_global |= response.json().get("global") is True
            except (ValueError, AttributeError):
                pass
        with self.lock:
            entries, key = (
                (self.global_next, token)
                if is_global or channel is None
                else (self.channel_next, channel)
            )
            entries[key] = max(entries.get(key, 0), self.clock() + delay)


limiter = DiscordRateLimiter()


def rate_hooks():
    return {"request": [limiter.before], "response": [limiter.after]}
