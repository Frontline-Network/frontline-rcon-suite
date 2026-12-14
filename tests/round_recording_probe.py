"""Owned disposable schema only. No game calls, production fixtures or global cache purge."""
from contextlib import contextmanager
from datetime import datetime, timedelta
import importlib.util
import os
from pathlib import Path
import pickle
import sys
from threading import Event, Thread
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

os.environ.setdefault("HLL_MAINTENANCE_CONTAINER", "1")
os.environ.setdefault("RCONWEB_TEST_MODE", "1")
os.environ.setdefault("SERVER_NUMBER", "1")
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "rconweb.test_settings")
os.environ["HLL_REDIS_URL"] = os.environ["TEST_REDIS_URL"]
import django
django.setup()
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import create_engine, event, text, inspect
from sqlalchemy.exc import DBAPIError, IntegrityError
from sqlalchemy.orm import sessionmaker
from rcon import workers
from rcon.models import LogLine, Maps, PlayerStats, PlayerID, PlayerSoldier, SteamInfo
from api import scoreboards

scenario = sys.argv[1]
schema = "round_recording_" + uuid4().hex
root = create_engine(os.environ["TEST_POSTGRES_DSN"])
with root.begin() as c:
    c.execute(text(f'CREATE SCHEMA "{schema}"'))
engine = create_engine(os.environ["TEST_POSTGRES_DSN"], connect_args={"options":f"-csearch_path={schema}"})
factory = sessionmaker(bind=engine, expire_on_commit=False)
cache = scoreboards._get_historical_scoreboard.cache
cache.cache_version = "recorded-v1-" + schema
owned_legacy_keys = []

@contextmanager
def sessions():
    with factory() as s:
        try:
            yield s
            s.commit()
        except BaseException:
            s.rollback()
            raise

def stats_values(player_id_id, map_id, logs, temporary):
    values = {}
    for attr in inspect(PlayerStats).column_attrs:
        if attr.key == "id": continue
        column = attr.columns[0]
        if column.type.__class__.__name__ in ("JSON", "JSONB"): value = {}
        elif column.type.__class__.__name__ in ("String", "Text", "VARCHAR"): value = "fixture"
        else: value = 0
        values[attr.key] = value
    values.update(player_id_id=player_id_id, map_id=map_id, name="Synthetic player", kills=logs["kills"], deaths=0, units=[])
    return values

info = {"name":"elsenbornridge_warfare_morning", "start":1796833572,"end":1796837912,
        "player_stats":{},"game_layout":{"requested":[],"set":[]},"cap_flips":[],"match_time":5400}
count = 3
factor = 1
result = {"Allied":5,"Axis":0}
clears = []

def games(*args, **kwargs):
    return {str(100+i):{"player_id":str(100+i),"kills":i*factor} for i in range(1,count+1)}

def record(): workers._record_stats(info)

def latest():
    with factory() as s:
        return s.query(Maps).filter(Maps.start == datetime.utcfromtimestamp(info["start"])).one()

def assert_final(map_id, players=3, kills=6):
    data = scoreboards._get_map_scoreboard_data(map_id)
    assert data["recording_state"] == "complete" and len(data["player_stats"]) == players
    assert sum(p["kills"] for p in data["player_stats"]) == kills
    assert data["result"] == {"allied":result["Allied"],"axis":result["Axis"]}
    return data

patches = []
def install(target, **kw):
    p=patch(target, **kw); patches.append(p);return p.start()

try:
    for model in (Maps, PlayerID, PlayerSoldier, SteamInfo, PlayerStats, LogLine):
        model.__table__.create(engine)
    with factory.begin() as s:
        s.add_all(PlayerID(player_id=str(100+i)) for i in range(1,4))
    install("rcon.workers.get_session_maker",return_value=factory)
    install("api.scoreboards.enter_session",side_effect=sessions)
    install("rcon.workers._are_match_logs_available",return_value=True)
    install("rcon.workers._get_game_logs_stats",side_effect=games)
    install("rcon.workers._build_player_stat_dict",side_effect=stats_values)
    install("rcon.workers.TimeWindowStats",return_value=SimpleNamespace(map_result=lambda **kw:dict(result)))
    install("rcon.workers.MapsHistory",return_value=SimpleNamespace(clear_recorded_stats=lambda value:clears.append(value)))

    if scenario == "atomic":
        original=workers.record_stats_from_map
        observed=[]
        def during(s, row, payload):
            # This exact read used to see a committed, empty completed header.
            observed.append(scoreboards._get_map_scoreboard_data(row.id))
            original(s,row,payload)
            observed.append(scoreboards._get_map_scoreboard_data(row.id))
        with patch.object(workers,"record_stats_from_map",side_effect=during):record()
        assert observed == [None,None]
        assert_final(latest().id)
        assert len(clears)==1

    elif scenario == "failed_commit":
        with factory.begin() as s:
            s.add(Maps(start=datetime(2000,1,1),end=datetime(2000,1,2),server_number=1,map_name=info["name"]))
        with engine.begin() as c:
            c.execute(text("ALTER TABLE map_history ADD CONSTRAINT force_commit_failure UNIQUE(map_name) DEFERRABLE INITIALLY DEFERRED"))
        try:
            record()
            raise AssertionError("Deferred commit failure was swallowed")
        except IntegrityError:pass
        with factory() as s:
            assert s.query(Maps).count()==1 and s.query(PlayerStats).count()==0
        assert clears == []
        with engine.begin() as c:c.execute(text("ALTER TABLE map_history DROP CONSTRAINT force_commit_failure"))
        record()
        assert_final(latest().id)
        assert len(clears)==1
        committed_revision=latest().stats_revision
        with patch.object(workers,"TimeWindowStats",return_value=SimpleNamespace(map_result=lambda **kw:None)):
            try:
                record()
                raise AssertionError("Missing result was committed as a finished recording")
            except ValueError:pass
        assert latest().stats_revision==committed_revision and len(clears)==1
        assert_final(latest().id)

    elif scenario == "re_record":
        record(); row=latest(); old=row.stats_revision
        assert_final(row.id)
        record()
        with factory() as s:assert s.query(Maps).count()==1 and s.query(PlayerStats).count()==3
        assert latest().stats_revision != old
        factor=2
        with factory.begin() as s:workers.record_stats_from_map(s,s.get(Maps,row.id),info,force=True)
        assert_final(row.id,kills=12)

    elif scenario == "late_cache":
        record();row=latest();old=row.stats_revision
        built,release=Event(),Event(); outputs=[];errors=[]
        original=scoreboards._build_map_scoreboard
        def delayed(*args,**kw):
            data=original(*args,**kw)
            if kw.get("stats_revision")==old:
                built.set();assert release.wait(10)
            return data
        def read():
            try:outputs.append(scoreboards._get_map_scoreboard_data(row.id))
            except BaseException as e:errors.append(e)
        with patch.object(scoreboards,"_build_map_scoreboard",side_effect=delayed):
            t=Thread(target=read);t.start()
            try:
                assert built.wait(10)
                factor=2
                with factory.begin() as s:workers.record_stats_from_map(s,s.get(Maps,row.id),info,force=True)
            finally:release.set();t.join(10)
        assert not t.is_alive() and not errors
        assert sum(p["kills"] for p in outputs[0]["player_stats"])==6
        # The late old cache write exists, but cannot poison the new revision.
        assert cache.get_cached_value_for(row.id,old)
        assert_final(row.id,kills=12)

    elif scenario == "read_lock":
        record(); row=latest(); original=Maps.to_dict;checked=[]
        def serialize(value,*args,**kw):
            with engine.connect() as c:
                try:
                    c.execute(text("SET LOCAL lock_timeout='100ms'"))
                    c.execute(text("UPDATE map_history SET stats_revision='conflict' WHERE id=:id"),{"id":value.id})
                    raise AssertionError("Reader did not protect serialization")
                except DBAPIError as e:
                    assert e.orig.pgcode == "55P03";checked.append(True)
                finally:c.rollback()
            return original(value,*args,**kw)
        with patch.object(Maps,"to_dict",serialize):assert_final(row.id)
        assert checked==[True]

    elif scenario == "migration":
        with engine.begin() as c:
            c.execute(text("ALTER TABLE map_history DROP COLUMN stats_revision"))
            for i,(end,score) in enumerate([(True,'{"Allied":0,"Axis":0}'),(True,None),(True,'{"Allied":5}'),(True,'null')],start=1):
                c.execute(text("""INSERT INTO map_history(id,creation_time,start,"end",server_number,map_name,result,game_layout,cap_flips,match_time,game)
                    VALUES (:id,'2026-12-01','2026-12-01',:end,1,:map_name,CAST(:result AS json),'{}','[]',0,1)"""),
                    {"id":i,"map_name":f"fixture-{i}","end":datetime(2026,12,2) if end else None,"result":score})
            before=c.execute(text('SELECT id,result FROM map_history ORDER BY id')).all()
        p=Path(__file__).parents[1]/"alembic/versions/p261209round01_round_stats_revision.py"
        spec=importlib.util.spec_from_file_location("round_migration",p);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
        with engine.begin() as c:
            with Operations.context(MigrationContext.configure(c)):m.upgrade()
            assert c.execute(text('SELECT stats_revision FROM map_history ORDER BY id')).scalars().all()==['legacy-1',None,None,None]
            assert c.execute(text('SELECT id,result FROM map_history ORDER BY id')).all()==before
            with Operations.context(MigrationContext.configure(c)):m.downgrade()
            assert c.execute(text('SELECT id,result FROM map_history ORDER BY id')).all()==before

    elif scenario == "legacy_cache":
        record();row=latest()
        key=b"cached__get_historical_scoreboard__"+pickle.dumps({"args":(row.id,),"kwargs":{}})
        for suffix in (b"",b"__stale"):
            cache.red.setex(key+suffix,60,pickle.dumps({"id":row.id,"result":None,"player_stats":[]}));owned_legacy_keys.append(key+suffix)
        assert_final(row.id)
        with factory.begin() as s:s.get(Maps,row.id).stats_revision=None
        # A record created by old code during rollback stays readable uncached.
        assert_final(row.id)

    elif scenario == "scoreboard":
        record()
        row = latest()
        with factory.begin() as s:
            p1, p2, p3 = s.query(PlayerID).order_by(PlayerID.player_id).all()
            s.add(PlayerSoldier(player_id_id=p1.id, platform="steam"))
            s.add(SteamInfo(player_id_id=p1.id, updated=row.start, profile={}, country="DE", bans={}))
            for i in range(260):
                s.add(LogLine(server=str(row.server_number), event_time=row.start + timedelta(seconds=i),
                              type="KILL", player1_player_id=p1.id, player2_player_id=p2.id if i else None,
                              player1_name="first", player2_name="second", raw=f"log {i} with legacy",
                              weapon="current" if i else "", content="fixture"))
            for server, when, kind in [(99, row.start, "KILL"), (row.server_number, row.start, "TEAM KILL"),
                                       (row.server_number, row.end + timedelta(seconds=1), "KILL")]:
                s.add(LogLine(server=str(server), event_time=when, type=kind, player1_player_id=p1.id,
                              raw=f"excluded {server}-{kind}", weapon="other", content="fixture"))

        reads = []
        @event.listens_for(engine, "before_cursor_execute")
        def capture(conn, cursor, statement, params, context, many):
            if statement.startswith("SELECT"):
                reads.append(statement)

        data = assert_final(row.id)
        # Header generation, locked map, player group with profiles, streamed logs.
        assert len(reads) == 4, reads
        players = {p["player_id"]: p for p in data["player_stats"]}
        assert players["101"]["platform"] == "steam" and players["101"]["steaminfo"]["country"] == "DE"
        assert players["102"]["platform"] is None and players["102"]["steaminfo"] is None
        assert players["103"]["encounters"] == []
        kills = players["101"]["encounters"]
        assert [k["ts"] for k in kills] == list(range(260))
        assert kills[0] == dict(action="KILL", player_id=None, player_name="second", ts=0, weapon="legacy")
        deaths = players["102"]["encounters"]
        assert len(deaths) == 259
        assert deaths[-1] == dict(action="DEATH", player_id="101", player_name="first", ts=259, weapon="current")
        reads.clear()
        assert assert_final(row.id) == data
        assert len(reads) == 1, reads
        reads.clear()
        with factory() as s:
            page = scoreboards._scoreboard_page(s, row.server_number, 1, 25)
        assert len(reads) == 2 and "game_layout" not in reads[-1] and "cap_flips" not in reads[-1]
        assert page["total"] == 1 and page["maps"] == [dict(
            id=data["id"], map=data["map"], creation_time=data["creation_time"], start=data["start"],
            end=data["end"], server_number=data["server_number"], player_stats=[],
            recording_state="complete", result=data["result"],
        )]

    elif scenario == "empty":
        count=0;result={"Allied":2,"Axis":2}
        record();row=latest();assert row.stats_revision
        assert_final(row.id,players=0,kills=0)
        assert_final(row.id,players=0,kills=0)
    else:raise AssertionError("Unknown scenario")
    print("ROUND_RECORDING_OK:"+scenario)
finally:
    cache.clear_all()
    if owned_legacy_keys:cache.red.delete(*owned_legacy_keys)
    for p in reversed(patches):p.stop()
    engine.dispose()
    with root.begin() as c:c.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))
    root.dispose()
