import json
from pathlib import Path
from alembic import op
from sqlalchemy import text

revision="006"
down_revision="005"

def upgrade():
    db=op.get_bind()
    root=Path(__file__).resolve().parents[2]/"frontend"
    albums=json.loads((root/"releases.json").read_text(encoding='utf-8'))
    matches=json.loads((root/"cloud.json").read_text(encoding='utf-8'))
    db.execute(text("INSERT INTO genres(name) VALUES ('Хип-хоп') ON CONFLICT DO NOTHING"))
    for key,(path,seconds,method) in reversed(list(matches.items())):
        i,j=map(int,key.split(":"))
        a=albums[i]
        artist=" & ".join(a["artists"])
        db.execute(text("INSERT INTO artists(name) SELECT :n WHERE NOT EXISTS (SELECT 1 FROM artists WHERE name=:n)"),dict(n=artist))
        url="https://soundcloud.com"+path if path.startswith("/") else "https://api.soundcloud.com/tracks/"+path
        db.execute(text("""INSERT INTO tracks(title,artist_id,genre_id,audio_path,source,duration_sec)
        VALUES (:title,(SELECT min(id) FROM artists WHERE name=:artist),(SELECT id FROM genres WHERE name='Хип-хоп'),:url,:source,:duration)
        ON CONFLICT(audio_path) DO NOTHING"""),dict(artist=artist,title=a["songs"][j],url=url,source="SoundCloud:"+key,duration=seconds or 1))

def downgrade():
    op.execute("DELETE FROM tracks WHERE source LIKE 'SoundCloud:%'")
