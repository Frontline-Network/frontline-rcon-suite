"""Keep the RQ parent independent of rcon.settings and its database reads."""

import os

from rq import Worker


def preload_dependencies():
    # Only import library code. Construct clients, pools and sessions inside
    # the isolated work horse. Python reuses these modules on later forks.
    import hllrcon  # noqa: F401
    import sqlalchemy.dialects.postgresql  # noqa: F401
    import sqlalchemy.orm  # noqa: F401
    import steam.webapi  # noqa: F401


class PreloadedWorker(Worker):
    def fork_work_horse(self, job, queue):
        # Wait until the first job so idle installations and the scheduler
        # do not pay for these imports at startup.
        if os.getenv("HLL_RQ_PRELOAD") == "1":
            preload_dependencies()
        return super().fork_work_horse(job, queue)
