import httpx
import pytest

from discord_service.app.discord_rate_limit import DiscordRateLimiter, retry_after


def request(channel="1", token="a"):
    return httpx.Request(
        "PATCH",
        f"https://discord.com/api/v10/channels/{channel}/messages/9",
        headers={"Authorization": "Bot " + token},
    )


def clock():
    now = [100.0]
    return now, lambda: now[0], lambda seconds: now.__setitem__(0, now[0] + seconds)


def test_channel_and_global_requests_are_paced_before_network():
    now, tick, wait = clock()
    gate = DiscordRateLimiter(tick, wait)
    gate.before(request())
    gate.before(request())
    assert now[0] == pytest.approx(101.1)
    gate.before(request("2"))
    assert now[0] == pytest.approx(101.65)
    gate.before(request("2", "different-bot"))
    assert now[0] == pytest.approx(101.65)


def test_exhausted_budget_defers_before_any_request_and_has_no_replay():
    now, tick, wait = clock()
    gate = DiscordRateLimiter(tick, wait)
    req = request()
    gate.before(req)
    gate.after(
        httpx.Response(
            200,
            headers={"X-RateLimit-Remaining": "0", "X-RateLimit-Reset-After": "17.5"},
            request=req,
        )
    )
    with pytest.raises(httpx.HTTPStatusError) as error:
        gate.before(req)
    assert error.value.response.status_code == 429
    assert int(error.value.response.headers["Retry-After"]) >= 17
    assert now[0] == 100
    now[0] += 18
    gate.before(req)


def test_provider_global_pause_covers_other_channels_but_not_other_bots():
    now, tick, wait = clock()
    gate = DiscordRateLimiter(tick, wait)
    gate.after(
        httpx.Response(
            429, json={"global": True, "retry_after": 21.2}, request=request()
        )
    )
    with pytest.raises(httpx.HTTPStatusError):
        gate.before(request("2"))
    gate.before(request("2", "other-bot"))
    assert now[0] == 100


@pytest.mark.parametrize("header", ["NaN", "Infinity", "nonsense"])
def test_invalid_retry_headers_do_not_poison_scheduler(header):
    assert (
        retry_after(httpx.Response(429, headers={"Retry-After": header}, json={})) == 60
    )


def test_407_channel_updates_stay_within_provider_budget_without_429():
    now, tick, wait = clock()
    gate = DiscordRateLimiter(tick, wait)
    window = []
    calls = []

    def provider(req):
        window[:] = [at for at in window if at > now[0] - 5]
        assert len(window) < 5, "a request reached the provider above its budget"
        window.append(now[0])
        calls.append(now[0])
        return httpx.Response(
            200,
            json={"id": "9"},
            headers={
                "X-RateLimit-Remaining": str(5 - len(window)),
                "X-RateLimit-Reset-After": str(max(0, window[0] + 5 - now[0])),
            },
        )

    with httpx.Client(
        transport=httpx.MockTransport(provider),
        event_hooks={"request": [gate.before], "response": [gate.after]},
    ) as client:
        for _ in range(407):
            assert (
                client.patch(
                    "https://discord.com/api/v10/channels/1/messages/9",
                    headers={"Authorization": "Bot test"},
                ).status_code
                == 200
            )
    assert len(calls) == 407 and calls[-1] - calls[0] >= 406 * 1.1 - 0.01


def test_timeout_or_429_never_automatically_replays_a_post():
    now, tick, wait = clock()
    gate = DiscordRateLimiter(tick, wait)
    calls = []

    def provider(req):
        calls.append(req.method)
        return httpx.Response(429, json={"retry_after": 9})

    with httpx.Client(
        transport=httpx.MockTransport(provider),
        event_hooks={"request": [gate.before], "response": [gate.after]},
    ) as client:
        response = client.post(
            "https://discord.com/api/v10/channels/1/messages",
            headers={"Authorization": "Bot test"},
        )
        assert response.status_code == 429
        with pytest.raises(httpx.HTTPStatusError):
            client.post(
                "https://discord.com/api/v10/channels/1/messages",
                headers={"Authorization": "Bot test"},
            )
    assert calls == ["POST"]
