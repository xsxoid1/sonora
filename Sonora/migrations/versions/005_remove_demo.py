from alembic import op

revision="005"
down_revision="004"

def upgrade():
    op.execute("""WITH removed AS (
        DELETE FROM tracks WHERE source='Sonora · compose.py'
        OR (source='Демо без аудио' AND audio_path='demo.mp3')
        RETURNING artist_id,genre_id
    ) SELECT count(*) FROM removed""")
    op.execute("""DELETE FROM artists a WHERE name IN ('Вега','Маяк','Фаза','Дюна 7','Лея','Мира','SILVER')
        AND NOT EXISTS(SELECT 1 FROM tracks WHERE artist_id=a.id)""")

def downgrade():
    pass
