"""Allow a profile to hold additional staff grants without changing its default role."""
from alembic import op

revision = "20261226_0003"
down_revision = "20261226_0002"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
        ALTER TABLE profiles ADD COLUMN staff_roles text[] NOT NULL DEFAULT '{}'
        CHECK (staff_roles <@ ARRAY['doctor','receptionist','admin']::text[])
    """)


def downgrade():
    raise RuntimeError("Review and archive additional role grants before rollback.")
