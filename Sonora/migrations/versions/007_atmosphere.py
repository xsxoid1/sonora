"""Sonora Atmosphere library, authentication and listening analytics."""
import json
from pathlib import Path
from alembic import op
from sqlalchemy import text

revision = "007"
down_revision = "006"

def upgrade():
    op.execute("ALTER TABLE users ADD COLUMN blocked boolean NOT NULL DEFAULT false")
    op.execute("""CREATE TABLE sessions(
        sid text PRIMARY KEY, user_id bigint REFERENCES users ON DELETE CASCADE NOT NULL,
        expires timestamptz NOT NULL,last_seen timestamptz NOT NULL DEFAULT now())""")
    op.execute("CREATE INDEX sessions_by_user ON sessions(user_id,last_seen)")
    op.execute("ALTER TABLE playlists ADD COLUMN description text NOT NULL DEFAULT '', ADD COLUMN pinned boolean NOT NULL DEFAULT false, ADD COLUMN cover_path text")
    op.execute("ALTER TABLE playlist_tracks ADD COLUMN position integer")
    op.execute("""CREATE TABLE albums(
        url text PRIMARY KEY, title text NOT NULL, artists text[] NOT NULL,
        cover text NOT NULL, released date NOT NULL, songs text[] NOT NULL)""")
    op.execute("ALTER TABLE tracks ADD COLUMN album_url text REFERENCES albums(url)")
    db=op.get_bind()
    releases=json.loads((Path(__file__).resolve().parents[2]/'frontend/releases.json').read_text(encoding='utf-8'))
    for i,a in enumerate(releases):
        db.execute(text("""INSERT INTO albums VALUES (:url,:title,:artists,:cover,:date,:songs)"""),a)
        db.execute(text("""UPDATE tracks t SET album_url=:url FROM artists a WHERE a.id=t.artist_id
            AND ((t.source LIKE :src) OR (t.source NOT LIKE 'SoundCloud:%' AND
                 a.name=:artist AND t.title=ANY(:songs)))"""),
            {**a,"artist":" & ".join(a["artists"]),"src":f"SoundCloud:{i}:%"})
    op.execute("""CREATE TABLE saved_albums(
        user_id bigint REFERENCES users ON DELETE CASCADE, url text REFERENCES albums,
        created_at timestamptz DEFAULT now(), PRIMARY KEY(user_id,url))""")
    op.execute("""CREATE TABLE subscriptions(
        user_id bigint REFERENCES users ON DELETE CASCADE, artist text,
        created_at timestamptz DEFAULT now(), PRIMARY KEY(user_id,artist))""")
    op.execute("""CREATE TABLE dislikes(
        user_id bigint REFERENCES users ON DELETE CASCADE, track_id bigint REFERENCES tracks ON DELETE CASCADE,
        PRIMARY KEY(user_id,track_id))""")
    op.execute("""CREATE TABLE listening_time(
        user_id bigint REFERENCES users ON DELETE CASCADE,
        track_id bigint REFERENCES tracks ON DELETE CASCADE,
        period timestamptz NOT NULL, seconds int NOT NULL CHECK(seconds>0),
        PRIMARY KEY(user_id,track_id,period))""")
    op.execute("CREATE INDEX listening_period ON listening_time(period,user_id)")

def downgrade():
    op.execute("DROP TABLE sessions,subscriptions,dislikes,listening_time,saved_albums")
    op.execute("ALTER TABLE tracks DROP COLUMN album_url")
    op.execute("DROP TABLE albums")
    op.execute("ALTER TABLE playlist_tracks DROP COLUMN position")
    op.execute("ALTER TABLE playlists DROP COLUMN description, DROP COLUMN pinned, DROP COLUMN cover_path")
    op.execute("ALTER TABLE users DROP COLUMN blocked")
