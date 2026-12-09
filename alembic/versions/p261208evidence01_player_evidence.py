"""Permanent player case files and evidence references."""
from alembic import op
import sqlalchemy as sa

revision = 'p261208evidence01'
down_revision = 'p261127lang01'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('admin_incident', sa.Column('case_details', sa.JSON(), nullable=True))
    op.create_table('player_evidence',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('incident_id', sa.String(36), sa.ForeignKey('admin_incident.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('kind', sa.String(16), nullable=False),
        sa.Column('state', sa.String(16), nullable=False),
        sa.Column('details', sa.JSON(), nullable=False),
        sa.Column('created_by', sa.String(150), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False))
    op.create_index('ix_player_evidence_incident_id', 'player_evidence', ['incident_id'])


def downgrade():
    # Evidence references must not be silently discarded by rollback.
    raise RuntimeError('Export and explicitly archive player cases before removing the evidence schema')
