import os
from unittest import mock
from uuid import uuid4

import pytest
import redis

from rcon.utils import ApiKey


def test_delete_key_only_removes_owned_registration():
    api_key = ApiKey.__new__(ApiKey)
    api_key.key = "frontend_4"
    api_key.red = mock.Mock()
    api_key.red.eval.return_value = 1

    assert api_key.delete_key(expected_key="owned-registration") is True
    api_key.red.eval.assert_called_once()
    args = api_key.red.eval.call_args.args
    assert args[1:] == (1, "frontend_4", "owned-registration")


def test_delete_key_reports_replaced_registration_as_not_deleted():
    api_key = ApiKey.__new__(ApiKey)
    api_key.key = "frontend_4"
    api_key.red = mock.Mock()
    api_key.red.eval.return_value = 0

    assert api_key.delete_key(expected_key="old-registration") is False


def test_registration_expires_without_a_running_backend():
    api_key = ApiKey.__new__(ApiKey)
    api_key.key = "frontend_3"
    api_key.red = mock.Mock()
    registration = api_key.generate_key()
    api_key.red.set.assert_called_once_with("frontend_3", registration, ex=180)


def test_discovery_ignores_expired_and_unrelated_entries():
    api_key = ApiKey.__new__(ApiKey)
    api_key.key_prefix = "frontend_"
    api_key.red = mock.Mock()
    api_key.red.keys.return_value = [b"frontend_3", b"frontend_4", b"frontend_admin"]
    api_key.red.mget.return_value = [b"active", None, b"unrelated"]
    assert api_key.get_all_keys() == {"frontend_3": "active"}


def test_lease_recovers_from_redis_outage_and_stops_after_replacement(monkeypatch):
    from redis.exceptions import RedisError
    from rcon import api_registration

    api_key = ApiKey.__new__(ApiKey)
    api_key.key = "frontend_3"
    api_key.red = mock.Mock()
    api_key.red.eval.side_effect = [RedisError(), 1, 0]
    sleep = mock.Mock()
    monkeypatch.setattr(api_registration.time, "sleep", sleep)
    api_registration.renew_registration(api_key, "owner")
    assert sleep.call_args_list == [mock.call(30), mock.call(30)]
    assert api_key.red.eval.call_args.args[1:] == (1, "frontend_3", "owner", 180)


@pytest.mark.skipif(not os.getenv("TEST_REDIS_URL"), reason="requires disposable Redis")
def test_redis_lease_cannot_steal_a_new_backend_registration():
    api = ApiKey.__new__(ApiKey)
    api.red = redis.Redis.from_url(os.environ["TEST_REDIS_URL"])
    api.key = f"test:lease:{uuid4()}"
    try:
        first = api.generate_key()
        assert 0 < api.red.ttl(api.key) <= api.LEASE_SECONDS
        assert api.renew_key(first)
        replacement = api.generate_key()
        assert not api.renew_key(first)
        assert not api.delete_key(first)
        assert api.get_key() == replacement
        assert api.delete_key(replacement)
        assert api.renew_key(replacement)
        assert api.get_key() == replacement
    finally:
        api.red.delete(api.key)
        api.red.close()
