"""Steam connect job. Keep log handlers and the RCON client off the usual path."""

import logging
from time import monotonic

from rcon import steam_utils
from rcon.models import enter_session
from rcon.player_history import _get_set_player
from rcon.user_config.vac_game_bans import VacGameBansUserConfig

logger = logging.getLogger("rcon")


def update_player_steaminfo_on_connect_worker(player_name: str, player_id: str) -> None:
    started = monotonic()
    try:
        with enter_session() as sess:
            player = _get_set_player(sess, player_name=player_name, player_id=player_id)
            steam_utils.update_missing_old_steam_info_single_player(sess=sess, player=player)

        # CONNECTED may have seen old Steam data. Read the setting after commit
        # and share this snapshot with the same guarded check as the live hook.
        config = VacGameBansUserConfig.load_from_db()
        if config.vac_history_days > 0:
            from rcon.hooks import ban_if_has_vac_bans
            from rcon.rcon import get_rcon

            ban_if_has_vac_bans(get_rcon(), player_id, player_name, config=config)
    finally:
        logger.info(
            "Steam connect enrichment completed in %.3fs for %s",
            monotonic() - started,
            player_id,
        )
