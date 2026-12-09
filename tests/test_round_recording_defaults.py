import os
from types import SimpleNamespace

os.environ.setdefault("SERVER_NUMBER", "1")
os.environ.setdefault("HLL_MAINTENANCE_CONTAINER", "1")

from rcon.utils import TEMP_FIELDS, get_temp_default_stats


def test_rebuild_uses_persisted_fields_without_accessing_nonexistent_live_attributes():
    row = SimpleNamespace(combat=10, offense=20, defense=30, support=40,
        vehicle_kills=2, vehicles_destroyed=3, kills_and_assists=9,
        deaths_and_redeploys=12, kills=4, deaths=7, level=250,
        units=[{"ts":12,"team":1,"squad":2,"role":3}])
    result = get_temp_default_stats(row)
    for key in TEMP_FIELDS:
        assert result[key] == getattr(row,key)
    assert result["kills_and_assists"] == 9 and result["deaths_and_redeploys"] == 12
    assert result["p_combat"] == 0 and result["status"] == "offline"
    assert result["p_unit"] == {"ts":0,"team":-1,"squad":-1,"role":-1}


def test_missing_or_null_historical_scores_keep_safe_independent_defaults():
    first = get_temp_default_stats(SimpleNamespace(level=None,units=None))
    second = get_temp_default_stats(None)
    assert first["level"] == 0 and first["units"] == []
    first["units"].append({"ts":1})
    first["p_coord"]["x"] = 1
    assert second["units"] == [] and second["p_coord"]["x"] == 0


def test_failed_result_read_does_not_finish_or_clear_recording():
    from unittest.mock import patch, MagicMock
    from rcon import workers
    import pytest
    row = SimpleNamespace(server_number=1, start=1, end=2, result=None, cap_flips=[])
    with patch.object(workers,"_are_match_logs_available",return_value=True), patch.object(workers,"_save_match_result"), patch.object(workers,"_get_game_logs_stats",return_value={}):
        with pytest.raises(ValueError,match="must be retried"):
            workers.record_stats_from_map(MagicMock(),row,{})
    assert not hasattr(row,"stats_revision")
