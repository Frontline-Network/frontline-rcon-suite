import datetime

from sqlalchemy import select, tuple_
from sqlalchemy.orm import joinedload, load_only, selectinload

from rcon.models import LogLine, PlayerID


def match_logs(server, start, end, *, identities_only=False):
    """Closed round reads need accurate time selectivity, unlike latest-N reads."""
    if not server or start is None or end is None:
        raise ValueError("A match requires a server and both time bounds")

    def utc(value):
        # log_lines stores UTC without a timezone.
        if value.tzinfo is not None:
            return value.astimezone(datetime.UTC).replace(tzinfo=None)
        return value

    statement = (
        select(LogLine.event_time, LogLine.content) if identities_only else select(LogLine)
    ).where(
        LogLine.server == str(server),
        LogLine.event_time >= utc(start),
        LogLine.event_time <= utc(end),
    )
    if identities_only:
        return statement
    # compatible_dict() reads both player IDs. Fetch them in groups instead
    # of lazy-loading each distinct player. Bound ORM objects on long ranges.
    return (
        statement.order_by(LogLine.event_time, LogLine.id)
        .options(
            selectinload(LogLine.player_1).load_only(PlayerID.player_id),
            selectinload(LogLine.player_2).load_only(PlayerID.player_id),
        )
        .execution_options(yield_per=4096)
    )


def scoreboard_encounters(server, start, end):
    """Keep the historical KILL filter, time order and cap, with bounded ORM batches."""
    return (
        select(LogLine)
        .where(LogLine.type == "KILL", *server_time_bounds(server, start, end))
        .order_by(*server_time_order(descending=False))
        .limit(100_000)
        .options(
            # get_weapon() needs raw for historical rows without a parsed value.
            load_only(LogLine.type, LogLine.raw, LogLine.weapon, LogLine.event_time,
                      LogLine.player1_name, LogLine.player2_name),
            joinedload(LogLine.player_1).load_only(PlayerID.player_id),
            joinedload(LogLine.player_2).load_only(PlayerID.player_id),
        )
        .execution_options(yield_per=128)
    )


def server_time_bounds(
    server: str | int,
    from_: datetime.datetime | None = None,
    till: datetime.datetime | None = None,
):
    """Return an index-friendly, exact server/time range for log queries.

    PostgreSQL can misestimate ``server = ? ORDER BY event_time`` when one
    server owns most historical rows but is less active at the newest edge of
    the global time index. Expressing the same predicate as a range over the
    composite ``(server, event_time)`` key keeps the server scope exact and
    makes the matching index usable for every server.
    """

    server = str(server)
    lower = from_ if from_ is not None else datetime.datetime.min
    upper = till if till is not None else datetime.datetime.max
    server_time = tuple_(LogLine.server, LogLine.event_time)
    return (
        server_time >= (server, lower),
        server_time <= (server, upper),
    )


def server_time_order(descending: bool):
    """Return the ordering matched by the composite log history index."""

    direction = "desc" if descending else "asc"
    return (
        getattr(LogLine.server, direction)(),
        getattr(LogLine.event_time, direction)(),
    )
