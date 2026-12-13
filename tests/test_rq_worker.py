"""Use a clean RQ parent to exercise the production worker and fork boundary."""

import os
from pathlib import Path
import subprocess
import sys
import time
from uuid import uuid4

import pytest

ROOT = Path(__file__).resolve().parents[1]
WORKER = "scripts.rq_worker.PreloadedWorker"


def clean_env(redis_url=None):
    env = {k: v for k, v in os.environ.items() if not k.startswith(("HLL_", "RQ_"))}
    env.pop("DEBUG", None)
    env.update(HLL_SUPERVISOR_PROCESS="1", SERVER_NUMBER="1", LOGGING_FILENAME=os.devnull,
               PYTHONPATH=str(ROOT))
    # The cache decorators require their own Redis configuration in the
    # application process. RQ's -u only configures the queue connection.
    if redis_url:
        env["HLL_REDIS_URL"] = redis_url
    else:
        env["HLL_MAINTENANCE_CONTAINER"] = "1"
    return env


def test_preload_has_no_application_state_or_background_threads():
    for name in ("supervisord.conf", "supervisord_combined.conf"):
        config = (ROOT / "config" / name).read_text()
        assert f"rq worker --with-scheduler --worker-class {WORKER}" in config
    subprocess.run([sys.executable, "-c", """
import sys, threading
from unittest.mock import patch
from rq.utils import import_worker_class
from rq import Worker
cls = import_worker_class("scripts.rq_worker.PreloadedWorker")
before = threading.enumerate()
with patch.object(Worker, "fork_work_horse") as fork, patch("socket.socket.connect") as connect:
    cls.__new__(cls).fork_work_horse("job", "queue")
    fork.assert_called_once_with("job", "queue")
    connect.assert_not_called()
assert threading.enumerate() == before
assert "rcon" not in sys.modules
assert "hllrcon" in sys.modules and "sqlalchemy.orm" in sys.modules
from rcon.steam_jobs import update_player_steaminfo_on_connect_worker
assert not {"rcon.workers", "rcon.hooks", "rcon.rcon", "discord"}.intersection(sys.modules)
"""], env=dict(clean_env(), HLL_RQ_PRELOAD="1"), cwd=ROOT, timeout=30, check=True)


def _import_probe():
    # Executed in a real work horse. Keep this module free of top-level app imports.
    assert "rcon" not in sys.modules
    warm = "hllrcon" in sys.modules
    start = time.process_time()
    from rcon.steam_jobs import update_player_steaminfo_on_connect_worker
    assert callable(update_player_steaminfo_on_connect_worker)
    cpu = time.process_time() - start

    def pss(pid):
        path = Path(f"/proc/{pid}/smaps_rollup")
        try:
            lines = path.read_text().splitlines()
        except (FileNotFoundError, PermissionError):
            return None
        return next((int(row.split()[1]) for row in lines if row.startswith("Pss:")), None)

    return os.getpid(), os.getppid(), warm, round(cpu, 4), pss(os.getpid()), pss(os.getppid())


@pytest.mark.skipif(not os.getenv("TEST_REDIS_URL") or not hasattr(os, "fork"),
                    reason="requires disposable Redis and fork")
@pytest.mark.parametrize("enabled", [False, True])
def test_real_worker_keeps_job_isolation(enabled):
    from redis import Redis
    from rq import Queue

    url = os.environ["TEST_REDIS_URL"]
    with Redis.from_url(url) as connection:
        queue = Queue("test-rq-" + uuid4().hex, connection=connection)
        first = queue.enqueue(_import_probe, job_timeout=30)
        failed = queue.enqueue("operator.truediv", 1, 0)
        second = queue.enqueue(_import_probe, job_timeout=30)
        try:
            subprocess.run(
                [sys.executable, "-c", "from rq.cli import main; main()", "worker",
                 "--burst", "--with-scheduler", "--worker-class", WORKER, "-u", url, queue.name],
                env=dict(clean_env(url), HLL_RQ_PRELOAD=str(int(enabled))),
                cwd=ROOT, timeout=60, check=True, capture_output=True,
            )
            for job in (first, failed, second):
                job.refresh()
            for job in (first, second):
                assert job.is_finished, job.latest_result().exc_string
            assert failed.is_failed
            before, after = first.return_value(), second.return_value()
            assert before[0] != after[0] and before[1] == after[1]
            assert before[2] is after[2] is enabled
            print(f"Preload {enabled}, second import CPU seconds {after[3]}, "
                  f"child and parent PSS KiB {after[4]} + {after[5]}")
        finally:
            for job in (first, failed, second):
                job.delete()
            queue.delete()
