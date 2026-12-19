import datetime
import logging
import os
import threading
import time
from typing import Callable, Iterable

from sqlalchemy.dialects.postgresql import insert as postgresql_insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from rcon.game.registry import GAME_ID
from rcon.log_queries import server_time_bounds, server_time_order
from rcon.models import LogLine, PlayerID, enter_session
from rcon.player_history import _get_set_player
from rcon.types import AllLogTypes, StructuredLogLineWithMetaData
from rcon.utils import LogsHistory, get_server_number

logger = logging.getLogger(__name__)

LOG_HISTORY_PAGE_SIZE = 500

class LogRecorder:
    def __init__(self, dump_frequency_seconds=10, log_history_fn: Callable[[], Iterable[StructuredLogLineWithMetaData]] = LogsHistory):
        self.dump_frequency_seconds = dump_frequency_seconds
        self.server_id = get_server_number()
        self.log_history_fn = log_history_fn
        if not self.server_id:
            raise ValueError("SERVER_NUMBER is not set, can't record logs")

    def _get_new_logs(self, sess: Session):
        to_store: list[StructuredLogLineWithMetaData] = []
        last_log = (
            sess.query(LogLine)
            .filter(*server_time_bounds(self.server_id))
            .order_by(*server_time_order(descending=True))
            .limit(1)
            .one_or_none()
        )
        logger.info("Getting new logs from %s", last_log.event_time if last_log else 0)
        log_history = self.log_history_fn()
        iter_range = getattr(log_history, "iter_range", None)
        if callable(iter_range):
            logs = iter_range(page_size=LOG_HISTORY_PAGE_SIZE)
        else:
            logs = iter(log_history)
        log: StructuredLogLineWithMetaData
        for log in logs:
            if not isinstance(log, dict):
                logger.warning("Log is invalid, not a dict: %s", log)
                continue
            if last_log and int(log["timestamp_ms"]) / 1000 == last_log.event_time.timestamp() and '] ' + log["line_without_time"] in last_log.raw:
                logger.debug("This log is the same as the last saved log, skipping saving the rest of the logs\n%s", log)
                break
            to_store.append(log)
        return to_store

    def _collect_player_ids(self, sess: Session, logs: list[StructuredLogLineWithMetaData]) -> dict[str, PlayerID | None]:
        players: dict[str, PlayerID | None] = {}
        names_for_creation: dict[str, str | None] = {}
        for log in logs:
            for i in (1, 2):
                player_id = log[f"player_id_{i}"]
                if not player_id:
                    continue
                players.setdefault(player_id, None)
                name = log[f"player_name_{i}"]
                # An ID-only disconnect can link to a profile but cannot create one.
                if name or log["action"] != AllLogTypes.disconnected:
                    names_for_creation.setdefault(player_id, name)
        if not players:
            return players

        for player in sess.query(PlayerID).filter(PlayerID.player_id.in_(list(players))):
            players[player.player_id] = player

        # A named event may reach the recorder before its CONNECTED hook runs.
        for player_id, name in names_for_creation.items():
            if players[player_id] is None:
                players[player_id] = _get_set_player(sess, player_id, name)
        return players

    def _save_logs(self, sess, to_store: list[StructuredLogLineWithMetaData]):
        if not to_store:
            return

        players = self._collect_player_ids(sess, to_store)
        rows = []

        for log in to_store:
            player_1: PlayerID | None = None
            player_2: PlayerID | None = None
            if log["player_id_1"]:
                player_1 = players[log["player_id_1"]]
            if log["player_id_2"]:
                player_2 = players[log["player_id_2"]]

            logger.debug("Saving log: [%d] -> %s", log["timestamp_ms"], log["raw"])
            rows.append(
                {
                    "version": log["version"],
                    "event_time": log["event_time"],
                    "type": log["action"],
                    "player1_name": log["player_name_1"],
                    "player2_name": log["player_name_2"],
                    "player1_player_id": player_1.id if player_1 else None,
                    "player2_player_id": player_2.id if player_2 else None,
                    "raw": log["raw"],
                    "content": log["message"],
                    "server": self.server_id,
                    "weapon": log["weapon"],
                    "game": GAME_ID,
                }
            )


        try:
            if sess.get_bind().dialect.name == "postgresql":
                statement = postgresql_insert(LogLine).values(rows)
                statement = statement.on_conflict_do_nothing(
                    constraint="unique_log_line",
                )
                sess.execute(statement)
            else:
                sess.add_all(LogLine(**row) for row in rows)
                sess.flush()
        except IntegrityError:
            sess.rollback()
            logger.exception("Unable to record log batch")

    def run(self, run_immediately=False, one_off=False, stop_event=None):
        stop_event = stop_event or threading.Event()
        last_run = datetime.datetime.now()
        if run_immediately or one_off:
            last_run = last_run - datetime.timedelta(seconds=self.dump_frequency_seconds + 1)

        while not stop_event.is_set():
            now = datetime.datetime.now()
            if not (now - last_run).total_seconds() > self.dump_frequency_seconds:
                logger.debug("Not due for recording yet")
                stop_event.wait(5)
                continue
            with enter_session() as sess:
                to_store = self._get_new_logs(sess)
                logger.info("%s log lines to record", len(to_store))

                self._save_logs(sess, to_store)

                last_run = datetime.datetime.now()
            if one_off:
                break
