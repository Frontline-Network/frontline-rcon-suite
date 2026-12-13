"""Real PostgreSQL/Redis races, each in an isolated process and database schema."""
import os
from pathlib import Path
import subprocess
import sys

import pytest

SCENARIOS = ["atomic", "failed_commit", "re_record", "late_cache", "read_lock", "migration", "legacy_cache", "empty", "scoreboard"]


@pytest.mark.parametrize("scenario", SCENARIOS)
def test_recording_transaction_and_cache(scenario):
    if not os.getenv("TEST_POSTGRES_DSN") or not os.getenv("TEST_REDIS_URL"):
        pytest.skip("requires disposable PostgreSQL and Redis")
    root = Path(__file__).parents[1]
    env = os.environ.copy()
    env["PYTHONPATH"] = os.pathsep.join([str(root / "rconweb"), str(root), env.get("PYTHONPATH", "")])
    result = subprocess.run([sys.executable, str(root / "tests/round_recording_probe.py"), scenario],
        cwd=root, env=env, capture_output=True, text=True, timeout=70)
    assert result.returncode == 0, result.stdout + result.stderr
    assert "ROUND_RECORDING_OK:" + scenario in result.stdout
