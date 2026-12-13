"""Keep queued and interrupted scan lookups independent of completed history."""

import sqlalchemy as sa
from alembic import op

revision = "p261214scan01"
down_revision = "p261213look01"
branch_labels = None
depends_on = None

INDEX = "ix_barricade_scan_active"
TABLE = "barricade_scan_delivery"


def upgrade():
    with op.get_context().autocommit_block():
        op.create_index(
            INDEX, TABLE, ["server_number", "integration_id", "status", "player_session_id"],
            postgresql_where=sa.text("status IN ('queued', 'sending')"),
            postgresql_concurrently=True, if_not_exists=True,
        )
        if not op.get_context().as_sql:
            valid = op.get_bind().scalar(sa.text(
                "SELECT indisvalid AND indisready FROM pg_index "
                "WHERE indexrelid = to_regclass(:name) AND indrelid = to_regclass(:table)"
            ), {"name": INDEX, "table": TABLE})
            if not valid:
                raise RuntimeError(f"Check incomplete index {INDEX} before retrying")


def downgrade():
    with op.get_context().autocommit_block():
        op.drop_index(INDEX, table_name=TABLE, postgresql_concurrently=True, if_exists=True)
