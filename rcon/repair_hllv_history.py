"""Opt-in repair of closed HLL Vietnam rounds. See docs/hllv-history.md."""

import argparse
import hashlib
import json
import os
import re
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy import text

from rcon.game.hllv.profile import HLLV_PROFILE
from rcon.maps import GameMode, UNKNOWN_MAP_NAME, get_theoretical_match_time
from rcon.models import get_session_maker
from rcon.utils import MapsHistory, get_server_number, layer_matches_match_log


def epoch(value):
    return int(datetime.fromisoformat(value).replace(tzinfo=timezone.utc).timestamp())


def identify(row, starts, closing):
    """Require a unique layer and corroboration at the end of the recorded slot."""
    start, end = (datetime.fromisoformat(row[k]) for k in ("start", "end"))
    if end <= start or len(starts) != 1 or not row["result"]:
        return None
    when, raw, kind = starts[0]
    if when != start or kind != "MATCH START":
        return None
    layers = {
        layer.id: layer
        for layer in HLLV_PROFILE.layers.values()
        if layer_matches_match_log(layer, raw)
    }
    if len(layers) != 1:
        return None
    layer = next(iter(layers.values()))
    events = [(t, line, kind) for t, line, kind in closing if t > start]
    if any(t > end or (kind == "MATCH START" and t != end) for t, _, kind in events):
        return None
    if sum(kind == "MATCH START" for _, _, kind in events) > 1:
        return None
    finishes = [(t, line) for t, line, kind in events if kind == "MATCH ENDED"]
    if not finishes:
        # A map change can interrupt a round without a final score event.
        return (
            (layer, end) if len(events) == 1 and events[0][2] == "MATCH START" else None
        )
    if len(finishes) != 1:
        return None
    finish, raw = finishes[0]
    score = re.search(r"ALLIED \((\d+) - (\d+)\) AXIS\s*$", raw)
    if not score or not layer_matches_match_log(layer, raw):
        return None
    if row["result"] != {"Allied": int(score[1]), "Axis": int(score[2])}:
        return None
    return layer, finish


def events(session, server, at, before=0):
    return session.execute(
        text("""
        SELECT event_time, raw, type FROM log_lines
        WHERE server=:server AND event_time>=:a AND event_time<:b
          AND type IN ('MATCH START','MATCH ENDED')
        ORDER BY event_time
    """),
        dict(
            server=str(server),
            a=at - timedelta(seconds=before),
            b=at + timedelta(seconds=1),
        ),
    ).all()


def stats(session, ids):
    if not ids:
        return {}
    rows = session.execute(
        text("""
        SELECT map_id, count(*), sum(kills), sum(deaths),
               md5(string_agg(md5(row_to_json(p)::text), ',' ORDER BY id))
        FROM player_stats p WHERE map_id=ANY(:ids) GROUP BY map_id
    """),
        {"ids": ids},
    )
    return {str(k): list(values) for k, *values in rows}


def cached(history):
    result = {}
    for i, raw in enumerate(history.red.lrange(history.key, 0, -1)):
        start = history.deserializer(raw).get("start")
        if start is not None:
            result.setdefault(start, []).append(
                (i, raw if isinstance(raw, bytes) else raw.encode())
            )
    return result


def make_plan(session, server, history):
    scope = dict(server=server, game=HLLV_PROFILE.game.to_int().value)
    records = (
        session.execute(
            text("""
        SELECT row_to_json(m)::text FROM map_history m
        WHERE server_number=:server AND game=:game AND map_name='unknown'
          AND "end" IS NOT NULL AND "end" < (now() AT TIME ZONE 'UTC')
        ORDER BY id
    """),
            scope,
        )
        .scalars()
        .all()
    )
    cache = cached(history)
    changes = []
    skipped = []
    for record in records:
        row = json.loads(record)
        skipped.append(row["id"])
        start, end = (datetime.fromisoformat(row[k]) for k in ("start", "end"))
        proof = identify(
            row, events(session, server, start), events(session, server, end, 180)
        )
        if not proof:
            continue
        layer, finish = proof
        if (
            session.execute(
                text("""
            SELECT count(*) FROM map_history
            WHERE server_number=:server AND start>=:start AND start<:end
        """),
                dict(server=server, start=start, end=end),
            ).scalar_one()
            != 1
        ):
            continue
        duration = row["match_time"]
        if not duration and layer.game_mode == GameMode.OFFENSIVE:
            # Only fill a missing timer if surrounding Offensive rounds agree.
            timers = (
                session.execute(
                    text("""
                SELECT match_time FROM map_history
                WHERE server_number=:server AND game=:game AND map_name LIKE '%offensive%'
                  AND start BETWEEN :a AND :b AND match_time>0
                LIMIT 1000
            """),
                    dict(
                        **scope,
                        a=start - timedelta(days=7),
                        b=start + timedelta(days=7),
                    ),
                )
                .scalars()
                .all()
            )
            standard = get_theoretical_match_time(layer.game_mode, 1800)
            if 2 <= len(timers) < 1000 and set(timers) == {standard}:
                duration = standard
        new = dict(
            row,
            map_name=layer.id,
            end=finish.isoformat(),
            match_time=duration,
            stats_revision=str(uuid.uuid5(uuid.NAMESPACE_URL, record)),
        )
        change = {"old": row, "new": new}
        entries = cache.get(epoch(row["start"]), [])
        if entries:
            if len(entries) != 1 or entries[0][0] == 0:
                continue
            _, raw = entries[0]
            prev = history.deserializer(raw)
            if (
                prev["name"] != UNKNOWN_MAP_NAME
                or prev["end"] != epoch(row["end"])
                or prev["match_time"] != row["match_time"]
                or not prev.get("guessed")
                or not layer_matches_match_log(layer, prev.get("start_log") or "")
            ):
                continue
            updated = dict(
                prev,
                name=layer.id,
                end=epoch(new["end"]),
                match_time=duration,
                guessed=False,
            )
            change["redis"] = {
                "old": raw.hex(),
                "new": history.serializer(updated).hex(),
            }
        changes.append(change)
        skipped.pop()
    return dict(
        **scope,
        changes=changes,
        skipped=skipped,
        stats=stats(session, [c["old"]["id"] for c in changes]),
    )


def verify_db(session, plan, side, lock=False):
    changes = plan["changes"]
    ids = [c[side]["id"] for c in changes]
    query = (
        "SELECT row_to_json(m)::text FROM map_history m WHERE id=ANY(:ids) ORDER BY id"
    )
    rows = session.execute(text(query + (" FOR UPDATE" if lock else "")), {"ids": ids})
    if [json.loads(row[0]) for row in rows] != [c[side] for c in changes]:
        raise RuntimeError("Round metadata changed")
    if stats(session, ids) != plan["stats"]:
        raise RuntimeError("Player statistics changed")


def cache_args(history, plan, side):
    changes = plan["changes"]
    cache = cached(history)
    args = []
    for change in changes:
        entries = cache.get(epoch(change[side]["start"]), [])
        if not entries and "redis" not in change:
            continue
        if len(entries) != 1 or entries[0][0] == 0 or "redis" not in change:
            raise RuntimeError("Round list changed")
        i, raw = entries[0]
        if raw.hex() != change["redis"][side]:
            raise RuntimeError("Cached round changed")
        other = "new" if side == "old" else "old"
        args.extend([i, raw, bytes.fromhex(change["redis"][other])])
    return args


def verify(session, history, plan, side, lock=False):
    verify_db(session, plan, side, lock)
    return cache_args(history, plan, side)


def swap(history, args):
    if not args:
        return
    changed = history.red.eval(
        """
        for i=1,#ARGV,3 do
            if tonumber(ARGV[i])<=0 or redis.call('lindex',KEYS[1],ARGV[i])~=ARGV[i+1] then
                return 0
            end
        end
        for i=1,#ARGV,3 do redis.call('lset',KEYS[1],ARGV[i],ARGV[i+2]) end
        return #ARGV/3
    """,
        1,
        history.key,
        *args,
    )
    if changed != len(args) // 3:
        raise RuntimeError("Round list changed during repair")


def session_limits(session, readonly=True):
    if readonly:
        session.execute(text("SET TRANSACTION READ ONLY"))
    session.execute(text("SET LOCAL lock_timeout='2s'"))
    session.execute(text("SET LOCAL statement_timeout='5s'"))


def apply(plan, history, rollback=False, rehearse=False):
    before, after = ("new", "old") if rollback else ("old", "new")
    factory = get_session_maker()
    swapped = False
    try:
        with factory.begin() as session:
            session_limits(session, readonly=False)
            args = verify(session, history, plan, before, lock=True)
            for change in plan["changes"]:
                src, dst = change[before], change[after]
                result = session.execute(
                    text("""
                    UPDATE map_history SET map_name=:name, "end"=:finish,
                         match_time=:duration, stats_revision=:rev
                    WHERE id=:id AND server_number=:server AND game=:game
                      AND map_name=:previous AND stats_revision IS NOT DISTINCT FROM :oldrev
                """),
                    dict(
                        id=src["id"],
                        server=plan["server"],
                        game=plan["game"],
                        previous=src["map_name"],
                        oldrev=src["stats_revision"],
                        name=dst["map_name"],
                        finish=datetime.fromisoformat(dst["end"]),
                        duration=dst["match_time"],
                        rev=dst["stats_revision"],
                    ),
                )
                if result.rowcount != 1:
                    raise RuntimeError("Unexpected update count")
            if rehearse:
                session.rollback()
                return
            swap(history, args)
            swapped = bool(args)
            verify(session, history, plan, after)
    except BaseException:
        if swapped:
            # A failed commit can have an uncertain outcome. Only compensate
            # after checking the authoritative rows and the exact cached values.
            with factory.begin() as session:
                session_limits(session)
                verify_db(session, plan, before)
                swap(history, cache_args(history, plan, after))
        raise
    with factory.begin() as session:
        session_limits(session)
        verify(session, history, plan, after)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--backup", type=Path)
    op = parser.add_mutually_exclusive_group()
    for flag in ("apply", "rollback", "verify", "rehearse"):
        op.add_argument("--" + flag, metavar="SHA256")
    args = parser.parse_args()
    digest = args.apply or args.rollback or args.verify or args.rehearse
    server = int(get_server_number())
    if os.environ.get("HLL_GAME") != HLLV_PROFILE.game.value or server < 1:
        parser.error("Run inside the HLL Vietnam supervisor for the selected server")
    history = MapsHistory()
    with get_session_maker().begin() as session:
        session_limits(session)
        if digest:
            if not args.backup:
                parser.error("--backup is required")
            data = args.backup.read_bytes()
            if hashlib.sha256(data).hexdigest() != digest:
                parser.error("Backup checksum mismatch")
            plan = json.loads(data)
            if (
                plan["server"] != server
                or plan["game"] != HLLV_PROFILE.game.to_int().value
                or not plan["changes"]
            ):
                parser.error("Wrong server or empty plan")
            if args.verify:
                verify(session, history, plan, "new")
            elif not args.rollback and plan != make_plan(session, server, history):
                parser.error("Evidence changed. Prepare a new backup")
        else:
            plan = make_plan(session, server, history)
            data = json.dumps(plan, sort_keys=True).encode()
            if args.backup:
                with os.fdopen(
                    os.open(args.backup, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600),
                    "wb",
                ) as file:
                    file.write(data)
                    file.flush()
                    os.fsync(file.fileno())
    for c in plan["changes"]:
        old, new = c["old"], c["new"]
        print(
            old["id"],
            old["start"],
            new["map_name"],
            old["end"],
            "->",
            new["end"],
            old["match_time"],
            "->",
            new["match_time"],
            "cached" if "redis" in c else "",
        )
    print(
        "Rounds",
        len(plan["changes"]),
        "skipped",
        plan["skipped"],
        "stats rows",
        sum(s[0] for s in plan["stats"].values()),
        "SHA256",
        hashlib.sha256(data).hexdigest(),
    )
    if digest and not args.verify:
        apply(plan, history, rollback=bool(args.rollback), rehearse=bool(args.rehearse))
    print(
        "Verified"
        if args.verify
        else (
            "Rehearsed"
            if args.rehearse
            else (
                "Rolled back"
                if args.rollback
                else "Applied" if args.apply else "Preview only"
            )
        )
    )


if __name__ == "__main__":
    main()
