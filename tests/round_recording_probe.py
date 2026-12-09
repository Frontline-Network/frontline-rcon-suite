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
from sqlalchemy import create_engine, text, inspect
from sqlalchemy.exc import DBAPIError, IntegrityError
from sqlalchemy.orm import sessionmaker
from rcon import workers
from rcon.models import Maps, PlayerStats, PlayerID, PlayerSoldier, SteamInfo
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
    for model in (Maps, PlayerID, PlayerSoldier, SteamInfo, PlayerStats):
        model.__table__.create(engine)
    with factory.begin() as s:
        s.add_all(PlayerID(player_id=str(100+i)) for i in range(1,4))
    install("rcon.workers.get_session_maker",return_value=factory)
    install("api.scoreboards.enter_session",side_effect=sessions)
    install("api.scoreboards.get_rcon_api",return_value=SimpleNamespace(get_historical_logs=lambda **kw:[]))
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
