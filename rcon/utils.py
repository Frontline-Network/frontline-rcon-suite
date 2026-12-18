import inspect
import logging
import os
import secrets
from collections.abc import Mapping
from datetime import UTC, datetime, timedelta, timezone
from functools import cache
from itertools import islice
from typing import Any, Callable, Generic, Iterable, Iterator, Optional, TypeVar, overload

import hllrcon
import orjson
import redis
import redis.exceptions

from rcon.cache_utils import get_redis_pool
from rcon.game.registry import game_switch
from rcon.models import GameLayout
from rcon.types import GameEnum, GetDetailedPlayer, MapInfo, PlayerInfoType, PlayerStat, PlayerStatsType, StructuredLogLineWithMetaData
from rcon.maps import Layer, parse_map_string, LAYERS, Environment, GameMode, UNKNOWN_MAP_NAME

logger = logging.getLogger("rcon")

PLAYER_ID = "player_id"
NAME = "name"
ROLE = "role"


class DefaultStringFormat(dict):
    """Base class for str.format usage to not crash with invalid keys"""

    def __missing__(self, key):
        logger.error("Invalid key=%s used in string format")
        return key


INDEFINITE_VIP_DATE = datetime(
    year=3000,
    month=1,
    day=1,
    tzinfo=timezone.utc,
)


ALL_ROLES = (
    "armycommander",
    "officer",
    "rifleman",
    "assault",
    "automaticrifleman",
    "medic",
    "support",
    "heavymachinegunner",
    "antitank",
    "engineer",
    "tankcommander",
    "crewman",
    "spotter",
    "sniper",
    "artilleryobserver",
    "operator",
    "gunner",
)

ALL_ROLES_KEY_INDEX_MAP = {v: i for i, v in enumerate(ALL_ROLES)}


@cache
def get_squad_leader_roles(game: GameEnum) -> frozenset[str]:
    """Return the squad-leader role names for the selected game profile."""

    role_cls = game_switch(game, hllrcon.HLLRole, hllrcon.HLLVRole)
    return frozenset(
        role.name.lower() for role in role_cls.all() if role.is_squad_leader
    )


@cache
def get_role_unit_types(game: GameEnum) -> dict[str, str]:
    """Return CRCON squad categories for every role exposed by a game.

    HLL Vietnam reports mortar and helicopter platoons as ordinary infantry in
    the player payload. The role catalog is the authoritative way to retain
    those specialist categories without hard-coding a transient live roster.
    """

    role_cls = game_switch(game, hllrcon.HLLRole, hllrcon.HLLVRole)
    result: dict[str, str] = {}
    for role in role_cls.all():
        name = role.name.lower()
        if name == "armycommander":
            unit_type = "commander"
        elif getattr(role, "is_tanker", False):
            unit_type = "armor"
        elif getattr(role, "is_recon", False):
            unit_type = "recon"
        elif getattr(role, "is_artillery", False):
            unit_type = "artillery"
        elif getattr(role, "is_mortar", False):
            unit_type = "mortar"
        elif getattr(role, "is_helicopter", False):
            unit_type = "helicopter"
        else:
            unit_type = "infantry"
        result[name] = unit_type
    return result


def get_role_unit_type(game: GameEnum, role: str | None) -> str:
    """Resolve a live role to a stable CRCON squad category."""

    normalized = str(role or "").replace(" ", "").lower()
    return get_role_unit_types(game).get(normalized, "infantry")


def get_team_labels(
    game: GameEnum,
    allied_faction_id: int | None,
    axis_faction_id: int | None,
) -> dict[str, str]:
    """Return game-facing faction labels while preserving logical team keys."""

    faction_cls = game_switch(game, hllrcon.HLLFaction, hllrcon.HLLVFaction)

    def label(faction_id: int | None, fallback: str) -> str:
        try:
            faction = faction_cls.by_id(faction_id)
        except (TypeError, ValueError):
            return fallback
        return str(faction.short_name or faction.name or fallback)

    return {
        "allies": label(allied_faction_id, "Allies"),
        "axis": label(axis_faction_id, "Axis"),
    }


T = TypeVar("T")

# Represents a redis stream ID, these are by default
# the unix timestamp of when the element was added
# with a 0 indexed sequence number when there are
# multiple entries at the same timestamp
# ex: "1526919030474-0"
StreamID = str | None

REDIS_STREAM_OUT_OF_ORDER = (
    "The ID specified in XADD is equal or smaller than the target stream top item"
)
REDIS_STREAM_INVALID_ID = "Invalid stream ID specified as stream command argument"


class StreamOlderElement(Exception):
    """Raised when trying to add an element older than the newest element"""


class StreamInvalidID(Exception):
    """Raised when a stream does not contain the requested element"""


class StreamNoElements(Exception):
    """Raised when a stream query returns no elements"""


class Stream(Generic[T]):
    def __init__(
        self, key, serializer=orjson.dumps, deserializer=orjson.loads, maxlen=10_000
    ) -> None:
        self.red = redis.StrictRedis(connection_pool=get_redis_pool())
        self.key = key
        self.serializer = serializer
        self.deserializer = deserializer
        self.maxlen = maxlen

    def _to_compatible_object(self, obj: dict[Any, Any]) -> T:
        return {self.serializer(k): self.serializer(v) for k, v in obj.items()}

    def _from_compatible_object(self, raw_obj: dict[bytes, bytes]):
        return {self.deserializer(k): self.deserializer(v) for k, v in raw_obj.items()}

    def __len__(self) -> int:
        return self.red.xlen(self.key)  # type: ignore

    def __getitem__(self, key: StreamID) -> tuple[StreamID, T]:
        id_: bytes
        obj: dict[bytes, bytes]
        try:
            id_, obj = next(self.range(min_id=key, max_id=key))
            return (id_.decode(), self._to_compatible_object(obj))
        except IndexError:
            raise KeyError(key)

    def add(
        self,
        obj: dict[Any, Any],
        custom_id: str | None = None,
        approximate_size=True,
        make_non_existent_stream=True,
        min_id_to_retain: StreamID | None = None,
        limit: int | None = None,
    ) -> StreamID:
        """Serialize and add the given object returning its redis stream ID"""
        custom_id = custom_id or "*"

        # Redis can only store key/value pairs that are
        # bytes | memoryview | str | int | float
        # so we serialize keys and values when adding
        # and deserialize when returning
        compatible_dict = self._to_compatible_object(obj)

        try:
            added_id: StreamID = self.red.xadd(
                name=self.key,
                fields=compatible_dict,
                id=custom_id,
                maxlen=self.maxlen,
                approximate=approximate_size,
                nomkstream=not make_non_existent_stream,
                minid=min_id_to_retain,
                limit=limit,
            )
            return added_id.decode()
        except redis.exceptions.ResponseError as e:
            if e.args[0] == REDIS_STREAM_OUT_OF_ORDER:
                raise StreamOlderElement
            else:
                raise

    def delete(self, *ids) -> int:
        """Delete ids from the stream returning the number deleted"""
        return self.red.xdel(self.key, *ids)

    def read(
        self,
        last_id: str | None = None,
        count: int | None = None,
        block_ms: int | None = None,
    ):
        if last_id is None:
            last_id = "$"

        try:
            response = self.red.xread(
                streams={self.key: last_id}, count=count, block=block_ms
            )
        except redis.exceptions.ResponseError:
            raise StreamInvalidID(REDIS_STREAM_INVALID_ID)

        body: dict[bytes, bytes]
        if response:
            body = response[0][1]
            id_: bytes
            return [
                (id_.decode(), self._from_compatible_object(obj)) for id_, obj in body
            ]
        else:
            raise StreamNoElements

    def range(
        self, min_id="-", max_id="+", count: int | None = None, exclusive_start=False
    ):
        if exclusive_start:
            min_id = "(" + min_id

        response: Iterable[tuple[bytes, dict[bytes, bytes]]] = self.red.xrange(
            self.key, min=min_id, max=max_id, count=count
        )
        id_: bytes
        body: dict[bytes, bytes]
        if response:
            for id_, body in response:
                yield id_.decode(), self._from_compatible_object(body)

    def rev_range(
        self, max_id="+", min_id="-", count: int | None = None, exclusive_start=False
    ):
        if exclusive_start:
            max_id = "(" + max_id

        response: Iterable[tuple[bytes, dict[bytes, bytes]]] = self.red.xrevrange(
            self.key, max=max_id, min=min_id, count=count
        )

        id_: bytes
        body: dict[bytes, bytes]
        if response:
            for id_, body in response:
                yield id_.decode(), self._from_compatible_object(body)

    def info(self, full: bool = False):
        response = self.red.xinfo_stream(self.key, full=full)
        return response

    def head(self) -> tuple[StreamID, T] | None:
        try:
            id_, obj = list(self.range(count=1))[0]
            return id_, obj
        except IndexError:
            return None

    def tail(self) -> tuple[StreamID, T] | None:
        try:
            id_, obj = list(self.rev_range(count=1))[0]
            return id_, obj
        except IndexError:
            return None


class FixedLenList(Generic[T]):
    def __init__(
        self,
        key: str,
        max_len: int = 100,
        serializer: Callable[[T], bytes | str] = orjson.dumps,
        deserializer: Callable[[bytes | str], T] = orjson.loads,
    ) -> None:
        self.red = redis.StrictRedis(connection_pool=get_redis_pool())
        self.max_len = max_len
        self.serializer = serializer
        self.deserializer = deserializer
        self.key = key

    def add(self, obj: T) -> None:
        """Push to the left and trim to max_len."""
        pipe = self.red.pipeline()
        pipe.lpush(self.key, self.serializer(obj))
        pipe.ltrim(self.key, 0, self.max_len - 1)
        pipe.execute()

    def remove(self, obj: T) -> None:
        """Remove all occurrences of obj."""
        self.red.lrem(self.key, 0, self.serializer(obj))

    def update(self, index: int, obj: T) -> None:
        """Replace the element at index."""
        self.red.lset(self.key, index, self.serializer(obj))

    def lpush(self, obj: T) -> None:
        """Push to the left (no trimming)."""
        self.red.lpush(self.key, self.serializer(obj))

    def lpop(self) -> T | None:
        """Pop from the left. Returns None if empty."""
        val = self.red.lpop(self.key)
        if val is None:
            return None
        return self.deserializer(val)

    @overload
    def __getitem__(self, index: int) -> T: ...

    @overload
    def __getitem__(self, index: slice) -> list[T]: ...

    def __getitem__(self, index: slice | int) -> T | list[T]:
        if isinstance(index, slice):
            if index.step is not None:
                raise ValueError("Step is not supported")
            start, stop, _ = index.indices(len(self))
            if start >= stop:
                return []

            # Redis LRANGE uses an inclusive end while Python slices use an
            # exclusive stop. Keeping that distinction here also guarantees
            # that a request for N elements never transfers N + 1 elements.
            end = stop - 1
            return [self.deserializer(o) for o in self.red.lrange(self.key, start, end)]

        val = self.red.lindex(self.key, index)
        if val is None:
            raise IndexError("Index out of bound")
        return self.deserializer(val)

    def __setitem__(self, index: int, obj: T) -> None:
        self.update(index, obj)

    def __delitem__(self, index: int) -> None:
        val = self.red.lindex(self.key, index)
        if val is None:
            raise IndexError("Index out of bound")
        self.red.lrem(self.key, 1, val)

    def __iter__(self) -> Iterator[T]:
        for o in self.red.lrange(self.key, 0, -1):
            yield self.deserializer(o)

    def iter_range(
        self,
        start: int = 0,
        stop: int | None = None,
        page_size: int = 500,
    ) -> Iterator[T]:
        """Iterate over a bounded range without loading the full Redis list.

        ``stop`` follows normal Python slice semantics and is exclusive. A
        missing stop reads until Redis returns a short page. Callers that can
        stop early therefore transfer only the pages they actually inspect.
        """
        if page_size <= 0:
            raise ValueError("page_size must be greater than zero")
        if start < 0:
            raise ValueError("start must not be negative")
        if stop is not None and stop < start:
            return

        offset = start
        while stop is None or offset < stop:
            page_stop = offset + page_size
            if stop is not None:
                page_stop = min(page_stop, stop)
            requested_count = page_stop - offset

            raw_page = self.red.lrange(self.key, offset, page_stop - 1)
            if not raw_page:
                break

            for raw_item in raw_page:
                yield self.deserializer(raw_item)

            offset += len(raw_page)
            if len(raw_page) < requested_count:
                break

    def __len__(self) -> int:
        return self.red.llen(self.key)

    def __contains__(self, obj: T) -> bool:
        # Note: this is O(N) – fine for modest max_len
        return self.serializer(obj) in self.red.lrange(self.key, 0, -1)

    def clear(self) -> None:
        self.red.delete(self.key)


def logs_deserializer(data: bytes | str) -> StructuredLogLineWithMetaData:
    """
    A custom deserializer that ensures conversion of datetime strings
    to datetime.datetime objects
    """
    obj = orjson.loads(data)

    if "event_time" in obj:
        if isinstance(obj["event_time"], (int, float)):
            obj["event_time"] = datetime.fromtimestamp(obj["event_time"])
        elif isinstance(obj["event_time"], str):
            obj["event_time"] = datetime.fromisoformat(obj["event_time"])

    return obj

class LogsHistory(FixedLenList[StructuredLogLineWithMetaData]):
    def __init__(self, key: str = "logs_history", max_len: int = 100_000):
        super().__init__(key, max_len, deserializer=logs_deserializer)

    def select_snapshot(self, stop, predicate, page_size=500):
        """Filter bounded pages from one consistent list, even during LPUSH."""
        if page_size <= 0:
            raise ValueError("page_size must be greater than zero")
        if stop <= 0:
            return []
        # WATCH covers both insertion and trimming. Do not publish any rows
        # before EXEC confirms the offsets were stable throughout the read.
        with self.red.pipeline() as pipe:
            selected = []
            try:
                pipe.watch(self.key)
                for start in range(0, stop, page_size):
                    page = pipe.lrange(self.key, start, min(start + page_size, stop) - 1)
                    selected.extend(row for raw in page if predicate(row := self.deserializer(raw)))
                    if len(page) < page_size:
                        break
                pipe.multi()
                pipe.llen(self.key)
                pipe.execute()
                return selected
            except redis.exceptions.WatchError:
                # Bound retries under constant traffic. A single atomic read
                # still decodes only one row at a time instead of 20k dicts.
                selected.clear()
        return [row for raw in self.red.lrange(self.key, 0, stop - 1)
                if predicate(row := self.deserializer(raw))]


class LogsHistorySnapshot:
    """Cache decoded log-history pages for reuse within one computation cycle."""

    def __init__(self, history: LogsHistory | None = None, page_size: int = 500):
        if page_size <= 0:
            raise ValueError("page_size must be greater than zero")
        self.history = history if history is not None else LogsHistory()
        self.page_size = page_size
        self._pages: dict[int, list[StructuredLogLineWithMetaData]] = {}

    def _get_page(self, page_start: int) -> list[StructuredLogLineWithMetaData]:
        page = self._pages.get(page_start)
        if page is None:
            page = list(
                self.history.iter_range(
                    start=page_start,
                    stop=page_start + self.page_size,
                    page_size=self.page_size,
                )
            )
            self._pages[page_start] = page
        return page

    def iter_range(
        self,
        start: int = 0,
        stop: int | None = None,
        page_size: int | None = None,
    ) -> Iterator[StructuredLogLineWithMetaData]:
        """Iterate cached, page-aligned data from the underlying log list."""
        if start < 0:
            raise ValueError("start must not be negative")
        if stop is not None and stop < start:
            return

        page_start = start - (start % self.page_size)
        offset_in_page = start - page_start
        current_index = start

        while stop is None or current_index < stop:
            page = self._get_page(page_start)
            if not page or offset_in_page >= len(page):
                break

            page_stop = len(page)
            if stop is not None:
                page_stop = min(page_stop, offset_in_page + stop - current_index)

            for item in page[offset_in_page:page_stop]:
                yield item
                current_index += 1

            if len(page) < self.page_size:
                break

            page_start += self.page_size
            offset_in_page = 0


class MapsHistory(FixedLenList[MapInfo]):
    def __init__(self, key="maps_history", max_len=500):
        super().__init__(key, max_len)

    def get_current_map(self) -> MapInfo | None:
        try:
            return self[0]
        except IndexError:
            return None

    def save_map_end(
        self,
        old_map: str,
        end_timestamp: int | None = None,
        *,
        start_timestamp: int | None = None,
    ) -> MapInfo | None:
        """Close only the expected, still-open round; never extend an old one."""
        ts = end_timestamp or int(datetime.now(tz=UTC).timestamp())
        with self.red.pipeline() as pipe:
            while True:
                try:
                    pipe.watch(self.key)
                    raw = pipe.lindex(self.key, 0)
                    prev = self.deserializer(raw) if raw else None
                    if (
                        not prev
                        or prev["name"] != old_map
                        or prev["start"] is None
                        or ts <= prev["start"]
                        or prev["end"] is not None
                        or (
                            start_timestamp is not None
                            and prev["start"] != start_timestamp
                        )
                    ):
                        return None
                    prev["end"] = ts
                    pipe.multi()
                    pipe.lset(self.key, 0, self.serializer(prev))
                    pipe.execute()
                    logger.info("Saving end of map %s at time %s", old_map, ts)
                    return prev
                except redis.WatchError:
                    continue

    def clear_recorded_stats(self, recorded: MapInfo) -> None:
        """Clear a saved round by identity, even if a new start shifts its index."""
        with self.red.pipeline() as pipe:
            while True:
                try:
                    pipe.watch(self.key)
                    # Do not clear the active entry while the polling loop uses it.
                    for index, raw in enumerate(pipe.lrange(self.key, 1, -1), start=1):
                        item = self.deserializer(raw)
                        if all(
                            item.get(k) == recorded.get(k)
                            for k in ("start", "end", "name")
                        ):
                            item["player_stats"] = {}
                            item["cap_flips"] = []
                            pipe.multi()
                            pipe.lset(self.key, index, self.serializer(item))
                            pipe.execute()
                            return
                    return
                except redis.WatchError:
                    continue

    def save_new_map(
        self,
        new_map,
        guessed=True,
        start_timestamp: int | None = None,
        game_layout: GameLayout | None = None,
        match_time: int = 0,
        start_log: str | None = None,
    ) -> MapInfo | None:
        """Atomically close the previous round and start a newer one once."""
        ts = start_timestamp or int(datetime.now(tz=UTC).timestamp())
        game_layout = game_layout or GameLayout(requested=[], set=[])
        new = MapInfo(
            name=new_map,
            start=ts,
            end=None,
            guessed=guessed,
            player_stats=dict(),
            game_layout=game_layout,
            cap_flips=[],
            match_time=match_time,
        )
        if start_log is not None:
            new["start_log"] = start_log
        with self.red.pipeline() as pipe:
            while True:
                try:
                    pipe.watch(self.key)
                    raw = pipe.lindex(self.key, 0)
                    prev = self.deserializer(raw) if raw else None
                    if prev and (
                        (prev["start"] is not None and ts <= prev["start"])
                        or (prev["end"] is not None and ts < prev["end"])
                    ):
                        return None
                    pipe.multi()
                    if prev and prev["end"] is None:
                        prev["end"] = ts
                        pipe.lset(self.key, 0, self.serializer(prev))
                    pipe.lpush(self.key, self.serializer(new))
                    pipe.ltrim(self.key, 0, self.max_len - 1)
                    pipe.execute()
                    logger.info("Saving start of new map %s at time %s", new_map, ts)
                    return new
                except redis.WatchError:
                    continue


def _match_log_names(layer: Layer) -> set[str]:
    """Names accepted by both the event recorder and live round confirmation."""
    area = layer.map
    names = {area.name.casefold()}
    if layer.game_mode == GameMode.OFFENSIVE:
        for faction in (area.allies, area.axis):
            if faction.team != layer.attackers:
                continue
            title = f"{area.name} {faction.name}".casefold()
            names.add(title)
            # HLL Vietnam can append "& Allies" to either attacking faction.
            if (area.allies.name.casefold(), area.axis.name.casefold()) == ("us", "nva"):
                names.add(f"{title} & allies")
    return names


def layer_matches_match_log(layer: Layer, raw: str) -> bool:
    """Match what the log actually specifies, without guessing weather/attacker."""
    if layer.id == UNKNOWN_MAP_NAME:
        return False
    try:
        name, environment, mode = parse_map_string(raw)
    except (TypeError, ValueError):
        return False
    if mode != layer.game_mode or (
        environment is not None and environment != layer.environment
    ):
        return False
    return name.casefold() in _match_log_names(layer)


class ApiKey:
    LEASE_SECONDS = 180

    def __init__(self):
        num = os.getenv("SERVER_NUMBER")
        if not num:
            raise ValueError("SERVER_NUMBER variable is not set, can't start")

        REDIS_PARTS = {
            "HOST": os.getenv("HLL_REDIS_HOST"),
            "PORT": os.getenv("HLL_REDIS_PORT"),
        }

        if not REDIS_PARTS["HOST"]:
            raise ValueError("HLL_REDIS_HOST must be set")

        if not REDIS_PARTS["PORT"]:
            raise ValueError("HLL_REDIS_PORT must be set")

        # For the multi server stuff (server discovery, forwarding, etc.)
        # they must share the same redis database for this, db 0 is unused by default
        self.red = redis.StrictRedis(
            host=REDIS_PARTS["HOST"], port=REDIS_PARTS["PORT"], db=0
        )
        self.key_prefix = "frontend_"
        self.key = f"{self.key_prefix}{num}"

    def generate_key(self):
        api_key = secrets.token_urlsafe(64)
        self.red.set(self.key, api_key, ex=self.LEASE_SECONDS)
        return api_key

    def renew_key(self, registration: str) -> bool:
        """Recover after a Redis restart, but never replace a newer owner."""
        return bool(self.red.eval(
            """
            local current = redis.call('get', KEYS[1])
            if current and current ~= ARGV[1] then return 0 end
            redis.call('set', KEYS[1], ARGV[1], 'EX', ARGV[2])
            return 1
            """,
            1, self.key, registration, self.LEASE_SECONDS,
        ))

    def get_key(self):
        key = self.red.get(self.key)
        if key:
            return key.decode()
        return key

    def delete_key(self, expected_key: str | None = None) -> bool:
        """Delete this instance's registration without racing a replacement.

        During a rolling container replacement the new backend can register
        before the old backend reaches its shutdown handler.  An unconditional
        delete from the old container would then remove the new registration
        and make the other CRCON profiles disappear until another restart.
        """

        if expected_key is None:
            return bool(self.red.delete(self.key))

        deleted = self.red.eval(
            """
            if redis.call('get', KEYS[1]) == ARGV[1] then
                return redis.call('del', KEYS[1])
            end
            return 0
            """,
            1,
            self.key,
            expected_key,
        )
        return bool(deleted)

    def get_all_keys(self) -> dict[str, str]:
        keys = self.red.keys(f"{self.key_prefix}*")
        if not keys:
            return {}
        # A registration may expire between enumeration and lookup.
        return {
            k.decode(): value.decode()
            for k, value in zip(keys, self.red.mget(keys))
            if value and k.removeprefix(self.key_prefix.encode()).isdigit()
        }


def get_server_number() -> str:
    """Get the CRCON server number"""
    server_number = os.getenv("SERVER_NUMBER")
    # TODO: enforce that this is an int
    if not server_number:
        # Shouldn't get here because SERVER_NUMBER is a mandatory ENV Var
        raise ValueError("SERVER_NUMBER is not set")

    return server_number


def exception_in_chain(e: BaseException, c) -> bool:
    if isinstance(e, c):
        return True

    if e.__context__ is not None:
        s = exception_in_chain(e.__context__, c)
        if s:
            return True

    if e.__cause__ is not None:
        s = exception_in_chain(e.__cause__, c)
        if s:
            return True

    return False


def dict_differences(old: dict[Any, Any], new: dict[Any, Any]) -> dict[Any, Any]:
    """Compare old/new and return a dict of differences by key"""
    diff = {}
    for k, v in old.items():
        if isinstance(old[k], dict):
            sub_diff = dict_differences(old[k], new[k])
            if sub_diff:
                diff[k] = sub_diff
        else:
            if old[k] != new[k]:
                diff[k] = new[k]

    return diff


def default_player_info_dict() -> GetDetailedPlayer:
    return {
        "name": "",
        "player_id": "",
        "profile": None,
        "is_vip": False,
        "unit_id": None,
        "unit_name": None,
        "loadout": None,
        "team": None,
        "faction": None,
        "role": None,
        "kills": 0,
        "deaths": 0,
        "team_kills": 0,
        "vehicle_kills": 0,
        "vehicles_destroyed": 0,
        "combat": 0,
        "offense": 0,
        "defense": 0,
        "support": 0,
        "level": 0,
        "platform": "",
        "eos_id": "",
        "steam_id": None,
        "world_position": {
            "x": 0.0,
            "y": 0.0,
            "z": 0.0,
        },
        "clan_tag": "",
        "map_playtime_seconds": 0,
    }


def parse_raw_player_info(raw: PlayerInfoType, game: GameEnum) -> GetDetailedPlayer:
    """Parse the result of the playerinfo command from the game server"""

    data = default_player_info_dict()

    # Remap keys and parse values
    data[NAME] = raw[NAME]
    data[PLAYER_ID] = raw["iD"]

    faction_cls = game_switch(game, hllrcon.HLLFaction, hllrcon.HLLVFaction)
    role_cls = game_switch(game, hllrcon.HLLRole, hllrcon.HLLVRole)

    raw_team = raw["team"]
    # HLL Vietnam reports team 0 for players while a new map is loading.
    # Unlike HLL WW2, 0 is not a faction id in HLLV; it is a temporary
    # unassigned state and must not flood the logs with stack traces.
    if game is GameEnum.HLL_VIETNAM and raw_team == 0:
        faction = None
    else:
        try:
            faction = faction_cls.by_id(raw_team)
        except ValueError:
            logger.exception("Unknown team %s", raw_team)
            faction = None
    try:
        role = role_cls.by_id(raw["role"])
    except ValueError:
        logger.exception("Unknown role %s", raw["role"])
        role = None

    data["faction"] = faction.short_name.lower() if faction else None
    # Keep the logical team names stable across games. CRCON's team view,
    # automods, and frontend use ``allies``/``axis`` as API keys, while HLLV's
    # game-facing names are ``South``/``North``. The faction remains game
    # specific (for example ``us``/``nva``), but the team contract must not
    # change with the selected game profile.
    data["team"] = (
        "allies"
        if faction and faction.is_allied
        else "axis"
        if faction and faction.is_axis
        else None
    )
    data["role"] = role.name.lower() if role else None
    data["loadout"] = raw["loadout"].lower()
    data["level"] = int(raw["level"])
    data["kills"] = int(raw["stats"]["infantryKills"])
    data["deaths"] = int(raw["stats"]["deaths"])
    data["team_kills"] = int(raw["stats"]["teamKills"])
    data["vehicle_kills"] = int(raw["stats"]["vehicleKills"])
    data["vehicles_destroyed"] = int(raw["stats"]["vehiclesDestroyed"])

    if role is role_cls.COMMANDER:
        data["unit_id"], data["unit_name"] = (-1, "command")
    elif not raw["platoon"]:
        data["unit_id"], data["unit_name"] = (0, "unassigned")
    else:
        data["unit_id"], data["unit_name"] = (
            ord(raw["platoon"][0]) - ord("A"),
            raw["platoon"].lower(),
        )

    data["combat"] = int(raw["scoreData"]["cOMBAT"])
    data["offense"] = int(raw["scoreData"]["offense"])
    data["defense"] = int(raw["scoreData"]["defense"])
    data["support"] = int(raw["scoreData"]["support"])

    data["platform"] = raw["platform"]
    data["clan_tag"] = raw["clanTag"]
    data["eos_id"] = game_switch(
        game,
        lambda: raw.get("eosId", ""),
        lambda: data[PLAYER_ID]
    )()
    data["steam_id"] = game_switch(
        game,
        lambda: data[PLAYER_ID] if len(data[PLAYER_ID]) == 17 else None,
        lambda: raw.get("steamId", None)
    )()
    data["world_position"] = raw["worldPosition"]

    return data

# ── Field lists (update these when new stats are introduced) ─────────────────
GAME_LOG_STAT_FIELDS: list[str] = [
    "kills",
    "kills_streak",
    "deaths",
    "deaths_without_kill_streak",
    "teamkills",
    "teamkills_streak",
    "deaths_by_tk",
    "deaths_by_tk_streak",
    "nb_vote_started",
    "nb_voted_yes",
    "nb_voted_no",
    "time_seconds",
    "kills_per_minute",
    "deaths_per_minute",
    "kill_death_ratio",
    "longest_life_secs",
    "shortest_life_secs",
    "weapons",
    "most_killed",
    "death_by",
    "death_by_weapons",
]

TEMP_FIELDS: dict[str, Optional[str]] = {
    "combat": "p_combat",
    "offense": "p_offense",
    "defense": "p_defense",
    "support": "p_support",
    "vehicle_kills": "p_vehicle_kills",
    "vehicles_destroyed": "p_vehicles_destroyed",
    "kills_and_assists": "p_kills_and_assists",
    "deaths_and_redeploys": "p_deaths_and_redeploys",
    "level": None,
    "units": None,
}

def get_temp_default_stats(existing: Optional[PlayerStatsType]) -> PlayerStat:
    """Return temp stat defaults (p_* [shortly for prev] fields reset to 0)."""
    defaults = {
        "combat": 0,
        "p_combat": 0,
        "offense": 0,
        "p_offense": 0,
        "defense": 0,
        "p_defense": 0,
        "support": 0,
        "p_support": 0,
        "vehicle_kills": 0,
        "p_vehicle_kills": 0,
        "vehicles_destroyed": 0,
        "p_vehicles_destroyed": 0,
        "kills_and_assists": 0,
        "p_kills_and_assists": 0,
        "deaths_and_redeploys": 0,
        "p_deaths_and_redeploys": 0,
        "units": [],
        "p_unit": {"ts": 0, "team": -1, "squad": -1, "role": -1},
        "level": 0,
        "p_coord": { "x": 0.0, "y": 0.0, "z": 0.0 },
        "has_spawned": False,
        "names": [],
        "status": "offline"
    }
    if existing is not None:
        # Only these fields are persisted on PlayerStats. Transient live fields
        # such as p_unit/p_coord/status do not exist on a historical ORM row.
        for field in TEMP_FIELDS:
            value = getattr(existing, field, None)
            if value is not None:
                defaults[field] = value
    return defaults


def get_default_player_stats() -> PlayerStatsType:
    return {
        "id": 0,
        "player_id": "",
        "player": "",
        "platform": None,
        "steaminfo": None,
        "map_id": 0,
        "kills": 0,
        "kills_streak": 0,
        "deaths": 0,
        "deaths_without_kill_streak": 0,
        "teamkills": 0,
        "teamkills_streak": 0,
        "deaths_by_tk": 0,
        "deaths_by_tk_streak": 0,
        "nb_vote_started": 0,
        "nb_voted_yes": 0,
        "nb_voted_no": 0,
        "time_seconds": 0,
        "last_spawn": None,
        "kills_per_minute": 0,
        "deaths_per_minute": 0,
        "kill_death_ratio": 0,
        "longest_life_secs": 0,
        "shortest_life_secs": 0,
        "combat": 0,
        "offense": 0,
        "defense": 0,
        "support": 0,
        "most_killed": {},
        "death_by": {},
        "weapons": {},
        "death_by_weapons": {},
        "team": None,
        "units": [],
        "level": 0,
        "vehicles_destroyed": 0,
        "vehicle_kills": 0,
        "kills_and_assists": 0,
        "deaths_and_redeploys": 0,
    }

# https://docs.python.org/3.12/library/itertools.html#itertools.batched
def batched(iterable: Iterable[Any], n: int):
    if n < 1:
        raise ValueError("n must be at least one")
    it = iter(iterable)
    while batch := tuple(islice(it, n)):
        yield batch


class SafeStringFormat(dict):
    def __missing__(self, key):
        called_from = inspect.stack()[1]
        logger.error(
            "SafeStringFormat key='%s' not found, called from %s, line number: %s, context=%s",
            key,
            called_from.filename,
            called_from.lineno,
            called_from.code_context,
        )
        return f"{{{key}}}"


class SingletonMeta(type):
    _instances = {}

    def __call__(cls, *args, **kwargs):
        if cls not in cls._instances:
            cls._instances[cls] = super(SingletonMeta, cls).__call__(*args, **kwargs)
        return cls._instances[cls]


class MissingType(metaclass=SingletonMeta):
    def __bool__(self):
        return False

    def __iter__(self):
        return
        yield

    def __repr__(self):
        return "MISSING"


MISSING = MissingType()


def server_numbers_to_mask(*server_numbers):
    result = 0
    for number in server_numbers:
        if number <= 0 or number > 32:
            raise ValueError("Server number must be between 1 and 32")
        # Shift the positive bit to create a mask and then merge that mask with the result
        # eg. [1, 2, 4] -> 0001, 0010, 1000 -> 1011
        result |= 1 << (number - 1)
    return result


def mask_to_server_numbers(mask: int) -> set[int]:
    server_numbers = set()
    # bin() returns '0b...', so we slice of the first two characters and then iterate over the remaining
    # characters from back to front.
    # eg. bin(7) -> '0b1011' -> [1, 1, 0, 1] -> [1, 2, 4]
    for i, c in enumerate(bin(mask)[:1:-1], 1):
        if c == "1":
            server_numbers.add(i)
    return server_numbers


def humanize_timedelta(td: timedelta | datetime | None) -> str:
    """Converts a timedelta to a human-readable string.

    Example:
    timedelta(-60*60*24*2.5) => "2 days ago"
    timedelta(60*60 - 5) => "in an hour"
    None => "forever"
    """
    if td is None:
        return "forever"

    if isinstance(td, datetime):
        td = td - datetime.now(tz=timezone.utc)

    seconds = int(td.total_seconds())
    if seconds < 0:
        fmt = "{} ago"
        seconds = abs(seconds)
    else:
        fmt = "in {}"

    minutes = seconds / 60
    if int(minutes) <= 1:
        return fmt.format("a minute")
    elif minutes < 59:
        return fmt.format(f"{int(minutes)} minutes")

    hours = minutes / 60
    if int(hours) <= 1:
        return fmt.format(f"an hour")
    elif hours < 23.5:
        return fmt.format(f"{int(hours)} hours")

    days = hours / 24
    if int(days) <= 1:
        return fmt.format(f"a day")
    elif days < 6.9:
        return fmt.format(f"{int(days)} days")

    weeks = days / 7
    if int(weeks) <= 1:
        return fmt.format(f"a week")
    elif days < 29.9:
        return fmt.format(f"{int(weeks)} weeks")

    months = days / 30
    if int(months) <= 1:
        return fmt.format(f"a month")
    elif months < 11.95:
        return fmt.format(f"{int(months)} months")

    years = days / 365
    if int(years) <= 1:
        return fmt.format(f"a year")
    return fmt.format("{} years")


def strtobool(val) -> bool:
    """Convert a string representation of truth to true (1) or false (0).
    True values are 'y', 'yes', 't', 'true', 'on', and '1'; false values
    are 'n', 'no', 'f', 'false', 'off', and '0'.  Raises ValueError if
    'val' is anything else.
    """
    if val is None:
        return False

    if isinstance(val, bool):
        return val

    # sourced from https://stackoverflow.com/a/18472142 with modification
    val = val.lower()
    if val in ("y", "yes", "t", "true", "on", "1"):
        return True
    elif val in ("n", "no", "f", "false", "off", "0"):
        return False
    else:
        raise ValueError("invalid truth value %r" % (val,))


def guess_map_from_log(
    log: StructuredLogLineWithMetaData,
    layers: Mapping[str, Layer] = LAYERS,
) -> Layer:
    guessed_map: Layer
    try:
        name, env, game_mode = parse_map_string(log["raw"])
        maps = []
        for layer in layers.values():
            if layer.game_mode != game_mode:
                continue
            if name.casefold() in _match_log_names(layer):
                maps.append(layer)
        env_to_maps = {l.environment: l for l in maps}
        if not env:
            # in most cases when env not provided the env is day
            env = Environment.DAY
        guessed_map = env_to_maps.get(env, maps[0])
    except (IndexError, KeyError, TypeError, ValueError):
        guessed_map = layers[UNKNOWN_MAP_NAME]
    return guessed_map
