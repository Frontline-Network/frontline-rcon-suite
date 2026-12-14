import datetime

from sqlalchemy import select
from sqlalchemy.dialects import postgresql

from rcon.log_queries import match_logs, server_time_bounds, server_time_order
from rcon.models import LogLine


def _compile(statement) -> str:
    return str(
        statement.compile(
            dialect=postgresql.dialect(),
            compile_kwargs={"literal_binds": True},
        )
    )


def test_server_time_bounds_compile_to_composite_index_range():
    statement = (
        select(LogLine.id)
        .where(*server_time_bounds("1"))
        .order_by(*server_time_order(descending=True))
        .limit(1000)
    )

    sql = _compile(statement)

    assert "(log_lines.server, log_lines.event_time) >= ('1', '0001-01-01" in sql
    assert "(log_lines.server, log_lines.event_time) <= ('1', '9999-12-31" in sql
    assert "ORDER BY log_lines.server DESC, log_lines.event_time DESC" in sql


def test_server_time_bounds_preserve_requested_time_window_and_order():
    from_ = datetime.datetime(2026, 8, 26, 12, 0, 0)
    till = datetime.datetime(2026, 8, 26, 13, 0, 0)
    statement = (
        select(LogLine.id)
        .where(*server_time_bounds(4, from_, till))
        .order_by(*server_time_order(descending=False))
    )

    sql = _compile(statement)

    assert "(log_lines.server, log_lines.event_time) >= ('4', '2026-08-26 12:00:00')" in sql
    assert "(log_lines.server, log_lines.event_time) <= ('4', '2026-08-26 13:00:00')" in sql
    assert "ORDER BY log_lines.server ASC, log_lines.event_time ASC" in sql


def test_closed_round_uses_scalar_bounds_and_rereads_backfill():
    from sqlalchemy import create_engine
    from sqlalchemy.orm import Session

    start = datetime.datetime(2026, 12, 13, 14)
    end = start + datetime.timedelta(hours=1)
    local = datetime.timezone(datetime.timedelta(hours=1))
    lower = start.replace(tzinfo=datetime.UTC).astimezone(local)
    statement = match_logs(3, lower, end, identities_only=True)
    sql = _compile(statement)
    assert "log_lines.server = '3'" in sql
    assert "log_lines.event_time >= '2026-12-13 14:00:00'" in sql
    assert "log_lines.event_time <= '2026-12-13 15:00:00'" in sql
    assert list(statement.selected_columns.keys()) == ["event_time", "content"]
    engine = create_engine("sqlite://")
    LogLine.__table__.create(engine)
    with Session(engine) as db:
        def add(i, server, at):
            db.add(LogLine(id=i, server=server, event_time=at, raw=str(i),
                           content=str(i), weapon="", type="CHAT"))
        add(1, "3", start)
        add(2, "3", end)
        add(3, "4", start)
        add(4, "3", end + datetime.timedelta(microseconds=1))
        add(5, "3", start - datetime.timedelta(microseconds=1))
        db.commit()
        assert set(db.execute(statement)) == {(start, "1"), (end, "2")}
        add(6, "3", start)
        db.commit()
        assert [row.id for row in db.scalars(match_logs("3", lower, end))] == [1, 6, 2]


def test_scoreboard_batches_both_player_slots_and_preserves_missing_ids():
    from sqlalchemy import create_engine, event
    from sqlalchemy.orm import Session

    from rcon.models import PlayerID

    engine = create_engine("sqlite://")
    PlayerID.__table__.create(engine)
    LogLine.__table__.create(engine)
    when = datetime.datetime(2026, 1, 1)
    with Session(engine) as db:
        for i in range(1, 41):
            db.add(PlayerID(id=i, player_id=f"p{i}"))
            db.add(LogLine(id=i, event_time=when, server="3", raw=str(i),
                           content="event", weapon="", type="CHAT",
                           player1_player_id=i, player2_player_id=i - 1 if i > 1 else None))
        db.commit()
    queries = []

    @event.listens_for(engine, "before_cursor_execute")
    def count_queries(conn, cursor, statement, params, context, many):
        queries.append(statement)

    with Session(engine) as db:
        rows = [row.compatible_dict() for row in db.scalars(match_logs(3, when, when))]
    assert len(queries) <= 3
    assert [(r["player_id_1"], r["player_id_2"]) for r in rows] == [
        (f"p{i}", f"p{i - 1}" if i > 1 else None) for i in range(1, 41)
    ]
