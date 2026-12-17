import functools
import inspect
import re
import unicodedata
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from logging import getLogger
from typing import Any, Dict, Iterable, Literal, Optional, Sequence, Type

from rcon import blacklist, game_logs, maps, player_history, webhook_service
from rcon.audit import ingame_mods, online_mods
from rcon.cache_utils import RedisCached, get_redis_pool
from rcon.commands import HLLCommandFailedError
from rcon.discord import audit_user_config_differences
from rcon.gtx import GTXFtp
from rcon.message_templates import (
    add_message_template,
    delete_message_template,
    edit_message_template,
    get_all_message_templates,
    get_message_template,
    get_message_template_categories,
    get_message_templates,
)
from rcon.models import MessageTemplate, enter_session
from rcon.player_history import (
    add_flag_to_player,
    get_players_by_appearance,
    remove_flag,
)
from rcon.player_stats import TimeWindowStats
from rcon.rcon import HLLRcon, HLLVRcon, Rcon
from rcon.scoreboard import ScoreboardUserConfig
import rcon.settings
from rcon.game_standby import GameServerPaused, check_game_access
from rcon.types import (
    AdminUserType,
    AllMessageTemplateTypes,
    BlacklistRecordWithBlacklistType,
    BlacklistSyncMethod,
    BlacklistType,
    BlacklistWithRecordsType,
    GameServerBanType,
    GameEnum,
    GetDetailedPlayers,
    GetPlayersType,
    MessageTemplateCategory,
    MessageTemplateType,
    ParsedLogsType,
    PlayerCommentType,
    PlayerFlagType,
    PlayerProfileTypeEnriched,
    ServerInfo,
)
from rcon.user_config.auto_broadcast import (
    AutoBroadcastMessage,
    AutoBroadcastUserConfig,
)
from rcon.user_config.auto_kick import AutoVoteKickUserConfig
from rcon.user_config.auto_mod_level import AutoModLevelUserConfig
from rcon.user_config.auto_mod_no_leader import AutoModNoLeaderUserConfig
from rcon.user_config.auto_mod_seeding import AutoModSeedingUserConfig
from rcon.user_config.geofences import GeofenceUserConfig
from rcon.user_config.auto_mod_solo_tank import AutoModNoSoloTankUserConfig
from rcon.user_config.ban_tk_on_connect import BanTeamKillOnConnectUserConfig
from rcon.user_config.camera_notification import CameraNotificationUserConfig
from rcon.user_config.chat_commands import ChatCommandsUserConfig
from rcon.user_config.expired_vips import ExpiredVipsUserConfig
from rcon.user_config.gtx_server_name import GtxServerNameChangeUserConfig
from rcon.user_config.legacy_scorebot import ScorebotUserConfig
from rcon.user_config.log_line_webhooks import LogLineWebhookUserConfig
from rcon.user_config.log_stream import LogStreamUserConfig
from rcon.user_config.name_kicks import NameKickUserConfig
from rcon.user_config.rcon_chat_commands import RConChatCommandsUserConfig
from rcon.user_config.rcon_connection_settings import RconConnectionSettingsUserConfig
from rcon.user_config.rcon_server_settings import RconServerSettingsUserConfig
from rcon.user_config.real_vip import RealVipUserConfig
from rcon.user_config.seed_vip import SeedVIPUserConfig
from rcon.user_config.vip_rewards import VipRewardsUserConfig
from rcon.user_config.standard_messages import (
    StandardBroadcastMessagesUserConfig,
    StandardPunishmentMessagesUserConfig,
    StandardWelcomeMessagesUserConfig,
)
from rcon.user_config.steam import SteamUserConfig
from rcon.user_config.utils import BaseUserConfig, validate_user_config
from rcon.user_config.vac_game_bans import VacGameBansUserConfig
from rcon.user_config.vote_map import VoteMapUserConfig
from rcon.user_config.watch_killrate import WatchKillRateUserConfig
from rcon.user_config.webhooks import (
    AdminPingWebhooksUserConfig,
    AuditWebhooksUserConfig,
    CameraWebhooksUserConfig,
    ChatWebhooksUserConfig,
    KillsWebhooksUserConfig,
    WatchlistWebhooksUserConfig,
)
from rcon.utils import MISSING, get_server_number
from rcon.vote_map import VoteMap
from rcon.watchlist import PlayerWatch

logger = getLogger(__name__)

PLAYER_ID = "player_id"
FRONTLINE_VIP_BROWSER_CODE = re.compile(r"^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$")

CTL: Optional["RconAPI"] = None


def create_rcon_api(credentials: ServerInfo) -> "RconAPI":
    """Construct the concrete API controller for the configured game."""

    controller_type = {
        GameEnum.HLL_WW2: HLLRconAPI,
        GameEnum.HLL_VIETNAM: HLLVRconAPI,
    }[credentials.game]
    return controller_type(credentials)


def parameter_aliases(alias_to_param: Dict[str, str]):
    """Specify parameter aliases of a function. This might be useful to preserve backwards
    compatibility or to handle parameters named after a Python reserved keyword.

    Takes a mapping of aliases to their parameter name."""

    def decorator(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            for alias, param in alias_to_param.items():
                if alias in kwargs:
                    kwargs[param] = kwargs.pop(alias)
            return func(*args, **kwargs)

        wrapper._parameter_aliases = alias_to_param
        return wrapper

    return decorator


def get_rcon_api(credentials: ServerInfo | None = None) -> "RconAPI":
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
        CTL = create_rcon_api(credentials)
    return CTL


class RconAPI(Rcon):
    """Defines additional commands so they are usable internally and in auto settings

    These commands are all automatically exposed as API endpoint in rconweb.api.views

    The set_X_config commands are a special case and **kwargs must be included so it will work
    properly with how auto settings passes in parameters
    """

    def __init__(self, *args, pool_size: bool | None = None, **kwargs):
        super().__init__(*args, pool_size=pool_size, **kwargs)

    def get_players(self, compact=True) -> list[GetPlayersType]:
        """Return compact live profiles. Use compact=false for complete history."""
        return super().get_players(compact=compact)

    def get_detailed_players(self, compact=True) -> GetDetailedPlayers:
        """Return compact live player data and failed-query counts."""
        return super().get_detailed_players(compact=compact)

    def get_team_view(self, compact=True):
        """Return teams with live profiles. Load full history on player selection."""
        return super().get_team_view(compact=compact)

    def get_available_weapons(self) -> dict[str, Any]:
        """Return the weapon identifiers known by the active game profile.

        Settings forms use this catalogue for searchable suggestions.  The
        server remains the source of truth so a new game build can extend the
        catalogue without hard-coding a second copy in the frontend.
        """
        return {
            "game": self.game_profile.game.value,
            "weapons": [
                {"name": name, "type": weapon_type.value}
                for name, weapon_type in sorted(
                    self.game_profile.weapons.items(), key=lambda item: item[0].casefold()
                )
            ],
        }

    def get_vip_rewards_weapons(self) -> dict[str, Any]:
        """Weapon catalogue under the rewards configuration permission."""
        return self.get_available_weapons()

    def get_available_player_flags(self) -> dict[str, Any]:
        """Return player markings already used by this CRCON instance."""
        return {"flags": player_history.get_available_player_flags()}

    @staticmethod
    def _validate_user_config(
        command_name: str,
        by: str,
        model: Type[BaseUserConfig],
        data: dict[str, Any] | BaseUserConfig,
        dry_run: bool = True,
        reset_to_default: bool = False,
    ):
        old_model = model.load_from_db()
        res = validate_user_config(
            model=model,
            data=data,
            dry_run=dry_run,
            reset_to_default=reset_to_default,
        )

        if res and not dry_run:
            try:
                audit_user_config_differences(
                    old_model=old_model,
                    new_model=model.load_from_db(),
                    command_name=command_name,
                    author=by,
                )
            except Exception:
                # Saving already succeeded; do not invite a retry or claim that
                # the configuration was rejected because audit delivery failed.
                logger.error("Unable to audit configuration change for %s", command_name)
        return res

    def get_blacklists(self) -> list[BlacklistType]:
        """Get all blacklists.

        Blacklists are collections of ban-like records stored by CRCON
        to provide greater flexibility and scalability.
        """
        with enter_session() as sess:
            return [
                bl.to_dict(with_records=False) for bl in blacklist.get_blacklists(sess)
            ]

    def get_blacklist(self, blacklist_id: int) -> BlacklistWithRecordsType:
        """Get a blacklist and its respective records.

        Blacklists are collections of ban-like records stored by CRCON
        to provide greater flexibility and scalability.

        Args:
            blacklist_id: The ID of the blacklist
        """
        with enter_session() as sess:
            return blacklist.get_blacklist(sess, blacklist_id, strict=True).to_dict(
                with_records=True
            )

    def create_blacklist(
        self,
        name: str,
        sync: BlacklistSyncMethod = BlacklistSyncMethod.KICK_ONLY,
        servers: Sequence[int] | None = None,
    ):
        """
        Creates a new, empty blacklist.

        Blacklists are collections of ban-like records stored by CRCON
        to provide greater flexibility and scalability.

        Args:
            name:
                Name for the list
            sync:
                Method to use for synchronizing an active record with the
                game server. See `BlacklistSyncMethod` for more details.
            servers:
                A sequence of server numbers which this blacklist will
                apply to. `None` means all servers.
        """
        return blacklist.create_blacklist(
            name=name,
            sync=BlacklistSyncMethod(sync.lower()),
            servers=servers,
        )

    def edit_blacklist(
        self,
        blacklist_id: int,
        name: str = MISSING,
        sync_method: BlacklistSyncMethod = MISSING,
        servers: Sequence[int] | None = MISSING,
    ):
        """
        Edits a blacklist.

        Blacklists are collections of ban-like records stored by CRCON
        to provide greater flexibility and scalability.

        Args:
            blacklist_id: The ID of the blacklist
            name: What to name the blacklist
            sync: Method to use for synchronizing records with the game
            servers: List of server numbers this blacklist applies to. `None` means all.
        """
        if sync_method:
            sync_method = BlacklistSyncMethod(sync_method.lower())
        return blacklist.edit_blacklist(
            blacklist_id,
            name=name,
            sync=sync_method,
            servers=servers,
        )

    def delete_blacklist(
        self,
        blacklist_id: int,
    ):
        """
        Removes a blacklist alongside all of its records.

        Blacklists are collections of ban-like records stored by CRCON
        to provide greater flexibility and scalability.

        Args:
            blacklist_id: The ID of the blacklist
        """
        return blacklist.delete_blacklist(blacklist_id)

    def get_blacklist_snapshot(self):
        """Return active Stats candidates for all supported reasons and aliases."""
        with enter_session() as sess:
            return blacklist.blacklist_snapshot(sess)

    def get_blacklist_records(
        self,
        player_id: str = None,
        reason: str = None,
        blacklist_id: int = None,
        exclude_expired: bool = False,
        expired_only: bool = False,
        page_size: int = 50,
        page: int = 1,
    ):
        page_size = int(page_size)
        page = int(page)
        if blacklist_id is not None:
            blacklist_id = int(blacklist_id)
        with enter_session() as sess:
            records, total = blacklist.search_blacklist_records(
                sess,
                player_id=player_id,
                reason=reason,
                blacklist_id=blacklist_id,
                exclude_expired=exclude_expired,
                expired_only=expired_only,
                page_size=page_size,
                page=page,
            )
            return {
                "records": [
                    record.to_dict(with_blacklist=True, with_player=True)
                    for record in records
                ],
                "page": page,
                "page_size": page_size,
                "total": total,
            }

    def add_blacklist_record(
        self,
        player_id: str,
        blacklist_id: int,
        reason: str,
        expires_at: datetime | None = None,
        admin_name: str = "",
    ) -> BlacklistRecordWithBlacklistType:
        """
        Adds a new record to a blacklist.

        Blacklists are collections of ban-like records stored by CRCON
        to provide greater flexibility and scalability.

        Args:
            player_id: steam_id_64 or windows store ID to blacklist
            blacklist_id: The ID of the blacklist to use
            reason: The reason the player was blacklisted for
            expires_at: When the blacklist should expire, if ever
            admin_name: The person/tool that is blacklisting the player
        """
        return blacklist.add_record_to_blacklist(
            player_id=player_id,
            blacklist_id=blacklist_id,
            reason=reason,
            expires_at=expires_at,
            admin_name=admin_name,
        )

    def edit_blacklist_record(
        self,
        record_id: int,
        blacklist_id: int = MISSING,
        reason: str = MISSING,
        expires_at: datetime | None = MISSING,
    ) -> BlacklistRecordWithBlacklistType:
        """
        Edits a blacklist record.

        Blacklists are collections of ban-like records stored by CRCON
        to provide greater flexibility and scalability.

        The blacklisted player ID cannot be edited. You instead need to
        delete this record and create a new one.

        Args:
            record_id: The ID of the record
            blacklist_id: The ID of the blacklist this record should be part of
            reason: The reason the player was blacklisted for
            expires_at: When the blacklist should expire, if ever
        """
        return blacklist.edit_record_from_blacklist(
            record_id,
            blacklist_id=blacklist_id,
            reason=reason,
            expires_at=expires_at,
        )

    def delete_blacklist_record(
        self,
        record_id: int,
    ) -> bool:
        """
        Removes a blacklist record.

        Blacklists are collections of ban-like records stored by CRCON
        to provide greater flexibility and scalability.

        Args:
            record_id: The ID of the record
        """
        return blacklist.remove_record_from_blacklist(record_id)

    def unblacklist_player(self, player_id: str) -> bool:
        """Expires all blacklists of a player and unbans them from all servers.

        Args:
            player_id: steam_id_64 or windows store ID
        """
        blacklist.expire_all_player_blacklists(player_id)
        return True

    def unban(
        self,
        player_id: str,
    ) -> bool:
        """Remove all temporary and permanent bans from the player_id.

        This does not remove any blacklists, meaning the player may be immediately banned
        again. To remove any bans or blacklists, use `unblacklist_player` instead.

        Args:
            player_id: steam_id_64 or windows store ID
        """
        bans = self.get_bans()
        type_to_func = {
            "temp": self.remove_temp_ban,
            "perma": self.remove_perma_ban,
        }
        success = False
        for b in bans:
            if b.get(PLAYER_ID) == player_id:
                success = True
                type_to_func[b["type"]](b["player_id"])

        return success

    def clear_cache(self) -> bool:
        """Clear every key in this servers Redis cache and return number of deleted keys

        Many things in CRCON are cached in Redis to avoid excessively polling
        the game server, this clears the entire cache which is sometimes necessary
        to force a refresh
        """
        # TODO: allow clearing specific cache keys
        return RedisCached.clear_all_caches(get_redis_pool())

    def get_pending_session_events(self, limit: int = 50):
        from rcon.session_event_review import list_pending
        return list_pending(int(get_server_number()), limit)

    def get_pending_automod_actions(self, limit: int = 50):
        from rcon.automods import action_guard, tk_action_guard
        server = int(get_server_number())
        limit = int(limit)
        general = action_guard.list_pending(server, limit)
        teamkill = tk_action_guard.list_pending(server, limit)
        # ISO timestamps may carry different UTC offsets. Compare instants,
        # not strings, and treat legacy naive database values as UTC.
        from datetime import datetime, timezone

        def sort_key(item):
            timestamp = datetime.fromisoformat(item['updated_at'])
            if timestamp.tzinfo is None:
                timestamp = timestamp.replace(tzinfo=timezone.utc)
            return timestamp.astimezone(timezone.utc), item['token']

        combined = sorted(general['results'] + teamkill['results'], key=sort_key)
        return {'results': combined[:limit],
                'more': general['more'] or teamkill['more'] or len(combined) > limit}

    def review_pending_automod_action(self, player_id: str, token: str, reason: str, by: str):
        from rcon.automods import action_guard, tk_action_guard
        guard = tk_action_guard if token.startswith('tk-') else action_guard
        return guard.review(int(get_server_number()), player_id, token, by, reason) > 0

    def resolve_pending_session_event(
        self, player_id: str, event_kind: str, event_us: int,
        decision: str, reason: str, by: str, session_id: int | None = None,
        fingerprint: str | None = None,
    ):
        from rcon.session_event_review import discard_unidentified, resolve
        if event_kind == "unidentified":
            if decision != "discard" or not fingerprint:
                raise ValueError("Only discarding an unidentified event is supported")
            return discard_unidentified(int(get_server_number()), fingerprint, reason, by)
        config = RconServerSettingsUserConfig.load_from_db()
        return resolve(int(get_server_number()), player_id, event_kind, event_us,
                       decision, reason, by, session_id, server_name=config.short_name)

    def get_player_profile(
        self,
        player_id: str,
        num_sessions: int = 10,
    ) -> PlayerProfileTypeEnriched | None:
        raw_profile = player_history.get_player_profile(
            player_id=player_id, nb_sessions=num_sessions
        )

        bans: list[GameServerBanType] = []
        comments: list[PlayerCommentType] = []
        profile: PlayerProfileTypeEnriched | None = None
        if raw_profile:
            comments = player_history.get_player_comments(player_id=player_id)
            profile = raw_profile.copy()
            accounts = profile.get("identity", {}).get("linked_accounts", [])
            try:
                bans = self.get_ban(player_id=player_id)
                for account in accounts:
                    linked_bans = self.get_ban(player_id=account["player_id"])
                    account["bans"] = linked_bans
                    account["is_banned"] = bool(linked_bans)
            except GameServerPaused:
                # The dossier remains usable without a live ban snapshot.
                profile["live_bans_available"] = False
                bans = []
                for account in accounts:
                    account["bans"] = []
                    account["is_banned"] = None

            profile.update(
                {
                    "bans": bans,
                    "comments": comments,
                }
            )
        return profile

    def get_player_comments(self, player_id: str) -> list[PlayerCommentType]:
        return player_history.get_player_comments(player_id=player_id)

    def post_player_comment(self, player_id: str, comment: str, by: str):
        return player_history.post_player_comment(
            player_id=player_id,
            comment=comment,
            user=by,
        )

    def get_player_messages(self, player_id: str):
        return player_history.get_player_messages(player_id=player_id)

    def get_players_history(
        self,
        page: int = 1,
        page_size: int = 500,
        last_seen_from: datetime | None = None,
        last_seen_till: datetime | None = None,
        player_id: str | None = None,
        player_name: str | None = None,
        blacklisted: bool | None = None,
        is_watched: bool | None = None,
        exact_name_match: bool = False,
        ignore_accent: bool = True,
        flags: str | list[str] | None = None,
        country: str | None = None,
        compact: bool = False,
    ):
        try:
            check_game_access()
            with self.without_retries():
                pairs = self.get_player_ids()
            if not isinstance(pairs, list) or any(
                not isinstance(pair, tuple) or len(pair) != 2 or not isinstance(pair[1], str)
                or not pair[1].strip() or len(pair[1]) > 100
                for pair in pairs
            ):
                raise ValueError("Invalid player snapshot")
            online_now_ids = {player_id for _, player_id in pairs}
            if len(online_now_ids) != len(pairs):
                raise ValueError("Duplicate player identity in snapshot")
            observed_at = datetime.now(timezone.utc)
        except GameServerPaused:
            online_now_ids, observed_at = None, None
        except Exception as error:
            logger.warning("Unable to verify online players for history search: %s", type(error).__name__)
            online_now_ids, observed_at = None, None
        try:
            from rcon.player_presence import read_other_servers

            remote_observations, _ = read_other_servers(int(get_server_number()))
        except Exception as error:
            logger.warning("Other-server player observations unavailable: %s", type(error).__name__)
            remote_observations = {}
        return get_players_by_appearance(
            page=page,
            page_size=page_size,
            last_seen_from=last_seen_from,
            last_seen_till=last_seen_till,
            player_name=player_name,
            blacklisted=blacklisted,
            player_id=player_id,
            is_watched=is_watched,
            exact_name_match=exact_name_match,
            ignore_accent=ignore_accent,
            flags=flags,
            country=country,
            online_now_ids=online_now_ids,
            observed_at=observed_at,
            remote_observations=remote_observations,
            compact=compact,
        )

    def flag_player(
        self,
        player_id: str,
        flag: str,
        player_name: str | None = None,
        comment: str | None = None,
    ) -> PlayerFlagType:
        """Adds a new flag to the specified player_id

        Flags are used to label users and some tools use the flags to whitelist
        users. They are traditionally an emoji (the frontend uses an emoji picker)
        but there is no length restriction in the database.

        Args:
            player_id: steam_id_64 or windows store ID
            player_name: The players name which will be added as an alias
            flag:
            comment:


        """

        player, new_flag = add_flag_to_player(
            player_id=player_id, flag=flag, comment=comment, player_name=player_name
        )
        # TODO: can we preserve discord auditing with player aliases?
        # data["player_name"] = " | ".join(n["name"] for n in player["names"])

        return new_flag

    def unflag_player(
        self,
        flag_id: int | None = None,
        player_id: str | None = None,
        flag: str | None = None,
    ) -> PlayerFlagType:
        """Flags can be removed either by flag_id (database key) or by passing a player ID and flag

        Args:
            flag_id: The database primary key of the flag record to delete
            player_id: steam_id_64 or windows store ID
            flag: The flag to remove from `player_id` if present
        """
        player, removed_flag = remove_flag(
            flag_id=flag_id, player_id=player_id, flag=flag
        )
        return removed_flag

    def set_server_name(self, name: str):
        # TODO: server name won't change until map change
        # but the cache also needs to be cleared, but can't
        # immediately clear or it will just refresh but we
        # can use a timer or clear the cache on match start

        gtx = GTXFtp.from_config()
        gtx.change_server_name(new_name=name)

    @staticmethod
    def toggle_player_watch(
        player_id: str,
        audit_name: str | None,
        add: bool,
        reason: str | None = None,
        player_name: str | None = None,
    ) -> bool:
        watcher = PlayerWatch(player_id=player_id)
        if add:
            result = watcher.watch(
                reason=reason or "",
                by=audit_name,
                player_name=player_name or "",
            )
        else:
            result = watcher.unwatch()

        return result

    def watch_player(
        self,
        player_id: str,
        reason: str,
        by: str,
        player_name: str | None = None,
    ) -> bool:
        return self.toggle_player_watch(
            player_id=player_id,
            player_name=player_name,
            reason=reason,
            audit_name=by,
            add=True,
        )

    def unwatch_player(
        self,
        player_id: str,
    ) -> bool:
        return self.toggle_player_watch(
            player_id=player_id,
            player_name=None,
            reason=None,
            audit_name=None,
            add=False,
        )

    def get_online_mods(self) -> list[AdminUserType]:
        return online_mods()

    def get_ingame_mods(self) -> list[AdminUserType]:
        return ingame_mods()

    @parameter_aliases(
        {
            "from": "from_",
        }
    )
    def get_historical_logs(
        self,
        player_name: str | None = None,
        player_id: str | None = None,
        action: str | None = None,
        limit: int = 1000,
        from_: datetime | None = None,
        till: datetime | None = None,
        time_sort: Literal["desc", "asc"] = "desc",
        exact_player_match: bool = False,
        exact_action: bool = True,
        server_filter: str | None = None,
    ):
        lines = game_logs.get_historical_logs(
            player_name=player_name,
            action=action,
            player_id=player_id,
            limit=limit,
            from_=from_,
            till=till,
            time_sort=time_sort,
            exact_player_match=exact_player_match,
            exact_action=exact_action,
            server_filter=server_filter,
        )

        return lines

    def get_recent_logs(
        self,
        filter_player: list[str] | str = [],
        filter_action: list[str] = [],
        inclusive_filter: bool = True,
        start: int = 0,
        end: int = 500,
        exact_player_match: bool = True,
        exact_action: bool = False,
        cursor_mode: bool = False,
        after: str | None = None,
        before: str | None = None,
    ) -> ParsedLogsType:
        if game_logs.strtobool(cursor_mode):
            from rcon.live_log_cursor import get_live_log_page

            return get_live_log_page(
                limit=end,
                after=after,
                before=before,
                player_search=filter_player,
                action_filter=filter_action,
                exact_player_match=exact_player_match,
                exact_action=exact_action,
                inclusive_filter=inclusive_filter,
            )
        return game_logs.get_recent_logs(
            start=start,
            end=end,
            player_search=filter_player,
            action_filter=filter_action,
            exact_player_match=exact_player_match,
            exact_action=exact_action,
            inclusive_filter=inclusive_filter,
        )

    def get_recent_logs_summary(
        self,
        end: int = 15_000,
        per_action_limit: int = 100,
    ) -> dict:
        """Return the bounded log projection used by the dashboard."""
        return game_logs.get_recent_logs_summary(
            end=end,
            per_action_limit=per_action_limit,
        )

    def get_votemap_status(self):
        v = VoteMap()
        return v.get_status(sort_by_vote=False)

    def get_votemap_results(self):
        v = VoteMap()
        return [x for x in v.get_results()]

    def remove_map_from_votemap(self, map_name: str):
        v = VoteMap()
        v.remove_map_from_selection(self.game_profile.parse_layer(map_name))

    def add_map_to_votemap(self, map_name: str):
        v = VoteMap()
        v.add_map_to_selection(self.game_profile.parse_layer(map_name))

    def set_votemap_winner(self, map_name: str):
        v = VoteMap()
        v.guarantee_next_map(self.game_profile.parse_layer(map_name))

    def add_votemap_vote(
        self,
        player_id: str,
        player_name: str,
        map_name: str,
        vote_count: int | None = None,
    ):
        v = VoteMap()
        v.add_vote(
            self.game_profile.parse_layer(map_name),
            player_id,
            player_name,
            vote_count,
        )

    def send_votemap_reminder(self):
        v = VoteMap()
        result = v.send_reminder(force=True)
        if not result.ok:
            raise Exception(result.message)

    def reset_votemap_state(self):
        v = VoteMap()
        v.restart()
        return v.get_status()

    def get_votemap_whitelist(self) -> list[str]:
        v = VoteMap()
        return [str(map) for map in v.get_map_whitelist()]

    def add_map_to_votemap_whitelist(self, map_name: str):
        v = VoteMap()
        v.add_map_to_whitelist(self.game_profile.parse_layer(map_name))

    def add_maps_to_votemap_whitelist(self, map_names: Iterable[str]):
        v = VoteMap()
        v.add_maps_to_whitelist(
            [self.game_profile.parse_layer(map_name) for map_name in map_names]
        )

    def remove_map_from_votemap_whitelist(self, map_name: str):
        v = VoteMap()
        v.remove_map_from_whitelist(self.game_profile.parse_layer(map_name))

    def remove_maps_from_votemap_whitelist(self, map_names: Iterable[str]):
        v = VoteMap()
        v.remove_maps_from_whitelist(
            [self.game_profile.parse_layer(map_name) for map_name in map_names]
        )

    def reset_map_votemap_whitelist(self):
        v = VoteMap()
        v.reset_map_whitelist()

    def set_votemap_whitelist(self, map_names: Iterable[str]):
        v = VoteMap()
        v.set_map_whitelist(
            [self.game_profile.parse_layer(map_name) for map_name in map_names]
        )

    def get_votemap_config(self) -> VoteMapUserConfig:
        v = VoteMap()
        return v.config

    def validate_votemap_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            by=by,
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            model=VoteMapUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def set_votemap_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        old_config = VoteMapUserConfig.load_from_db()

        res = self._validate_user_config(
            by=by,
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            model=VoteMapUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

        new_config = VoteMapUserConfig.load_from_db()

        # on -> off or off -> on
        if old_config.enabled != new_config.enabled:
            vm = VoteMap()
            if new_config.enabled:
                vm.restart()
            else:
                vm.reset()

        return True

    def get_auto_broadcasts_config(self) -> AutoBroadcastUserConfig:
        config = AutoBroadcastUserConfig.load_from_db()
        from rcon.vip_lifecycle import feature_enabled

        if not feature_enabled():
            # Keep the private extension inert even if a database was copied from
            # an installation where it had previously been enabled.
            config.vip_lifecycle.enabled = False
        return config

    def get_campaign_delivery_status(self, limit: int = 20) -> dict[str, Any]:
        from rcon.campaign_delivery import get_delivery_status

        from rcon.broadcast_activity import get_status

        result = get_delivery_status(limit=limit)
        result["broadcast"] = get_status()
        return result

    def send_frontline_vip_verification_code(
        self, player_name: str, code: str
    ) -> dict[str, str]:
        """Privately send a short browser-verification code to one online player.

        Name lookup, canonical identity resolution and message delivery deliberately
        happen in one call. The website therefore never receives the online-player
        list and cannot accidentally link an identity that changed between requests.
        """

        requested_name = str(player_name or "").strip()
        verification_code = str(code or "").strip().upper()
        if not requested_name or len(requested_name) > 100:
            raise HLLCommandFailedError("Invalid player name")
        if not FRONTLINE_VIP_BROWSER_CODE.fullmatch(verification_code):
            raise HLLCommandFailedError("Invalid verification code")

        def normalize_name(value: object) -> str:
            return unicodedata.normalize("NFKC", str(value or "")).strip().casefold()

        normalized_name = normalize_name(requested_name)
        matches = [
            player
            for player in self.get_players()
            if normalize_name(player.get("name")) == normalized_name
        ]
        if len(matches) != 1:
            raise HLLCommandFailedError("Player is not uniquely online")

        player = matches[0]
        player_id = str(player.get(PLAYER_ID) or "").strip()
        if not player_id:
            raise HLLCommandFailedError("Player identity is unavailable")

        details = self.get_detailed_player_info(player_id, player=player)
        resolved_player_id = str(details.get(PLAYER_ID) or "").strip()
        if not resolved_player_id or resolved_player_id != player_id:
            raise HLLCommandFailedError("Player identity changed during lookup")

        raw_platform = str(details.get("platform") or "").strip().lower()
        platform_family = raw_platform.rsplit("::", 1)[-1]
        if "steam" in platform_family:
            platform = "steam"
        elif "xbox" in platform_family:
            platform = "xbox"
        elif platform_family in {"ps5", "psn", "playstation"}:
            platform = "playstation"
        elif "eos" in platform_family:
            platform = "eos"
        else:
            platform = "unknown"

        # The CRCON response still calls this legacy cross-platform field
        # ``steam_id``. Keep it only as optional platform metadata; player_id is
        # the canonical identity used for linking and VIP operations.
        platform_account_id = str(details.get("steam_id") or "").strip()
        resolved_name = str(details.get("name") or player.get("name") or requested_name)
        delivered = self.message_player(
            player_id=resolved_player_id,
            player_name=resolved_name,
            message=(
                "FLN-Verifizierung\n\n"
                f"Dein Code: {verification_code}\n\n"
                "Gib ihn innerhalb von 10 Minuten im bereits geöffneten Browser ein. "
                "Teile diesen Code mit niemandem."
            ),
            save_message=False,
        )
        if not delivered:
            raise HLLCommandFailedError("Verification message could not be delivered")

        return {
            "player_id": resolved_player_id,
            "player_name": resolved_name,
            "platform": platform,
            "platform_account_id": platform_account_id,
        }

    def get_vip_lifecycle_status(self, limit: int = 50) -> dict[str, Any]:
        from rcon.vip_lifecycle import delivery_status

        return delivery_status(limit=limit)

    def preview_vip_lifecycle(self) -> dict[str, Any]:
        from rcon.vip_lifecycle import preview

        config = AutoBroadcastUserConfig.load_from_db()
        return preview(self, config.vip_lifecycle)

    def test_vip_lifecycle_message(
        self,
        player_id: str,
        rule: str,
        campaign: dict[str, Any] | None = None,
        by: str = "",
    ) -> str:
        from rcon.vip_lifecycle import send_test_message
        from rcon.user_config.auto_broadcast import VipLifecycleCampaign

        config = AutoBroadcastUserConfig.load_from_db()
        if campaign is not None:
            if not hasattr(config.vip_lifecycle.campaigns, rule):
                raise ValueError("Unknown VIP lifecycle rule")
            setattr(
                config.vip_lifecycle.campaigns,
                rule,
                VipLifecycleCampaign.model_validate(campaign),
            )
        return send_test_message(
            self,
            config.vip_lifecycle,
            player_id=player_id,
            rule=rule,
        )

    def test_player_campaign(
        self, player_id: str, campaign: dict[str, Any], by: str = ""
    ) -> str:
        from rcon.campaign_delivery import send_test_message

        validated = AutoBroadcastMessage.model_validate(campaign)
        return send_test_message(self, validated, player_id)

    def validate_auto_broadcasts_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=AutoBroadcastUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def set_auto_broadcasts_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        from rcon.vip_lifecycle import feature_enabled

        data = config or kwargs
        if not feature_enabled():
            if isinstance(data, AutoBroadcastUserConfig):
                data.vip_lifecycle.enabled = False
            elif isinstance(data, dict):
                data = dict(data)
                lifecycle = dict(data.get("vip_lifecycle") or {})
                lifecycle["enabled"] = False
                data["vip_lifecycle"] = lifecycle
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=AutoBroadcastUserConfig,
            data=data,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def get_votekick_autotoggle_config(self) -> AutoVoteKickUserConfig:
        return AutoVoteKickUserConfig.load_from_db()

    def validate_votekick_autotoggle_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=AutoVoteKickUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def set_votekick_autotoggle_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=AutoVoteKickUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def get_auto_mod_level_config(self) -> AutoModLevelUserConfig:
        return AutoModLevelUserConfig.load_from_db()

    def validate_auto_mod_level_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=AutoModLevelUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def set_auto_mod_level_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=AutoModLevelUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def get_auto_mod_no_leader_config(self) -> AutoModNoLeaderUserConfig:
        return AutoModNoLeaderUserConfig.load_from_db()

    def validate_auto_mod_no_leader_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=AutoModNoLeaderUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def set_auto_mod_no_leader_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=AutoModNoLeaderUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def get_geofence_config(self) -> dict:
        """Return the editable Warfare zones and the local map catalogue."""
        from rcon.automods.map_zones import map_catalog
        from rcon.game import get_game_profile
        from rcon.automods.warfare_objectives import OUTER_OBJECTIVES

        maps = map_catalog(self.config.game)
        return {
            "config": GeofenceUserConfig.load_from_db(
                default_on_validation_error=False
            ).model_dump(),
            "maps": maps,
            "roles": dict(get_game_profile(self.config.game).role_labels),
            "objectives": {m["id"]: OUTER_OBJECTIVES[m["id"]] for m in maps},
        }

    def get_geofence_activity(self, map_id: str) -> dict:
        from rcon.automods.geofence_round import activity

        return activity(self, map_id)

    def set_geofence_objective(
        self, by: str, map_id: str, round_id: str, owner: str, objective: str
    ) -> bool:
        from rcon.automods.geofence_round import confirm_objective

        return confirm_objective(self, by, map_id, round_id, owner, objective)

    def set_geofence_config(self, by: str, user_config: dict[str, Any]) -> bool:
        """Save the per-server Warfare zones without changing seeding."""
        return self._validate_user_config(
            command_name="set_geofence_config",
            by=by,
            model=GeofenceUserConfig,
            data=user_config,
            dry_run=False,
        )

    def get_auto_mod_seeding_config(self) -> AutoModSeedingUserConfig:
        return AutoModSeedingUserConfig.load_from_db()

    def validate_auto_mod_seeding_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=AutoModSeedingUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def set_auto_mod_seeding_config(
        self,
        by: str,
        user_config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=AutoModSeedingUserConfig,
            data=user_config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def get_auto_mod_solo_tank_config(self) -> AutoModNoSoloTankUserConfig:
        return AutoModNoSoloTankUserConfig.load_from_db()

    def validate_auto_mod_solo_tank_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=AutoModNoSoloTankUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def set_auto_mod_solo_tank_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=AutoModNoSoloTankUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def get_tk_ban_on_connect_config(self) -> BanTeamKillOnConnectUserConfig:
        return BanTeamKillOnConnectUserConfig.load_from_db()

    def validate_tk_ban_on_connect_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=BanTeamKillOnConnectUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def set_tk_ban_on_connect_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=BanTeamKillOnConnectUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def get_real_vip_config(
        self,
    ) -> RealVipUserConfig:
        return RealVipUserConfig.load_from_db()

    def validate_real_vip_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=RealVipUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def set_real_vip_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=RealVipUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def get_vip_rewards_config(self):
        return VipRewardsUserConfig.load_from_db()

    def get_end_match_stats_config(self):
        from rcon.user_config.end_match_stats import EndMatchStatsUserConfig
        return EndMatchStatsUserConfig.load_from_db()

    def validate_end_match_stats_config(self, by, config=None, **kwargs):
        from rcon.user_config.end_match_stats import EndMatchStatsUserConfig
        EndMatchStatsUserConfig.model_validate(config if config is not None else kwargs)
        return True

    def set_end_match_stats_config(self, by, config=None, **kwargs):
        from rcon.user_config.end_match_stats import EndMatchStatsUserConfig
        old = EndMatchStatsUserConfig.load_from_db()
        new = EndMatchStatsUserConfig.model_validate(config if config is not None else kwargs)
        EndMatchStatsUserConfig.save_to_db(new.model_dump())
        audit_user_config_differences(old_model=old, new_model=new.model_dump(),
                                      command_name="set_end_match_stats_config", author=by)
        return True

    def validate_vip_rewards_config(self, by, config=None, reset_to_default=False, **kwargs):
        VipRewardsUserConfig.model_validate({} if reset_to_default else (config or kwargs))
        return True

    def set_vip_rewards_config(self, by, config=None, reset_to_default=False, **kwargs):
        old = VipRewardsUserConfig.load_from_db()
        new = VipRewardsUserConfig.model_validate({} if reset_to_default else (config or kwargs))
        VipRewardsUserConfig.save_to_db(new.model_dump(mode="json"))
        audit_user_config_differences(old_model=old, new_model=new.model_dump(mode="json"),
            command_name="set_vip_rewards_config", author=by)
        return True

    def get_vip_rewards_status(self):
        from rcon.vip_rewards.service import status
        return status()

    def get_vip_rewards_progress(self, player_id: str):
        from rcon.vip_rewards.service import progress
        return progress(player_id)

    def get_vip_rewards_journal(self, offset=0, limit=50, player_id=None, preview=None):
        from rcon.vip_rewards.service import journal
        return journal(offset, limit, player_id, preview)

    def acknowledge_vip_reward_review(self, grant_id: int, by: str):
        from rcon.vip_rewards.service import acknowledge_review
        return acknowledge_review(grant_id, by)

    def get_seed_vip_config(
        self,
    ) -> SeedVIPUserConfig:
        return SeedVIPUserConfig.load_from_db()

    def get_blacklist_sync_reviews(self, offset=0, limit=50):
        from rcon.blacklist_sync_journal import list_reviews
        return list_reviews(int(get_server_number()), offset, limit)

    def get_barricade_scan_reviews(self, offset=0, limit=50):
        from rcon.barricade_scan_journal import list_reviews
        return list_reviews(int(get_server_number()), offset, limit)

    def get_barricade_scan_status(self):
        from rcon.barricade_scan_status import scan_status
        return scan_status(int(get_server_number()))

    def resolve_barricade_scan_review(self, delivery_id: int, integration_id: str, decision: str, reason: str, by: str):
        from rcon.barricade_scan_journal import resolve_review
        try:
            resolve_review(int(get_server_number()), integration_id, delivery_id, decision=decision, actor=by, reason=reason)
        except ValueError as exc:
            raise HLLCommandFailedError(str(exc)) from exc
        return True

    def acknowledge_blacklist_sync_review(self, delivery_id: int, by: str):
        from rcon.blacklist_sync_journal import acknowledge_review
        return acknowledge_review(int(get_server_number()), delivery_id, by)

    def get_seed_vip_journal(self, offset=0, limit=50, status=None):
        from rcon.seed_vip.journal import list_grants
        return list_grants(int(get_server_number()), offset, limit, status)

    def acknowledge_seed_vip_review(self, grant_id: int, by: str):
        from rcon.seed_vip.journal import acknowledge_review
        return acknowledge_review(int(get_server_number()), grant_id, by)

    def validate_seed_vip_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=SeedVIPUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def set_seed_vip_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=SeedVIPUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def get_camera_notification_config(self) -> CameraNotificationUserConfig:
        return CameraNotificationUserConfig.load_from_db()

    def set_camera_notification_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=CameraNotificationUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def validate_camera_notification_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=CameraNotificationUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def get_expired_vip_config(self) -> ExpiredVipsUserConfig:
        return ExpiredVipsUserConfig.load_from_db()

    def set_expired_vip_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=ExpiredVipsUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def validate_expired_vip_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=ExpiredVipsUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def get_server_name_change_config(self) -> GtxServerNameChangeUserConfig:
        return GtxServerNameChangeUserConfig.load_from_db()

    def set_server_name_change_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=GtxServerNameChangeUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def validate_server_name_change_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=GtxServerNameChangeUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def get_log_line_webhook_config(self) -> LogLineWebhookUserConfig:
        return LogLineWebhookUserConfig.load_from_db()

    def set_log_line_webhook_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=LogLineWebhookUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def validate_log_line_webhook_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=LogLineWebhookUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def get_name_kick_config(self) -> NameKickUserConfig:
        return NameKickUserConfig.load_from_db()

    def set_name_kick_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        result = self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=NameKickUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )
        try:
            # A CONNECTED-only hook cannot see players who were already online
            # when the operator saved a new rule. Check the current roster once
            # so the updated policy takes effect immediately without adding a
            # permanent polling loop.
            from rcon.auto_kick import scan_current_players

            scan_current_players(self)
        except Exception:
            # The configuration has already been persisted. A transient RCON
            # failure must not make the API claim the save itself failed.
            logger.exception(
                "Unable to scan current players after name-kick config update"
            )
        return result

    def validate_name_kick_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=NameKickUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def get_rcon_connection_settings_config(self) -> RconConnectionSettingsUserConfig:
        return RconConnectionSettingsUserConfig.load_from_db()

    def set_rcon_connection_settings_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=RconConnectionSettingsUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def validate_rcon_connection_settings_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=RconConnectionSettingsUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def get_rcon_server_settings_config(self) -> RconServerSettingsUserConfig:
        return RconServerSettingsUserConfig.load_from_db()

    def set_rcon_server_settings_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=RconServerSettingsUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def validate_rcon_server_settings_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=RconServerSettingsUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    # TODO: legacy remove this in a few releases
    def get_scorebot_config(self) -> ScorebotUserConfig:
        return ScorebotUserConfig.load_from_db()

    def get_scoreboard_config(self) -> ScoreboardUserConfig:
        return ScoreboardUserConfig.load_from_db()

    def set_scoreboard_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=ScoreboardUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def validate_scoreboard_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=ScoreboardUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def get_standard_broadcast_messages(self) -> StandardBroadcastMessagesUserConfig:
        return StandardBroadcastMessagesUserConfig.load_from_db()

    def set_standard_broadcast_messages(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=StandardBroadcastMessagesUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def validate_standard_broadcast_messages(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=StandardBroadcastMessagesUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def get_standard_punishments_messages(self) -> StandardPunishmentMessagesUserConfig:
        return StandardPunishmentMessagesUserConfig.load_from_db()

    def set_standard_punishments_messages(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=StandardPunishmentMessagesUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def validate_standard_punishments_messages(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=StandardPunishmentMessagesUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def get_standard_welcome_messages(self) -> StandardWelcomeMessagesUserConfig:
        return StandardWelcomeMessagesUserConfig.load_from_db()

    def set_standard_welcome_messages(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=StandardWelcomeMessagesUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def validate_standard_welcome_messages(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=StandardWelcomeMessagesUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def get_steam_config(self) -> SteamUserConfig:
        return SteamUserConfig.load_from_db()

    def set_steam_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=SteamUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def validate_steam_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=SteamUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def get_vac_game_bans_config(self) -> VacGameBansUserConfig:
        return VacGameBansUserConfig.load_from_db()

    def set_vac_game_bans_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=VacGameBansUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def validate_vac_game_bans_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=VacGameBansUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def get_admin_pings_discord_webhooks_config(self) -> AdminPingWebhooksUserConfig:
        return AdminPingWebhooksUserConfig.load_from_db()

    def set_admin_pings_discord_webhooks_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=AdminPingWebhooksUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def validate_admin_pings_discord_webhooks_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=AdminPingWebhooksUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def get_audit_discord_webhooks_config(self) -> AuditWebhooksUserConfig:
        return AuditWebhooksUserConfig.load_from_db()

    def set_audit_discord_webhooks_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=AuditWebhooksUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def validate_audit_discord_webhooks_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=AuditWebhooksUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def get_camera_discord_webhooks_config(self) -> CameraWebhooksUserConfig:
        return CameraWebhooksUserConfig.load_from_db()

    def set_camera_discord_webhooks_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=CameraWebhooksUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def validate_camera_discord_webhooks_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=CameraWebhooksUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def get_chat_discord_webhooks_config(self) -> ChatWebhooksUserConfig:
        return ChatWebhooksUserConfig.load_from_db()

    def set_chat_discord_webhooks_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=ChatWebhooksUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def validate_chat_discord_webhooks_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=ChatWebhooksUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def get_kills_discord_webhooks_config(self):
        return KillsWebhooksUserConfig.load_from_db()

    def set_kills_discord_webhooks_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            by=by,
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            model=KillsWebhooksUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def validate_kills_discord_webhooks_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=KillsWebhooksUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def get_watchlist_discord_webhooks_config(self) -> WatchlistWebhooksUserConfig:
        return WatchlistWebhooksUserConfig.load_from_db()

    def set_watchlist_discord_webhooks_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=WatchlistWebhooksUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def validate_watchlist_discord_webhooks_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=WatchlistWebhooksUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def get_chat_commands_config(self):
        return ChatCommandsUserConfig.load_from_db()

    def set_chat_commands_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=ChatCommandsUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def validate_chat_commands_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=ChatCommandsUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def get_rcon_chat_commands_config(self):
        return RConChatCommandsUserConfig.load_from_db()

    def set_rcon_chat_commands_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=RConChatCommandsUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def validate_rcon_chat_commands_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=RConChatCommandsUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def get_log_stream_config(self):
        return LogStreamUserConfig.load_from_db()

    def set_log_stream_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=LogStreamUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def validate_log_stream_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=LogStreamUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def get_watch_killrate_config(self):
        return WatchKillRateUserConfig.load_from_db()

    def set_watch_killrate_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=WatchKillRateUserConfig,
            data=config or kwargs,
            dry_run=False,
            reset_to_default=reset_to_default,
        )

    def validate_watch_killrate_config(
        self,
        by: str,
        config: dict[str, Any] | BaseUserConfig | None = None,
        reset_to_default: bool = False,
        **kwargs,
    ) -> bool:
        return self._validate_user_config(
            command_name=inspect.currentframe().f_code.co_name,  # type: ignore
            by=by,
            model=WatchKillRateUserConfig,
            data=config or kwargs,
            dry_run=True,
            reset_to_default=reset_to_default,
        )

    def get_date_scoreboard(self, start: int, end: int):
        try:
            start_date = datetime.fromtimestamp(int(start))
        except (ValueError, KeyError, TypeError) as e:
            logger.error(e)
            start_date = datetime.now() - timedelta(minutes=60)
        try:
            end_date = datetime.fromtimestamp(int(end))
        except (ValueError, KeyError, TypeError) as e:
            logger.error(e)
            end_date = datetime.now()

        stats = TimeWindowStats()

        try:
            result = stats.get_players_stats_at_time(start_date, end_date)
        except Exception as e:
            logger.exception("Unable to produce date stats: %s", e)
            result = {}

        return result

    def get_player_message_catalog(self):
        from rcon.player_message_catalog import catalog
        from rcon.user_config.player_language import PlayerLanguageUserConfig
        return {"enabled":PlayerLanguageUserConfig.load_from_db().enabled,"templates":catalog()}

    def set_player_language_settings(self, enabled: bool, by: str):
        if type(enabled) is not bool:
            raise ValueError('Expected a boolean')
        from rcon.user_config.player_language import PlayerLanguageUserConfig
        old = PlayerLanguageUserConfig.load_from_db()
        PlayerLanguageUserConfig.save_to_db({"enabled":enabled})
        audit_user_config_differences(old_model=old,new_model={"enabled":enabled},
                                     command_name="set_player_language_settings",author=by)
        return True

    def set_player_message_translations(self, key: str, source: str, translations: dict,
                                        expected_revision: str, by: str):
        from rcon.player_messages import save_translation
        return save_translation(key=key,source=source,translations=translations,
                                expected_revision=expected_revision,by=by)

    def get_player_language(self, player_id: str):
        from rcon.player_language import get_profile, game_identity
        from rcon.models import PlayerMessageLocalizationAudit
        from sqlalchemy import select
        result=get_profile(player_id)
        with enter_session() as sess:
            rows=sess.scalars(select(PlayerMessageLocalizationAudit).where(
                PlayerMessageLocalizationAudit.player_id==game_identity(player_id)
            ).order_by(PlayerMessageLocalizationAudit.id.desc()).limit(10))
            result['recent_messages']=[{k:getattr(r,k) for k in
                ('created_at','server_number','action','language','original','delivered','outcome')} for r in rows]
        return result

    def set_player_language(self, player_id: str, language: str, by: str):
        from rcon.player_language import set_language
        return set_language(player_id,language)

    def preview_player_message(self, player_id: str, text: str, category: str='REASON', key: str | None=None,
                               translations: dict | None=None):
        from rcon.player_messages import localize_payload, render
        from rcon.player_language import get_profile
        from rcon.player_message_catalog import catalog
        if not isinstance(text,str) or len(text)>4000 or category not in ('MESSAGE','REASON'):
            raise ValueError('Invalid preview text/category')
        if key:
            definition=next((d for d in catalog() if d['key']==key),None)
            if definition is None: raise ValueError('Unknown template')
            # Keep placeholders visible in a template preview; actual actions
            # supply their own current values at the existing dispatch point.
            value=render(key,definition['source'],player_id=player_id,defaults=definition['defaults'],
                         enabled=True,binding_hash=definition.get('source_hash'),draft=translations)
        else:
            value=localize_payload(player_id,text,[category])
        return {**get_profile(player_id),'text':str(value),'original':getattr(value,'original',text),
                'delivered_language':getattr(value,'language','legacy'),'template_key':getattr(value,'template_key',None)}

    def get_message_templates(
        self, category: MessageTemplateCategory
    ) -> list[MessageTemplateType]:
        """Get all possible message type categories"""
        return get_message_templates(category=category)

    def get_message_template_categories(self) -> list[MessageTemplateCategory]:
        return get_message_template_categories()

    def get_message_template(self, id: int) -> MessageTemplateType | None:
        """Return the message template for the specified record if it exists"""
        res = get_message_template(id=id)

        return res.to_dict() if res else None

    def get_all_message_templates(self) -> AllMessageTemplateTypes:
        """Get all message templates by category"""
        return get_all_message_templates()

    def add_message_template(
        self, title: str, content: str, category: str | MessageTemplateCategory, by: str
    ) -> int:
        """Add a new message template and return the ID of the new record"""
        return add_message_template(
            title=title, content=content, category=category, author=by
        )

    def delete_message_template(self, id: int) -> bool:
        """Delete a specific message template"""
        return delete_message_template(id=id)

    def edit_message_template(
        self,
        id: int,
        title: str | None,
        content: str | None,
        category: str | MessageTemplateCategory | None,
        by: str,
    ) -> None:
        """Add a new message template and return the ID of the new record"""
        return edit_message_template(
            id=id, title=title, content=content, category=category, author=by
        )

    def get_webhook_queue_overview(
        self, queue_id: str
    ) -> webhook_service.QueueStatus | None:
        return webhook_service.get_queue_overview(queue_id=queue_id)

    def get_all_webhook_queues(self) -> list[str]:
        return webhook_service.get_all_queue_keys()

    def get_webhook_service_summary(self):
        """Return the overall status of the service

        All webhook queues, the number of queued messages, their rate limit bucket,
        the number of rate limits each bucket has had and whether we are globally rate limited
        """
        return webhook_service.webhook_service_summary()

    def get_webhook_dead_letters(self, limit: int = 100):
        """Return redacted webhook deliveries that require operator attention."""
        return webhook_service.get_dead_letter_messages(limit=limit)

    def retry_webhook_dead_letter(self, dead_letter_id: str) -> bool:
        """Requeue a single failed webhook delivery after the configuration is fixed."""
        return webhook_service.retry_dead_letter_message(dead_letter_id=dead_letter_id)

    def reset_webhook_queues(self) -> int:
        """Delete each queue; unprocessed messages may be lost depending on timing"""
        return webhook_service.reset_webhook_queues()

    def reset_all_webhook_queues_for_server_number(
        self, server_number: int | str
    ) -> int:
        """Delete each queue associated with the specified server number"""
        return webhook_service.reset_all_queues_for_server_number(
            server_number=server_number
        )

    def reset_webhook_queue(self, queue_id: str) -> bool:
        """Delete the specified queue; returning if it deleted any entries"""
        return webhook_service.reset_queue(queue_id=queue_id)

    def reset_webhook_queue_type(
        self, webhook_type: webhook_service.WebhookType | str
    ) -> int:
        """Delete each queue of wh_type (discord, etc.) returning the number of deleted queues"""
        return webhook_service.reset_queue_type(webhook_type=webhook_type)

    def reset_webhook_message_type(
        self, message_type: webhook_service.WebhookMessageType | str
    ) -> int:
        """Delete each queue of wh_type (discord, etc.) returning the number of deleted queues"""
        return webhook_service.reset_message_type(message_type=message_type)

    def set_match_timer(self, game_mode: str, length: int):
        super().set_match_timer(maps.GameMode[game_mode.upper()], length)

    def remove_match_timer(self, game_mode: str):
        super().remove_match_timer(maps.GameMode[game_mode.upper()])

    def set_warmup_timer(self, game_mode: str, length: int):
        super().set_warmup_timer(maps.GameMode[game_mode.upper()], length)

    def remove_warmup_timer(self, game_mode: str):
        super().remove_warmup_timer(maps.GameMode[game_mode.upper()])

    def disband_squad_by_name(self, team_name: str, squad_name: str, reason: str):
        team_name, squad_name = team_name.lower(), squad_name.lower()

        if team_name != "allies" and team_name != "axis":
            raise HLLCommandFailedError(
                "Invalid team_name argument. It must be either 'axis' or 'allies'."
            )
        if squad_name == "" or squad_name == "unassigned":
            raise HLLCommandFailedError(
                "Invalid squad_name argument. It cannot be an empty value or 'unassigned'."
            )

        online_players = self.get_detailed_players()["players"]

        squad_players = list(
            online_players[id]
            for id in online_players
            if online_players[id]["team"] == team_name
            and online_players[id]["unit_name"] == squad_name
        )

        if not squad_players:
            raise HLLCommandFailedError(
                f"Squad {squad_name} was not found in team {team_name}. It might have been disbanded already."
            )

        for player in squad_players:
            if not super().remove_player_from_squad(player["player_id"], reason):
                raise HLLCommandFailedError(
                    f"The game server rejected removing {player['player_id']} from squad {squad_name}."
                )

        return {
            "team_name": team_name,
            "squad_name": squad_name,
            "msg": f"Successfully disbanded {squad_name} squad in team {team_name}",
        }

    def edit_player_soldier(
        self,
        player_id: str,
        name: str | None = None,
        level: int = 0,
        platform: str | None = None,
        clan_tag: str | None = None,
        eos_id: str | None = None,
    ):
        """
        Update NULL fields only in PlayerSoldier for the given player_id.
        Does not overwrite any existing non-null values.
        Returns the updated soldier as dict or None if not found.
        """
        from rcon.models import enter_session, PlayerSoldier

        with enter_session() as sess:
            soldier_db, changed = PlayerSoldier.update_missing_fields(
                sess,
                player_id,
                name=name,
                level=level,
                platform=platform,
                clan_tag=clan_tag,
                eos_id=eos_id,
            )
            if not soldier_db:
                return HLLCommandFailedError(
                    f"Player {player_id} was not found. The soldier could not be updated."
                )
            if not changed:
                return {
                    "soldier": soldier_db.to_dict(),
                    "msg": "Success!\nSome fields have not been saved as only null values are allowed to be modified.",
                }
            return {
                "soldier": soldier_db.to_dict(),
                "msg": "Successfully updated soldier details.",
            }

    def edit_player_account(
        self,
        player_id: str,
        name: str | None = None,
        discord_id: str | None = None,
        is_member: bool = False,
        country: str | None = None,
        lang: str | None = None,
        language: str | None = None,
    ):
        """
        Update PlayerAccount fields for the given player_id.

        ``language`` explicitly updates the shared player-language preference.
        Omitting it preserves that preference. ``lang`` remains a legacy alias;
        an unchanged legacy value cannot reset a newer explicit preference.
        Account metadata and language are committed in the same transaction.
        All fields can be updated, including setting them to null.
        Returns dict with account data and success message.
        """
        from rcon.models import enter_session, PlayerAccount
        from rcon import player_language, voice_language
        requested = language if language is not None else lang
        locale = voice_language.normalize_language(requested) if requested is not None else None
        if requested is not None and not locale:
            raise ValueError("Expected a language code")
        if language is not None and lang is not None and voice_language.normalize_language(lang) != locale:
            raise ValueError("Conflicting language fields")

        with enter_session() as sess:
            account_db = PlayerAccount.update_account(
                sess,
                player_id,
                name=name,
                discord_id=discord_id,
                is_member=is_member,
                country=country,
                lang=None,
            )
            if not account_db:
                return HLLCommandFailedError(
                    f"Player {player_id} was not found. The account could not be updated."
                )

            # An omitted language is a metadata-only edit. Older clients submit
            # the unchanged legacy field too; do not let that reset a newer
            # explicit (possibly bilingual) preference.
            if locale and (language is not None or locale != account_db.lang):
                player_language.set_language_in_session(sess, player_id, locale)
            sess.flush()
            return {
                "account": account_db.to_dict(),
                "msg": "Successfully updated account details.",
            }


class HLLRconAPI(RconAPI, HLLRcon):
    pass


class HLLVRconAPI(RconAPI, HLLVRcon):
    pass
