from unittest.mock import Mock, patch

import pytest

from rcon.automods import automod, hq_kills, map_zones
from rcon.automods.event_guard import identity
from rcon.game import get_game_profile
from rcon.types import GameEnum
from rcon.user_config.auto_mod_seeding import AutoModSeedingUserConfig
from rcon.user_config.geofences import GeofenceUserConfig

KILL = {
    "action": "KILL",
    "timestamp_ms": 102000,
    "line_without_time": "KILL: Sniper -> Home",
    "player_id_1": "att",
    "player_id_2": "vic",
}


def raw(game, pid, x, deaths):
    side = 1 if pid == "vic" else (6 if game == GameEnum.HLL_VIETNAM else 0)
    return {
        "iD": pid,
        "Name": pid,
        "Platoon": "Able",
        "Role": 0,
        "Team": side,
        "Stats": {"Deaths": deaths},
        "WorldPosition": {"X": x, "Y": -30000 if x else 0, "Z": 0},
    }


@pytest.fixture(params=[GameEnum.HLL_WW2, GameEnum.HLL_VIETNAM])
def run_match(request, monkeypatch):
    game = request.param
    api = Mock()
    api.config.game = game
    api.game_profile = get_game_profile(game)
    key = "wdev_g" if game == GameEnum.HLL_VIETNAM else "carentan"
    monitor = map_zones.GeofenceMonitor()
    monkeypatch.setattr(map_zones, "log_entries", Mock())
    state = dict(
        game_mode="warfare",
        current_map={"id": key + "_warfare", "map": {"id": key}},
        axis_score=2,
        allied_score=2,
    )
    api.get_gamestate.return_value = state
    monkeypatch.setattr(automod, "enabled_moderators", lambda: [])
    monkeypatch.setattr(
        AutoModSeedingUserConfig,
        "load_from_db",
        Mock(return_value=AutoModSeedingUserConfig(enabled=False)),
    )
    log = Mock()
    monkeypatch.setattr(hq_kills, "LogsHistory", lambda: log)
    monkeypatch.setattr(automod.action_guard, "reserve", Mock(return_value="token"))
    monkeypatch.setattr(automod.action_guard, "finish", Mock())
    monkeypatch.setattr(automod, "audit", Mock())
    api.punish.return_value = True

    def execute(
        pos=-90000,
        after=0,
        deaths=1,
        dry_run=False,
        enabled=True,
        line=KILL,
        swap=False,
        session=1,
        score=(2, 2),
        opened=False,
        duplicate=False,
        delay=5,
        exempt_roles=(),
        node_roles=(),
        attacker_x=75000,
        role=0,
        next_role=None,
    ):
        zone = dict(
            name="US HQ 1",
            team="axis",
            hq=1,
            buffer_m=25,
            cells=[] if node_roles else ["A4"],
            rectangles=[dict(x1=0, x2=1000, y1=3000, y2=4000)] if node_roles else [],
            open_at=["4:1"],
            action="observe",
            grace_seconds=30,
            punish_hq_kills=enabled,
            exempt_roles=list(exempt_roles),
            node_roles=list(node_roles),
        )
        settings = GeofenceUserConfig(enabled=True, dry_run=dry_run, maps={key: [zone]})
        monkeypatch.setattr(
            GeofenceUserConfig, "load_from_db", Mock(return_value=settings)
        )
        state.update(allied_score=score[0], axis_score=score[1])

        def tick(stamp, x, count, joined, logs):
            current = [raw(game, "att", attacker_x, 0), raw(game, "vic", x, count)]
            current[0]["Role"] = (
                role if stamp == 100 or next_role is None else next_role
            )
            if swap and stamp > 100:
                current[0]["Team"] = 1
            if duplicate:
                current.append(current[1])
            api.get_raw_player_snapshot.return_value = {
                "captured_at": stamp,
                "players": current,
            }
            api.get_team_view.return_value = {
                side: {
                    "commander": None,
                    "squads": {
                        "able": {
                            "players": [
                                {
                                    "player_id": p["iD"],
                                    "name": p["Name"],
                                    "team": side,
                                    "deaths": p["Stats"]["Deaths"],
                                    "profile": {"sessions_count": joined},
                                    "world_position": {
                                        k.lower(): v
                                        for k, v in p["WorldPosition"].items()
                                    },
                                }
                            ]
                        }
                    },
                }
                for side, p in zip(("axis", "allies"), current)
            }
            log.iter_range.return_value = logs
            with patch.object(hq_kills, "time", return_value=stamp):
                automod.punish_squads(api, Mock(), monitor)

        tick(100, pos, 0, 1, [])
        if opened:
            state.update(allied_score=1, axis_score=4)
        tick(100 + delay, after, deaths, session, [line, line])
        tick(105 + delay, after, deaths, session, [line])
        return api

    return execute


def test_outside_attacker_punished_once_for_stationary_victim(run_match):
    api = run_match()
    assert map_zones.log_entries.call_count == 1
    assert map_zones.log_entries.call_args.args[1] == {"kill:A4": 1}
    api.punish.assert_called_once_with(
        player_name="att",
        player_id="att",
        by="AutoMod_HQKill",
        reason="Du hast einen Gegner im geschützten HQ (US HQ 1) getötet. Das gilt auch für Schüsse von außerhalb.",
    )
    assert automod.action_guard.reserve.call_args.kwargs["event"] == identity(KILL)
    api.message_player.assert_not_called()


@pytest.mark.parametrize(
    "opts",
    [
        dict(enabled=False),
        dict(exempt_roles=("rifleman",)),
        dict(dry_run=True),
        dict(deaths=0),
        dict(deaths=2),
        dict(session=2),
        dict(pos=0, after=-90000),
        dict(pos=-79100),
        dict(pos=-80100),
        dict(pos=-80400),
        dict(score=(1, 4)),
        dict(opened=True),
        dict(swap=True),
        dict(duplicate=True),
        dict(delay=20),
        dict(line={**KILL, "action": "TEAM KILL"}),
        dict(line={**KILL, "line_without_time": ""}),
        dict(line={**KILL, "timestamp_ms": 104000}),
        dict(line={**KILL, "player_id_1": "vic"}),
    ],
)
def test_no_punish_from_open_or_uncertain_hq_kills(run_match, opts):
    api = run_match(**opts)
    api.punish.assert_not_called()
    if opts.get("enabled") is False:
        api.get_raw_player_snapshot.assert_not_called()


@pytest.mark.parametrize("run_match", [GameEnum.HLL_VIETNAM], indirect=True)
@pytest.mark.parametrize("role,selected", [(10, "sniper"), (4, "spotter")])
@pytest.mark.parametrize(
    "attacker,victim",
    [(-90000, 30000), (-78500, 30000), (30000, -90000), (-90000, -90000)],
)
def test_vietnam_node_kills_are_independent_of_general_kill_toggle(
    run_match, role, selected, attacker, victim
):
    api = run_match(
        enabled=False, role=role, node_roles=[selected], attacker_x=attacker, pos=victim
    )
    api.punish.assert_called_once()
    assert api.punish.call_args.kwargs["by"] == "AutoMod_HQKill"
    assert "Node-Abbau" in api.punish.call_args.kwargs["reason"]
    assert automod.action_guard.reserve.call_args.kwargs["event"] == identity(KILL)


@pytest.mark.parametrize("run_match", [GameEnum.HLL_VIETNAM], indirect=True)
@pytest.mark.parametrize(
    "changes",
    [
        dict(role=4),
        dict(next_role=4),
        dict(attacker_x=-77600),
        dict(attacker_x=-77000),
        dict(attacker_x=30000, pos=-78500),
        dict(dry_run=True),
        dict(opened=True),
        dict(score=(1, 4)),
        dict(deaths=0),
        dict(session=2),
        dict(line={**KILL, "action": "TEAM KILL"}),
    ],
)
def test_node_access_does_not_infer_an_unconfirmed_or_unrelated_kill(
    run_match, changes
):
    opts = dict(
        enabled=False, role=10, node_roles=["sniper"], attacker_x=-78500, pos=30000
    )
    api = run_match(**{**opts, **changes})
    api.punish.assert_not_called()
