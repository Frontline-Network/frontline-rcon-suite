import logging
import threading
import time
from contextlib import contextmanager, nullcontext
from contextvars import ContextVar
from datetime import timedelta
from typing import Any, Generator, List, Literal, Sequence

from rcon.cache_utils import current_refresh_name
from rcon.connection import (
    Handle,
    HLLBrokenConnectionError,
    HLLCommandError,
)
from rcon.connection import HLLCommandFailedError as ConnectionCommandFailedError
from rcon.connection import (
    HLLConnection,
    Response,
)
from rcon.game import get_game_profile
from rcon.game_standby import Outage, check_game_access
from rcon.maps import GameMode
from rcon.perf_statistics import PerformanceStatistics
from rcon.transport import CommandRetryGate, classify_transport_failure
from rcon.types import (
    AdminType,
    GameStateType,
    MapRotationResponse,
    MapSequenceResponse,
    PublicConfig,
    ServerInfo,
    SlotsType,
    VipId,
)
from rcon.utils import exception_in_chain

logger = logging.getLogger(__name__)
NON_IDEMPOTENT_COMMANDS = frozenset({
    "MessagePlayer", "MessageAllPlayers", "PunishPlayer", "ForceTeamSwitch",
    "KickPlayer", "TemporaryBanPlayer", "PermanentBanPlayer", "AddVip", "RemoveVip",
    "AddMapToRotation", "RemoveMapFromRotation", "AddMapToSequence",
    "RemoveMapFromSequence", "MoveMapInSequence",
})
# Only these protocol operations are known to be reads. New or unknown
# commands must not be replayed automatically after an uncertain response.
RETRYABLE_READ_COMMANDS = frozenset({
    "GetAdminGroups", "GetAdminLog", "GetAdminUsers", "GetAutoBalanceEnabled",
    "GetAutoBalanceThreshold", "GetClientReferenceData", "GetHighPingThreshold",
    "GetKickIdleDuration", "GetMapShuffleEnabled", "GetPermanentBans",
    "GetServerInformation", "GetTeamSwitchCooldown", "GetTemporaryBans",
    "GetVoteKickEnabled", "GetVoteKickThreshold",
})
_automatic_retries_disabled = ContextVar(
    "rcon_automatic_retries_disabled", default=False
)


def players_by_name(pairs: list[tuple[str, str]]) -> dict[str, str]:
    """Keep the legacy mapping only where names uniquely identify players."""
    result = {}
    for name, player_id in pairs:
        if name in result and result[name] != player_id:
            raise ValueError("Duplicate player names cannot be represented as a name-keyed mapping")
        result[name] = player_id
    return result


class HLLCommandFailedError(Exception):
    """Raised when a command fails"""

    pass


class ServerCtl:
    """TODO: Use string format instead of interpolation as it could be a
    security risk

    set password not implemented on purpose
    """

    # Only the combined runtime attaches a monitor to its controller.
    # Lightweight clients can also use the response handlers on their own.
    outage: Outage | None = None

    def __init__(
        self, config: ServerInfo, perf_stats: PerformanceStatistics, auto_retry=1
    ) -> None:
        self.config = config
        self.game_profile = get_game_profile(config.game)
        self.perf_stats = perf_stats
        self.auto_retry = auto_retry
        self.mu = threading.Lock()
        self.conns: dict[int, HLLConnection] = {}
        # Thread IDs can be reused after a worker has exited. Keep the owning
        # Thread as well, so a new worker never inherits an old worker's socket.
        self._connection_threads: dict[int, threading.Thread] = {}
        self._retry_gates: dict[str, CommandRetryGate] = {}
        self._retry_gates_mu = threading.Lock()

    @contextmanager
    def without_retries(self):
        """Never retransmit an uncertain command in this execution context.

        Controllers are shared across supervisor threads. A context-local guard
        leaves retries for other workers unchanged, including on exceptions.
        Wrap the complete synchronous command (send AND receive).
        """
        token = _automatic_retries_disabled.set(True)
        try:
            yield
        finally:
            _automatic_retries_disabled.reset(token)

    def _retry_delay(self, command: str, error: BaseException) -> float | None:
        """Reserve one safe retry, or return ``None`` for terminal failures."""
        if command not in RETRYABLE_READ_COMMANDS:
            logger.warning("RCON command %s failed; not retrying an uncertain action", command)
            return None
        failure = classify_transport_failure(error)
        if not failure.retryable:
            logger.warning(
                "RCON command %s failed with non-retryable %s error",
                command,
                failure.kind,
            )
            return None

        with self._retry_gates_mu:
            gate = self._retry_gates.setdefault(command, CommandRetryGate())
        delay = gate.begin_retry()
        logger.warning(
            "RCON command %s failed with %s; retrying in %.2fs",
            command,
            failure.kind,
            delay,
        )
        self.perf_stats.increment(f"transport_failure_{failure.kind}")
        return delay

    def _record_command_success(self, command: str) -> None:
        if self.outage is not None:
            self.outage.succeeded()
        with self._retry_gates_mu:
            gate = self._retry_gates.get(command)
        if gate is not None:
            gate.record_success()

    def _publish_connection_pool_size_locked(self) -> None:
        """Expose the current per-controller socket count when metrics allow it."""

        publish = getattr(self.perf_stats, "set", None)
        if callable(publish):
            publish("connection_pool_size", len(self.conns))
        logger.debug("RCON connection pool size=%d", len(self.conns))

    def _close_connection_locked(self, thread_id: int, *, reason: str) -> bool:
        """Remove and close one pooled connection while ``self.mu`` is held."""

        conn = self.conns.pop(thread_id, None)
        self._connection_threads.pop(thread_id, None)
        if conn is None:
            return False

        try:
            conn.close()
        except Exception:
            # A dead socket should not prevent other leaked sockets from being
            # removed from the pool. It has already been detached above.
            logger.exception(
                "Unable to close RCON connection from thread %s during %s cleanup",
                thread_id,
                reason,
            )
        self.perf_stats.increment("connection_closed")
        self.perf_stats.increment(f"connection_closed_{reason}")
        self._publish_connection_pool_size_locked()
        return True

    def _cleanup_dead_thread_connections_locked(
        self, current_thread: threading.Thread
    ) -> int:
        """Close sockets owned by workers that have already terminated."""

        stale_thread_ids = [
            thread_id
            for thread_id, owner in self._connection_threads.items()
            if owner is not current_thread and not owner.is_alive()
        ]
        for thread_id in stale_thread_ids:
            self._close_connection_locked(thread_id, reason="dead_thread")
        if stale_thread_ids:
            logger.info(
                "Cleaned up %d RCON connection(s) from terminated threads",
                len(stale_thread_ids),
            )
        return len(stale_thread_ids)

    @contextmanager
    def with_connection(self) -> Generator[HLLConnection, None, None]:
        check_game_access()
        thread_id = threading.get_ident()
        current_thread = threading.current_thread()
        logger.debug("Waiting to acquire lock %s", thread_id)
        if not self.mu.acquire(timeout=30):
            raise TimeoutError()

        try:
            # Another thread may have waited on a slow login while the
            # operator disabled the game connection.
            check_game_access()
            self._cleanup_dead_thread_connections_locked(current_thread)
            conn = self.conns.get(thread_id)
            if conn is not None and getattr(conn, "closed", False) is True:
                self._close_connection_locked(thread_id, reason="broken")
                conn = None
            if (
                conn is not None
                and self._connection_threads.get(thread_id) is not current_thread
            ):
                # Thread IDs are reusable, so do not let a replacement thread
                # take ownership of a socket created by a former thread.
                self._close_connection_locked(thread_id, reason="thread_id_reused")
                conn = None
            if conn is None:
                conn = HLLConnection()
                try:
                    self._connect(conn)
                except (OSError, HLLBrokenConnectionError, HLLCommandError, UnicodeDecodeError):
                    conn.close()
                    if self.outage is not None:
                        self.outage.failed()
                    raise
                except Exception:
                    conn.close()
                    raise
                self.conns[thread_id] = conn
                self._connection_threads[thread_id] = current_thread
                metric = "connection_established"
                self.perf_stats.increment(metric)
                self._publish_connection_pool_size_locked()
            else:
                metric = "connection_from_pool"
                self.perf_stats.increment(metric)
            # Only the decorated function name is recorded, never key arguments.
            if refresh := current_refresh_name.get():
                self.perf_stats.increment(f"{metric}.{refresh}")
        finally:
            self.mu.release()

        try:
            yield conn
        except Exception as e:
            # All other errors, that might be caught (like UnicodeDecodeError) do not really qualify as an error of the
            # connection itself. Instead of reconnecting the existing connection here (conditionally), we simply discard
            # the connection, assuming it is broken. The pool will establish a new connection when needed.
            if isinstance(e.__context__, RuntimeError | OSError) or exception_in_chain(
                e, OSError
            ):
                logger.warning(
                    "Connection (%s) errored in thread %s: %s, removing",
                    conn.id,
                    thread_id,
                    e,
                )

                if not self.mu.acquire(timeout=30):
                    raise TimeoutError()

                try:
                    self._close_connection_locked(thread_id, reason="error")
                finally:
                    self.mu.release()

                raise

            elif exception_in_chain(e, HLLBrokenConnectionError):
                logger.warning(
                    "Connection (%s) marked as broken in thread %s, removing",
                    conn.id,
                    thread_id,
                )

                if not self.mu.acquire(timeout=30):
                    raise TimeoutError()

                try:
                    self._close_connection_locked(thread_id, reason="broken")
                finally:
                    self.mu.release()

                # Preserve the normalized transport error. Its cause may be a
                # JSON/UTF-8 decoding failure, not invalid connection settings.
                raise

            else:
                raise

    def _connect(self, conn: HLLConnection) -> None:
        try:
            conn.connect(self.config.host, int(self.config.port), self.config.password)
        except (TypeError, ValueError) as e:
            logger.exception("Invalid connection information: %s", e)
            raise

    def send(
        self,
        command: str,
        version: int,
        content: dict[str, Any] | str = "",
        log_info=False,
        conn: HLLConnection | None = None,
    ) -> Handle:
        provided_conn = conn
        if conn is None:
            logger.debug("acquiring new connection")
            connection = self.with_connection()
        else:
            logger.debug("using passed in connection")
            check_game_access()
            connection = nullcontext(enter_result=conn)

        log_content = content
        if command == "MessagePlayer" and isinstance(content, dict):
            log_content = dict(content)
            if "Message" in log_content:
                log_content["Message"] = "[redacted]"

        if log_info:
            logger.info("Sending command: %s %r", command, log_content)
        else:
            logger.debug("Sending command: %s %r", command, log_content)

        self.perf_stats.increment("send")
        self.perf_stats.increment("send_size", len(content))
        try:
            with connection as active_conn:
                return active_conn.send(command, version, content)
        except (
            HLLBrokenConnectionError,
            RuntimeError,
            UnicodeDecodeError,
            OSError,
        ) as error:
            if (
                self.auto_retry is False
                or provided_conn is not None
                or _automatic_retries_disabled.get()
            ):
                raise

            retry_delay = self._retry_delay(command, error)
            if retry_delay is None:
                raise
            time.sleep(retry_delay)

            with self.with_connection() as retry_conn:
                return retry_conn.send(command, version, content)

    def receive(
        self,
        handle: Handle,
    ) -> Response:
        try:
            response = handle.receive()
            self.perf_stats.increment("receive_size", len(response.content))
            response.raise_for_status()
            self._record_command_success(handle.request.name)
            return response

        except (
            HLLCommandFailedError,
            ConnectionCommandFailedError,
            HLLBrokenConnectionError,
            HLLCommandError,
            UnicodeDecodeError,
            OSError,
        ) as e:
            if self.outage is not None and isinstance(e, (OSError, HLLBrokenConnectionError)):
                self.outage.failed()
            if not self.auto_retry or _automatic_retries_disabled.get():
                raise

            retry_delay = self._retry_delay(handle.request.name, e)
            if retry_delay is None:
                raise

            time.sleep(retry_delay)

            with self.with_connection() as conn:
                response = conn.exchange(
                    handle.request.name,
                    handle.request.version,
                    handle.request.content,
                )
                handle._response = response
                response.raise_for_status()
                self._record_command_success(handle.request.name)
                return response

    def receive_optional(
        self,
        handle: Handle,
        ignore_internal_errors: bool = False,
    ) -> Response | None:
        try:
            response = handle.receive()
            self.perf_stats.increment("receive_size", len(response.content))
            result = response if response.is_successful() else None
            self._record_command_success(handle.request.name)
            return result

        except (
            HLLCommandFailedError,
            ConnectionCommandFailedError,
            HLLBrokenConnectionError,
            HLLCommandError,
            UnicodeDecodeError,
            OSError,
        ) as e:
            if self.outage is not None and isinstance(e, (OSError, HLLBrokenConnectionError)):
                self.outage.failed()
            if isinstance(e, HLLCommandError):
                if ignore_internal_errors:
                    return None

            if not self.auto_retry or _automatic_retries_disabled.get():
                raise

            retry_delay = self._retry_delay(handle.request.name, e)
            if retry_delay is None:
                raise
            time.sleep(retry_delay)

            with self.with_connection() as conn:
                response = conn.exchange(
                    handle.request.name,
                    handle.request.version,
                    handle.request.content,
                )
                handle._response = response

                try:
                    result = response if response.is_successful() else None
                    self._record_command_success(handle.request.name)
                    return result
                except HLLCommandError:
                    if ignore_internal_errors:
                        return None
                    raise

    def receive_success(
        self,
        handle: Handle,
        ignore_internal_errors: bool = False,
    ) -> bool:
        return self.receive_optional(handle, ignore_internal_errors) is not None

    def exchange(
        self,
        command: str,
        version: int,
        content: dict[str, Any] | str = "",
        log_info=False,
        conn: HLLConnection | None = None,
    ) -> Response:
        handle = self.send(command, version, content, log_info=log_info, conn=conn)
        return self.receive(handle)

    def exchange_optional(
        self,
        command: str,
        version: int,
        content: dict[str, Any] | str = "",
        log_info=False,
        conn: HLLConnection | None = None,
    ) -> Response | None:
        handle = self.send(command, version, content, log_info=log_info, conn=conn)
        return self.receive_optional(handle)

    def exchange_success(
        self,
        command: str,
        version: int,
        content: dict[str, Any] | str = "",
        log_info=False,
        conn: HLLConnection | None = None,
    ) -> bool:
        handle = self.send(command, version, content, log_info=log_info, conn=conn)
        return self.receive_success(handle)

    def get_profanities(self) -> list[str]:
        return self.exchange(
            "GetServerInformation", 2, {"Name": "bannedwords", "Value": ""}
        ).content_dict["bannedWords"]

    def ban_profanities(self, profanities: str) -> bool:
        self.exchange("AddBannedWords", 2, {"BannedWords": profanities})
        return True

    def unban_profanities(self, profanities: str) -> bool:
        self.exchange("RemoveBannedWords", 2, {"BannedWords": profanities})
        return True

    def get_name(self) -> str:
        return self.exchange(
            "GetServerInformation", 2, {"Name": "session", "Value": ""}
        ).content_dict["serverName"]

    def get_map(self) -> str:
        return self.get_gamestate()["current_map"]["id"]

    def get_maps(self) -> list[str]:
        details = self.exchange("GetClientReferenceData", 2, "AddMapToRotation")
        parameters = details.content_dict["dialogueParameters"]
        if not parameters or parameters[0]["iD"] != "MapName":
            raise HLLCommandFailedError("Received unexpected response from server.")
        return parameters[0]["valueMember"].split(",")

    def get_player_id_pairs(self) -> list[tuple[str, str]]:
        players = self.exchange(
            "GetServerInformation", 2, {"Name": "players", "Value": ""}
        ).content_dict["players"]
        adapter = self.game_profile.player_adapter
        if adapter is None:
            raise RuntimeError("No player adapter configured for the game")
        canonical = (adapter.adapt(player) for player in players)
        return [(player["name"], player["iD"]) for player in canonical]

    def get_player_ids(self) -> dict[str, str]:
        # Preserve the legacy name-keyed API for existing direct callers.
        return players_by_name(self.get_player_id_pairs())

    def get_all_player_info(self) -> list[dict[str, Any]]:
        """Return raw game-server packets; ``Rcon`` adapts them per game profile."""
        return self.exchange(
            "GetServerInformation", 2, {"Name": "players", "Value": ""}
        ).content_dict["players"]

    def get_player_info(self, player_id: str) -> dict[str, Any] | None:
        """Return a raw game-server packet; callers must use the game adapter."""
        return self.exchange(
            "GetServerInformation", 2, {"Name": "player", "Value": player_id}
        ).content_dict

    def get_admin_ids(self) -> list[AdminType]:
        return [
            {
                "player_id": x["userId"],
                "name": x["comment"],
                "role": x["group"],
            }
            for x in self.exchange("GetAdminUsers", 2).content_dict["adminUsers"]
        ]

    def get_temp_bans(self) -> list[dict]:
        return self.exchange("GetTemporaryBans", 2).content_dict["banList"]

    def get_perma_bans(self) -> list[dict]:
        return self.exchange("GetPermanentBans", 2).content_dict["banList"]

    def get_team_switch_cooldown(self) -> int:
        return self.exchange("GetTeamSwitchCooldown", 2).content_dict["teamSwitchTimer"]

    def get_autobalance_threshold(self) -> int:
        return self.exchange("GetAutoBalanceThreshold", 2).content_dict[
            "autoBalanceThreshold"
        ]

    def get_votekick_enabled(self) -> bool:
        return self.exchange("GetVoteKickEnabled", 2).content_dict["enable"]

    def get_votekick_thresholds(self) -> list[list[int]]:
        thresholds = self.exchange("GetVoteKickThreshold", 2).content_dict[
            "voteThresholdList"
        ]
        return [[int(x["playerCount"]), int(x["voteThreshold"])] for x in thresholds]

    def get_map_rotation(self) -> MapRotationResponse:
        data = self.exchange(
            "GetServerInformation", 2, {"Name": "maprotation", "Value": ""}
        ).content_dict
        return {
            "maps": [x["iD"] for x in data["mAPS"]],
            "current_index": data["currentIndex"],
        }

    def get_map_sequence(self) -> MapSequenceResponse:
        data = self.exchange(
            "GetServerInformation", 2, {"Name": "mapsequence", "Value": ""}
        ).content_dict
        return {
            "maps": [x["iD"].split("/")[-1] for x in data["mAPS"]],
            "current_index": data["currentIndex"],
        }

    def get_slots(self) -> SlotsType:
        resp = self.exchange(
            "GetServerInformation", 2, {"Name": "session", "Value": ""}
        ).content_dict

        current_players = int(resp["playerCount"])
        max_players = int(resp["maxPlayerCount"])

        if max_players < 0:
            raise HLLCommandFailedError(
                f"Game server returned an invalid maximum player count: {max_players}"
            )

        if current_players < 0 or current_players > max_players:
            raw_players = self.exchange(
                "GetServerInformation", 2, {"Name": "players", "Value": ""}
            ).content_dict["players"]
            corrected_player_count = len(raw_players)
            if corrected_player_count > max_players:
                raise HLLCommandFailedError(
                    "Game server returned inconsistent slot and player-list counts "
                    f"(players={corrected_player_count}, max={max_players})"
                )
            logger.warning(
                "Game server returned implausible slot counts "
                "(current=%s, max=%s); using %s connected players instead",
                current_players,
                max_players,
                corrected_player_count,
            )
            current_players = corrected_player_count

        return SlotsType(
            current_players=current_players,
            max_players=max_players,
        )

    def get_vip_ids(self) -> list[VipId]:
        rows = self.exchange(
            "GetServerInformation", 2, {"Name": "vipplayers", "Value": ""}
        ).content_dict.get("vipPlayers")
        if not isinstance(rows, list):
            raise HLLCommandFailedError("Game server did not return a VIP list")
        result = []
        for row in rows:
            if not isinstance(row, dict) or not isinstance(row.get("iD"), str) or not row["iD"].strip():
                raise HLLCommandFailedError("Game server returned an unidentified VIP")
            result.append(VipId(player_id=row["iD"], name=row["comment"]))
        return result

    def get_admin_groups(self) -> list[str]:
        return self.exchange("GetAdminGroups", 2).content_dict["groupNames"]

    def get_autobalance_enabled(self) -> bool:
        return self.exchange("GetAutoBalanceEnabled", 2).content_dict["enable"]

    def get_logs(
        self,
        since_min_ago: int,
        filter_: str = "",
        conn: HLLConnection | None = None,
    ) -> list[str]:
        return [
            entry["message"]
            for entry in self.exchange(
                "GetAdminLog",
                2,
                {"LogBackTrackTime": since_min_ago * 60, "Filters": filter_},
                conn=conn,
            ).content_dict["entries"]
        ]

    def get_idle_autokick_time(self) -> int:
        return self.exchange("GetKickIdleDuration", 2).content_dict[
            "idleTimeoutMinutes"
        ]

    def get_max_ping_autokick(self) -> int:
        return self.exchange("GetHighPingThreshold", 2).content_dict[
            "highPingThresholdMs"
        ]

    def get_queue_length(self) -> int:
        # TODO: Verify if this value is updated instantly or after the current session ends or any async time
        return self.exchange(
            "GetServerInformation", 2, {"Name": "session", "Value": ""}
        ).content_dict["maxQueueCount"]

    def get_vip_slots_num(self) -> int:
        # TODO: Verify if this value is updated instantly or after the current session ends or any async time
        return self.exchange(
            "GetServerInformation", 2, {"Name": "session", "Value": ""}
        ).content_dict["maxVipQueueCount"]

    def set_autobalance_enabled(self, value: bool) -> bool:
        self.exchange("SetAutoBalanceEnabled", 2, {"Enable": value})
        return True

    def set_welcome_message(self, message):
        self.exchange("SetWelcomeMessage", 2, {"Message": message})

    def set_map(self, map_name: str):
        self.exchange("ChangeMap", 2, {"MapName": map_name})

    def get_map_shuffle_enabled(self) -> bool:
        return self.exchange("GetMapShuffleEnabled", 2).content_dict["enable"]

    def set_map_shuffle_enabled(self, enabled: bool) -> None:
        self.exchange("SetMapShuffleEnabled", 2, {"Enable": enabled})

    def set_idle_autokick_time(self, minutes) -> bool:
        self.exchange("SetIdleKickDuration", 2, {"IdleTimeoutMinutes": minutes})
        return True

    def set_max_ping_autokick(self, max_ms) -> bool:
        self.exchange("SetHighPingThreshold", 2, {"HighPingThresholdMs": max_ms})
        return True

    def set_autobalance_threshold(self, max_diff: int):
        self.exchange("SetAutoBalanceThreshold", 2, {"AutoBalanceThreshold": max_diff})
        return True

    def set_team_switch_cooldown(self, minutes: int) -> bool:
        self.exchange("SetTeamSwitchCooldown", 2, {"TeamSwitchTimer": minutes})
        return True

    def set_queue_length(self, value: int) -> bool:
        self.exchange("SetMaxQueuedPlayers", 2, {"MaxQueuedPlayers": value})
        return True

    def set_vip_slots_num(self, value: int) -> bool:
        self.exchange("SetVipSlotCount", 2, {"VipSlotCount": value})
        return True

    def set_broadcast(self, message: str):
        self.exchange("ServerBroadcast", 2, {"Message": message})

    def set_votekick_enabled(self, value: bool) -> bool:
        self.exchange("SetVoteKickEnabled", 2, {"Enable": value})
        return True

    def set_votekick_thresholds(self, threshold_pairs: str):
        self.exchange("SetVoteKickThreshold", 2, {"ThresholdValue": threshold_pairs})

    def reset_votekick_thresholds(self) -> bool:
        self.exchange("ResetVoteKickThreshold", 2, {})
        return True

    def switch_player_on_death(self, player_id: str) -> bool:
        # TODO: player_name changed to player_id: Possibly the frontend needs to be changed as well
        return self.exchange_success(
            "ForceTeamSwitch", 2, {"PlayerId": player_id, "ForceMode": 0}
        )

    def switch_player_now(self, player_id: str) -> bool:
        # TODO: player_name changed to player_id: Possibly the frontend needs to be changed as well
        return self.exchange_success(
            "ForceTeamSwitch", 2, {"PlayerId": player_id, "ForceMode": 1}
        )

    def remove_player_from_squad(self, player_id: str, reason: str) -> bool:
        return self.exchange_success(
            "RemovePlayerFromPlatoon", 2, {"PlayerId": player_id, "Reason": reason}
        )

    def disband_squad(self, team_index: int, squad_index: int, reason: str) -> None:
        self.exchange_success(
            "DisbandPlatoon",
            2,
            {"TeamIndex": team_index, "SquadIndex": squad_index, "Reason": reason},
        )

    def add_map_to_rotation(
        self,
        map_name: str,
        after_map_name: str | None = None,
    ):
        rotation = self.get_map_rotation()["maps"]

        map_index = len(rotation)
        if after_map_name:
            try:
                map_index = rotation.index(after_map_name) + 1
            except ValueError:
                pass

        self.add_map_to_rotation_at_index(map_name, map_index)

    def add_map_to_rotation_at_index(self, map_name: str, map_index: int):
        self.exchange("AddMapToRotation", 2, {"MapName": map_name, "Index": map_index})

    def remove_map_from_rotation(self, map_name: str):
        rotation = self.get_map_rotation()["maps"]
        try:
            map_index = rotation.index(map_name)
        except ValueError:
            raise HLLCommandFailedError(f"Map {map_name} not in rotation")

        self.remove_map_from_rotation_at_index(map_index)

    def remove_map_from_rotation_at_index(self, map_index: int):
        self.exchange("RemoveMapFromRotation", 2, {"Index": map_index})

    def add_map_to_sequence_at_index(self, map_name: str, map_index: int):
        self.exchange("AddMapToSequence", 2, {"MapName": map_name, "Index": map_index})

    def remove_map_from_sequence_at_index(self, map_index: int):
        self.exchange("RemoveMapFromSequence", 2, {"Index": map_index})

    def move_map_in_sequence(self, current_index: int, new_index: int) -> None:
        self.exchange(
            "MoveMapInSequence",
            2,
            {"CurrentIndex": current_index, "NewIndex": new_index},
        )

    def punish(self, player_id: str, reason: str) -> bool:
        return self.exchange_success(
            "PunishPlayer", 2, {"PlayerId": player_id, "Reason": reason}
        )

    def kick(self, player_id: str, reason: str) -> bool:
        return self.exchange_success(
            "KickPlayer", 2, {"PlayerId": player_id, "Reason": reason}
        )

    def temp_ban(
        self,
        player_id: str,
        duration_hours: int = 2,
        reason: str = "",
        admin_name: str = "",
    ) -> bool:
        return self.exchange_success(
            "TemporaryBanPlayer",
            2,
            {
                "PlayerId": player_id,
                "Duration": duration_hours,
                "Reason": reason,
                "AdminName": admin_name,
            },
        )

    def perma_ban(
        self,
        player_id: str,
        reason: str = "",
        admin_name: str = "",
    ) -> bool:
        return self.exchange_success(
            "PermanentBanPlayer",
            2,
            {"PlayerId": player_id, "Reason": reason, "AdminName": admin_name},
        )

    def remove_temp_ban(self, player_id: str) -> bool:
        return self.exchange_success("RemoveTemporaryBan", 2, {"PlayerId": player_id})

    def remove_perma_ban(self, player_id: str) -> bool:
        return self.exchange_success("RemovePermanentBan", 2, {"PlayerId": player_id})

    def add_admin(self, player_id, role, description) -> bool:
        return self.exchange_success(
            "AddAdmin",
            2,
            {"PlayerId": player_id, "AdminGroup": role, "Comment": description},
        )

    def remove_admin(self, player_id) -> bool:
        return self.exchange_success("RemoveAdmin", 2, {"PlayerId": player_id})

    def add_vip(self, player_id: str, description: str) -> bool:
        return self.exchange_success(
            "AddVip", 2, {"PlayerId": player_id, "Comment": description}
        )

    def remove_vip(self, player_id) -> bool:
        return self.exchange_success("RemoveVip", 2, {"PlayerId": player_id})

    def message_player(self, player_id: str, message: str) -> bool:
        return self.exchange_success(
            "MessagePlayer", 2, {"Message": message, "PlayerId": player_id}
        )

    def message_all_players(self, message: str) -> bool:
        return self.exchange_success("MessageAllPlayers", 2, {"Message": message})

    def bulk_message_players(self, player_ids: list[str], messages: list[str]) -> bool:
        if len(player_ids) != len(messages):
            raise HLLCommandFailedError(
                "Must have an equal amount of players and messages"
            )

        handles = [
            self.send("MessagePlayer", 2, {"Message": message, "PlayerId": player_id})
            for player_id, message in zip(player_ids, messages)
        ]
        responses = [self.receive_success(handle) for handle in handles]
        return any(responses)

    def get_gamestate(self) -> GameStateType:
        s = self.exchange(
            "GetServerInformation", 2, {"Name": "session", "Value": ""}
        ).content_dict
        time_remaining = timedelta(seconds=int(s["remainingMatchTime"]))
        seconds_remaining = int(time_remaining.total_seconds())
        raw_time_remaining = f"{seconds_remaining // 3600}:{(seconds_remaining // 60) % 60:02}:{seconds_remaining % 60:02}"

        current_map = self.game_profile.parse_layer_or_unknown(s["mapId"])
        raw_game_mode = s.get("gameMode")
        # During a map transition the game server can briefly return an empty
        # gameMode while the map id already identifies the incoming layer.
        # Keep the endpoint available by deriving the mode from that layer.
        if isinstance(raw_game_mode, str) and raw_game_mode.strip():
            game_mode = self.game_profile.parse_game_mode(raw_game_mode)
        else:
            game_mode = current_map.game_mode

        try:
            next_map = self.game_profile.parse_layer_or_unknown(self._get_next_map_id())
        except Exception:
            next_map = self.game_profile.parse_layer_or_unknown("unknown")

        return GameStateType(
            next_map=next_map.model_dump(),
            axis_score=s["axisScore"],
            axis_faction=s["axisFaction"],
            num_axis_players=s["axisPlayerCount"],
            allied_score=s["alliedScore"],
            allied_faction=s["alliedFaction"],
            num_allied_players=s["alliedPlayerCount"],
            allied_faction_id=s["alliedFaction"],
            axis_faction_id=s["axisFaction"],
            allied_morale=s["alliedMorale"],
            axis_morale=s["axisMorale"],
            initial_morale=s["initialMorale"],
            current_map=current_map.model_dump(),
            raw_time_remaining=raw_time_remaining,
            time_remaining=time_remaining,
            game_mode=game_mode,
            match_time=s["matchTime"],
            queue_count=s["queueCount"],
            max_queue_count=s["maxQueueCount"],
            vip_queue_count=s["vipQueueCount"],
            max_vip_queue_count=s["maxVipQueueCount"],
            server_name=s["serverName"],
        )

    def get_game_mode(self) -> str:
        return self.exchange(
            "GetServerInformation", 2, {"Name": "session", "Value": ""}
        ).content_dict["gameMode"]

    def set_match_timer(self, game_mode: str | GameMode, length: int):
        mode = self.game_profile.parse_game_mode(game_mode)
        self.exchange(
            "SetMatchTimer", 2, {"GameMode": mode.value, "MatchLength": length}
        )

    def remove_match_timer(self, game_mode: str | GameMode):
        mode = self.game_profile.parse_game_mode(game_mode)
        self.exchange("RemoveMatchTimer", 2, {"GameMode": mode.value})

    def set_warmup_timer(self, game_mode: str | GameMode, length: int):
        mode = self.game_profile.parse_game_mode(game_mode)
        self.exchange(
            "SetWarmupTimer", 2, {"GameMode": mode.value, "WarmupLength": length}
        )

    def remove_warmup_timer(self, game_mode: str | GameMode):
        mode = self.game_profile.parse_game_mode(game_mode)
        self.exchange("RemoveWarmupTimer", 2, {"GameMode": mode.value})

    def get_server_config(self) -> PublicConfig:
        cfg = self.exchange(
            "GetServerInformation", 2, {"Name": "serverconfig", "Value": ""}
        ).content_dict
        return {
            "build_number": cfg["buildNumber"],
            "build_revision": cfg["buildRevision"],
            "password_protected": cfg["passwordProtected"],
            "server_name": cfg["serverName"],
            "supported_platforms": cfg["supportedPlatforms"],
            "game": self.config.game,
        }

    def _get_next_map_id(self) -> str:
        sequence = self.get_map_sequence()
        if not sequence["maps"]:
            return "unknown"
        next_index = (sequence["current_index"] + 1) % len(sequence["maps"])
        return sequence["maps"][next_index]

    def get_objective_row(self, row: int):
        if not (0 <= row <= 4):
            raise ValueError("Row must be between 0 and 4")
        return self.get_objective_rows()[row]

    def get_objective_rows(self) -> List[List[str]]:
        details = self.exchange("GetClientReferenceData", 2, "SetSectorLayout")
        parameters = details.content_dict["dialogueParameters"]
        if not parameters or not all(
            p["iD"].startswith("Sector_") for p in parameters[:5]
        ):
            raise HLLCommandFailedError("Received unexpected response from server.")
        return [p["valueMember"].split(",") for p in parameters[:5]]

    def set_game_layout(self, objectives: Sequence[str]):
        if len(objectives) != 5:
            raise ValueError("5 objectives must be provided")
        response = self.exchange(
            "SetSectorLayout",
            2,
            {f"Sector_{index}": value for index, value in enumerate(objectives, 1)},
        )
        print(response.content)
        return list(objectives)

    def set_dynamic_weather_enabled(self, map_name: str, enabled: bool):
        self.exchange(
            "SetDynamicWeatherEnabled", 2, {"MapId": map_name, "Enable": enabled}
        )


class HLLServerCtl(ServerCtl):
    """Hell Let Loose controller extension point."""


class HLLVServerCtl(ServerCtl):
    """Hell Let Loose: Vietnam controller extension point."""

    def add_vip(self, player_id: str, description: str) -> bool:
        # Current HLLV uses Description; older builds advertised Comment.
        # Determine the contract before the write, never by replaying AddVip.
        details = self.exchange("GetClientReferenceData", 2, "AddVip")
        parameters = details.content_dict.get("dialogueParameters")
        if not isinstance(parameters, list):
            raise HLLCommandFailedError("HLL Vietnam did not expose VIP parameters")
        fields = {
            parameter.get("iD") for parameter in parameters
            if isinstance(parameter, dict) and isinstance(parameter.get("iD"), str)
        }
        field = "Description" if "Description" in fields else "Comment"
        if "PlayerId" not in fields or field not in fields:
            raise HLLCommandFailedError("Unsupported HLL Vietnam VIP contract; no VIP change sent")
        return self.exchange_success(
            "AddVip", 2, {"PlayerId": player_id, field: description}
        )

    def get_objective_rows(self) -> List[List[str]]:
        details = self.exchange("GetClientReferenceData", 2, "SetSectorLayout")
        parameters = details.content_dict.get("dialogueParameters") or []
        parameters_by_id = {
            str(parameter.get("iD")): parameter
            for parameter in parameters
            if isinstance(parameter, dict)
        }
        sectors = [parameters_by_id.get(f"Sector_{index}") for index in range(1, 6)]
        if any(
            not sector or not isinstance(sector.get("valueMember"), str)
            for sector in sectors
        ):
            raise HLLCommandFailedError(
                "HLL Vietnam did not expose selectable sector-layout values."
            )
        return [sector["valueMember"].split(",") for sector in sectors]

    def set_game_layout(self, objectives: Sequence[str]):
        if len(objectives) != 5:
            raise ValueError("5 objectives must be provided")
        try:
            sector_indices = [int(objective) for objective in objectives]
        except (TypeError, ValueError) as exc:
            raise ValueError("HLL Vietnam objectives must use sector indices") from exc
        if any(index not in range(3) for index in sector_indices):
            raise ValueError("HLL Vietnam objective indices must be between 0 and 2")

        self.exchange(
            "SetSectorLayout",
            2,
            {
                "MapId": self.get_map(),
                **{
                    f"Sector_{index}": value
                    for index, value in enumerate(sector_indices, 1)
                },
            },
        )
        return list(objectives)

    def set_welcome_message(self, message):
        self.exchange("SetNoticeMessage", 2, {"Message": message})


if __name__ == "__main__":
    import rcon.settings

    server_info = rcon.settings.get_server_info()
    controller_type = HLLServerCtl if server_info.game.value == "hll" else HLLVServerCtl
    ctl = controller_type(server_info, PerformanceStatistics("rcon"))
