"""Mark atomically completed round statistics and version their caches."""
from alembic import op
import sqlalchemy as sa

revision = "p261209round01"
down_revision = "p261208evidence01"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("map_history", sa.Column("stats_revision", sa.String(36), nullable=True))
    # A legacy committed result and its player rows were written together.
    # Preserve legitimate empty rounds, and leave unfinished headers pending.
    op.execute("""
        UPDATE map_history SET stats_revision = 'legacy-' || id::text
        WHERE "end" IS NOT NULL AND result IS NOT NULL
          AND (result::jsonb ->> 'Allied') IS NOT NULL
          AND (result::jsonb ->> 'Axis') IS NOT NULL
    """)


def downgrade():
    op.drop_column("map_history", "stats_revision")
