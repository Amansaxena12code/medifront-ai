"""Reception tickets for OPD arrivals and urgent staff requests."""
from alembic import op

revision = "20261226_0002"
down_revision = "20261106_0001"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
        CREATE TABLE reception_tickets (
            id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            patient_id uuid NOT NULL REFERENCES profiles(id),
            appointment_id uuid UNIQUE REFERENCES appointments(id),
            kind text NOT NULL CHECK (kind IN ('help','review','opd','walkin')),
            counter text,
            location varchar(80) NOT NULL,
            note varchar(300) NOT NULL DEFAULT '',
            created_at timestamptz NOT NULL DEFAULT now(),
            claimed_by uuid REFERENCES profiles(id),
            room varchar(60),
            closed_at timestamptz,
            CHECK ((kind = 'opd') = (appointment_id IS NOT NULL)),
            CHECK ((kind = 'walkin') = (counter IS NOT NULL))
        )
    """)
    op.execute("""CREATE UNIQUE INDEX one_open_help ON reception_tickets(patient_id)
        WHERE closed_at IS NULL AND kind IN ('help','review')""")
    op.execute("""CREATE INDEX open_tickets ON reception_tickets(created_at)
        WHERE closed_at IS NULL""")


def downgrade():
    raise RuntimeError("Archive ticket history before removing this feature.")
