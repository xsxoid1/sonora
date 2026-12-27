from fastapi import Depends
from sqlalchemy import text


def register_stats(app, engine, current_user):
    @app.get("/api/me/stats")
    def stats(user=Depends(current_user)):
        with engine.connect() as db:
            args = {"uid": user["id"]}
            counts = db.execute(text("""
                SELECT (SELECT count(*) FROM history JOIN tracks ON tracks.id=track_id
                          WHERE user_id=:uid AND visible) AS plays,
                       (SELECT count(*) FROM likes JOIN tracks ON tracks.id=track_id
                          WHERE user_id=:uid AND visible) AS likes,
                       (SELECT count(*) FROM playlists WHERE user_id=:uid) AS lists
            """), args).mappings().one()
            rows = db.execute(text("""
                SELECT artist_id, a.name, t.id, count(*) AS total,
                       sum(count(*)) OVER (PARTITION BY artist_id)::int AS artist_total
                FROM history h
                JOIN tracks t ON t.id=h.track_id
                JOIN artists a ON a.id=t.artist_id
                WHERE h.user_id=:uid AND t.visible
                GROUP BY artist_id,a.name,t.id
                ORDER BY total DESC, max(played_at) DESC, t.id
            """), args).mappings().all()
        artists = {}
        for row in rows:
            artists.setdefault(row["artist_id"], {"name": row["name"], "plays": row["artist_total"]})
        return {
            **counts,
            "artists": sorted(artists.values(), key=lambda a: -a["plays"])[:5],
            "tracks": [{"id": row["id"], "plays": row["total"]} for row in rows[:5]],
        }
