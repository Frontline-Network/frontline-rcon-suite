# Lightweight runtime update contract

## Live map, roster and delivery clocks

Revision `p261213send01` builds three PostgreSQL indexes concurrently on
the delivery tables. Apply the normal Alembic upgrade once per database.
An interrupted concurrent build may leave an invalid index. Inspect
`pg_index.indisvalid` and `indisready` before retrying. An earlier build of
the application can continue to use the indexed tables. Downgrading the
revision removes only its three indexes.

The map collector reads newest-first history through the end of the current
round's 15-minute window. Existing out-of-order or invalid timestamps seen
during the scan disable early termination. Keep the single ordered writer.
The log collector checks duplicate membership in batches after session
journaling and still claims each new line atomically. The compact roster
feeds map statistics. Explicit full player records are unchanged.

The five-second roster gets country and bans in a single SQL query. Steam
API calls for single players retain their per-player cache. The scheduled
enrichment job stores its results in SQL without retaining a second set of
whole pages in Redis. Existing batch caches expire normally over twelve
hours plus the stale grace interval. No Redis flush is necessary.

### Optional evidence loop in the combined worker

Use the existing combined worker only if it serves the same database and
broker installation as the dedicated cleanup worker. Verify the broker URL
and installation credential privately. A shared worker can have a different
`SERVER_NUMBER`. For a single-server outbox set the following environment
on the combined worker only, using the number of the intended case server.

```yaml
services:
  frontline_background_worker:
    environment:
      PLAYER_EVIDENCE_ENABLED: "true"
      PLAYER_EVIDENCE_CLEANUP_SERVER: "3"
```

Provide the existing broker configuration through the installation's
private configuration. Leaving the scope unset retains the existing
installation-wide behaviour. An invalid scope fails closed. Check for cases
on other servers before narrowing the scope. Leave separate installations
on their own workers. Stop the previous consumer first, then verify the
combined startup log includes `player-evidence` alongside all previously
enabled loops and check pending counts. To roll back, restore the former
combined configuration before restarting the standalone worker. Count
shared worker memory only once. If a standalone worker is retained, add
its Compose service to the host memory collector as a dedicated component.

The next Frontline RCON update migrates standard installations to the shared
Supervisor runtime, combined Frontline background worker and adaptive API
runtime. The objective is lower per-instance memory and fewer idle processes
without disabling any RCON feature.

## Game server standby

The combined runtime checks the configured HLL or HLLV server with a fresh
login and a read-only session request before starting the game services.
An empty server is healthy. During normal operation, three failed connections
or reads and at least 30 seconds without a successful command since the first
failure trigger standby. The runtime checks this condition every five seconds.
It signals the game services to stop and replaces its own process image.
Supervisor, the web API, background workers and cron remain available.

While offline, only the runtime monitor probes the game. After a failed
probe it waits 5, 15, 30, 60, 120 and then 300 seconds between attempts.
The first successful session restores services while preserving explicit
stop requests. The monitor renews a per-server Redis status with a 120-second
expiry. Switching to split mode clears this temporary status.

For a server that has been retired, enable **No game server** under
**Settings → Game-server connection** (`/settings/others/game-server`)
and save. This requires `api.can_change_rcon_connection_settings_config`.
The per-server `no_game_server` flag defaults to false and requires no
schema migration. Existing configuration and credentials are retained.
After propagation the monitor makes no game requests, including probes.
It still checks the local setting every five seconds. Allow in-flight requests
to finish. Disable the switch to resume connection checks.

Player records, notes and evidence remain accessible. Current online status
and game bans are unavailable during standby. The services page distinguishes
standby from operator stops. In the legacy split topology the switch blocks
game requests, but automatic standby and process reduction require combined mode.

## Upgrade behaviour

- New one- and multi-server templates use
  `/config/supervisord_combined.conf` by default.
- The phase-two combined configuration contains only three Supervisor programs:
  `frontline_runtime`, the RQ `workers`, and `cron`. The shared runtime exposes
  19 logical services through the existing service API, including logs,
  campaigns, scoreboard, Automod, seed VIP and VIP rewards.
- `FRONTLINE_SUPERVISOR_RUNTIME_MODE=auto` migrates an empty setting and the
  standard split configuration to the combined configuration.
- A non-standard Supervisor path is preserved in `auto` mode. Operators must
  choose `combined` explicitly to replace it.
- `FRONTLINE_SUPERVISOR_RUNTIME_MODE=split` selects the former process layout
  as the supported rollback.
- `FRONTLINE_BACKGROUND_WORKER_MODE=auto` selects the combined worker. Split
  delivery workers are stopped before the combined worker starts, so the same
  outbox cannot be consumed twice.
- The deployment state file records both selected topologies and the exact
  database backup used for rollback.
- `HLL_API_SERVER_MODE=auto` serves HTTP and WebSockets from one Daphne process
  when `NB_API_WORKERS=1`. Multiple API workers retain the split Gunicorn and
  Daphne topology automatically. `HLL_API_SERVER_MODE=split` is the explicit
  compatibility rollback and does not require a migration or data restore.
- Backend, Supervisor and frontend entrypoints replace their setup shell with
  the long-lived daemon. Daphne, Supervisord and Nginx therefore become PID 1
  and receive Docker stop signals directly. Roll back this process-only change
  by restoring the previous backend and frontend image references from the
  deployment-state Compose model.

## Measured HLLV canary

RCON3 ran the exact candidate commit with a verified PostgreSQL dump, Redis
snapshot, configuration archive, rollback Compose model and SHA-256 manifest.
The three core containers used about 435 MiB immediately after start and about
562 MiB after 40 minutes of real HLLV traffic. The comparable warm Phase 2
measurement was about 717 MiB, so Phase 3 remained about 155 MiB (22%) lower
under load. It had seven long-lived processes: one Daphne process, Supervisord
plus Cron, the combined runtime and RQ worker, and an Nginx master plus worker.
RQ temporarily adds one child while executing a queued job, so seven idle and
eight busy are both valid states.

The canary kept all 18 logical services running, reported zero container
restarts and no relevant tracebacks, and completed 100/100 bounded health
requests at about 190 requests/second with a 53.6 ms p95. Both API listener
ports and the public root and health endpoints remained available.

## Measured HLL canary

HLL1 ran the same candidate commit after a fresh verified 1.2 GiB PostgreSQL
dump, Redis snapshot, configuration archive, exact rollback Compose model and
locally reload-tested rollback images. After warm-up the three core containers
used about 399 MiB in total, down from about 581 MiB before the switch (roughly
31%). Their long-lived process count fell from 13 to seven.

All 18 logical services remained running, the live HLL game-state probe
returned the current map and player counts, public root and health requests
returned HTTP 200 in about 5 ms, and the three replaced containers reported no
restart or relevant fatal log marker. The HLL rollback set is stored under the
instance deployment state alongside checksums for the before and after
evidence.

## End-to-end memory reduction

The earliest retained pre-Phase-2 resource snapshots provide an additional
end-to-end comparison. These figures cover the same three per-instance core
containers (backend, Supervisor and frontend) as the Phase-3 measurements.
They deliberately exclude HLL1's separately deployed Frontline background
worker so that the HLL and HLLV figures remain comparable.

| Instance | Earliest retained core sample | Loaded Phase 3 | Reduction |
| --- | ---: | ---: | ---: |
| RCON3 (HLLV) | about 1,099 MiB | about 562 MiB | about 537 MiB (49%) |
| HLL1 (HLL) | about 1,422 MiB | about 405 MiB | about 1,017 MiB (72%) |
| Combined | about 2,521 MiB | about 967 MiB | about 1,554 MiB (62%) |

HLL1's separate background worker measured about 150 MiB in both snapshots.
Including it changes HLL1's total from about 1,572 MiB to about 555 MiB and
the relative reduction from about 72% to about 65%; the absolute saving stays
about 1 GiB. The earliest snapshots did not retain a complete host process
inventory, so no exact pre-Phase-2 process count is inferred from memory-only
evidence. The directly measured Phase-3 process comparison remains 11 to seven
on RCON3 and 13 to seven on HLL1.

## Acceptance gate

Before publication, validate an upgrade from the previous release using an
isolated restored database and Redis snapshot. Then canary one HLL Vietnam and
one HLL installation with fresh verified backups. Acceptance requires:

- every logical service remains visible and controllable through the existing
  service API;
- no duplicate background delivery, campaign message, VIP grant or RCON
  action;
- live logs, scoreboard, Automod, broadcasts, campaigns, Autobalancer, VIP
  lifecycle and configured Discord/mobile delivery remain operational;
- no new restart, OOM or migration error;
- measured Supervisor and delivery-worker RAM is lower than the split baseline;
- Redis control traffic uses batched reads and transition-only state writes;
- explicit split rollback restores the previous topology without a schema or
  data rollback;
- Daphne, Supervisord and Nginx are PID 1 and no idle entrypoint shell remains;
- the normal process baseline is seven when RQ is idle and eight while its
  single work child is active;
- repeated stop/start/restart checks cover every migrated logical service,
  including a scoreboard restart from a different runtime thread;
- database-pool timeouts and shared-runtime tracebacks remain absent under the
  HLLV/HLL canary workload.

No production database, Redis keyspace or historical record is deleted by this
topology migration.
