"""Index open reports, case-folded player IDs and linked Steam IDs."""

import sqlalchemy as sa
from alembic import op

revision = "p261213look01"
down_revision = "p261213send01"
branch_labels = None
depends_on = None

INDEXES = (
    ("ix_report_status_id", "admin_incident_event",
     [sa.text("(payload ->> 'status')"), "id"], "event_type = 'report_admin'"),
    ("ix_player_id_lower", "steam_id_64", [sa.text("lower(steam_id_64)")], None),
    ("ix_player_steam_link", "steam_id_64", ["steam_id"], "steam_id IS NOT NULL"),
)


def upgrade():
    with op.get_context().autocommit_block():
        for name, table, columns, predicate in INDEXES:
            op.create_index(
                name, table, columns, if_not_exists=True, postgresql_concurrently=True,
                postgresql_where=sa.text(predicate) if predicate else None,
            )
            if op.get_context().as_sql:
                continue
            # Interrupted concurrent builds can leave unusable indexes behind.
            valid = op.get_bind().scalar(sa.text(
                "SELECT indisvalid AND indisready FROM pg_index "
                "WHERE indexrelid = to_regclass(:name) AND indrelid = to_regclass(:table)"
            ), {"name": name, "table": table})
            if not valid:
                raise RuntimeError(f"Check incomplete lookup index {name} before retrying")


def downgrade():
    with op.get_context().autocommit_block():
        for name, table, _, _ in reversed(INDEXES):
            op.drop_index(name, table_name=table, if_exists=True, postgresql_concurrently=True)
