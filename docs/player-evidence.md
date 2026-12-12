# Player case files and evidence

Implementation and operating guide for the private evidence service.

## Release scope

The player record contains Overview, Cases, Evidence, Moderation history, Play
history and Identity. Permanent cases retain their audit trail and attachments;
the ordinary incident-retention task skips explicitly promoted cases. Evidence
can be an HTTPS link, a stored log snapshot, an image or a video. Uploads go from
the browser to the central operator's Google Drive account; CRCON stores the
case metadata and streams authorized access to originals.

This feature is off by default. `PLAYER_EVIDENCE_ENABLED=true` and the player's
profile/evidence viewing permissions are required for the new player-record UI.
Without those capabilities the existing player-record view is used. Code being
included in a release does not provision the central service or connect Drive.

## Schema and permissions

Apply the normal application migrations before enabling the feature:

- Alembic revision `p261208evidence01` adds `admin_incident.case_details` and
  `player_evidence`. Its parent is `p261127lang01`; check the combined release's
  Alembic graph when integrating other branches.
- Django migration `api.0042_player_evidence_access` creates permission metadata.
  Its parent is `0041_user_appearance_default`; check for parallel migrations.
- Assign the appropriate `api.can_view_player_evidence`,
  `api.can_manage_player_evidence`, `api.can_upload_player_evidence`,
  `api.can_export_player_evidence` and `api.can_delete_player_evidence` rights.
  Profile viewing is also required. Log snapshots additionally require log
  access. Do not grant all evidence rights to every customer user automatically.

The Alembic downgrade deliberately refuses to discard evidence references.
Prepare an explicit archival/rollback procedure before releasing schema changes;
disabling the feature flag keeps the stored records intact.

## Private case boundary

Permanent cases are excluded from the legacy Mobile incident list, delta/detail
API, mutations and Discord/Mobile event outboxes. They require the dedicated
player-evidence API and its profile/evidence rights. Adopting an existing report
as a permanent case removes it from the legacy report queue and releases its
deduplication key so a later report is still accepted. Notes and evidence are
not mirrored into Discord.

Keep the first evidence-aware release as the minimum code-rollback target after
private cases have been collected. A pre-evidence image lacks this access
boundary: its startup is tested for data preservation, but it must not serve
legacy Mobile/Discord integrations with private cases present. The initial
disabled rollout can return to the previous image because it creates no private
cases. Disabling the feature later does not remove existing private records.

## Data-preserving code rollback

Run the additive migrations even while the feature is disabled: the application
maps the new nullable column. Revision `p261208evidence01` also installs a
database delete guard for permanent cases, including empty cases. This protects
them from the old report-retention worker after a code rollback. Ordinary report
retention continues to work; deleting an evidence original uses the audited
evidence deletion workflow rather than deleting its permanent case.

Back up PostgreSQL and Redis and record the previous backend/frontend image
digests before upgrading. For a code rollback, disable `PLAYER_EVIDENCE_ENABLED`,
restore the eligible recorded application images described above and start their web/worker services
against the upgraded database. Do not start the old maintenance service or run
old migrations against that schema. Keep the upgraded database and broker data;
never downgrade this migration or restore an older backup over newly collected
evidence. Rehearse any full backup restoration on an isolated copy first.

The image upgrade rehearsal seeds synthetic permanent cases, audit entries and
evidence references after migration, exercises the old retention predicate, then
checks their exact hashes after starting the previous image and the candidate
again. It also checks the candidate's authenticated HTTP API with the feature
disabled. No real Drive connection is used in this rehearsal.

## Operator-owned Drive service

The central service is in `evidence_service/compose.yaml`. Configure its secrets
on the operator infrastructure, never in the browser or repository:

- `EVIDENCE_DB_PASSWORD`, `EVIDENCE_OPERATOR_TOKEN` (at least 32 characters) and
  `EVIDENCE_ENCRYPTION_KEY` (a Fernet key).
- `EVIDENCE_GOOGLE_CLIENT_ID`, `EVIDENCE_GOOGLE_CLIENT_SECRET` and
  `EVIDENCE_GOOGLE_REDIRECT_URI`, matching the central HTTPS callback at
  `/operator/oauth/callback`.
- `EVIDENCE_UPLOAD_ORIGINS`: JSON mapping each installation UUID to its exact
  public HTTPS origin, for example `{"<installation-uuid>":"https://rcon3.fln.gg"}`.
  Configure it before enabling browser uploads and restart the broker after changes.
  Google binds the CORS headers of final upload/status responses to the origin of
  the server-side session initialization. Without this setting an upload can arrive
  in Drive while the browser reports "Failed to fetch"; retrying completion verifies
  and recovers that original. Existing sessions keep their original binding.
  The map is controlled by the operator, not customer request headers; origins are
  installation-specific. Empty configuration preserves non-browser API clients.
- Optionally `EVIDENCE_DRIVE_ROOT_FOLDER` for the operator's root folder.

Initialize the broker database before starting its HTTP service. With the
operator environment available, from the repository root:

```sh
docker compose -f evidence_service/compose.yaml up -d evidence-db
docker compose -f evidence_service/compose.yaml run --rm evidence python -m evidence_service.main
docker compose -f evidence_service/compose.yaml up -d evidence
```

The compose file binds the service to localhost. Route it through the managed
HTTPS infrastructure. Authenticate operator endpoints with the operator bearer
token. Start the operator's Google authorization with `POST /operator/oauth/start`
and complete the returned consent URL. The `drive.file` authorization and stored
encrypted refresh token belong to the operator; customers do not enter Google
credentials or configure a personal Drive connection.

Provision each installation through `POST /operator/provision`, supplying its
`tenant_id`, `installation_id` and optional byte `quota`. Inject the returned
installation token into that installation's server configuration together with:

```text
PLAYER_EVIDENCE_ENABLED=true
EVIDENCE_SERVICE_URL=https://<operator-evidence-service>
EVIDENCE_INSTALLATION_TOKEN=<installation-specific-token>
```

Managed customer deployment must handle this provisioning and secret injection.
The UI has no customer credential-setup step. This branch does not itself deploy
that operator infrastructure or establish a production Drive connection.

Schedule `POST /operator/reconcile` every minute on the broker, or run
`python -m evidence_service.reconcile` with its operator token and
`EVIDENCE_INTERNAL_URL` pointing to the broker. The broker compose file does not
start that scheduler automatically. The normal CRCON background worker starts
the evidence deletion-outbox worker when `PLAYER_EVIDENCE_ENABLED=true`.

Default tenant quota is 1 GB, image limit 20 MB and video limit 500 MB (decimal
bytes). Supported images: JPEG, PNG, WebP; videos: MP4, WebM, QuickTime. Review
capacity, backup, token revocation and cleanup scheduling before customer rollout.

### Included storage and prepaid purchases

The 1 GB included allowance belongs to a **customer/tenant**, shared by all of
their installations. Adding another installation without explicit limits keeps
the existing tenant limits. `PATCH /operator/tenants/{tenant_id}` changes only
supplied fields; `quota` is the included allowance, excluding purchased storage.

Existing tenant rows are retained, including previously configured 50 GB limits.
They cannot safely be inferred to be an unpurchased default. Before switching an
existing customer to 1 GB, verify the customer mapping and agreed allowance,
back up the broker database, then explicitly patch `quota` to `1000000000`.
This never deletes evidence. The API reports zero available bytes when usage is
above the allowance; existing originals, exports, deletion and reserved upload
retries remain available. Links and text evidence do not consume file storage.

Purchased storage is separate from the included allowance. Initialize the broker
database before HTTP startup (`python -m evidence_service.serve` does this);
this adds `evidence_storage_grant` without changing existing rows. Back up the
database and verify this initialization before enabling the shop integration.

Configure a separate, random `EVIDENCE_BILLING_TOKEN` (at least 32 characters).
Unlike operator or installation tokens, it can only read quota and synchronize
storage grants. It cannot provision installations, read original files, operate
OAuth, or change the included allowance. Keep it server-side in the hosting
integration; never put it in browser settings or use an operator token instead.

- `GET /billing/tenants/{tenant_id}/quota`: included, additional, total, used,
  available bytes and per-file limits.
- `PUT /billing/tenants/{tenant_id}/grants/{grant_id}`: `{ "revision": 1,
  "size": 5000000000, "expires_at": "2027-01-11T12:00:00Z", "active": true }`.
  Tenant and grant IDs are UUIDs. The tenant must already exist. Persist one grant
  ID per paid order line and increment its revision for updates. Repeating the
  same revision and body is safe; older or conflicting revisions return 409.
  A grant cannot be moved to another customer.

Only active, unexpired grants add to the customer's allowance. Expiration uses
UTC and is checked on every reservation; no scheduled quota reduction is needed.
Refunds/cancellations set `active` to false or reduce the line's quantity/size.
Neither expiration nor revocation deletes existing objects. Multiple prepaid
purchases add capacity during their individual validity periods; they do not
silently restart or extend another purchase's period.

The RCON links to `https://fln.gg/mein-konto/game-hosting/`. Package sizes, prices,
and prepaid terms are supplied by Frontline Game Hosting 0.19.0: +5 GB at €1.49
or +20 GB at €2.99 for 30 days; 90/180/365 days use multipliers 3/6/10.
Publishing source does not publish shop products or change live tenant limits.
The isolated checkout uses a synthetic gateway, not a financial transaction.

Managed provisioning uses a separate host-only `EVIDENCE_PROVISIONING_TOKEN`
and `POST /provisioning/installations/{installation_id}` with `{tenant_id, origin}`.
The origin must be an exact HTTPS origin. Registration is idempotent and returns
the same encrypted installation credential on retry. It never resets an existing
tenant's included allowance, reassigns an installation or reactivates a revoked
one. Adopting an existing operator-created installation requires its existing
installation token as proof. WordPress holds only the separate billing token;
the root host injects installation credentials into the instance's private runtime.
Do not expose provisioning credentials to WordPress or customers.

While hosting continues, expiration or refunds never automatically delete ready
evidence. Reading, exporting and deleting remain available over quota. After all
hosting ends, its agreed retention policy applies through the operator's existing
offboarding process; this release does not add automatic offboarding deletion.

The purchase link and shop-specific hints are **disabled by default**. Release
and validate the next RCON version before launching storage sales. Only after
the hosting integration and checkout are verified, set the broker's
`EVIDENCE_STORAGE_PURCHASE_ENABLED=true` and the hosting plugin's separate
`FNGH_EVIDENCE_STORAGE_SALES_ENABLED=true`. Credentials alone never enable sales.

## Validation and release handoff

Local validation on 2026-12-09:

- 25 Python case-store and broker tests passed. Broker tests use a fake Drive
  provider; they do not prove a live Google integration.
- 44 relevant frontend/data tests passed and the fake-mode frontend build
  passed. The existing bundle-size advisory remains.
- Player-record UI verified at 2326, 1440 and 320 px widths. Detailed visual
  checks, scope limits and protected-file hashes are appended to `design-qa.md`.

Before enabling customer uploads, validate the deployed service and migrations,
tenant permissions/isolation, operator OAuth, resumed upload, verified original
retrieval, video ranges, export and audited deletion/cleanup against real Drive.
No live provider end-to-end verification or production deployment is claimed.
