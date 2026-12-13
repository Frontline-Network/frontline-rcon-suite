from unittest.mock import Mock

import fakeredis
import pytest
from rq import Queue, SimpleWorker
from rq.job import Job

from rcon import utils, workers
from scripts.round_stats import ensure_recorded


def test_paged_log_filter_restarts_on_concurrent_push_and_trim(monkeypatch):
    client = fakeredis.FakeRedis()
    monkeypatch.setattr(utils, "get_redis_pool", lambda: client.connection_pool)
    logs = utils.LogsHistory(max_len=7)
    for i in range(7):
        logs.add({"v": i})
    read = []

    def eligible(row):
        read.append(row["v"])
        if len(read) == 2:
            logs.add({"v": 7})
        return row["v"] % 2

    assert logs.select_snapshot(6, eligible, page_size=2) == [
        {"v": i} for i in (7, 5, 3)
    ]
    assert read[:2] == [6, 5]
    assert logs.select_snapshot(0, eligible) == []
    with pytest.raises(ValueError):
        logs.select_snapshot(10, eligible, 0)
    assert logs.select_snapshot(20, lambda _: True, 2) == logs[:20]


@pytest.mark.parametrize("fail_stats", [False, True])
def test_real_rq_dependency_reuses_success_and_retries_only_stats(
    monkeypatch, fail_stats
):
    client = fakeredis.FakeRedis()
    queue = Queue(connection=client)
    calls = []

    def record(info):
        calls.append(("stats", info))
        if fail_stats and len(calls) == 2:
            raise RuntimeError("stats rollback")

    monkeypatch.setattr(workers, "get_queue", lambda: queue)
    monkeypatch.setattr(
        workers, "save_missing_match_logs", lambda info: calls.append(("logs", info))
    )
    monkeypatch.setattr(workers, "record_stats", record)
    info = {"start": 10, "end": 99}
    parent = workers.save_missing_match_logs_worker(info)
    workers.record_stats_worker(info, parent)
    assert queue.count == 1
    worker = SimpleWorker([queue], connection=client)
    worker.work(burst=True)
    assert parent.return_value(refresh=True) is (not fail_stats)
    assert calls == [("logs", info)] + [("stats", info)] * (1 + fail_stats)
    assert queue.finished_job_registry.count == 2


def test_failed_backfill_propagates_and_expired_result_cannot_skip_stats(monkeypatch):
    failure = Mock(side_effect=RuntimeError("backfill rollback"))
    record = Mock()
    monkeypatch.setattr(workers, "save_missing_match_logs", failure)
    monkeypatch.setattr(workers, "record_stats", record)
    with pytest.raises(RuntimeError, match="backfill rollback"):
        workers.finish_round({})
    record.assert_not_called()
    job = Job(id="child", connection=fakeredis.FakeRedis())
    monkeypatch.setattr("scripts.round_stats.get_current_job", lambda: job)
    ensure_recorded("missing", {})
    record.assert_called_once_with({})


def test_exhausted_backfill_still_releases_dependent_stats(monkeypatch):
    client = fakeredis.FakeRedis()
    queue = Queue(connection=client)
    record = Mock()
    monkeypatch.setattr(workers, "get_queue", lambda: queue)
    monkeypatch.setattr(
        workers, "save_missing_match_logs", Mock(side_effect=RuntimeError("rollback"))
    )
    monkeypatch.setattr(workers, "record_stats", record)
    # No retries here to exercise terminal failure without waiting 15 times.
    parent = queue.enqueue(workers.finish_round, {})
    workers.record_stats_worker({}, parent)
    SimpleWorker([queue], connection=client).work(burst=True)
    assert queue.failed_job_registry.count == 1
    assert queue.finished_job_registry.count == 1
    record.assert_called_once_with({})
