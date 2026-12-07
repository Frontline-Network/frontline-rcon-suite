from unittest.mock import patch

from discord_service.tests.test_service import (
    setup_function,
    _seed,
    _event,
    TestClient,
    app,
)
from discord_service.app import main


def test_confirmed_receipt_does_not_consume_rate_budget_or_repeat_discord():
    _seed()
    client = TestClient(app)
    data = _event()
    headers = {"Authorization": "Bearer events-test", "Idempotency-Key": "confirmed"}
    assert client.post("/v1/events", headers=headers, json=data).status_code == 202
    with patch.object(
        main,
        "_check_rate_limit",
        side_effect=AssertionError("cached receipt must not consume budget"),
    ):
        assert client.post("/v1/events", headers=headers, json=data).json()["cached"]


def test_local_rate_limit_returns_the_remaining_window(monkeypatch):
    from fastapi import HTTPException
    import pytest
    from types import SimpleNamespace

    monkeypatch.setattr(
        main, "get_settings", lambda: SimpleNamespace(rate_limit_per_minute=1)
    )
    monkeypatch.setattr(main, "monotonic", lambda: 100)
    monkeypatch.setattr(main, "_rate_windows", {})
    main._check_rate_limit("test")
    monkeypatch.setattr(main, "monotonic", lambda: 111.2)
    with pytest.raises(HTTPException) as error:
        main._check_rate_limit("test")
    assert error.value.status_code == 429 and error.value.headers["Retry-After"] == "49"
