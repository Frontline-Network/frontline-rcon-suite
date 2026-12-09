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
    # Old worker images do not know case_details. Keep permanent cases intact
    # during code-only rollback while still allowing ordinary report retention.
    op.execute("""
        CREATE FUNCTION frontline_preserve_permanent_player_cases() RETURNS trigger
        LANGUAGE plpgsql AS $$
        BEGIN
            IF OLD.case_details IS NOT NULL AND json_typeof(OLD.case_details) <> 'null' THEN
                RETURN NULL;
            END IF;
            RETURN OLD;
        END;
        $$
    """)
    op.execute("""
        CREATE TRIGGER frontline_preserve_permanent_player_cases
        BEFORE DELETE ON admin_incident FOR EACH ROW
        EXECUTE FUNCTION frontline_preserve_permanent_player_cases()
    """)



def downgrade():
    # Evidence references must not be silently discarded by rollback.
    raise RuntimeError('Export and explicitly archive player cases before removing the evidence schema')
