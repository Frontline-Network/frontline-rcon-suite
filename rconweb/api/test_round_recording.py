from contextlib import contextmanager
from datetime import datetime
from unittest.mock import MagicMock, patch

from django.test import SimpleTestCase, RequestFactory
from api import scoreboards
from rcon.game.registry import HLL_PROFILE, HLLV_PROFILE
from rcon.models import Maps
from rcon.round_stats_state import recording_complete
from rcon.types import GameIntEnum


class HistoricalLayerTests(SimpleTestCase):
    def test_list_and_details_resolve_each_recorded_game(self):
        examples = [
            (GameIntEnum.HLL_VIETNAM, "wdevb_offensiveus_day", HLLV_PROFILE),
            (GameIntEnum.HLL_VIETNAM, "wdevb_offensivenva_day", HLLV_PROFILE),
            (GameIntEnum.HLL_VIETNAM, "wdevg_domination_day", HLLV_PROFILE),
            (GameIntEnum.HLL_VIETNAM, "wdevc_warfare_day", HLLV_PROFILE),
            (GameIntEnum.HLL_WW2, "carentan_warfare", HLL_PROFILE),
            # A server switch can leave a final round tagged with the new game.
            (GameIntEnum.HLL_VIETNAM, "mortain_skirmish_overcast", HLL_PROFILE),
            (GameIntEnum.HLL_VIETNAM, "unknown", HLLV_PROFILE),
        ]
        rows = [
            Maps(id=i, server_number=3, map_name=name, game=game.value,
                 start=datetime(2026, 12, 17), end=datetime(2026, 12, 18))
            for i, (game, name, _) in enumerate(examples, 1)
        ]
        session = MagicMock()
        query = session.query.return_value.filter.return_value
        query.count.return_value = len(rows)
        query.options.return_value.order_by.return_value.limit.return_value.offset.return_value = rows
        page = scoreboards._scoreboard_page(session, 3, 1, len(rows))
        self.assertEqual(len(page["maps"]), len(rows))
        with patch.object(scoreboards, "enter_session") as enter:
            enter.return_value.__enter__.return_value = session
            locked = query.with_for_update.return_value.options.return_value
            for row, header, (_, name, profile) in zip(rows, page["maps"], examples):
                with self.subTest(layer=name):
                    locked.one_or_none.return_value = row
                    detail = scoreboards._build_map_scoreboard(row.id)
                    expected = profile.parse_layer(name)
                    self.assertEqual(detail["map_name"], name)
                    self.assertNotIn("map_name", header)
                    for entry in (header, detail):
                        self.assertEqual(entry["map"].model_dump(), expected.model_dump())


class RoundRecordingTests(SimpleTestCase):
    def session(self, row):
        context = MagicMock()
        session = context.__enter__.return_value
        session.query.return_value.filter.return_value.one_or_none.return_value = row
        return context

    def test_completed_header_without_result_is_never_long_cached(self):
        for row in ((datetime.now(), None, None), (datetime.now(), {}, "bad"),
                    (None, {"Allied": 5, "Axis": 0}, "live")):
            with self.subTest(row=row), patch.object(scoreboards, "enter_session", return_value=self.session(row)), patch.object(scoreboards, "_build_map_scoreboard", return_value={"recording_state":"processing"}) as build, patch.object(scoreboards, "_get_historical_scoreboard") as cache:
                self.assertEqual(scoreboards._get_map_scoreboard_data(42)["recording_state"], "processing")
                cache.assert_not_called()
                build.assert_called_once_with(42)

    def test_old_code_rollback_completed_round_without_revision_remains_readable_uncached(self):
        with patch.object(scoreboards,"enter_session",return_value=self.session((datetime.now(), {"Allied":2,"Axis":2}, None))), patch.object(scoreboards,"_build_map_scoreboard",return_value={"recording_state":"complete","player_stats":[]}) as build, patch.object(scoreboards,"_get_historical_scoreboard") as cache:
            self.assertEqual(scoreboards._get_map_scoreboard_data(42)["recording_state"],"complete")
            cache.assert_not_called()

    def test_completed_empty_round_uses_its_durable_revision(self):
        with patch.object(scoreboards,"enter_session",return_value=self.session((datetime.now(), {"Allied":2,"Axis":2}, "revision-a"))), patch.object(scoreboards,"_get_historical_scoreboard",return_value={"player_stats":[]}) as cache:
            self.assertEqual(scoreboards._get_map_scoreboard_data(42), {"player_stats":[]})
            cache.assert_called_once_with(42,"revision-a")

    def test_revision_change_during_cache_miss_rechecks_current_revision(self):
        contexts=[self.session((datetime.now(), {"Allied":5,"Axis":0}, revision)) for revision in ("old", "new")]
        with patch.object(scoreboards,"enter_session",side_effect=contexts), patch.object(scoreboards,"_get_historical_scoreboard",side_effect=[None,{"player_stats":[{"kills":3}]}]) as cache:
            self.assertEqual(scoreboards._get_map_scoreboard_data(42)["player_stats"][0]["kills"],3)
            self.assertEqual([call.args for call in cache.call_args_list],[(42,"old"),(42,"new")])

    def test_mismatched_generation_cannot_fill_historical_cache(self):
        s=MagicMock()
        locked = s.query.return_value.filter.return_value.with_for_update.return_value
        locked.options.return_value.one_or_none.return_value = MagicMock(stats_revision="new")
        with patch.object(scoreboards,"enter_session") as enter:
            enter.return_value.__enter__.return_value=s
            self.assertIsNone(scoreboards._build_map_scoreboard(42,stats_revision="old"))

    def test_real_completion_predicate_preserves_zero_zero_results(self):
        self.assertTrue(recording_complete(datetime.now(),{"Allied":0,"Axis":0}))
        self.assertFalse(recording_complete(datetime.now(),None))
        self.assertFalse(recording_complete(None,{"Allied":5,"Axis":0}))
