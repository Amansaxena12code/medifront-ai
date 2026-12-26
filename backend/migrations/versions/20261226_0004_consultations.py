"""Optional intake and doctor-managed OPD visits. Existing rows remain valid."""
from alembic import op

revision = "20261226_0004"
down_revision = "20261226_0003"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
        ALTER TABLE appointments
          ADD COLUMN age_years smallint CHECK (age_years BETWEEN 0 AND 125),
          ADD COLUMN gender varchar(40),
          ADD COLUMN ai_priority text CHECK (ai_priority IN ('emergency','opd','routine')),
          ADD COLUMN called_at timestamptz,
          ADD COLUMN started_at timestamptz,
          ADD COLUMN finished_at timestamptz,
          ADD COLUMN doctor_notes text,
          ADD COLUMN prescription text,
          ADD COLUMN rejection_reason varchar(250),
          ADD CONSTRAINT visit_sequence CHECK (
            (started_at IS NULL OR called_at IS NOT NULL) AND
            (finished_at IS NULL OR started_at IS NOT NULL) AND
            (started_at IS NULL OR
              (finished_at IS NULL AND status='confirmed') OR
              (finished_at IS NOT NULL AND status='completed'))
          )
    """)
    op.execute("""CREATE UNIQUE INDEX one_live_consultation ON appointments(doctor_id)
        WHERE called_at IS NOT NULL AND status='confirmed'""")


def downgrade():
    raise RuntimeError("Archive consultation records before removing these fields.")
