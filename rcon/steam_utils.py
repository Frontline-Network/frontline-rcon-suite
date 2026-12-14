import datetime
import logging
import math
import re
import time
from dataclasses import dataclass
from functools import wraps
from typing import TYPE_CHECKING, Any, Iterable, Sequence

from sqlalchemy import or_, select
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Session, contains_eager, joinedload
from sqlalchemy.sql.expression import func

from rcon.cache_utils import ttl_cache
from rcon.models import PlayerID, SteamInfo, enter_session
from rcon.types import SteamBansType, SteamInfoType, SteamPlayerSummaryType
from rcon.user_config.steam import SteamUserConfig
from rcon.utils import batched

if TYPE_CHECKING:
    from steam.webapi import WebAPI

logger = logging.getLogger(__name__)
last_steam_api_key_warning = datetime.datetime.now()

STEAM_API_MAX_STEAM_IDS = 100
STEAM_API_TIMEOUT_SECONDS = 10

STEAM_API: "WebAPI | None" = None
SENSITIVE_QUERY_PARAMETER = re.compile(
    r"([?&](?:key|api_key|apikey)=)[^&\s]+", re.IGNORECASE
)


def redact_steam_error(error: BaseException | str) -> str:
    """Return an exception message without credentials embedded in query strings."""
    return SENSITIVE_QUERY_PARAMETER.sub(r"\1<redacted>", str(error))


def get_steam_api() -> "WebAPI":
    """Maintain a single initialized instance of the Steam WebAPI"""
    global STEAM_API
    if STEAM_API is None:
        # RQ also imports the local ID helpers for jobs that never call Steam.
        from steam.webapi import WebAPI

        api_key = get_steam_api_key()
        # The steam package defaults to 30 seconds; use a shorter explicit bound.
        STEAM_API = WebAPI(key=api_key, http_timeout=STEAM_API_TIMEOUT_SECONDS)

    return STEAM_API


def get_steam_api_key() -> str | None:
    """Return the servers steam API key if configured"""
    global last_steam_api_key_warning

    config = SteamUserConfig.load_from_db()
    if config.api_key is None or config.api_key == "":
        timestamp = datetime.datetime.now()
        # Only log once an hour or it is super spammy
        if (timestamp - last_steam_api_key_warning).total_seconds() > 3600:
            logger.warning("Steam API key is not set some features will be disabled.")
            last_steam_api_key_warning = timestamp

    return config.api_key


def is_steam_id_64(player_id: str) -> bool:
    """Test if an ID is a steam_id_64 or a windows store ID"""
    if len(player_id) == 17 and player_id.isdigit():
        return True
    return False


def filter_steam_ids():
    """Remove any non steam ID player IDs from `player_ids`"""

    def decorator(f):
        @wraps(f)
        def wrapper(player_ids: Iterable[str], *args, **kwargs):
            # Keep each upstream batch deterministic and duplicate-free.
            player_ids = sorted(set([id_ for id_ in player_ids if is_steam_id_64(id_)]))
            return f(player_ids=player_ids, *args, **kwargs)

        return wrapper

    return decorator


@dataclass
class ReturnValue:
    """Used to return a pickleable/callable object for the redis cache

    This avoids errors like:
        AttributeError: Can't pickle local object 'filter_steam_id.<locals>.decorator.<locals>.wrapper.<locals>.<lambda>'

    """

    def __init__(self, value: Any = None):
        self.value = value

    def __call__(self, *args: Any, **kwds: Any) -> Any:
        return self.value


def filter_steam_id(return_value: Any = None):
    """Return `return_value` if the wrapped function is called with a non steam ID"""

    def decorator(f):
        @wraps(f)
        def wrapper(player_id: str, *args, **kwargs):
            if is_steam_id_64(player_id):
                return f(player_id=player_id, *args, **kwargs)
            else:
                return ReturnValue(value=return_value)()

        return wrapper

    return decorator


@filter_steam_id()
@ttl_cache(60 * 60 * 12, cache_falsy=False, is_method=False)
def fetch_steam_player_summary_player(
    player_id: str,
) -> SteamPlayerSummaryType | None:
    """Fetch a single players steam profile

    This should never be used in any context where you know more than one steam ID
    in advance, instead use `fetch_steam_player_summary_mult_players` and pass all
    the steam IDs at once to reduce API calls
    """
    player_prof = fetch_steam_player_summary_mult_players(player_ids=[player_id])
    if player_prof:
        return player_prof.get(player_id)


@filter_steam_ids()
def fetch_steam_player_summary_mult_players(
    player_ids: Iterable[str],
) -> dict[str, SteamPlayerSummaryType]:
    """Fetch steam API profile info for each player

    https://partner.steamgames.com/doc/webapi/isteamuser

    This should be used in any context where we're querying more than a single
    player at a time because we can batch API calls for up to 100 steam IDs at a time
    """
    api = get_steam_api()

    # The steam API limits requests to 100 steam IDs at a time, process multiple
    # requests for any list larger than 100, but fit as many steam IDs into the
    # same API request as possible to help with rate limiting
    raw_profiles: list[SteamPlayerSummaryType] = []

    if api.key:
        from steam.exceptions import SteamError

        for chunk in batched(player_ids, STEAM_API_MAX_STEAM_IDS):
            chunk_steam_ids = ",".join(chunk)
            try:
                logger.info("Fetching player summaries for %s steam IDs", len(chunk))
                started = time.perf_counter()
                try:
                    raw_result = api.ISteamUser.GetPlayerSummaries(steamids=chunk_steam_ids)
                finally:
                    logger.info("Steam player summary request finished in %.3fs", time.perf_counter() - started)
                chunk_profiles: list[SteamPlayerSummaryType] = raw_result["response"][
                    "players"
                ]
                raw_profiles.extend(chunk_profiles)
            except SteamError as e:
                logger.error("Steam API error: %s", redact_steam_error(e))
            except AttributeError:
                logger.error("Steam API key is invalid, can't fetch steam profile")
                break
            except IndexError:
                logger.error("Steam: no player(s) found")
            except Exception as e:
                logger.error(
                    "Unexpected error while fetching Steam profiles (%s): %s",
                    type(e).__name__,
                    redact_steam_error(e),
                )

    return {raw["steamid"]: raw for raw in raw_profiles}


@filter_steam_ids()
def fetch_steam_bans_mult_players(
    player_ids: Sequence[str],
) -> dict[str, SteamBansType]:
    """Fetch steam API ban info for each player

    https://partner.steamgames.com/doc/webapi/isteamuser

    This should be used in any context where we're querying more than a single
    player at a time because we can batch API calls for up to 100 steam IDs at a time
    """
    api = get_steam_api()

    # The steam API limits requests to 100 steam IDs at a time, process multiple
    # requests for any list larger than 100, but fit as many steam IDs into the
    # same API request as possible to help with rate limiting
    raw_bans: list[SteamBansType] = []
    if api.key:
        from steam.exceptions import SteamError

        try:
            for chunk in batched(player_ids, STEAM_API_MAX_STEAM_IDS):
                chunk_steam_ids = ",".join(chunk)
                logger.info("Fetching player bans for %s steam IDs", len(chunk))
                started = time.perf_counter()
                try:
                    raw_result = api.ISteamUser.GetPlayerBans(  # type: ignore
                        steamids=chunk_steam_ids
                    )
                finally:
                    logger.info("Steam ban request finished in %.3fs", time.perf_counter() - started)
                chunk_bans: SteamBansType = raw_result["players"]
                raw_bans.extend(chunk_bans)  # type: ignore

        except SteamError as e:
            logger.error("Steam API error: %s", redact_steam_error(e))
        except AttributeError:
            logger.error("Steam API key is invalid, can't fetch steam profile")
        except IndexError:
            logger.error("Steam no player found")
        except:
            logger.error("Unexpected error while fetching steam bans")

    return {raw["SteamId"]: raw for raw in raw_bans}


@filter_steam_id()
@ttl_cache(60 * 60 * 12, cache_falsy=False, is_method=False)
def fetch_steam_bans_player(player_id: str) -> SteamBansType | None:
    """Fetch a single players steam bans

    This should never be used in any context where you know more than one steam ID
    in advance, instead use `fetch_steam_bans_mult_players` and pass all
    the steam IDs at once to reduce API calls
    """
    player = fetch_steam_bans_mult_players(player_ids=[player_id])
    if player:
        return player.get(player_id)


def get_roster_steam_fields(player_ids: Iterable[str]) -> dict[str, dict]:
    """Fetch only fields consumed by the already cached five-second roster.

    The database is the long-lived copy. Caching entire lists for twelve
    hours retained a new copy of everyone's Steam profile on each join.
    """
    ids = list(dict.fromkeys(player_ids))
    if not ids:
        return {}
    statement = (
        select(PlayerID.player_id, SteamInfo.country, SteamInfo.bans)
        .join(SteamInfo, SteamInfo.player_id_id == PlayerID.id)
        .where(PlayerID.player_id.in_(ids))
    )
    with enter_session() as sess:
        return {
            pid: {"country": country or None, "bans": bans}
            for pid, country, bans in sess.execute(statement)
        }
    return {}


def get_steam_profiles_mult_players(
    steam_id_64s: Iterable[str], sess: Session | None = None
) -> dict[str, SteamInfoType | None]:
    """Query the database for the specified players steam info (profile/country/bans)"""
    steam_id_64s = list(dict.fromkeys(steam_id_64s))
    if not steam_id_64s:
        return {}
    stmt = (
        select(PlayerID)
        .options(joinedload(PlayerID.steaminfo))
        .where(PlayerID.player_id.in_(steam_id_64s))
    )

    profiles: dict[str, SteamInfoType | None] = dict.fromkeys(steam_id_64s, None)
    if sess is None:
        with enter_session() as sess:
            # Needed to avoid an DetachedInstanceError error
            sess.expire_on_commit = False
            players = sess.scalars(stmt).all()
    else:
        players = sess.scalars(stmt).all()

    for p in players:
        profiles[p.player_id] = p.steaminfo.to_dict() if p.steaminfo else None

    return profiles


@ttl_cache(60 * 60 * 12, cache_falsy=False, is_method=False)
def get_steam_profile(
    steam_id_64: str, sess: Session | None = None
) -> SteamInfoType | None:
    """Query the database for a specific players steam info (profile/country/bans)"""
    return get_steam_profiles_mult_players(steam_id_64s=[steam_id_64], sess=sess).get(
        steam_id_64
    )


def _get_player_country_code(profile: SteamPlayerSummaryType | None):
    """Extract a players 2 digit ISO 3166 country code from their steam profile"""
    if not profile:
        return None

    is_private = profile.get("communityvisibilitystate", 1) != 3
    return profile.get("loccountrycode", "private" if is_private else None)


def update_db_player_info(sess: Session, players: list[PlayerID]) -> tuple[int, int]:
    """Fetch steam API info for each player and update their database record

    This should be used in any context where we're updating more than a single
    player at a time because we can batch API calls for up to 100 steam IDs at a time

    Args:
        sess: An sqlalchemy session, unused but included to force it to only be
            called from within an active session so the database records will be updated
        player: A list of player records
    """
    steam_id_64s = [player.player_id for player in players]
    # This scheduled job persists the result in SQL. Do not retain duplicate
    # 100-player pages in Redis. Interactive single-player lookups stay cached.
    profiles = fetch_steam_player_summary_mult_players(player_ids=steam_id_64s)
    bans = fetch_steam_bans_mult_players(player_ids=steam_id_64s)

    for player in players:
        player_prof = profiles.get(player.player_id)
        player_ban = bans.get(player.player_id)

        # Don't edit the record and change the updated time if we have no new information
        if player_prof is None and player_ban is None:
            continue

        country_code = _get_player_country_code(player_prof)
        if player.steaminfo:
            # Don't overwrite existing info if there are errors making
            # the steam API calls
            if player_prof:
                player.steaminfo.profile = player_prof

            if player_ban:
                player.steaminfo.bans = player_ban

            if country_code:
                player.steaminfo.country = country_code
        else:
            player.steaminfo = SteamInfo(
                profile=player_prof,
                bans=player_ban,
                country=country_code,
                player=player,
            )

    return len(profiles), len(bans)


def update_missing_old_steam_info_single_player(
    sess: Session,
    player: PlayerID,
    age_limit: datetime.timedelta = datetime.timedelta(hours=12),
):
    """Fetch steam API info if missing or older than age_limit for a single player

    Since this only calls the API for a single steam ID at a time and the requests
    can include up to 100 steam IDs, this should only be used in the context where we're
    updating info for a single player at a time, like when they connect to the game server

    Args:
        sess: An sqlalchemy session, unused but included to force it to only be
            called from within an active session so the database records will be updated
        player: The desired players database record
        age_limit: timedelta after which a refresh will be attempted from the steam API
    """

    profile = None
    country_code = None
    bans = None
    if (
        player.steaminfo is None
        or player.steaminfo.updated is None
        or player.steaminfo.profile is None
        or player.steaminfo
        and player.steaminfo.updated
        and (datetime.datetime.utcnow() - player.steaminfo.updated) >= age_limit
    ):
        # Fetch both the profile and bans
        profile = _fetch_linked_player_summary(player)
        country_code = _get_player_country_code(profile)
        bans = fetch_steam_bans_player(player.player_id)

    elif player.steaminfo and player.steaminfo.bans is None:
        # Fetch the bans if they're missing
        bans = fetch_steam_bans_player(player.player_id)
    elif (
        player.steaminfo
        and player.steaminfo.profile is None
        or player.steaminfo.country is None
    ):
        # Fetch the profile if the profile or country code is missing
        profile = _fetch_linked_player_summary(player)
        country_code = _get_player_country_code(profile)

    if player.steaminfo is None:
        steam_info = SteamInfo(
            profile=profile, country=country_code, bans=bans, player=player
        )
        if profile or bans:
            steam_info.updated = datetime.datetime.utcnow()
        sess.add(steam_info)
        player.steaminfo = steam_info
    else:
        if profile:
            player.steaminfo.profile = profile
            player.steaminfo.country = country_code
        if bans:
            player.steaminfo.bans = bans
        if profile or bans:
            player.steaminfo.updated = datetime.datetime.utcnow()


def _fetch_linked_player_summary(player):
    # Only the public profile lookup uses this association. Ban identity and
    # every game-server command keep their existing native-ID paths.
    from rcon.player_country_language import steam_account_id
    identity = steam_account_id(player.player_id)
    if identity is None and re.fullmatch(r"[0-9a-fA-F]{32}", str(player.player_id)):
        identity = steam_account_id(getattr(player, "steam_id", None))
    if identity is None:
        return None
    profile = fetch_steam_player_summary_player(identity)
    return profile if isinstance(profile, dict) and profile.get("steamid") == identity else None


def enrich_db_users(chunk_size=100, update_from_days_old=30):
    """Use the Steam API to update steam profiles/bans for missing or old records"""
    max_age = datetime.datetime.utcnow() - datetime.timedelta(days=update_from_days_old)
    last_player_db_id = 0
    page_number = 0

    logger.info("Updating steam profiles/bans for missing/old users")
    while True:
        # A server-side streaming cursor keeps one transaction open for the
        # entire enrichment job, including every Steam API wait. Keyset pages
        # bound both memory and transaction lifetime to one chunk instead.
        with enter_session() as sess:
            stmt = (
                select(PlayerID)
                .options(contains_eager(PlayerID.steaminfo))
                .outerjoin(SteamInfo)
                .where(PlayerID.id > last_player_db_id)
                .where(func.length(PlayerID.player_id) == 17)
                .where(
                    or_(
                        PlayerID.steaminfo == None,
                        SteamInfo.updated <= max_age,
                        SteamInfo.bans == JSONB.NULL,
                        SteamInfo.profile == JSONB.NULL,
                    )
                )
                .order_by(PlayerID.id)
                .limit(chunk_size)
            )
            players = list(sess.scalars(stmt))
            if not players:
                break

            page_number += 1
            last_player_db_id = players[-1].id
            try:
                logger.info(
                    "Updating page %s steam profile/bans, first steam ID of page: %s",
                    page_number,
                    players[0],
                )
                num_profs, num_bans = update_db_player_info(sess, players=players)

                logger.info(
                    "%s profiles, %s bans fetched from steam API",
                    num_profs,
                    num_bans,
                )
            except Exception as e:
                logger.error(
                    "Error while fetching Steam page %s (%s): %s",
                    page_number,
                    type(e).__name__,
                    redact_steam_error(e),
                )

        # Throttle only after the page transaction has committed and closed.
        time.sleep(1)


if __name__ == "__main__":
    enrich_db_users()
