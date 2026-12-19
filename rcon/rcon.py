import json
import logging
import random
import re
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timezone
from functools import cached_property
from itertools import chain
from typing import Iterable, List, Literal, Optional, Sequence, overload

from sqlalchemy import func, or_, select

import rcon.settings
import rcon.steam_utils
from rcon.cache_utils import get_redis_client, invalidates, invalidates_for, ttl_cache
from rcon.commands import (
    HLLCommandFailedError,
    HLLServerCtl,
    HLLVServerCtl,
    ServerCtl,
    VipId,
    players_by_name,
)
from rcon.connection import HLLCommandError
from rcon.game.player_adapter import PlayerResponseAdapterError
from rcon.game_standby import check_game_access
from rcon.live_map.domain import list_only_position, position
from rcon.maps import UNKNOWN_MAP_NAME, Layer, is_server_loading_map
from rcon.models import GameLayout, PlayerID, PlayerName, PlayerSoldier, PlayerVIP, enter_session
from rcon.perf_statistics import PerformanceStatistics
from rcon.vip_rewards.locking import eos_vip_key, lock, serialized_vip, vietnam_eos_key
from rcon.player_history import (
    get_live_profiles,
    get_player_profile,
    get_profiles,
    safe_save_player_action,
    save_player,
)
from rcon.types import (
    AdminType,
    CanonicalPlayerInfo,
    GameEnum,
    GameLayoutRandomConstraints,
    GameServerBanType,
    GameStateType,
    GetDetailedPlayer,
    GetDetailedPlayers,
    GetMapRotation,
    GetMapSequence,
    GetPlayersType,
    ParsedLogsType,
    PlayerActionState,
    ServerInfo,
    SlotsType,
    StatusType,
    StructuredLogLineType,
    StructuredLogLineWithMetaData,
    VipIdType,
)
from rcon.user_config.rcon_connection_settings import RconConnectionSettingsUserConfig
from rcon.user_config.rcon_server_settings import RconServerSettingsUserConfig
from rcon.user_config.utils import BaseUserConfig
from rcon.vip_dates import parse_vip_expiration
from rcon.utils import (
    ALL_ROLES,
    ALL_ROLES_KEY_INDEX_MAP,
    INDEFINITE_VIP_DATE,
    MapsHistory,
    default_player_info_dict,
    get_role_unit_type,
    get_server_number,
    get_squad_leader_roles,
    parse_raw_player_info,
    strtobool,
)

PLAYER_ID = "player_id"
NAME = "name"
ROLE = "role"
UNASSIGNED = "unassigned"

TEMP_BAN = "temp"
PERMA_BAN = "perma"

# Keep this snapshot deliberately short-lived: it is shared by the web,
# statistics and automation processes, but must still follow joins, leaves and
# squad changes closely enough for live moderation.
DETAILED_PLAYERS_CACHE_SECONDS = 2
VIP_CACHE_VERSION = "vip-display-names-v2"

USER_CONFIG_NAME_PATTERN = re.compile(r"set_.*_config")

# The base level of actions that will always show up in the Live view
# actions filter from the call to `get_recent_logs`
LOG_ACTIONS = [
    "DISCONNECTED",
    "CHAT[Allies]",
    "CHAT[Axis]",
    "CHAT[Allies][Unit]",
    "KILL",
    "CONNECTED",
    "CHAT[Allies][Team]",
    "CHAT[Axis][Team]",
    "CHAT[Axis][Unit]",
    "CHAT",
    "VOTE COMPLETED",
    "VOTE STARTED",
    "VOTE",
    "TEAMSWITCH",
    "TK AUTO",
    "TK AUTO KICKED",
    "TK AUTO BANNED",
    "ADMIN",
    "ADMIN KICKED",
    "ADMIN BANNED",
    "MATCH",
    "MATCH START",
    "MATCH ENDED",
    "MESSAGE",
]
logger = logging.getLogger(__name__)


def player_ban_lock(player_id):
    """Serialize game ban writes with a conditional blacklist removal for this account."""
    return lock(f"player-ban:{get_server_number()}:{eos_vip_key(player_id) or player_id}")


def _validate_map_replacement(requested: list[str], available: list[str]) -> None:
    """Reject an entire replacement before issuing any mutating commands."""
    if any(not isinstance(name, str) or not name.strip() for name in requested):
        raise HLLCommandFailedError("Map list contains an empty or invalid map ID")
    unknown = sorted(set(requested) - set(available))
    if unknown:
        raise HLLCommandFailedError(
            f"Maps not offered by the game server: {', '.join(unknown)}"
        )


def _raise_map_replacement_error(kind, previous, requested, phase, read_current, error):
    """Report an incomplete change without guessing whether a command ran."""
    try:
        observed = read_current()["maps"]
        if not isinstance(observed, list):
            raise ValueError("Invalid map list returned")
        observed = [getattr(item, "id", item) for item in observed]
        if not all(isinstance(item, str) for item in observed):
            raise ValueError("Invalid map list returned")
        state = repr(observed)
    except Exception:
        state = "unavailable"
    message = (
        f"Map {kind} update stopped during {phase} ({type(error).__name__}). "
        f"Previous: {previous!r}; requested: {requested!r}; "
        f"observed after failure: {state}. "
        "The server may have applied the last command; refresh and inspect before changing it again."
    )
    logger.error("%s", message)
    raise HLLCommandFailedError(message) from error

CTL: Optional["Rcon"] = None


def create_rcon(credentials: ServerInfo) -> "Rcon":
    """Construct the concrete controller for the configured game."""

    controller_type = {
        GameEnum.HLL_WW2: HLLRcon,
        GameEnum.HLL_VIETNAM: HLLVRcon,
    }[credentials.game]
    return controller_type(credentials)


def get_rcon(credentials: ServerInfo | None = None):
    """Return a initialized Rcon connection to the game server

    This maintains a single initialized instance across a Python interpreter
    instance unless someone explicitly chooses to use multiple instances.
    This also doesn't automatically attempt to connect to the game server on
    module import.

    Args:
        credentials: A dict of the game server IP, RCON port and RCON password
    """
    global CTL

    if credentials is None:
        credentials = rcon.settings.get_server_info()

    if CTL is None:
        CTL = create_rcon(credentials)
    return CTL


def do_run_commands(rcon, commands):
    for command, params in commands.items():
        try:
            logger.info("Applying %s %s", command, params)

            # Allow people to apply partial changes to a user config to make
            # auto settings less gigantic
            if is_user_config_func(command):
                # super dirty we should probably make an actual look up table
                # but all the names are consistent
                get_config_command = f"g{command[1:]}"
                config: BaseUserConfig = rcon.__getattribute__(get_config_command)()
                # get the existing config, override anything set in params
                merged_params = config.model_dump() | params

                if "by" not in merged_params:
                    merged_params["by"] = "AutoSettings"

                rcon.__getattribute__(command)(**merged_params)
            else:
                # Non user config settings
                rcon.__getattribute__(command)(**params)
        except AttributeError as e:
            logger.exception(
                "%s is not a valid command, double check the name!", command
            )
        except Exception as e:
            logger.exception("Unable to apply %s %s: %s", command, params, e)
        time.sleep(5)  # go easy on the server


def is_user_config_func(name: str) -> bool:
    return re.match(USER_CONFIG_NAME_PATTERN, name) is not None


def _vip_display_names(session, game: GameEnum, rows: list[VipId]) -> dict[str, str]:
    """Look up only missing labels. The server comment stays unchanged for VIP edits."""
    missing = {
        row[PLAYER_ID] for row in rows
        if not (row[NAME] or "").strip()
        or row[NAME].strip() == row[PLAYER_ID]
        or (eos_vip_key(row[PLAYER_ID]) and row[NAME].strip().lower() == row[PLAYER_ID].lower())
    }
    if not missing:
        return {}

    filters = [PlayerID.player_id.in_(missing)]
    eos_keys = {key for pid in missing if (key := vietnam_eos_key(game, pid))}
    if eos_keys:
        filters.append(func.lower(PlayerID.player_id).in_(eos_keys))
    latest_alias = (
        select(PlayerName.name)
        .where(
            PlayerName.player_id_id == PlayerID.id,
            func.trim(PlayerName.name) != "",
            func.lower(PlayerName.name) != func.lower(PlayerID.player_id),
        )
        .order_by(PlayerName.last_seen.desc().nullslast(), PlayerName.id.desc())
        .correlate(PlayerID)
        .limit(1)
        .scalar_subquery()
    )
    profiles = (
        session.query(PlayerID.player_id, latest_alias, PlayerSoldier.name)
        .outerjoin(PlayerSoldier, PlayerSoldier.player_id_id == PlayerID.id)
        .filter(or_(*filters))
    )
    exact: dict[str, str] = {}
    folded: dict[str, str] = {}
    for pid, alias, soldier in profiles:
        label = (alias or "").strip() or (soldier or "").strip()
        exact[pid] = label if label.lower() != pid.lower() else ""
        if key := vietnam_eos_key(game, pid):
            # Two profiles differing only in case are not a safe fallback.
            folded[key] = "" if key in folded else exact[pid]
    return {
        pid: exact.get(pid, folded.get(pid.lower(), ""))
        for pid in missing
    }


class Rcon(ServerCtl):
    """Shared high-level RCON behavior composed with a game controller."""

    settings = (
        ("team_switch_cooldown", int),
        ("autobalance_threshold", int),
        ("idle_autokick_time", int),
        ("max_ping_autokick", int),
        ("queue_length", int),
        ("vip_slots_num", int),
        ("autobalance_enabled", bool),
        ("votekick_enabled", bool),
        ("votekick_thresholds", str),
    )
    MAX_SERV_NAME_LEN = 1024  # I totally made up that number. Unable to test
    map_regexp = re.compile(r"^(\w+_?)+$")
    chat_regexp = re.compile(r"CHAT\[(Team|Unit)\]\[(.*)\((Allies|Axis)/(.*)\)\]: (.*)")
    player_info_pattern = r"(.*)\(((Allies)|(Axis))/(\d+)\)"
    player_info_regexp = re.compile(r"(.*)\(((Allies)|(Axis))/(\d+)\)")
    log_time_regexp = re.compile(r".*\((\d+)\).*")
    connect_disconnect_pattern = re.compile(r"(.+) \((.*)\)")
    nameless_disconnect_pattern = re.compile(
        r"\(([0-9]{17}|[0-9a-f]{32}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\)",
        re.IGNORECASE,
    )
    kill_teamkill_pattern = re.compile(
        r"(.*)\((?:Allies|Axis)\/(.*)\) -> (.*)\((?:Allies|Axis)\/(.*)\) with (.*)"
    )
    camera_pattern = re.compile(r"\[(.*) \((.*)\)\] (.*)")
    teamswitch_pattern = re.compile(r"TEAMSWITCH\s(.*)\s\((.*\s>\s.*)\)")
    kick_ban_pattern = re.compile(
        r"(KICK|BAN): \[(.*)\] (.*\[(KICKED|BANNED|PERMANENTLY|YOU|Host|Anti-Cheat|[^\]]*)[^\]]*)(?:\])*"
    )
    vote_pattern = re.compile(
        r"VOTESYS: Player \[(.*)\] voted \[.*\] for VoteID\[\d+\]"
    )
    vote_started_pattern = re.compile(
        r"VOTESYS: Player \[(.*)\] Started a vote of type \(.*\) against \[(.*)\]. VoteID: \[\d+\]"
    )
    vote_complete_pattern = re.compile(r"VOTESYS: Vote \[\d+\] completed. Result: (.*)")
    vote_expired_pattern = re.compile(r"VOTESYS: Vote \[\d+\] (expired|prematurely)")
    vote_passed_pattern = re.compile(r"VOTESYS: (Vote Kick \{(.*)\} .*\[(.*)\])")
    # Need the DOTALL flag to allow `.` to capture newlines in multi line messages
    message_pattern = re.compile(
        r"MESSAGE: player \[(.+)\((.*)\)\], content \[(.+)\]", re.DOTALL
    )

    def __init__(self, *args, pool_size: bool | None = None, **kwargs):
        config = RconConnectionSettingsUserConfig.load_from_db()
        super().__init__(
            *args,
            **kwargs,
            perf_stats=PerformanceStatistics(
                "rcon", config.performance_statistics_enabled
            ),
        )
        if pool_size is not None:
            self.pool_size = pool_size
        else:
            self.pool_size = config.thread_pool_size

        self._config = config
        self._current_map = self.game_profile.parse_layer(UNKNOWN_MAP_NAME)
        self._next_map = self.game_profile.parse_layer(UNKNOWN_MAP_NAME)

    def performance_stats_interval(self) -> int:
        if self._config.performance_statistics_enabled:
            return self._config.performance_statistics_interval_seconds
        return 0

    @property
    def current_map(self) -> Layer:
        """Store the last valid map we've seen, game server reports Untitled_ maps when loading"""
        return self._current_map

    @current_map.setter
    def current_map(self, map_name: str):
        if not is_server_loading_map(map_name):
            self._current_map = self.game_profile.parse_layer(map_name)

    @property
    def next_map(self) -> Layer:
        """Store the next map as reported by the `gamestate` command"""
        return self._next_map

    @next_map.setter
    def next_map(self, map_name: str):
        self._next_map = self.game_profile.parse_layer(map_name)

    @cached_property
    def thread_pool(self):
        return ThreadPoolExecutor(self.pool_size)

    def run_in_pool(self, function_name: str, *args, **kwargs):
        return self.thread_pool.submit(getattr(self, function_name), *args, **kwargs)

    # TODO
    # When returns value from the cache it is always {}
    @ttl_cache(ttl=5, cache_version="live-profiles-v2")
    def get_players(self, compact=False) -> list[GetPlayersType]:
        compact = strtobool(compact)
        player_ids = {
            player_id: {NAME: name, PLAYER_ID: player_id}
            for name, player_id in self.get_player_ids()
        }
        steam_profiles = rcon.steam_utils.get_roster_steam_fields(player_ids)

        vip_player_ids = set(v[PLAYER_ID] for v in super().get_vip_ids())
        profile_loader = get_live_profiles if compact else get_profiles
        profiles = {
            p[PLAYER_ID]: p
            for p in profile_loader([player_id for player_id in player_ids.keys()])
        }

        players: dict[str, GetPlayersType] = {}
        for player_id in player_ids.keys():
            profile = steam_profiles.get(player_id)
            players[player_id] = {
                NAME: player_ids[player_id]["name"],
                PLAYER_ID: player_id,
                "country": profile.get("country") if profile else None,
                "steam_bans": profile.get("bans") if profile else None,
                "profile": profiles.get(player_id),
                "is_vip": player_id in vip_player_ids,
            }

        return [p for p in players.values()]

    @ttl_cache(ttl=2, cache_falsy=False)
    def get_raw_player_snapshot(self) -> dict:
        """One bulk sample shared by roster consumers and the tactical collector."""
        return self.get_uncached_player_snapshot()

    def get_uncached_player_snapshot(self) -> dict:
        """Read the game server directly for decisions requiring fresh identity."""
        rows = super().get_all_player_info()
        return {"captured_at": datetime.now(timezone.utc).timestamp(), "players": rows}

    def get_all_player_info(self, *, strict: bool = False, fresh: bool = False) -> list[CanonicalPlayerInfo]:
        """Expose only validated, game-neutral player DTOs above the RCON boundary."""
        adapter = self.game_profile.player_adapter
        if adapter is None:  # Defensive guard for third-party game profiles.
            raise RuntimeError(f"No player adapter configured for {self.config.game!r}")

        players: list[CanonicalPlayerInfo] = []
        snapshot = self.get_uncached_player_snapshot() if fresh else self.get_raw_player_snapshot()
        for raw in snapshot["players"]:
            try:
                players.append(adapter.adapt(raw))
            except PlayerResponseAdapterError as exc:
                if strict:
                    # Callers making an absence decision must not mistake a
                    # partially decoded roster for a complete snapshot.
                    raise
                logger.warning(
                    "Ignoring invalid player response from %s: %s",
                    self.config.game,
                    exc,
                )
        return players

    def still_in_leaderless_squad(
        self, player_id: str, team: str, squad: str,
        require_spawned: bool = False, observed_deaths: int | None = None,
    ) -> bool:
        """Verify membership and leadership together against one uncached roster."""
        if not player_id or team not in {"allies", "axis"} or not squad or squad == UNASSIGNED:
            return False
        leaders = get_squad_leader_roles(self.config.game)
        matches = 0
        adapter = self.game_profile.player_adapter
        for raw in self.get_uncached_player_snapshot()["players"]:
            player = parse_raw_player_info(adapter.adapt_for_squad_check(raw), self.config.game)
            same_squad = player["team"] == team and player["unit_name"] == squad
            if player["player_id"] == player_id:
                if not same_squad:
                    return False
                if require_spawned:
                    point = position(raw.get("worldPosition", raw.get("WorldPosition")))
                    if point is None or list_only_position(player, point):
                        return False
                    stats = raw.get("stats") or raw.get("Stats") or {}
                    deaths = stats.get("deaths", stats.get("Deaths"))
                    if type(deaths) is not int or deaths < 0:
                        return False
                    if observed_deaths is not None and deaths != observed_deaths:
                        return False
                matches += 1
            if same_squad and (not player["role"] or player["role"] in leaders):
                return False
        return matches == 1

    def _get_adapted_player_info(self, player_id: str) -> CanonicalPlayerInfo | None:
        adapter = self.game_profile.player_adapter
        if adapter is None:
            raise RuntimeError(f"No player adapter configured for {self.config.game!r}")
        raw = super().get_player_info(player_id)
        if raw is None:
            return None
        try:
            return adapter.adapt(raw)
        except PlayerResponseAdapterError as exc:
            logger.warning(
                "Invalid player response for %s from %s: %s",
                player_id,
                self.config.game,
                exc,
            )
            return None

    @ttl_cache(ttl=DETAILED_PLAYERS_CACHE_SECONDS, cache_falsy=False, cache_version="live-profiles-v2")
    def get_detailed_players(self, compact=False) -> GetDetailedPlayers:
        compact = strtobool(compact)
        try:
            current_map_start = MapsHistory()[0]["start"]
            if not current_map_start:
                current_map_start = datetime.now(timezone.utc).timestamp()
        except IndexError:
            logger.error("No maps information available")
            current_map_start = datetime.now(timezone.utc).timestamp()

        map_time_seconds = int(
            datetime.now(timezone.utc).timestamp() - current_map_start
        )

        players = self.get_players(compact=compact)
        fail_count = 0
        players_by_id: dict[str, GetDetailedPlayer] = {}

        all_player_info = {p["iD"]: p for p in self.get_all_player_info()}
        missing = {p[PLAYER_ID] for p in players} - all_player_info.keys()
        if missing:
            # Profile and bulk caches have different lifetimes. Recheck all
            # missing IDs in one fresh sample, never once per player.
            try:
                fresh = self.get_all_player_info(fresh=True)
            except Exception:
                logger.warning("Could not refresh incomplete player details", exc_info=True)
            else:
                all_player_info.update((p["iD"], p) for p in fresh if p["iD"] in missing)

        for player in players:
            player_id = player[PLAYER_ID]
            player_info = all_player_info.get(player_id)
            if player_info is None:
                logger.warning("Missing detailed player info for %s", player_id)
                fail_count += 1
                continue

            try:
                player_data = self._get_detailed_player_info(player_info, player)
            except Exception:
                logger.error("Failed to get info for %s", player_id)
                fail_count += 1
                player_data = default_player_info_dict()

            player_data.update(player)  # type: ignore

            if player_data["profile"]:
                player_data["map_playtime_seconds"] = min(
                    player_data["profile"]["current_playtime_seconds"], map_time_seconds
                )
            else:
                # Without a session profile the join time is unknown. A zero
                # sentinel avoids treating the whole round as observed play.
                player_data["map_playtime_seconds"] = 0

            players_by_id[player_id] = player_data

        return {
            "players": players_by_id,
            "fail_count": fail_count,
        }

    @ttl_cache(ttl=2, cache_falsy=False, cache_version="live-profiles-v2")
    def get_team_view(self, compact=False):
        compact = strtobool(compact)
        teams = {}
        detailed_players = self.get_detailed_players(compact=compact)
        players_by_id = detailed_players["players"]
        fail_count = detailed_players["fail_count"]
        commander_key = object()

        for player in players_by_id.values():
            team_name = (
                player.get("team") if player.get("team") is not None else UNASSIGNED
            )
            team = teams.setdefault(team_name, {})
            squad_key = (
                commander_key
                if get_role_unit_type(self.config.game, player.get("role")) == "commander"
                else player.get("unit_name")
            )
            squad = team.setdefault(squad_key, {})
            squad_players = squad.setdefault("players", [])
            squad_players.append(player)

        for team, squads in teams.items():
            for squad_name, squad in squads.items():
                squad["players"] = sorted(
                    squad["players"],
                    key=lambda player: (
                        ALL_ROLES_KEY_INDEX_MAP.get(player.get("role"), len(ALL_ROLES)),
                        player.get(PLAYER_ID),
                    ),
                )
                squad["type"] = self._guess_squad_type(squad)
                squad["has_leader"] = self._has_leader(squad)

                try:
                    squad["combat"] = sum(p["combat"] for p in squad["players"])
                    squad["offense"] = sum(p["offense"] for p in squad["players"])
                    squad["defense"] = sum(p["defense"] for p in squad["players"])
                    squad["support"] = sum(p["support"] for p in squad["players"])
                    squad["kills"] = sum(p["kills"] for p in squad["players"])
                    squad["deaths"] = sum(p["deaths"] for p in squad["players"])
                except Exception as e:
                    logger.exception(e)

        game = {}
        for team, squads in teams.items():
            commander = [
                squad for _, squad in squads.items() if squad["type"] == "commander"
            ]
            if not commander:
                commander = None
            else:
                commander = (
                    commander[0]["players"][0] if commander[0].get("players") else None
                )

            game[team] = {
                "squads": {
                    squad_name: squad
                    for squad_name, squad in squads.items()
                    if squad["type"] != "commander"
                },
                "commander": commander,
                "combat": sum(s["combat"] for s in squads.values()),
                "offense": sum(s["offense"] for s in squads.values()),
                "defense": sum(s["defense"] for s in squads.values()),
                "support": sum(s["support"] for s in squads.values()),
                "kills": sum(s["kills"] for s in squads.values()),
                "deaths": sum(s["deaths"] for s in squads.values()),
                "count": sum(len(s["players"]) for s in squads.values()),
            }

        return dict(fail_count=fail_count, **game)

    @ttl_cache(ttl=1)
    def get_structured_logs(
        self,
        since_min_ago: int,
        filter_action: str | None = None,
        filter_player: str | None = None,
    ) -> ParsedLogsType:
        raw = super().get_logs(since_min_ago)
        return self.parse_logs(raw, filter_action, filter_player)

    def get_admin_groups(self) -> list[str]:
        # Defined here to avoid circular imports with commands.py
        return super().get_admin_groups()

    def get_logs(
        self, since_min_ago: int, filter_: str = "", by: str = ""
    ) -> list[str]:
        """Returns raw text logs from the game server with no parsing performed

        You most likely want to use a different method/endpoint to get parsed logs.
        """

        # by is included as it's passed in as part of the API exposure
        # Defined here to avoid circular imports with commands.py
        return super().get_logs(since_min_ago=since_min_ago, filter_=filter_)

    @overload
    def get_player_ids(
        self, as_dict: Literal[False] = False
    ) -> list[tuple[str, str]]: ...

    @overload
    def get_player_ids(self, as_dict: Literal[True] = False) -> dict[str, str]: ...

    def get_player_ids(self, as_dict=False) -> dict[str, str] | list[tuple[str, str]]:
        pairs = super().get_player_id_pairs()
        return players_by_name(pairs) if as_dict else pairs

    def get_vips_count(self) -> int:
        players = self.get_player_ids()

        vips = {v[PLAYER_ID] for v in self.get_vip_ids()}
        vip_count = 0
        for _, player_id in players:
            if player_id in vips:
                vip_count += 1

        return vip_count

    def _guess_squad_type(self, squad) -> Literal[
        "armor",
        "recon",
        "commander",
        "infantry",
        "artillery",
        "mortar",
        "helicopter",
    ]:
        for player in squad.get("players", []):
            unit_type = get_role_unit_type(self.config.game, player.get("role"))
            if unit_type != "infantry":
                return unit_type

        return "infantry"

    def _has_leader(self, squad) -> bool:
        leader_roles = get_squad_leader_roles(self.config.game)
        return any(
            player.get("role") in leader_roles for player in squad.get("players", [])
        )

    @ttl_cache(ttl=60 * 60 * 24, cache_falsy=False)
    def get_player_info(self, player_id: str, can_fail=False):
        try:
            try:
                player = self._get_adapted_player_info(player_id)
            except HLLCommandError:
                return {}

            profile = rcon.steam_utils.get_steam_profile(steam_id_64=player_id)

        except (HLLCommandFailedError, ValueError):
            # TODO: What's going on here? Why do we have the `can_fail` arg even?

            # Making that debug instead of exception as it's way to spammy
            logger.exception("Can't get player info for %s", player_id)
            # logger.exception("Can't get player info for %s", player)
            return {}

        if player is None or player["iD"] != player_id:
            logger.error(
                "get_player_info('%s') returned for a different id: %s %s",
                player_id,
                player["iD"] if player else None,
                player_id,
            )
            return {}
        return {
            NAME: player["name"],
            PLAYER_ID: player_id,
            "country": profile.get("country") if profile else None,
            "steam_bans": profile.get("bans") if profile else None,
        }

    @ttl_cache(ttl=2, cache_falsy=False)
    def get_detailed_player_info(
        self, player_id: str, player: GetPlayersType | None = None
    ) -> GetDetailedPlayer:
        return self.get_uncached_detailed_player_info(player_id, player)

    def get_uncached_detailed_player_info(
        self, player_id: str, player: GetPlayersType | None = None
    ) -> GetDetailedPlayer:
        try:
            player_info = self._get_adapted_player_info(player_id)
        except HLLCommandError:
            raise HLLCommandFailedError("Player is not online")
        if player_info is None:
            raise HLLCommandFailedError(
                "Player response is invalid or player is not online"
            )
        return self._get_detailed_player_info(player_info, player)

    def _get_detailed_player_info(
        self, player_info: CanonicalPlayerInfo, player: GetPlayersType | None = None
    ) -> GetDetailedPlayer:
        player_data = parse_raw_player_info(player_info, self.config.game)
        if player is not None and "is_vip" in player:
            player_data["is_vip"] = player.get("is_vip")
        else:
            vip_player_ids = set(v[PLAYER_ID] for v in super().get_vip_ids())
            player_data["is_vip"] = player_data["player_id"] in vip_player_ids

        if player is not None and "profile" in player:
            player_data["profile"] = player.get("profile")
        else:
            profile = get_player_profile(player_data["player_id"], 1)
            player_data["profile"] = profile

        return player_data

    @ttl_cache(ttl=60 * 10)
    def get_admin_ids(self) -> list[AdminType]:
        return super().get_admin_ids()

    def add_admin(self, player_id, role, description) -> bool:
        with invalidates(Rcon.get_admin_ids):
            return super().add_admin(player_id, role, description)

    def remove_admin(self, player_id) -> bool:
        with invalidates(Rcon.get_admin_ids):
            return super().remove_admin(player_id)

    @ttl_cache(ttl=60)
    def get_perma_bans(self) -> list[GameServerBanType]:
        return [
            self._struct_ban(ban=x, type_=PERMA_BAN) for x in super().get_perma_bans()
        ]

    @ttl_cache(ttl=60)
    def get_temp_bans(self) -> list[GameServerBanType]:
        return [
            self._struct_ban(ban=x, type_=TEMP_BAN) for x in super().get_temp_bans()
        ]

    def _struct_ban(self, ban, type_) -> GameServerBanType:
        # '76561197984877751 : nickname "Dr.WeeD" banned for 2 hours on 2020.12.03-12.40.08 for "None" by admin "test"'
        # {'userId': '76561199200242461', 'userName': '', 'timeOfBanning': '2025-10-08T00:20:33.035Z', 'durationHours': 2, 'banReason': 'Test :)', 'adminName': 'Fragger'}
        # Current HLLV builds use ``username``; retain the older wire format.
        name = ban["userName"] if "userName" in ban else ban["username"]
        return {
            "type": type_,
            "name": name,
            PLAYER_ID: ban["userId"],
            # TODO FIX
            "timestamp": None,
            "ban_time": ban["timeOfBanning"],
            "reason": ban["banReason"],
            "by": ban["adminName"],
            "raw": f'{ban["userId"]} : nickname "{name}" banned for {ban["durationHours"]} hours on {datetime.fromisoformat(ban["timeOfBanning"]):%Y.%m.%d-%H.%M.%S} for "{ban["banReason"]}" by admin "{ban["adminName"]}"',
        }

    def get_bans(self) -> list[GameServerBanType]:
        check_game_access()
        try:
            return self.get_temp_bans() + self.get_perma_bans()
        except Exception:
            self.get_temp_bans.cache_clear()
            self.get_perma_bans.cache_clear()
            raise

    def get_ban(self, player_id: str) -> list[GameServerBanType]:
        """
        get all bans from player_id
        @param player_id: steam_id_64 or windows store ID of a user
        @return: a array of bans
        """
        bans = self.get_bans()
        return list(filter(lambda x: x.get(PLAYER_ID) == player_id, bans))

    # During rolling updates older workers still cache comment-only entries.
    # Isolate both fresh and stale responses until all readers use the new shape.
    @ttl_cache(ttl=60 * 5, cache_version=VIP_CACHE_VERSION)
    def get_vip_ids(self) -> list[VipIdType]:
        return self.get_live_vip_ids()

    def has_live_vip(self, player_id: str) -> bool:
        """Read game membership directly, without cache or database expirations."""
        return any(vip[PLAYER_ID] == player_id for vip in super().get_vip_ids())

    def _native_vip_member_ids(self) -> set[str]:
        """One current roster read without loading all local VIP profile records."""
        return {vip[PLAYER_ID] for vip in super().get_vip_ids()}

    def get_live_vip_ids(self) -> list[VipIdType]:
        """Read current game-server VIPs with per-server database expirations."""
        res: list[VipId] = super().get_vip_ids()
        player_dicts = []

        vip_expirations: dict[str, datetime] = {}
        eos_expirations: dict[str, datetime | None] = {}
        with enter_session() as session:
            server_number = get_server_number()
            display_names = _vip_display_names(session, self.config.game, res)

            players: list[PlayerVIP] = (
                session.query(PlayerVIP)
                .filter(PlayerVIP.server_number == server_number)
                .all()
            )
            for vip in players:
                stored_id = vip.player.player_id
                vip_expirations[stored_id] = vip.expiration
                if key := vietnam_eos_key(self.config.game, stored_id):
                    # Only infer a different spelling's expiry from a unique entitlement.
                    eos_expirations[key] = None if key in eos_expirations else vip.expiration

        for item in res:
            live_id = item[PLAYER_ID]
            deadline = vip_expirations.get(live_id)
            if deadline is None and (key := vietnam_eos_key(self.config.game, live_id)):
                deadline = eos_expirations.get(key)
            player: VipIdType = {
                PLAYER_ID: live_id,
                NAME: item["name"] or "",
                "vip_expiration": deadline,
            }
            if label := display_names.get(live_id):
                player["display_name"] = label
            player_dicts.append(player)

        return sorted(player_dicts, key=lambda d: d[NAME])

    def remove_vip(self, player_id, expected_expiration=None) -> bool:
        """Revoke this server's entitlement even if Vietnam has lost its VIP list."""
        # Expiry cleanup verifies its own live observation under the same lock.
        listed = expected_expiration is not None or self.config.game != GameEnum.HLL_VIETNAM
        return self._revoke_stored_or_live_vip(player_id, listed, expected_expiration)

    def _vietnam_vip_ids(self, eos_key: str) -> tuple[str | None, str | None]:
        # Each source may retain a different spelling of the same EOS ID.
        live = [row[PLAYER_ID] for row in super().get_vip_ids()
                if eos_vip_key(row[PLAYER_ID]) == eos_key]
        with enter_session() as session:
            stored = (
                session.query(PlayerID.player_id)
                .join(PlayerVIP, PlayerVIP.player_id_id == PlayerID.id)
                .filter(PlayerVIP.server_number == get_server_number(),
                        func.lower(PlayerID.player_id) == eos_key)
                .limit(2).all()
            )
        if len(live) > 1 or len(stored) > 1:
            raise HLLCommandFailedError("Multiple VIP entries match this EOS ID")
        return (stored[0].player_id if stored else None, live[0] if live else None)

    @serialized_vip
    def _revoke_stored_or_live_vip(self, player_id, listed, expected_expiration=None):
        live_id = player_id
        key = vietnam_eos_key(self.config.game, player_id)
        if key and (not listed or expected_expiration is not None):
            stored_id, live_id = self._vietnam_vip_ids(key)
            player_id = stored_id or key
        elif not listed and not self.has_live_vip(player_id):
            live_id = None
        if expected_expiration is not None:
            from rcon.vip_rewards.service import current_vip, expiration
            current = current_vip(self, live_id) if live_id is not None else None
            if current is None or current["vip_expiration"] is None or expiration(current["vip_expiration"]) != expiration(expected_expiration):
                return False

        with invalidates(Rcon.get_vip_ids):
            # The restore worker holds this player lock through its own DB and RCON writes.
            if live_id is not None:
                if super().remove_vip(live_id) is not True:
                    logger.warning("Game server did not confirm VIP removal for %s", player_id)
                    return False
            with enter_session() as session:
                record = (
                    session.query(PlayerVIP)
                    .join(PlayerID, PlayerVIP.player_id_id == PlayerID.id)
                    .filter(PlayerVIP.server_number == get_server_number(), PlayerID.player_id == player_id)
                    .with_for_update(of=PlayerVIP)
                    .one_or_none()
                )
                if record is not None:
                    session.delete(record)
        return True

    @serialized_vip
    def add_vip(
        self, player_id: str, description: str, expiration: str | None = None
    ) -> bool:
        """Adds VIP status on the game server and adds or updates their PlayerVIP record."""
        expiration_date = (
            INDEFINITE_VIP_DATE if expiration is None or expiration == ""
            else parse_vip_expiration(expiration)
        )
        with invalidates(Rcon.get_vip_ids):
            result = super().add_vip(player_id, description)

        if result is not True:
            return result

        server_number = get_server_number()

        # Find a player and update their expiration date if it exists or create a new record if not
        with enter_session() as session:
            player: PlayerID | None = (
                session.query(PlayerID)
                .filter(PlayerID.player_id == player_id)
                .one_or_none()
            )
            if player is None:
                # If a player has never been on the server before and their record is
                # being created from a VIP list upload, their alias will be saved with
                # whatever name is in the upload file which may have metadata in it since
                # people use the free form name field in VIP uploads to store stuff
                save_player(player_name=description, player_id=player_id)
                # Can't use a return value from save_player or it's not bound
                # to the session https://docs.sqlalchemy.org/en/20/errors.html#error-bhk3
                player = (
                    session.query(PlayerID)
                    .filter(PlayerID.player_id == player_id)
                    .one()
                )

            vip_record: PlayerVIP | None = (
                session.query(PlayerVIP)
                .filter(
                    PlayerVIP.server_number == server_number,
                    PlayerVIP.player_id_id == player.id,
                )
                .one_or_none()
            )

            if vip_record is None:
                vip_record = PlayerVIP(
                    expiration=expiration_date,
                    player_id_id=player.id,
                    server_number=server_number,
                )
                logger.info(
                    f"Added new PlayerVIP record {player.player_id=} {expiration_date=}"
                )
                session.add(vip_record)
            else:
                previous_expiration = vip_record.expiration.isoformat()
                vip_record.expiration = expiration_date
                logger.info(
                    f"Modified PlayerVIP record {player.player_id=} {vip_record.expiration} {previous_expiration=}"
                )

        return result

    def remove_all_vips(self) -> bool:
        server_number = get_server_number()
        with enter_session() as session:
            local_ids = (
                session.query(PlayerID.player_id)
                .join(PlayerVIP, PlayerVIP.player_id_id == PlayerID.id)
                .filter(PlayerVIP.server_number == server_number)
            )
            stored = {row.player_id for row in local_ids}
        listed = {vip[PLAYER_ID] for vip in super().get_vip_ids()}
        rejected = 0
        for player_id in sorted(stored | listed):
            if not self._revoke_stored_or_live_vip(player_id, player_id in listed):
                rejected += 1

        self.get_vip_ids.cache_clear()
        if rejected:
            raise HLLCommandFailedError(f"VIP removal was not confirmed for {rejected} player(s)")
        remaining_live = super().get_vip_ids()
        with enter_session() as session:
            remaining_local = session.query(PlayerVIP.id).filter_by(server_number=server_number).first()
        if remaining_live or remaining_local is not None:
            raise HLLCommandFailedError("VIP entries remain after bulk removal")
        return True

    def message_player(
        self,
        player_id: str,
        message: str = "",
        by: str = "",
        save_message: bool = False,
        player_name: str | None = None,
        reviewed_translation: bool = False,
    ) -> bool:
        if not isinstance(reviewed_translation, bool) or (
            reviewed_translation and (not isinstance(message, str) or not message.strip() or "\x00" in message)
        ):
            raise HLLCommandFailedError("Invalid reviewed translation")
        if save_message:
            from rcon.leadership_vote.storage import before_manual_action

            before_manual_action(player_id, by)
        return self._send_player_message(
            player_id, message, by, save_message, player_name,
            reviewed_translation=reviewed_translation,
        )

    def message_player_info(
        self,
        player_id: str,
        message: str,
        by: str,
        player_name: str | None = None,
    ) -> bool:
        """Internal information delivery: keep the audit, not an admin takeover.

        Deliberately separate from the exposed message_player endpoint so clients
        cannot reclassify manual warnings using a new request parameter or actor.
        """
        return self._send_player_message(player_id, message, by, True, player_name)

    def _send_player_message(
        self,
        player_id: str,
        message: str,
        by: str,
        save_message: bool,
        player_name: str | None,
        *,
        reviewed_translation: bool = False,
    ) -> bool:
        from rcon.player_messages import localize_payload, render as render_player, dispatch
        # A reviewed body might itself equal a different stored template. Keep
        # headers, footers, dispatch, takeover and action history unchanged.
        localized = message if reviewed_translation else localize_payload(
            player_id, message, ['MESSAGE', 'REASON'], player_name, by
        )
        message = str(localized)
        config = RconServerSettingsUserConfig.load_from_db()
        if config.message_enhancements.enabled:
            message_header: str = config.message_enhancements.message_header
            message_header = render_player('messages.message_header',message_header,player_id=player_id)
            if message_header:
                message = f"{message_header}\n\n{message}"
            message_footer: str = config.message_enhancements.message_footer
            message_footer = render_player('messages.message_footer',message_footer,player_id=player_id)
            # append to message if not empty. separate with blank line.
            if message_footer:
                message = f"{message}\n\n{message_footer}"

        res = dispatch(player_id,'message',localized,message,lambda:super(Rcon,self).message_player(player_id,message))
        if save_message and res:
            safe_save_player_action(
                player_id=player_id,
                player_name=player_name,
                action_type=PlayerActionState.MESSAGE,
                reason=message,
                by=by,
            )
        return res

    @ttl_cache(ttl=2, cache_falsy=False)
    def get_gamestate(self) -> GameStateType:
        """
        Returns player counts, team scores, remaining match time and current/next map

        Players: Allied: 0 - Axis: 1
        Score: Allied: 2 - Axis: 2
        Remaining Time: 0:11:51
        Map: foy_warfare
        Next Map: stmariedumont_warfare"""
        with invalidates_for(
            Rcon.team_sizes,
            Rcon.get_team_objective_scores,
            Rcon.get_round_time_remaining,
        ):
            return super().get_gamestate()

    @ttl_cache(ttl=2, cache_falsy=False)
    def team_sizes(self) -> tuple[int, int]:
        """Returns the number of allied/axis players respectively"""
        result = self.get_gamestate()

        return result["num_allied_players"], result["num_axis_players"]

    @ttl_cache(ttl=2, cache_falsy=False)
    def get_team_objective_scores(self) -> tuple[int, int]:
        """Returns the number of objectives held by the allied/axis team respectively"""
        result = self.get_gamestate()

        return result["allied_score"], result["axis_score"]

    @ttl_cache(ttl=2, cache_falsy=False)
    def get_round_time_remaining(self) -> float:
        """Returns the amount of time left in the round as seconds"""
        result = self.get_gamestate()
        return result["time_remaining"].total_seconds()

    @ttl_cache(ttl=60)
    def get_next_map(self) -> Layer:
        """Return the next map in the rotation as determined by the gameserver through the gamestate command"""
        # On initialization this is set to UNKNOWN_MAP_NAME and isn't updated until the first time
        # get_gamestate is called, so refresh it to make sure it is always correct
        # especially because the next map can change due to map rotation changes
        self.get_gamestate()

        return self.next_map

    def set_map(self, map_name: str) -> None:
        with invalidates(Rcon.get_map, Rcon.get_next_map):
            super().set_map(map_name)

    @ttl_cache(ttl=10)
    def get_map(self) -> Layer:
        current_map = super().get_map()
        if not self.map_regexp.match(current_map):
            raise HLLCommandFailedError("Server returned wrong data")

        self.current_map = current_map

        return self.current_map

    @ttl_cache(ttl=60 * 10)
    def get_map_shuffle_enabled(self) -> bool:
        return super().get_map_shuffle_enabled()

    def set_map_shuffle_enabled(self, enabled: bool) -> None:
        with invalidates(
            Rcon.get_map_sequence,
            Rcon.get_map_shuffle_enabled,
            Rcon.get_next_map,
        ):
            return super().set_map_shuffle_enabled(enabled)

    @ttl_cache(ttl=60 * 30)
    def get_name(self) -> str:
        name = super().get_name()
        if len(name) > self.MAX_SERV_NAME_LEN:
            raise HLLCommandFailedError("Server returned wrong data")
        return name

    @ttl_cache(ttl=60 * 10)
    def get_team_switch_cooldown(self) -> int:
        return int(super().get_team_switch_cooldown())

    def set_team_switch_cooldown(self, minutes: int) -> bool:
        with invalidates_for(Rcon.get_team_switch_cooldown):
            return super().set_team_switch_cooldown(minutes)

    @ttl_cache(ttl=60 * 10)
    def get_autobalance_threshold(self) -> int:
        return int(super().get_autobalance_threshold())

    def set_autobalance_threshold(self, max_diff: int) -> bool:
        with invalidates_for(Rcon.get_autobalance_threshold):
            return super().set_autobalance_threshold(max_diff)

    @ttl_cache(ttl=60 * 10)
    def get_idle_autokick_time(self) -> int:
        return int(super().get_idle_autokick_time())

    def set_idle_autokick_time(self, minutes) -> bool:
        with invalidates_for(Rcon.get_idle_autokick_time):
            return super().set_idle_autokick_time(minutes)

    @ttl_cache(ttl=60 * 10)
    def get_max_ping_autokick(self) -> int:
        return int(super().get_max_ping_autokick())

    def set_max_ping_autokick(self, max_ms) -> bool:
        with invalidates_for(Rcon.get_max_ping_autokick):
            return super().set_max_ping_autokick(max_ms)

    @ttl_cache(ttl=60 * 10)
    def get_queue_length(self) -> int:
        return int(super().get_queue_length())

    def set_queue_length(self, value: int) -> bool:
        with invalidates_for(Rcon.get_queue_length):
            # Read the game server, not the ten-minute UI cache. Reapplying an
            # unchanged reservation/queue setting needlessly touches admission.
            current = super().get_queue_length()
            if type(current) is not int or current < 0:
                raise HLLCommandFailedError("Invalid live queue capacity; not changing it")
            if current == value:
                logger.debug("Queue length already %s; skipping write", value)
                return True
            return super().set_queue_length(value)

    @ttl_cache(ttl=60 * 10)
    def get_vip_slots_num(self) -> int:
        return int(super().get_vip_slots_num())

    def set_vip_slots_num(self, value: int) -> bool:
        with invalidates_for(Rcon.get_vip_slots_num):
            current = super().get_vip_slots_num()
            if type(current) is not int or current < 0:
                raise HLLCommandFailedError("Invalid live VIP reservation; not changing it")
            if current == value:
                logger.debug("VIP slots already %s; skipping write", value)
                return True
            return super().set_vip_slots_num(value)

    def get_welcome_message(self):
        red = get_redis_client()
        msg: bytes = red.get("WELCOME_MESSAGE")  # type: ignore
        if msg:
            return msg.decode()

        # JSON can't serialize bytes and the welcome messgae
        # can be set to an empty string
        if msg == b"":
            msg = None

        return msg

    def set_welcome_message(self, message: str) -> str:
        """Set the in game welcome (rules) message and return the previous message if set"""
        from rcon.broadcast import format_message

        try:
            formatted = format_message(self, message)
        except Exception:
            logger.exception("Unable to format message")
            formatted = message

        prev: bytes | None = None
        try:
            red = get_redis_client()
            prev = red.set("WELCOME_MESSAGE", message, get=True)  # type: ignore
        except Exception:
            logger.exception("Can't save message in redis: %s", message)

        super().set_welcome_message(formatted)
        return prev.decode() if prev else ""

    def get_broadcast_message(self) -> str | bytes | None:
        """Returns the current broadcast message if the cache is set

        There is no RCON command to get the current broadcast message so it can only
        be retrieved if it was set by CRCON and the cache has not expired
        """
        red = get_redis_client()
        msg: str | bytes | None = red.get("BROADCAST_MESSAGE")  # type: ignore
        if isinstance(msg, bytes):
            return msg.decode()
        if isinstance(msg, str):
            return msg
        return msg

    def set_broadcast(self, message: str) -> str:
        """Set the in game broadcast message and return the previous message if set"""
        from rcon.broadcast import format_message

        try:
            formatted = format_message(self, message)
        except Exception:
            logger.exception("Unable to format message")
            formatted = message

        return self._send_rendered_broadcast(formatted, cached_text=message)

    def _send_rendered_broadcast(self, formatted: str, *, cached_text: str) -> str:
        # ServerCtl.exchange raises unless the game server acknowledges this
        # request with status 200. Cache only the successfully set message.
        super().set_broadcast(formatted)
        prev: str | bytes | None = None
        try:
            red = get_redis_client()
            prev = red.set("BROADCAST_MESSAGE", cached_text, ex=60 * 30, get=True)  # type: ignore
        except Exception:
            logger.exception("Cannot cache acknowledged broadcast")

        return prev.decode(errors="replace") if isinstance(prev, bytes) else (prev or "")

    @ttl_cache(ttl=5)
    def get_slots(self) -> SlotsType:
        """Return the current number of connected players and max players allowed"""
        return super().get_slots()

    @ttl_cache(ttl=5, cache_falsy=False)
    def get_status(self) -> StatusType:
        config = RconServerSettingsUserConfig.load_from_db()
        slots = self.get_slots()
        current_players = slots["current_players"]
        max_players = slots["max_players"]
        return {
            "name": self.get_name(),
            "map": self.get_gamestate()["current_map"],
            "current_players": current_players,
            "max_players": max_players,
            "short_name": config.short_name,
            "server_number": int(get_server_number()),
            "game": self.game_profile.game.value,
            "supported_game_modes": sorted(
                mode.value for mode in self.game_profile.supported_game_modes
            ),
            "game_capabilities": {
                "match_timer_modes": sorted(
                    mode.value for mode in self.game_profile.match_timer_modes
                ),
                "warmup_timer_modes": sorted(
                    mode.value for mode in self.game_profile.warmup_timer_modes
                ),
                "sector_layout": self.game_profile.sector_layout.as_dict(),
            },
        }

    # Server updates can add layers while RCON stays running. Also bypass old
    # serialized catalogues so their inferred map metadata does not survive an upgrade.
    @ttl_cache(ttl=60 * 5, cache_version="map-catalogue-v2")
    def get_maps(self) -> list[Layer]:
        return [self.game_profile.parse_layer(m) for m in super().get_maps()]

    # TODO: fix typing
    def get_server_settings(self):
        settings = {}
        for name, type_ in self.settings:
            try:
                settings[name] = type_(getattr(self, f"get_{name}")())
            except:
                logger.exception("Failed to retrieve settings %s", name)
                raise
        return settings

    @staticmethod
    def _extract_time(raw_timestamp: str) -> datetime:
        """Parse a unix timestamp to a UTC Python datetime"""
        try:
            return datetime.fromtimestamp(int(raw_timestamp), tz=UTC)
        except (ValueError, TypeError) as e:
            raise ValueError(f"Time {raw_timestamp} is not a valid integer") from e

    @ttl_cache(ttl=60 * 10)
    def get_profanities(self) -> list[str]:
        return super().get_profanities()

    @ttl_cache(ttl=60 * 10)
    def get_autobalance_enabled(self) -> bool:
        return super().get_autobalance_enabled()

    @ttl_cache(ttl=60 * 10)
    def get_votekick_enabled(self) -> bool:
        return super().get_votekick_enabled()

    @ttl_cache(ttl=60 * 10)
    def get_votekick_thresholds(self) -> list[list[int]]:
        return super().get_votekick_thresholds()

    def set_autobalance_enabled(self, value: bool) -> bool:
        with invalidates(self.get_autobalance_enabled):
            return super().set_autobalance_enabled(value)

    def set_votekick_enabled(self, value: bool) -> bool:
        with invalidates(self.get_votekick_enabled):
            return super().set_votekick_enabled(value)

    def set_votekick_thresholds(self, threshold_pairs: list[tuple[int, int]]):
        with invalidates(self.get_votekick_thresholds):
            flattened = [str(val) for val in chain.from_iterable(threshold_pairs)]
            super().set_votekick_thresholds(",".join(flattened))

    def reset_votekick_thresholds(self) -> bool:
        with invalidates(self.get_votekick_thresholds):
            return super().reset_votekick_thresholds()

    def set_profanities(self, profanities: list[str]) -> list[str]:
        current = self.get_profanities()
        with invalidates(self.get_profanities):
            removed = set(current) - set(profanities)
            added = set(profanities) - set(current)
            if removed:
                self.unban_profanities(list(removed))
            if added:
                self.ban_profanities(list(added))

        return profanities

    def unban_profanities(self, profanities: list[str]) -> bool:
        if not isinstance(profanities, list):
            profanities = [profanities]
        with invalidates(self.get_profanities):
            return super().unban_profanities(",".join(profanities))

    def ban_profanities(self, profanities: list[str]) -> bool:
        if not isinstance(profanities, list):
            profanities = [profanities]
        with invalidates(self.get_profanities):
            return super().ban_profanities(",".join(profanities))

    def punish(
        self, player_id: str, reason: str, by: str, player_name: str | None = None
    ) -> bool:
        from rcon.leadership_vote.storage import before_manual_action
        before_manual_action(player_id, by)
        from rcon.player_messages import localize_payload, dispatch
        reason = localize_payload(player_id,reason,['REASON'],player_name,by)
        res = dispatch(player_id,'punish',reason,reason,lambda:super(Rcon,self).punish(player_id,reason))
        if res:
            safe_save_player_action(
                player_id=player_id,
                player_name=player_name,
                action_type=PlayerActionState.PUNISH,
                reason=reason,
                by=by,
            )
        return res

    def switch_player_now(self, player_id: str) -> bool:
        from rcon.leadership_vote.storage import before_manual_action
        before_manual_action(player_id)
        return self._switch_forced(player_id, lambda: super(Rcon, self).switch_player_now(player_id))

    def _switch_forced(self, player_id, command, on_death=False):
        from rcon.vip_rewards.hooks import finish_forced, mark_forced
        marker = mark_forced(player_id, on_death=on_death) if on_death else mark_forced(player_id)
        try:
            result = command()
        except Exception:
            # An unknown outcome may have executed; preserve the marker.
            try:
                finish_forced(player_id, marker)
            except Exception:
                logger.exception("Could not record an uncertain forced switch")
            raise
        try:
            finish_forced(player_id, marker, rejected=result is False)
        except Exception:
            # The command has already completed; never turn a bookkeeping
            # failure into a reason for callers to replay a side effect.
            logger.exception("Could not finalize a forced switch marker")
        return result

    def switch_volunteer_now(self, player_id: str) -> bool:
        """Internal autobalancer path for an explicitly registered volunteer."""
        from rcon.leadership_vote.storage import before_manual_action
        before_manual_action(player_id)
        return super().switch_player_now(player_id)

    def remove_player_from_squad(self, player_id: str, reason: str) -> bool:
        from rcon.leadership_vote.storage import before_manual_action
        before_manual_action(player_id)
        return super().remove_player_from_squad(player_id, reason)

    def disband_squad(self, team_index: int, squad_index: int, reason: str) -> None:
        from rcon.leadership_vote.storage import before_manual_action
        # Native numeric squad indexes are not stable player/seat identities.
        # Conservatively stop this server's open procedures before restructuring.
        before_manual_action(None, all_targets=True)
        return super().disband_squad(team_index, squad_index, reason)

    def switch_player_on_death(self, player_id, by) -> bool:
        from rcon.leadership_vote.storage import before_manual_action
        before_manual_action(player_id, by)
        return self._switch_forced(
            player_id, lambda: super(Rcon, self).switch_player_on_death(player_id), on_death=True
        )

    def kick(self, player_id: str, reason, by, player_name: str | None = None) -> bool:
        from rcon.leadership_vote.storage import before_manual_action
        before_manual_action(player_id, by)
        from rcon.player_messages import localize_payload, dispatch
        reason = localize_payload(player_id,reason,['REASON'],player_name,by)
        with invalidates(Rcon.get_players):
            res = dispatch(player_id,'kick',reason,reason,lambda:super(Rcon,self).kick(player_id,reason))

        if res:
            safe_save_player_action(
                player_id=player_id,
                player_name=player_name,
                action_type=PlayerActionState.KICK,
                reason=reason,
                by=by,
            )
        return res

    def temp_ban(
        self,
        player_id: str,
        duration_hours: int = 2,
        reason: str = "",
        by: str = "",
        player_name: str | None = None,
    ) -> bool:
        from rcon.leadership_vote.storage import before_manual_action
        before_manual_action(player_id, by)
        from rcon.player_messages import localize_payload, dispatch
        reason = localize_payload(player_id,reason,['REASON'],player_name,by)
        with player_ban_lock(player_id), invalidates(Rcon.get_players, Rcon.get_temp_bans):
            res = dispatch(player_id,'temp_ban',reason,reason,lambda:super(Rcon,self).temp_ban(player_id,duration_hours,reason,admin_name=by))

        if res:
            safe_save_player_action(
                player_id=player_id,
                player_name=player_name,
                action_type=PlayerActionState.TEMPBAN,
                reason=reason,
                by=by,
            )
        return res

    def remove_temp_ban(self, player_id: str) -> bool:
        """Remove a temp ban by player ID or game server ban log"""
        with invalidates(Rcon.get_temp_bans):
            return super().remove_temp_ban(player_id)

    def remove_perma_ban(self, player_id: str) -> bool:
        """Remove a perma ban by ban log. Note that a player ID is a valid ban log."""
        with invalidates(Rcon.get_perma_bans):
            return super().remove_perma_ban(player_id)

        return False

    def perma_ban(
        self, player_id: str, reason="", by="", player_name: str | None = None
    ) -> bool:
        from rcon.leadership_vote.storage import before_manual_action
        before_manual_action(player_id, by)
        from rcon.player_messages import localize_payload, dispatch
        reason = localize_payload(player_id,reason,['REASON'],player_name,by)
        with player_ban_lock(player_id), invalidates(Rcon.get_players, Rcon.get_perma_bans):
            res = dispatch(player_id,'perma_ban',reason,reason,lambda:super(Rcon,self).perma_ban(player_id,reason,admin_name=by))

        if res:
            safe_save_player_action(
                player_id=player_id,
                player_name=player_name,
                action_type=PlayerActionState.PERMABAN,
                reason=reason,
                by=by,
            )
        return res

    @ttl_cache(60 * 5)
    def get_map_rotation(self) -> GetMapRotation:
        map_rotation = super().get_map_rotation()
        map_sequence = super().get_map_sequence()
        map_rotation_list = map_rotation["maps"]

        maps: list[Layer] = []
        for map_ in map_rotation_list:
            if not self.map_regexp.match(map_):
                raise HLLCommandFailedError("Server returned wrong data")

            maps.append(self.game_profile.parse_layer(map_))

        # Sequence indices address the sequence, not the rotation. A repeated
        # layer cannot be mapped reliably between differently ordered lists.
        rotation_ids = [name.rsplit("/", 1)[-1] for name in map_rotation_list]
        sequence_ids = [name.rsplit("/", 1)[-1] for name in map_sequence["maps"]]
        sequence_current = map_sequence["current_index"]
        current_map_index = next_map_index = None
        if isinstance(sequence_current, int) and 0 <= sequence_current < len(sequence_ids):
            sequence_next = (sequence_current + 1) % len(sequence_ids)

            def rotation_index(sequence_index):
                if rotation_ids == sequence_ids:
                    return sequence_index
                matches = [i for i, name in enumerate(rotation_ids)
                           if name == sequence_ids[sequence_index]]
                return matches[0] if len(matches) == 1 else None

            current_map_index = rotation_index(sequence_current)
            next_map_index = rotation_index(sequence_next)

        return {
            "maps": maps,
            "current_index": current_map_index,
            "next_index": next_map_index,
        }

    @ttl_cache(60 * 5)
    def get_map_sequence(self) -> GetMapSequence:
        s = super().get_map_sequence()
        l = s["maps"]

        maps: list[Layer] = []
        for map_ in l:
            if not self.map_regexp.match(map_):
                raise HLLCommandFailedError("Server returned wrong data")

            maps.append(self.game_profile.parse_layer(map_))
        s["maps"] = maps
        return s

    def add_map_to_rotation(
        self,
        map_name: str,
        after_map_name: str | None = None,
    ) -> None:
        with invalidates(
            Rcon.get_map_rotation,
            Rcon.get_map_sequence,
            Rcon.get_next_map,
        ):
            return super().add_map_to_rotation(map_name, after_map_name)

    def add_map_to_rotation_at_index(
        self,
        map_name: str,
        map_index: int,
    ) -> None:
        rotation = self.get_map_rotation()["maps"]
        if map_index < 0:
            map_index = len(rotation) + map_index + 1
        if not 0 <= map_index <= len(rotation):
            raise ValueError("Map rotation insertion index is out of range")

        with invalidates(
            Rcon.get_map_rotation,
            Rcon.get_map_sequence,
            Rcon.get_next_map,
        ):
            return super().add_map_to_rotation_at_index(map_name, map_index)

    def remove_map_from_rotation(self, map_name: str):
        with invalidates(
            Rcon.get_map_rotation, Rcon.get_map_sequence, Rcon.get_next_map
        ):
            return super().remove_map_from_rotation(map_name)

    def remove_map_from_rotation_at_index(self, map_index: int):
        rotation = self.get_map_rotation()["maps"]
        if map_index < 0:
            map_index = len(rotation) + map_index
        if not 0 <= map_index < len(rotation):
            raise ValueError("Map rotation removal index is out of range")

        with invalidates(
            Rcon.get_map_rotation, Rcon.get_map_sequence, Rcon.get_next_map
        ):
            return super().remove_map_from_rotation_at_index(map_index)

    def remove_maps_from_rotation(self, map_names: list[str]):
        with invalidates(
            Rcon.get_map_rotation, Rcon.get_map_sequence, Rcon.get_next_map
        ):
            for map_name in map_names:
                super().remove_map_from_rotation(map_name)

    def add_maps_to_rotation(self, map_names: list[str]) -> list[dict[str, str | int]]:
        """Append maps and return each server-confirmed insertion.

        A failure may follow a partial change or an uncertain response; report
        the observed rotation so callers can inspect it before trying again.
        """
        if not isinstance(map_names, list):
            raise ValueError("Map names must be a list")
        if not map_names:
            return []
        map_names = list(map_names)
        rotation = self.get_map_rotation()["maps"]
        previous = [layer.id for layer in rotation]
        _validate_map_replacement(map_names, super().get_maps())
        results = []
        with invalidates(
            Rcon.get_map_rotation, Rcon.get_map_sequence, Rcon.get_next_map
        ):
            for map_index, map_name in enumerate(map_names, start=len(rotation)):
                try:
                    super().add_map_to_rotation_at_index(map_name, map_index)
                except Exception as exc:
                    _raise_map_replacement_error(
                        "rotation", previous, map_names,
                        f"adding {map_name!r} at index {map_index}",
                        super().get_map_rotation, exc,
                    )
                results.append({"map_name": map_name, "index": map_index, "status": "confirmed"})

        return results

    def set_map_rotation(self, map_names: list[str]):
        if not map_names:
            raise HLLCommandFailedError("Empty rotation")

        map_names = list(map_names)
        logger.info("Apply map rotation %s", map_names)

        rotation = self.get_map_rotation()["maps"]
        rotation_size = len(rotation)

        with invalidates(
            Rcon.get_map_rotation, Rcon.get_next_map, Rcon.get_map_sequence
        ):
            # Do nothing if rotations are the same
            current_map_names = [map_.id for map_ in rotation]
            logger.info("Current rotation: %s", current_map_names)
            if map_names == current_map_names:
                logger.debug("Map rotation is the same, nothing to do")
                return

            _validate_map_replacement(map_names, super().get_maps())

            # Keep the existing rotation while the replacement is appended.
            # An invalid new entry must not first erase the old entries.
            phase = "adding replacement"
            try:
                for i, map_name in enumerate(map_names, rotation_size):
                    super().add_map_to_rotation_at_index(map_name, i)
                phase = "removing previous entries"
                for _ in range(rotation_size):
                    super().remove_map_from_rotation_at_index(0)
            except Exception as exc:
                _raise_map_replacement_error(
                    "rotation", current_map_names, map_names, phase,
                    super().get_map_rotation, exc,
                )

    def add_map_to_sequence_at_index(self, map_name: str, map_index: int) -> None:
        sequence = self.get_map_sequence()["maps"]
        if map_index < 0:
            map_index = len(sequence) + map_index + 1
        if not 0 <= map_index <= len(sequence):
            raise ValueError("Map sequence insertion index is out of range")

        with invalidates(
            Rcon.get_map_sequence,
            Rcon.get_map_rotation,
            Rcon.get_next_map,
        ):
            return super().add_map_to_sequence_at_index(map_name, map_index)

    def remove_map_from_sequence_at_index(self, map_index: int) -> None:
        sequence = self.get_map_sequence()["maps"]
        if map_index < 0:
            map_index = len(sequence) + map_index
        if not 0 <= map_index < len(sequence):
            raise ValueError("Map sequence removal index is out of range")

        with invalidates(
            Rcon.get_map_sequence,
            Rcon.get_map_rotation,
            Rcon.get_next_map,
        ):
            return super().remove_map_from_sequence_at_index(map_index)

    def move_map_in_sequence(self, current_index: int, new_index: int) -> None:
        sequence_size = len(self.get_map_sequence()["maps"])
        if not 0 <= current_index < sequence_size:
            raise ValueError("Current map sequence index is out of range")
        if not 0 <= new_index < sequence_size:
            raise ValueError("New map sequence index is out of range")
        if current_index == new_index:
            return

        with invalidates(
            Rcon.get_map_sequence,
            Rcon.get_map_rotation,
            Rcon.get_next_map,
        ):
            return super().move_map_in_sequence(current_index, new_index)

    def set_map_sequence(self, map_names: list[str]) -> None:
        """Replace the complete sequence with validated, cache-safe operations.

        The game protocol offers add/remove/move primitives but no atomic
        replace. Keep the existing sequence until the replacement is appended.
        """
        if not map_names:
            raise HLLCommandFailedError("Empty map sequence")

        requested = list(map_names)
        sequence = self.get_map_sequence()["maps"]
        current = [map_.id for map_ in sequence]
        if requested == current:
            return

        _validate_map_replacement(requested, super().get_maps())

        with invalidates(
            Rcon.get_map_sequence,
            Rcon.get_map_rotation,
            Rcon.get_next_map,
        ):
            phase = "adding replacement"
            try:
                for index, map_name in enumerate(requested, start=len(sequence)):
                    super().add_map_to_sequence_at_index(map_name, index)
                phase = "removing previous entries"
                for _ in sequence:
                    super().remove_map_from_sequence_at_index(0)
            except Exception as exc:
                _raise_map_replacement_error(
                    "sequence", current, requested, phase,
                    super().get_map_sequence, exc,
                )

    def get_objective_rows(self) -> List[List[str]]:
        return super().get_objective_rows()

    def set_game_layout(
        self,
        objectives: Sequence[str | int | None],
        random_constraints: GameLayoutRandomConstraints = GameLayoutRandomConstraints(
            0
        ),
    ):
        if len(objectives) != 5:
            raise ValueError("5 objectives must be provided")

        obj_rows = self.get_objective_rows()
        parsed_objs: list[str] = []
        for row, (obj, obj_row) in enumerate(zip(objectives, obj_rows)):
            if isinstance(obj, str):
                # Verify whether the objective exists, or if it can be logically determined
                if obj in obj_row:
                    parsed_objs.append(obj)
                elif obj in ("left", "top"):
                    parsed_objs.append(obj_row[0])
                elif obj in ("center", "mid"):
                    parsed_objs.append(obj_row[1])
                elif obj in ("right", "bottom"):
                    parsed_objs.append(obj_row[2])
                else:
                    raise ValueError(
                        "Objective %s does not exist in row %s" % (obj, row)
                    )

            elif isinstance(obj, int):
                # Use index of the objective
                if not (0 <= obj <= 2):
                    raise ValueError(
                        "Objective index %s is out of range 0-2 in row %s"
                        % (obj, row + 1)
                    )
                parsed_objs.append(obj_row[obj])

            elif obj is None:
                # Choose randomly
                if random_constraints:
                    # Sort later
                    parsed_objs.append(None)
                else:
                    # No constraints, no need for a special algorithm
                    parsed_objs.append(random.choice(obj_row))

        # Special algorithm to apply randomness with constraints. Prioritizes rows with already
        # determined neighbors to avoid conflicts in situations with two neighbors.
        while None in parsed_objs:
            # If no rows are predetermined, determine the middle row first
            if all(obj is None for obj in parsed_objs):
                parsed_objs[2] = random.choice(obj_rows[2])

            for row, obj in enumerate(parsed_objs):
                # Skip if row is already determined
                if obj is not None:
                    continue

                # Get the indices of the objectives of neighboring rows, if they are already determined
                neighbors = []
                if row > 0 and parsed_objs[row - 1] is not None:
                    neighbors.append(obj_rows[row - 1].index(parsed_objs[row - 1]))
                if row < 4 and parsed_objs[row + 1] is not None:
                    neighbors.append(obj_rows[row + 1].index(parsed_objs[row + 1]))

                # Skip this row for now if neither of its neighbors had their objective determined yet
                if not neighbors:
                    continue

                # Create a list of available objectives
                obj_row = obj_rows[row]
                obj_choices = obj_row.copy()
                for neighbor_idx in neighbors:
                    # Apply constraints
                    if random_constraints & GameLayoutRandomConstraints.ALWAYS_ADJACENT:
                        # Cannot have two objectives follow each other up on opposite sides of the map
                        if neighbor_idx == 0:
                            obj_choices[2] = None
                        elif neighbor_idx == 2:
                            obj_choices[0] = None
                    if random_constraints & GameLayoutRandomConstraints.ALWAYS_DIAGONAL:
                        # Cannot have two objectives in a straight row
                        obj_choices[neighbor_idx] = None

                # Pick an objective. If none are viable, discard constraints.
                parsed_objs[row] = random.choice(
                    [c for c in obj_choices if c is not None] or obj_row
                )

        result = super().set_game_layout(parsed_objs)
        # A rejected request must never become the next round's layout.
        get_redis_client().set(
            "GAME_LAYOUT", json.dumps(GameLayout(requested=objectives, set=parsed_objs))
        )
        return result

    @staticmethod
    def parse_log_line(raw_line: str) -> StructuredLogLineType:
        """Parse a single raw RCON log event or raise a ValueError"""

        player: str | None = None
        player2: str | None = None
        player_id_1: str | None = None
        player_id_2: str | None = None
        weapon: str | None = None
        action: str | None = None
        content: str = raw_line
        sub_content: str | None = None

        if raw_line.startswith("KILL") or raw_line.startswith("TEAM KILL"):
            # KILL: Muctar(Axis/71234567891234567) -> Chris(Allies/71234567891234576) with GEWEHR 43
            # TEAM KILL: SonofJack(Allies/71234567891234567) -> Joseph Cannon(Allies/71234567891234576) with M1 GARAND
            action, content = raw_line.split(": ", 1)
            if match := re.match(Rcon.kill_teamkill_pattern, content):
                player, player_id_1, player2, player_id_2, weapon = match.groups()
            else:
                raise ValueError(f"Unable to parse line: {raw_line}")
        elif raw_line.startswith("DISCONNECTED") or raw_line.startswith("CONNECTED"):
            action, name_and_player_id = raw_line.split(" ", 1)
            name_and_player_id = name_and_player_id.strip()
            if match := re.match(Rcon.connect_disconnect_pattern, name_and_player_id):
                player, player_id_1 = match.groups()
                content = name_and_player_id
            elif action == "DISCONNECTED" and (
                match := Rcon.nameless_disconnect_pattern.fullmatch(name_and_player_id)
            ):
                # HLL and HLL-V can report a session end with only the native ID.
                player_id_1 = match[1]
                content = name_and_player_id
            elif name_and_player_id == "()":
                # HLL: Vietnam can emit an anonymous disconnect event. Keep it
                # as a structured log so the duplicate guard consumes it, but
                # leave identity fields empty for hooks to handle safely.
                content = name_and_player_id
            else:
                raise ValueError(f"Unable to parse line: {raw_line}")
        elif raw_line.startswith("CHAT"):
            # CHAT[Team][Azure(Allies/71234567891234567)]: supply truck bot hq for nodes
            # CHAT[Unit][dominguez1987(Axis/71234567891234567)]: back
            if match := Rcon.chat_regexp.match(raw_line):
                scope, player, side, player_id_1, sub_content = match.groups()
                action = f"CHAT[{side}][{scope}]"
                content = f"{player}: {sub_content} ({player_id_1})"
        elif raw_line.upper().startswith("TEAMSWITCH"):
            # TEAMSWITCH Plebs_23 (Axis > None)
            # TEAMSWITCH SupremeOneechan (None > Allies)
            action = "TEAMSWITCH"
            if match := re.match(Rcon.teamswitch_pattern, raw_line):
                player, sub_content = match.groups()
            else:
                raise ValueError(f"Unable to parse line: {raw_line}")
        elif raw_line.startswith("KICK") or raw_line.startswith("BAN"):
            if match := re.match(Rcon.kick_ban_pattern, raw_line):
                _action, player, sub_content, type_ = match.groups()
            else:
                raise ValueError(f"Unable to parse line: {raw_line}")

            if type_ == "PERMANENTLY":
                type_ = "PERMA BANNED"
            elif type_ == "YOU":
                type_ = "IDLE"
            elif type_ == "Host":
                type_ = ""
            elif type_ == "Anti-Cheat":
                type_ = "ANTI-CHEAT"
            elif type_ == "KICKED":
                type_ = "KICKED"
            elif type_ == "BANNED":
                type_ = "BANNED"
            else:
                type_ = "MISC"

            action = f"ADMIN {type_}".strip()

            if "FOR TEAM KILLING" in raw_line:
                action = f"TK AUTO {type_}"

            # Reconstruct the log line without the newlines and tack on the trailing ] we lose
            content = f"{_action}: [{player}] {sub_content}"
            if content[-1] != "]":
                content += "]"
                sub_content = sub_content + "]" if sub_content else ""
        elif raw_line.startswith("VOTE"):
            action = "VOTE"

            _, sub_content = raw_line.split("VOTESYS: ", 1)
            content = sub_content

            # VOTESYS: Player [Dingbat252] voted [PV_Favour] for VoteID[2]
            if match := re.match(Rcon.vote_pattern, raw_line):
                player = match.groups()[0]
            # VOTESYS: Player [NoodleArms] Started a vote of type (PVR_Kick_Abuse) against [buscÃ´O-sensei]. VoteID: [2]
            elif match := re.match(
                Rcon.vote_started_pattern,
                raw_line,
            ):
                action = "VOTE STARTED"
                player, player2 = match.groups()
            # VOTESYS: Vote [2] completed. Result: PVR_Passed
            elif match := re.match(Rcon.vote_complete_pattern, raw_line):
                action = "VOTE COMPLETED"
            # VOTESYS: Vote [1] expired before completion.
            elif match := re.match(Rcon.vote_expired_pattern, raw_line):
                action = "VOTE EXPIRED"
            # VOTESYS: Vote Kick {buscÃ´O-sensei} successfully passed. [For: 2/1 - Against: 0]
            elif match := re.match(Rcon.vote_passed_pattern, raw_line):
                action = "VOTE PASSED"
                content, player, sub_content = match.groups()
            else:
                raise ValueError(f"Unable to parse line: {raw_line}")

        elif raw_line.upper().startswith("PLAYER"):
            # Player [Fachi (71234567891234567)] Entered Admin Camera
            action = "CAMERA"
            _, content = raw_line.split(" ", 1)

            if match := re.match(Rcon.camera_pattern, content):
                player, player_id_1, sub_content = match.groups()
            else:
                raise ValueError(f"Unable to parse line: {raw_line}")

        elif raw_line.upper().startswith("MATCH START"):
            # MATCH START UTAH BEACH WARFARE
            action = "MATCH START"
            _, sub_content = raw_line.split("MATCH START ")
            content = raw_line
        elif raw_line.upper().startswith("MATCH ENDED"):
            # MATCH ENDED `Kharkov WARFARE` ALLIED (0 - 5) AXIS
            action = "MATCH ENDED"
            _, sub_content = raw_line.split("MATCH ENDED ")
        elif raw_line.upper().startswith("MESSAGE"):
            action = "MESSAGE"
            raw_line = raw_line.replace("\n", " ")
            content = raw_line
            if match := re.match(Rcon.message_pattern, raw_line):
                player, player_id_1, message_content = match.groups()
                content = f"{player}({player_id_1}): {message_content}"
                sub_content = message_content
            else:
                raise ValueError(f"Unable to parse line: {raw_line}")

        if action is None:
            raise ValueError(f"Unknown type line: '{raw_line}'")

        return {
            "action": action,
            "player_name_1": player,
            "player_id_1": player_id_1,
            "player_name_2": player2,
            "player_id_2": player_id_2,
            "weapon": weapon,
            "message": content,
            "sub_content": sub_content,
        }

    @staticmethod
    def split_raw_log_lines(raw_logs: list[str]) -> Iterable[tuple[str, str, str]]:
        """Split raw game server logs into the relative time, timestamp and content"""
        for raw_log in raw_logs:
            log = re.match(r"^(\[.+? \((\d+)\)\]) ([\w\W]*)$", raw_log, flags=re.M)
            if log is None:
                logger.error(f"Unable to parse log line: '{raw_log}'")
                continue

            raw_relative_time, raw_timestamp, raw_log_line = log.groups()
            yield raw_relative_time, raw_timestamp, raw_log_line.strip()

    @staticmethod
    def parse_logs(
        raw_logs: list[str],
        filter_action: str | None = None,
        filter_player: str | None = None,
    ) -> ParsedLogsType:
        """Parse a chunk of raw gameserver RCON logs"""
        synthetic_actions = LOG_ACTIONS
        now = datetime.now(tz=UTC)
        parsed_log_lines: list[StructuredLogLineWithMetaData] = []
        actions: set[str] = set()
        players: set[str] = set()

        for raw_relative_time, raw_timestamp, raw_log_line in Rcon.split_raw_log_lines(
            raw_logs
        ):
            time = Rcon._extract_time(raw_timestamp)
            try:
                log_line = Rcon.parse_log_line(raw_log_line)

                if filter_action and not log_line["action"].startswith(filter_action):
                    continue

                if filter_player and filter_player not in raw_log_line:
                    continue

                parsed_log_lines.append(
                    {
                        "version": 1,
                        "timestamp_ms": int(time.timestamp() * 1000),
                        "event_time": datetime.fromtimestamp(int(raw_timestamp)),
                        "relative_time_ms": (time - now).total_seconds() * 1000,
                        "raw": raw_relative_time + " " + raw_log_line,
                        "line_without_time": raw_log_line,
                        "action": log_line["action"],
                        "player_name_1": log_line["player_name_1"],
                        "player_id_1": log_line["player_id_1"],
                        "player_name_2": log_line["player_name_2"],
                        "player_id_2": log_line["player_id_2"],
                        "weapon": log_line["weapon"],
                        "message": log_line["message"],
                        "sub_content": log_line["sub_content"],
                    }
                )
            except ValueError:
                logger.error(
                    f"Unable to parse line: '{raw_relative_time} {raw_timestamp} {raw_log_line}'"
                )
                continue

            if player := log_line["player_name_1"]:
                players.add(player)

            if player2 := log_line["player_name_2"]:
                players.add(player2)

            actions.add(log_line["action"])

        parsed_log_lines.reverse()

        return {
            "actions": list(actions | set(synthetic_actions)),
            "players": list(players),
            "logs": parsed_log_lines,
        }


class HLLRcon(Rcon, HLLServerCtl):
    def game_test_command(self) -> GameEnum:
        return GameEnum.HLL_WW2


class HLLVRcon(Rcon, HLLVServerCtl):
    def game_test_command(self) -> GameEnum:
        return GameEnum.HLL_VIETNAM
