# Customer and operator resource views

Customer installations default to hiding CPU, RAM and host disk measurements.
`HLL_OPERATOR_RESOURCES=true` is an explicit host-controlled opt-in for the
internal operator installation only (RCON3). A customer administrator or Django
superuser cannot enable it through a role, permission or browser preference.
The hosting operator dashboard is unchanged.

Customer UI shows installation health and the customer's shared evidence quota
using existing evidence viewing rights. Disabled evidence, missing permissions,
unavailable quota and unavailable health have explicit states, never fabricated
zero consumption or a successful status. Evidence remains disabled until its
separate operator rollout; this UI change does not enable uploads or sales.

`get_system_usage` returns HTTP 403 on customer installations. Operational health and
support diagnostics omit host telemetry there. `get_instance_status` is an
authenticated, read-only allowlist of component states, with no game probes or
host-resource sampling. The frontend does not poll host resource endpoints in
customer mode. Operator resource views, history and dialogs remain available.

Apply the environment flag only to RCON3's backend, including its canonical
Compose definition. Leave it absent or false on HLL1, Ente, AFL, Airborne and
Atomares Echo. Preserve current images' local compatibility and RCON3's separate
performance changes when deriving rollout images. No database migration or
permission change is required. Rollback uses the saved backend/frontend pair
and configuration without restoring databases or enabling sales.
