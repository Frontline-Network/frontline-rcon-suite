from sqlalchemy import select

from discord_service.tests.test_case_dossier import (
    setup_function,
    network,
    _seed,
    event,
    send,
)
from discord_service.app.db import SessionLocal
from discord_service.app.models import ForumCase, IncidentMessage, Integration
from discord_service.app.case_dossier import open_cases


def test_unknown_forum_create_can_fall_back_and_still_appear_in_open_index(network):
    _seed()
    data = event()
    data["incident"]["case_forum"]["enabled"] = False
    with SessionLocal() as session:
        session.add(
            ForumCase(
                installation_id=data["installation_id"],
                incident_id=data["incident_id"],
                forum_id="800",
                server_number=3,
                create_uncertain=True,
            )
        )
        session.commit()
    assert send(data, "unknown-create-fallback").status_code == 202
    with SessionLocal() as session:
        row = session.scalar(select(ForumCase))
        mapping = session.scalar(select(IncidentMessage))
        assert row.thread_id is None and row.layout == "legacy"
        payload, cases = open_cases(session, session.scalar(select(Integration)))
        assert len(cases) == 1
        assert f"/456/{mapping.message_id}" in payload["content"]
    assert not network[1]  # No second forum-create attempt.


def test_committed_fallback_message_survives_crash_before_layout_flag_is_updated(
    network,
):
    _seed()
    data = event()
    with SessionLocal() as session:
        session.add(
            ForumCase(
                installation_id=data["installation_id"],
                incident_id=data["incident_id"],
                forum_id="800",
                server_number=3,
                create_uncertain=True,
                section_ids={"fallback": "1001"},
            )
        )
        session.commit()
        payload, cases = open_cases(session, session.scalar(select(Integration)))
        assert len(cases) == 1 and "/456/1001" in payload["content"]
