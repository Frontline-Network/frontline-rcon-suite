from datetime import datetime
from unittest.mock import MagicMock, patch

import pytest
from sqlalchemy import create_engine
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Query, Session

from rcon.models import PlayerID, PlayerName
from rcon.player_history import _save_player_alias, _save_player_id
from rcon.workers import _build_player_stat_dict


def test_player_stats_use_zero_when_live_level_is_missing():
    stats = _build_player_stat_dict(
        player_id_id=1,
        map_id=2,
        game_log_stats={"player": "UnknownLevel"},
        temp_stats={"level": None},
    )

    assert stats["level"] == 0


def test_concurrent_player_insert_recovers_existing_record():
    session = MagicMock(spec=Session)
    session.flush.side_effect = IntegrityError(
        "INSERT INTO steam_id_64", {}, Exception("duplicate key")
    )
    existing = PlayerID(player_id="shared-player-id")

    with patch(
        "rcon.player_history.get_player", side_effect=[None, existing]
    ) as get_player:
        result = _save_player_id(session, "shared-player-id")

    assert result is existing
    assert get_player.call_count == 2
    session.commit.assert_not_called()


def test_alias_race_preserves_batch_and_most_recent_observation():
    engine = create_engine("sqlite://")
    PlayerID.__table__.create(engine)
    PlayerName.__table__.create(engine)
    with Session(engine) as session:
        player = PlayerID(player_id="alias-race")
        session.add(player)
        session.commit()
        winner = _save_player_alias(session, player, "Same", 200)
        other = PlayerID(player_id="in-progress")
        session.add(other)
        # Simulate the first lookup taking place before the winner committed.
        # The real database rejects our duplicate, then the second lookup sees it.
        with patch.object(Query, "one_or_none", autospec=True,
                          side_effect=[None, winner]) as calls:
            assert _save_player_alias(session, player, "Same", 100) is winner
            assert calls.call_count == 2
        assert session.query(PlayerName).one() is winner
        assert winner.last_seen == datetime.fromtimestamp(200)
        assert session.query(PlayerID).filter_by(player_id="in-progress").one() is other
        assert _save_player_alias(session, player, "Same", 300).last_seen == datetime.fromtimestamp(300)
        assert _save_player_alias(session, other, "Same", 100).id != winner.id
        with pytest.raises(IntegrityError):
            _save_player_alias(session, other, None, 100)
        assert session.query(PlayerName).count() == 2
