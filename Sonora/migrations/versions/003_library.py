"""Accounts, saved music and private playlists."""
from alembic import op

revision = "003"
down_revision = "002"


def upgrade():
    op.execute("""CREATE TABLE users (
        id bigserial PRIMARY KEY,
        email text UNIQUE NOT NULL CHECK (email = lower(email)),
        name varchar(50) NOT NULL CHECK (trim(name) <> ''),
        password_hash text NOT NULL,
        role text NOT NULL DEFAULT 'listener' CHECK (role IN ('listener','admin'))
    )""")
    op.execute("""CREATE TABLE likes (
        user_id bigint REFERENCES users ON DELETE CASCADE,
        track_id bigint REFERENCES tracks ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (user_id, track_id)
    )""")
    op.execute("""CREATE TABLE history (
        id bigserial PRIMARY KEY,
        user_id bigint NOT NULL REFERENCES users ON DELETE CASCADE,
        track_id bigint NOT NULL REFERENCES tracks ON DELETE CASCADE,
        played_at timestamptz NOT NULL DEFAULT now()
    )""")
    op.execute("CREATE INDEX recent_plays ON history(user_id, played_at DESC)")
    op.execute("""CREATE TABLE playlists (
        id bigserial PRIMARY KEY,
        user_id bigint NOT NULL REFERENCES users ON DELETE CASCADE,
        title varchar(100) NOT NULL CHECK (trim(title) <> '')
    )""")
    op.execute("CREATE INDEX user_playlists ON playlists(user_id)")
    op.execute("""CREATE TABLE playlist_tracks (
        playlist_id bigint REFERENCES playlists ON DELETE CASCADE,
        track_id bigint REFERENCES tracks ON DELETE CASCADE,
        added_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (playlist_id, track_id)
    )""")


def downgrade():
    op.execute("DROP TABLE playlist_tracks, playlists, history, likes, users")
