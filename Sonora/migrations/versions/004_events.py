from alembic import op

revision = "004"
down_revision = "003"

def upgrade():
    op.execute("""CREATE TABLE events (
        id bigserial PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now(),
        user_id bigint REFERENCES users ON DELETE SET NULL, method text NOT NULL,
        path text NOT NULL, status int NOT NULL, elapsed_ms int NOT NULL,
        error text
    )""")
    op.execute("CREATE INDEX events_user ON events(user_id,id DESC)")

def downgrade():
    op.execute("DROP TABLE events")
