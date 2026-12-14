"""Use bounded index scans for campaign and VIP delivery clocks."""

import sqlalchemy as sa
from alembic import op

revision = "p261213send01"
down_revision = "p261209round01"
branch_labels = None
depends_on = None

INDEXES = (
    ("ix_campaign_server_attempt", "campaign_deliveries", "last_attempt_at", None),
    ("ix_vip_server_attempt_live", "vip_lifecycle_deliveries", "last_attempt_at",
     "test_mode IS FALSE"),
    ("ix_vip_server_turn_live", "vip_lifecycle_deliveries",
     sa.text("coalesce(last_attempt_at, created_at)"),
     "test_mode IS FALSE AND status <> 'test'"),
)


def upgrade():
    # A previous interrupted concurrent build may have left an invalid index.
    # Never mark the migration complete on the strength of its name alone.
    with op.get_context().autocommit_block():
        for name, table, column, predicate in INDEXES:
            op.create_index(
                name, table, ["server_number", column], if_not_exists=True,
                postgresql_concurrently=True,
                postgresql_where=sa.text(predicate) if predicate else None,
            )
            if not op.get_context().as_sql:
                valid = op.get_bind().scalar(sa.text(
                    "SELECT indisvalid AND indisready FROM pg_index "
                    "WHERE indexrelid = to_regclass(:name) AND indrelid = to_regclass(:table)"
                ), {"name": name, "table": table})
                if not valid:
                    raise RuntimeError(f"Check incomplete delivery index {name} before retrying")


def downgrade():
    with op.get_context().autocommit_block():
        for name, table, _, _ in reversed(INDEXES):
            op.drop_index(name, table_name=table, if_exists=True, postgresql_concurrently=True)
