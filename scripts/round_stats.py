"""Keep the successful RQ dependency check free of application imports."""

from rq import get_current_job
from rq.job import Job


def ensure_recorded(parent_id, map_info):
    current = get_current_job()
    # Read only the RQ result. A failed, expired or pre-upgrade job has no
    # positive acknowledgement. In that case run the normal idempotent writer.
    parent = Job(
        id=parent_id, connection=current.connection, serializer=current.serializer
    )
    if parent.return_value() is True:
        return
    from rcon.workers import record_stats

    record_stats(map_info)
