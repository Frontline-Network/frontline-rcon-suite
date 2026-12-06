# RCON3 live patches on the v0.9.35 baseline

This integration branch preserves the additional RCON3 application patches on
the published v0.9.35 source. It does not update a server, change its configuration,
or modify the published v0.9.35 tag or images.

## Source provenance

| Component | Original source | Integration |
| --- | --- | --- |
| v0.9.35, including the upstream-error API fix | `eb73c4bd75b423f8d8f2d1c9a35d86f10375583f` | Base |
| Trial and purchased-VIP phases, delivery cadence and editor fields | `5f82261fee1e051b860fcf09859753d4291e01c3` | Cherry-picked |
| Remove automatically appended VIP opt-out footer | `00f235559e08efbf66b5e07f0b5d7aed761224a3` | Cherry-picked |
| Khe Sanh catalogue and existing fallback artwork | `de2b2f7495b50c420f86eed1ae0729365b052de9`, PR #480 | Cherry-picked |

The original VIP commits are backed up without rewriting them on
`codex/rcon3-live-vip-backup-20261206`. PR #480 already retains the original map
patch. The central Discord service's application source separately matches the
Discord source in v0.9.35.

## Read-only live comparison

Normalized checksums of all 494 Python, shell, INI and configuration source files
under `rcon`, `rconweb`, `alembic` and `scripts` matched the current RCON3 API
container on 6 December 2026 after the three source patches were combined.
The supervisor matched 493 files; its only difference was `rconweb/api/views.py`,
where v0.9.35 already contains the reviewed PR #481 API fix. The integration
retains that fix for all roles. This check covers source files, not private
runtime credentials, databases, compiled frontend files or container dependencies.

The live voice pilot and live voice-kick flags currently select server 3; private
VIP lifecycle processing is enabled there. These are deployment settings, not
new defaults. Source integration must not enable these features on other servers.
HLL1 has no voice-pilot selection and therefore follows its existing report flow.

The configuration fragment `rcon3-vip-lifecycle-20261206.json` documents the paid
and trial campaign fields and messages without credentials. It must be merged
with an installation's configuration rather than replacing unrelated campaigns.
The public short-link nginx fragment is a separate website deployment artifact.

## Acceptance before any live update

- Exercise trial and paid phases, the contact interval, one contact per visit,
  cross-server claims, opt-outs, invalid status data and uncertain outcomes with
  synthetic accounts and a simulated game transport.
- Verify that the editor preserves every paid campaign, language variant and
  unknown future field across normalization and saving. New paid campaigns must
  remain disabled by default; the removed automatic footer must not reappear.
- Run the existing PostgreSQL concurrency, upgrade, API and Voice report suites.
  Source integration does not replace the per-server voice settings.
- Check the map catalogue and both fallback assets. Khe Sanh's five proposed
  layer identifiers and sector orientation remain provisional until confirmed
  by the released game. Catalogue tests cannot establish those external facts.
- Before deployment, inventory every service and preserve the current private
  settings, schemas, runtime state and immutable rollback images. Keep the live
  update paused until the combined candidate has been reviewed and accepted.

No additional database migration is introduced by these three patches.
