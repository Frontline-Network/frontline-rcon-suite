# Completed-round recording and caching

A round header must not become visible before its result and player statistics
have committed. This fixes an observed Elsenborn Ridge round whose correct
statistics were stored but a request during the early header commit cached an
empty scoreboard for six hours.

## Persistence and API contract

`get_or_create_map()` flushes to allocate an ID; the recording worker owns the
transaction. The result, all player rows and `map_history.stats_revision` commit
together. Database errors propagate to the queue retry instead of being
swallowed by the legacy session helper. An unavailable final result also raises
and retries instead of committing an incomplete recording. Redis live-stat input is cleared only
after the successful commit. Re-recording an existing round locks its header;
forced rebuilds also advance its revision in the same transaction.

A completed scoreboard cache key includes the persisted revision and a new
cache namespace. Old empty cached replies are therefore ignored. A late cache
write for an older revision cannot replace the cache for the current one. The
reader holds a shared header lock through player serialization and checks the
expected revision on cache misses. No global cache purge is needed.

Responses add `recording_state` (`processing` or `complete`). An end time alone
is not proof of completion. Unversioned legacy headers with a null result stay
uncached and processing; legitimate completed empty rounds are allowed. A
completed record written by old code during an application rollback remains
readable without long-term caching until a current worker records its revision.
HTTP detail responses use `Cache-Control: private, no-store`.

## Browser behavior

An unfinished round shows a processing message, not an empty final scoreboard.
An actively viewed processing round retries every five seconds; background
polling is disabled and polling stops when the result is complete. Completed
rounds become stale after a minute so revisits/focus can pick up recalculations.
The refresh button reloads both processing and finished details. German,
English and French copy is included. Older backend responses remain supported.

## Upgrade and rollback

Apply additive Alembic revision `p261209round01` (parent `p261208evidence01`)
before starting the new backend and all statistics/RQ worker services. Update
those services together: older writers do not advance the revision on a forced
recalculation. No Django migration is added. Existing finished rounds are
backfilled without changing results or player rows, including empty rounds;
unfinished or invalid-result headers are not marked complete. Rollback keeps
the additive column and restores the eligible application images. Existing
player-evidence migration and disabled feature gates remain unchanged.

## Verification

The mandatory PostgreSQL/Redis CI step must run all eight cases without skips:
parallel read before the first commit, a real deferred-constraint commit failure
and retry, idempotent recording/forced rebuild, a delayed old cache write,
shared read-lock protection, additive migration/backfill/downgrade data
preservation, a pre-existing poisoned cache and a legitimately empty round.
Each case owns an isolated database schema and cache namespace, uses synthetic
data and never connects to a gameserver. API unit tests and browser tests cover
processing-to-ready in DE/EN/FR, empty finished rounds and explicit refresh.

Rebuild defaults copy only stored score/level/unit-history fields. Historical
ORM rows have no transient `p_unit`, `p_coord`, `status` or `names` fields.
Stored kills-and-assists and deaths-and-redeploys are preserved separately from
raw kills/deaths. Regression tests cover absent live fields and null defaults.
