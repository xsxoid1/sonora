from alembic import op

revision = "001"
down_revision = None

def upgrade():
    op.execute("CREATE TABLE artists(id bigserial PRIMARY KEY, name text NOT NULL)")
    op.execute("CREATE TABLE genres(id bigserial PRIMARY KEY, name text NOT NULL UNIQUE)")
    op.execute("""CREATE TABLE tracks(
        id bigserial PRIMARY KEY, title text NOT NULL,
        artist_id bigint NOT NULL REFERENCES artists,
        genre_id bigint NOT NULL REFERENCES genres,
        audio_path text UNIQUE NOT NULL, cover_path text, source text NOT NULL,
        duration_sec int NOT NULL CHECK(duration_sec>0),
        visible boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now()
    )""")
    op.execute("INSERT INTO artists(name) VALUES ('Вега')")
    op.execute("INSERT INTO genres(name) VALUES ('Электроника')")
    op.execute("""INSERT INTO tracks(title,artist_id,genre_id,audio_path,source,duration_sec)
        VALUES ('Лиловый час',1,1,'demo.mp3','Демо без аудио',184)""")

def downgrade():
    op.execute("DROP TABLE tracks, artists, genres")
