import os
from datetime import datetime, timedelta
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import orjson
import pytest
import redis
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from rcon import repair_hllv_history as repair

START = datetime(2026, 12, 1, 12)
END = START + timedelta(minutes=45)
BEGIN = "[1 sec (1796126400)] MATCH START QUẢNG NGÃI US & Allies Offensive"
FINISH = "[1 sec (1796128970)] MATCH ENDED `QUẢNG NGÃI US & Allies Offensive` ALLIED (5 - 0) AXIS"
ROW = {
    "start": START.isoformat(),
    "end": END.isoformat(),
    "result": {"Allied": 5, "Axis": 0},
}
OPEN = (START, BEGIN, "MATCH START")
CLOSE = (END - timedelta(seconds=130), FINISH, "MATCH ENDED")


def test_only_unique_log_evidence_can_change_end_time():
    layer, finish = repair.identify(ROW, [OPEN], [CLOSE])
    assert layer.id == "wdevb_offensiveus_day" and finish == CLOSE[0]
    change = (END, BEGIN, "MATCH START")
    assert repair.identify(ROW, [OPEN], [change]) == (layer, END)
    assert repair.identify(ROW, [OPEN], [CLOSE, change]) == (layer, CLOSE[0])
    for starts, closing in [
        ([], [CLOSE]),
        ([OPEN, OPEN], [CLOSE]),
        ([OPEN], []),
        ([OPEN], [CLOSE, CLOSE]),
        ([OPEN], [(START + timedelta(seconds=1), *OPEN[1:])]),
        ([(START, BEGIN.replace(" US & Allies", ""), OPEN[2])], [CLOSE]),
        ([OPEN], [(CLOSE[0], FINISH.replace("5 - 0", "0 - 5"), CLOSE[2])]),
        ([OPEN], [(CLOSE[0], FINISH.replace("US", "NVA"), CLOSE[2])]),
    ]:
        assert repair.identify(ROW, starts, closing) is None


def test_cache_races_abort_without_editing_current_round():
    h = SimpleNamespace(red=Mock(), key="history", deserializer=orjson.loads)
    h.red.lrange.return_value = [orjson.dumps({"start": repair.epoch(ROW["start"])})]
    with pytest.raises(RuntimeError, match="Round list"):
        repair.cache_args(h, {"changes": [{"old": ROW}]}, "old")
    h.red.eval.assert_not_called()
    h.red.eval.return_value = 0
    with pytest.raises(RuntimeError, match="Round list"):
        repair.swap(h, [1, b"old", b"new"])


@pytest.mark.skipif(
    not os.getenv("TEST_POSTGRES_DSN"), reason="requires disposable PostgreSQL"
)
def test_transaction_rehearsal_conflict_apply_and_rollback(monkeypatch):
    engine = create_engine(os.environ["TEST_POSTGRES_DSN"])
    # Use one physical connection and private temporary tables, never production fixtures.
    with engine.connect() as conn:
        factory = sessionmaker(bind=conn)
        monkeypatch.setattr(repair, "get_session_maker", lambda: factory)
        h = SimpleNamespace(
            red=Mock(),
            key="history",
            deserializer=orjson.loads,
            serializer=orjson.dumps,
        )
        cache = [
            orjson.dumps({"start": repair.epoch(ROW["end"])}),
            orjson.dumps(
                {
                    "name": "unknown",
                    "start": repair.epoch(ROW["start"]),
                    "end": repair.epoch(ROW["end"]),
                    "guessed": True,
                    "start_log": BEGIN,
                    "match_time": 9000,
                }
            ),
        ]
        h.red.lrange.return_value = cache
        old = cache.copy()
        with factory.begin() as s:
            s.execute(text("""
                CREATE TEMP TABLE map_history(id int, map_name text, server_number int,
                  game int, start timestamp, "end" timestamp, result json, match_time int, stats_revision text);
                CREATE TEMP TABLE log_lines(server text, event_time timestamp, type text, raw text);
                CREATE TEMP TABLE player_stats(id int, map_id int, kills int, deaths int);
                INSERT INTO player_stats VALUES(10,1,7,2);
            """))
            s.execute(
                text("""INSERT INTO map_history VALUES
                (1,'unknown',3,2,:a,:b,:result,9000,'old'),
                (2,'unknown',3,1,:a,:b,:result,5400,'ww2'),
                (3,'unknown',2,2,:a,:b,:result,9000,'other')"""),
                dict(a=START, b=END, result='{"Allied":5,"Axis":0}'),
            )
            # A different game on the same server at the exact same time is ambiguous.
            s.execute(
                text("UPDATE map_history SET start=start-interval '2 hours' WHERE id=2")
            )
            for at, raw, kind in (OPEN, CLOSE):
                s.execute(
                    text("INSERT INTO log_lines VALUES ('3',:at,:kind,:raw)"),
                    dict(at=at, raw=raw, kind=kind),
                )
        with factory.begin() as s:
            plan = repair.make_plan(s, 3, h)
        assert [c["old"]["id"] for c in plan["changes"]] == [1]
        repair.apply(plan, h, rehearse=True)
        assert cache == old
        h.red.eval.return_value = 0
        with pytest.raises(RuntimeError, match="Round list"):
            repair.apply(plan, h)
        with factory.begin() as s:
            repair.verify(s, h, plan, "old")

        def swap(script, count, key, i, before, after):
            assert i == 1 and cache[i] == before
            cache[i] = after
            return 1

        h.red.eval.side_effect = swap
        repair.apply(plan, h)
        assert orjson.loads(cache[1])["name"] == "wdevb_offensiveus_day"
        with pytest.raises(RuntimeError, match="metadata changed"):
            repair.apply(plan, h)
        repair.apply(plan, h, rollback=True)
        assert cache == old
        with factory.begin() as s:
            assert repair.make_plan(s, 3, h) == plan
    engine.dispose()


@pytest.mark.skipif(not os.getenv("TEST_REDIS_URL"), reason="requires disposable Redis")
def test_redis_repair_checks_the_whole_list_before_writing():
    h = SimpleNamespace(
        red=redis.Redis.from_url(os.environ["TEST_REDIS_URL"]),
        key=f"test:history:{uuid4()}",
    )
    try:
        h.red.rpush(h.key, "current", "a", "b")
        for args in ([0, "current", "no"], [1, "a", "c", 2, "stale", "d"]):
            with pytest.raises(RuntimeError, match="Round list"):
                repair.swap(h, args)
            assert h.red.lrange(h.key, 0, -1) == [b"current", b"a", b"b"]
        repair.swap(h, [1, "a", "c", 2, "b", "d"])
        assert h.red.lrange(h.key, 0, -1) == [b"current", b"c", b"d"]
    finally:
        h.red.delete(h.key)
        h.red.close()
