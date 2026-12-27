from alembic import op
from sqlalchemy import text

revision = "002"
down_revision = "001"

def upgrade():
    titles = "Лиловый час|Вне фокуса|Глубина|Хром|Пески|Без слов|Цветение|Ночная трасса|Невесомость|Медуза|Контур|Эхо|Туман|Импульс|Лёд|После заката".split("|")
    artists = "Вега|Фаза|Маяк|SILVER|Дюна 7|Мира|Лея|Фаза|Вега|Маяк|SILVER|Лея|Маяк|Фаза|SILVER|Мира".split("|")
    db=op.get_bind()
    db.execute(text("UPDATE tracks SET visible=false WHERE audio_path='demo.mp3' AND source='Демо без аудио'"))
    for i,bpm in enumerate([96,124,80,128,100,84,90,120,72,76,108,92,68,132,112,88]):
        genre=["Электроника","Хаус","Лоу-фай","Эмбиент"][[0,1,2,1,0,2,2,1,3,3,0,2,3,1,0,2][i]]
        for table,name in [('genres',genre),('artists',artists[i])]:
            db.execute(text(f"INSERT INTO {table}(name) SELECT :n WHERE NOT EXISTS (SELECT 1 FROM {table} WHERE name=:n)"),dict(n=name))
        db.execute(text("""INSERT INTO tracks(title,artist_id,genre_id,audio_path,source,duration_sec)
        VALUES (:title,(SELECT min(id) FROM artists WHERE name=:artist),
        (SELECT id FROM genres WHERE name=:genre),:path,'Sonora · compose.py',:duration)"""),
        dict(title=titles[i],artist=artists[i],genre=genre,path=f"audio/{i}.mp3",duration=round(7680/bpm)))

def downgrade():
    op.execute("DELETE FROM tracks WHERE source='Sonora · compose.py'")
    op.execute("UPDATE tracks SET visible=true WHERE audio_path='demo.mp3' AND source='Демо без аудио'")
