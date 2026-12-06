"""Exercise real Levelmod watch state and durable guards across dispatch failures."""
import importlib
import pickle
from datetime import datetime, timedelta
from unittest.mock import Mock

import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from rcon.automods import action_guard, automod, event_guard, models
from rcon.automods import level_thresholds as level
from rcon.connection import HLLCommandError
from rcon.user_config.auto_mod_level import AutoModLevelUserConfig, Roles
from tests.test_player import mock_get_detailed_player


class Clock(datetime):
    current = datetime(2026, 12, 6, 9)

    @classmethod
    def now(cls, tz=None):
        return cls.current if tz is None else cls.current.replace(tzinfo=tz)


@pytest.fixture
def scenario(monkeypatch):
    engine = create_engine("sqlite://")
    action_guard.metadata.create_all(engine)
    event_guard.metadata.create_all(engine)
    maker = sessionmaker(engine, expire_on_commit=False)
    monkeypatch.setattr(action_guard, "get_session_maker", lambda: maker)
    monkeypatch.setattr(event_guard, "get_session_maker", lambda: maker)
    monkeypatch.setattr(automod, "get_server_number", lambda: "1")
    monkeypatch.setattr(automod, "audit", Mock())
    Clock.current = datetime(2026, 12, 6, 9)
    for module in (models, level, importlib.import_module("rcon.automods.is_time")):
        monkeypatch.setattr(module, "datetime", Clock)
    store = {}
    red = Mock()
    red.get.side_effect = store.get
    red.setex.side_effect = lambda key, ttl, value: store.__setitem__(key, value)
    red.delete.side_effect = lambda key: store.pop(key, None)
    player = mock_get_detailed_player(name="Target", player_id="target", role="spotter", level=20)
    squad = {"players": [player]}
    teams = {"allies": {"commander": None, "squads": {"able": squad}},
             "axis": {"commander": None, "squads": {}}}
    config = AutoModLevelUserConfig(enabled=True, number_of_warnings=0,
        number_of_punishments=2, punish_interval_seconds=30,
        level_thresholds={Roles.spotter: {"label": "Spotter", "min_players": 0, "min_level": 50}})
    server = Mock()
    server.punish.return_value = True

    def cycle(send=True):
        # Production reconstructs moderators; recovery must survive Redis serialization.
        mod = level.LevelThresholdsAutomod(config, red)
        actions = mod.punitions_to_apply(teams, "able", "allies", squad, {})
        if send:
            automod.do_punitions(server, actions, [mod])
        return actions

    def state():
        return pickle.loads(store["level_thresholds_automod_id_v2alliesable"])

    yield config, server, cycle, state, maker, store, player
    engine.dispose()


@pytest.mark.parametrize("failure", [False, HLLCommandError(500, "internal error")])
@pytest.mark.parametrize("prior_successes", [0, 1])
@pytest.mark.parametrize("kick_enabled", [False, True])
def test_rejected_punishment_resumes_after_interval_without_counting_failure(
    scenario, failure, prior_successes, kick_enabled
):
    config, server, cycle, state, maker, store, _ = scenario
    config.kick_after_max_punish = kick_enabled
    for _ in range(prior_successes):
        assert len(cycle().punish) == 1
        Clock.current += timedelta(seconds=31)
    if isinstance(failure, Exception):
        server.punish.side_effect = failure
    else:
        server.punish.return_value = failure
    assert len(cycle().punish) == 1
    assert len(state().punished["target"]) == prior_successes
    assert models.PENDING_WARNING not in state().punished["target"]
    with maker() as session:
        assert session.execute(select(action_guard.action_guard.c.state)).scalar_one() == "reviewed"
    assert not cycle().punish
    Clock.current += timedelta(seconds=29)
    assert not cycle().punish
    server.punish.side_effect = None
    server.punish.return_value = True
    Clock.current += timedelta(seconds=2)
    assert len(cycle().punish) == 1
    assert len(state().punished["target"]) == prior_successes + 1
    server.kick.assert_not_called()
    assert server.punish.call_count == prior_successes + 2


@pytest.mark.parametrize("failure", [None, OSError("response lost"),
    HLLCommandError(504, "gateway timeout"), UnicodeDecodeError("utf8", b"\xff", 0, 1, "invalid")])
def test_unknown_outcome_is_not_replayed(scenario, failure):
    _, server, cycle, state, _, _, _ = scenario
    if isinstance(failure, Exception):
        server.punish.side_effect = failure
    else:
        server.punish.return_value = failure
    assert len(cycle().punish) == 1
    assert state().punished["target"][-1] == models.PENDING_WARNING
    Clock.current += timedelta(minutes=5)
    assert not cycle().punish
    server.punish.assert_called_once()
    server.kick.assert_not_called()


def test_repeated_rejections_never_exhaust_punishments_or_trigger_kick(scenario):
    config, server, cycle, state, _, _, _ = scenario
    config.number_of_punishments = 1
    config.kick_after_max_punish = True
    server.punish.side_effect = HLLCommandError(500, "internal error")
    for _ in range(4):
        assert len(cycle().punish) == 1
        assert state().punished["target"] == []
        Clock.current += timedelta(seconds=31)
    assert server.punish.call_count == 4
    server.kick.assert_not_called()


def test_retry_rechecks_current_role(scenario):
    _, server, cycle, _, _, _, player = scenario
    server.punish.side_effect = HLLCommandError(500, "internal error")
    cycle()
    Clock.current += timedelta(seconds=31)
    player["role"] = "rifleman"
    assert not cycle().punish
    server.punish.assert_called_once()


@pytest.mark.parametrize("result", [0, OSError("database unavailable")])
def test_guard_review_failure_keeps_pending_marker(scenario, monkeypatch, result):
    _, server, cycle, state, _, _, _ = scenario
    server.punish.side_effect = HLLCommandError(500, "internal error")
    review = Mock(side_effect=result) if isinstance(result, Exception) else Mock(return_value=result)
    monkeypatch.setattr(action_guard, "review", review)
    cycle()
    assert state().punished["target"][-1] == models.PENDING_WARNING
    Clock.current += timedelta(seconds=60)
    assert not cycle().punish
    server.punish.assert_called_once()


def test_recovery_storage_failure_keeps_pending_marker(scenario, monkeypatch):
    _, server, cycle, state, _, _, _ = scenario
    server.punish.side_effect = HLLCommandError(500, "internal error")
    monkeypatch.setattr(level.LevelThresholdsAutomod, "player_punish_rejected",
                        Mock(side_effect=OSError("Redis unavailable")))
    cycle()
    assert state().punished["target"][-1] == models.PENDING_WARNING
    Clock.current += timedelta(seconds=60)
    assert not cycle().punish
    server.punish.assert_called_once()


def test_legacy_watch_without_failure_timestamps_is_readable(scenario):
    _, server, cycle, state, _, store, _ = scenario
    cycle()
    legacy = state()
    legacy.__dict__.pop("punish_failed_at", None)
    store["level_thresholds_automod_id_v2alliesable"] = pickle.dumps(legacy)
    Clock.current += timedelta(seconds=31)
    server.punish.side_effect = HLLCommandError(500, "internal error")
    cycle()
    assert models.PENDING_WARNING not in state().punished["target"]
