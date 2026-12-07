import pytest
from sqlalchemy import select

from tests.test_report_assistance import enabled, setup, db, report, apply, current
from tests.test_report_assistance_actions import game
from rcon import report_assistance as service
from rcon.models import UserConfig


@pytest.mark.parametrize(
    "category", ["communication", "teamkills", "chat", "player_name"]
)
def test_shadow_hands_off_all_categories_without_delegated_actions(enabled, category):
    database, *_ = enabled
    with database() as sess:
        row = sess.scalar(select(UserConfig).where(UserConfig.key == service.key(1)))
        row.value = {**row.value, "mode": "shadow"}
    incident = report(enabled, "!admin BattlefieldHero test")
    apply(
        database,
        incident["id"],
        category=category,
        next_step=(
            "delegate" if category in {"communication", "teamkills"} else "propose_kick"
        ),
    )
    api = game()
    service.tick(api, 1)
    case, p = current(database, incident["id"])
    assert case["status"] == "new" and p["status"] == "waiting_admin"
    assert not any(e["event_type"] == "report_admin" for e in case["events"])
    api.kick.assert_not_called()
