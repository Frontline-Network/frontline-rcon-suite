from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from fastapi import HTTPException

from discord_service.tests.test_service import setup_function, _seed, TestClient, app
from discord_service.app import forum_setup as setup


def test_catalog_lists_forums_and_tag_names_without_creating_anything():
    data = setup.forum_catalog(
        [
            {"id": "1", "type": 0, "name": "text"},
            {
                "id": "2",
                "type": 15,
                "name": "Admin cases",
                "flags": 16,
                "permission_overwrites": [{"id": "123", "deny": "1024", "allow": "0"}],
                "available_tags": [{"id": "5", "name": "General"}],
            },
        ],
        "123",
    )
    assert data == [
        {
            "id": "2",
            "name": "Admin cases",
            "private": True,
            "requires_tag": True,
            "available_tags": [{"id": "5", "name": "General"}],
        }
    ]


@pytest.fixture
def check(monkeypatch):
    forum = {
        "id": "800",
        "flags": 0,
        "available_tags": [],
        "permission_overwrites": [
            {"id": "123", "deny": str(1 << 10), "allow": "0"},
            {"id": "42", "type": 0, "deny": "0", "allow": str(1 << 10)},
        ],
    }
    bits = (1 << 10) | (1 << 11) | (1 << 14) | (1 << 16) | (1 << 38)
    roles = [{"id": "123", "permissions": "0"}, {"id": "42", "permissions": str(bits)}]

    def get(client, method, path, **kwargs):
        assert method == "get"
        return {
            "/users/@me": {"id": "9"},
            "/guilds/123/members/9": {"roles": ["42"]},
            "/guilds/123/roles": roles,
        }[path]

    monkeypatch.setattr(setup, "_request", get)
    monkeypatch.setattr(setup, "validate_forum", lambda *args: forum)
    session = Mock()
    session.scalars.return_value.all.return_value = []
    client = SimpleNamespace(settings=SimpleNamespace(dry_run=False), upsert=Mock())
    job = setup.ForumSetupRequest(
        installation_id="test",
        server_number=3,
        enabled=True,
        forum_id="800",
        moderator_role_ids=["42"],
    )
    integration = SimpleNamespace(installation_id="test", guild_id="123")
    return session, integration, job, client, forum, roles


def test_check_validates_thread_permissions_before_activation(check):
    session, integration, job, client, forum, roles = check
    assert setup.check_forum(session, integration, job, client)["ready"]
    client.upsert.assert_not_called()
    roles[1]["permissions"] = str(int(roles[1]["permissions"]) & ~(1 << 38))
    with pytest.raises(HTTPException, match="Send Messages in Threads"):
        setup.check_forum(session, integration, job, client)


def test_member_deny_overrides_role_allow_and_admin_bypasses_overwrites(check):
    session, integration, job, client, forum, roles = check
    forum["permission_overwrites"].append(
        {"id": "9", "type": 1, "deny": str(1 << 11), "allow": "0"}
    )
    with pytest.raises(HTTPException, match="Send Messages"):
        setup.check_forum(session, integration, job, client)
    roles[1]["permissions"] = str(1 << 3)
    assert setup.check_forum(session, integration, job, client)["ready"]


def test_required_tag_is_selected_by_name_in_ui_and_validated_by_id(check):
    session, integration, job, client, forum, roles = check
    forum.update(flags=16, available_tags=[{"id": "5", "name": "General"}])
    with pytest.raises(HTTPException, match="default tag"):
        setup.check_forum(session, integration, job, client)
    job.tags = {"default": "5"}
    assert setup.check_forum(session, integration, job, client)["ready"]


def test_existing_open_forum_cases_cannot_be_stranded_by_changing_destination(check):
    session, integration, job, client, forum, roles = check
    session.scalars.return_value.all.return_value = [
        SimpleNamespace(incident_id="old", layout="forum", forum_id="700")
    ]
    with pytest.raises(HTTPException, match="Open case files"):
        setup.check_forum(session, integration, job, client)
    job.enabled = False
    assert setup.check_forum(session, integration, job, client) == {
        "ready": True,
        "projected_incident_ids": ["old"],
    }


def test_setup_check_is_authenticated_and_does_not_send_a_message():
    _seed()
    body = {
        "installation_id": "11111111-1111-1111-1111-111111111111",
        "server_number": 3,
        "enabled": False,
    }
    client = TestClient(app)
    assert (
        client.post("/v1/report-assistance/forum-check", json=body).status_code == 404
    )
    assert client.post(
        "/v1/report-assistance/forum-check",
        headers={"Authorization": "Bearer events-test"},
        json=body,
    ).json() == {"ready": True, "projected_incident_ids": []}
