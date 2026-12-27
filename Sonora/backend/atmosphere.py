from collections import Counter
from datetime import date,timedelta
from random import Random
from typing import Literal
from uuid import uuid4

from fastapi import Depends, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel,Field
from sqlalchemy import text
from backend import admin


class Rights(BaseModel):
    role: Literal['listener','admin'] | None = None
    blocked: bool | None = None


class TimeEvent(BaseModel):
    track_id: int
    seconds: int = Field(ge=1,le=60)


class Item(BaseModel):
    value: str = Field(min_length=1,max_length=1500)


class Order(BaseModel):
    track_ids: list[int]


def week_data(db,uid):
    today=db.scalar(text("select current_date"))
    start=today-timedelta(days=6)
    days={start+timedelta(days=i):dict(date=start+timedelta(days=i),seconds=0,plays=0) for i in range(7)}
    result=dict(days=list(days.values()),plays=0,seconds=0,previous_plays=0,previous_seconds=0,
                hours=[0]*24,likes=0)
    # Group actual playing time by hour independently of completed play events.
    groups=dict(artists={},tracks={},albums={})
    args=dict(uid=uid or 0,start=start)
    rows=db.execute(text("""
        WITH activity AS (
          SELECT track_id,period AS stamp,seconds,0 AS plays FROM listening_time
          WHERE (:uid=0 OR user_id=:uid) AND period>=CAST(:start AS date)-7
          UNION ALL
          SELECT track_id,played_at,0,1 FROM history
          WHERE (:uid=0 OR user_id=:uid) AND played_at>=CAST(:start AS date)-7
        )
        SELECT t.id, a.name,b.title,stamp::date AS day, extract(hour from stamp)::int AS hour,
               sum(seconds) AS seconds,sum(plays) AS plays
        FROM activity JOIN tracks t ON track_id=t.id JOIN artists a ON t.artist_id=a.id
        LEFT JOIN albums b ON b.url=t.album_url
        WHERE t.visible GROUP BY t.id,a.name,b.title,day,hour
    """),args).mappings()
    for r in rows:
        day=r["day"]
        for field in ("plays","seconds"):
            result[("" if day>=start else "previous_")+field]+=r[field]
        if day not in days:continue
        result["hours"][r["hour"]]+=r["seconds"]
        for field in ("plays","seconds"):
            days[day][field]+=r[field]
        for group,key in (("tracks","id"),("albums","title"),("artists","name")):
            if r[key] is None:continue
            entry=groups[group].setdefault(r[key],{key:r[key],"seconds":0,"plays":0})
            entry["seconds"]+=r["seconds"]
            entry["plays"]+=r["plays"]
    for k,v in groups.items():
        result[k]=sorted(v.values(), key=lambda x:(x["plays"],x["seconds"]),reverse=True)
    result["likes"]=db.scalar(text("SELECT count(*) FROM likes WHERE user_id=:uid AND created_at>=:start"),args)
    return result


def recommendations(db,uid,mode="mix",artist="",source="",mood="",mixes=False):
    rows=db.execute(text("""
        WITH h AS (
          SELECT track_id,max(played_at) AS recent,count(*) AS plays,
                 count(*) FILTER(WHERE extract(hour from played_at)<6) AS night
          FROM history WHERE user_id=:uid GROUP BY track_id
        )
        SELECT t.id,t.title,a.name,t.genre_id,g.name AS genre,t.audio_path,
            l.track_id IS NOT NULL AS liked, coalesce(h.plays,0) AS plays, coalesce(h.night,0) AS night,
            h.recent, h.recent>now()-interval '30 days' AS recent_play,
            l.track_id IS NOT NULL AND coalesce(h.recent,l.created_at)<now()-interval '14 days' AS forgotten
        FROM tracks t JOIN artists a ON a.id=t.artist_id JOIN genres g ON g.id=t.genre_id
        LEFT JOIN h ON h.track_id=t.id LEFT JOIN likes l ON l.track_id=t.id AND l.user_id=:uid
        WHERE t.visible AND NOT EXISTS(SELECT 1 FROM dislikes d WHERE d.track_id=t.id AND d.user_id=:uid)
        ORDER BY t.id
    """),dict(uid=uid)).mappings().all()
    artist_score=Counter()
    genre_score=Counter()
    for r in rows:
        points=3*r["liked"]+int(bool(r["recent_play"]))
        genre_score[r["genre_id"]]+=points
        artist_score[r["name"]]+=points
    for name in db.scalars(text("SELECT artist FROM subscriptions WHERE user_id=:uid"),dict(uid=uid)):
        artist_score[name]+=4
    rng=Random(str(date.today())+":"+str(uid))
    rng.shuffle(rows)
    def score(r):
        return genre_score[r["genre_id"]]+2*artist_score[r["name"]]
    def ids(values):
        return [r["id"] for r in values[:30]]
    if mixes:
        return dict(
            repeat=ids(sorted([r for r in rows if r["plays"]],key=lambda r:-r["plays"])),
            night=ids(sorted([r for r in rows if r["night"]],key=lambda r:-r["night"])),
            forgotten=ids([r for r in rows if r["forgotten"]]),
            discover=ids(sorted([r for r in rows if not r["plays"] and not r["liked"]],key=score,reverse=True)),
            daily=ids(sorted(rows,key=lambda r:score(r)+rng.random()*10,reverse=True)))
    def allowed(r):
        if artist and artist!="all" and artist not in r["name"].split(" & ") and artist!=r["name"]:return False
        cloud=r["audio_path"].startswith("https:")
        return not (source=="local" and cloud or source=="cloud" and not cloud)
    # Mood is a heuristic based on artist, title and genre, not an audio classifier.
    hints={"calm":["лоу","эмбиент","сон","медл","ноч","dream","9mice","chill"],
           "energy":["хаус","trap","трeп","rocket","kizaru","heavy","metal","бой","rage"],
           "sad":["pharaoh","code10","sad","слез","дожд","люб","heart","боль","один"]}
    def rank(r):
        familiar=int(bool(r["liked"] or r["plays"]))
        pref=(1-familiar if mode=="known" else familiar if mode=="new" else int(r["liked"]))
        title=(r["name"]+" "+r["title"]+" "+r["genre"]).lower()
        match=any(x in title for x in hints.get(mood,[]))
        return pref,not match,-score(r),-r["plays"] if mode=="known" else r["plays"]
    return ids(sorted(filter(allowed,rows),key=rank))[:10]


def register_atmosphere(app,engine,current_user,optional_user,visible_track,owner,library):
    @app.get("/api/wave")
    def wave(mode:str="mix",artist:str="",source:str="",mood:str="",user=Depends(optional_user)):
        with engine.connect() as db:
            return recommendations(db,user["id"] if user else 0,mode,artist,source,mood)

    @app.get("/api/me/mixes")
    def mixes(user=Depends(current_user)):
        with engine.connect() as db:
            return recommendations(db,user["id"],mixes=True)

    @app.get("/api/me/week")
    def week(user=Depends(current_user)):
        with engine.connect() as db:
            return week_data(db,user["id"])

    @app.post("/api/me/listen")
    def listen(data:TimeEvent,user=Depends(current_user)):
        with engine.begin() as db:
            visible_track(db,data.track_id)
            db.execute(text("""INSERT INTO listening_time(user_id,track_id,period,seconds)
                VALUES(:id,:tid,date_trunc('hour',now()),:seconds)
                ON CONFLICT(user_id,track_id,period) DO UPDATE SET seconds=listening_time.seconds+excluded.seconds
            """),dict(id=user["id"],tid=data.track_id,seconds=data.seconds))
        return {"ok":True}

    @app.patch("/api/admin/users/{uid}")
    def change(uid:int,data:Rights,user=Depends(current_user)):
        if user["role"]!="admin":raise HTTPException(403,"Нужны права администратора")
        if user["id"]==uid:raise HTTPException(400,"Нельзя изменить собственные права")
        with engine.begin() as db:
            if not db.execute(text("""UPDATE users SET role=coalesce(:role,role),
                blocked=coalesce(:blocked,blocked) WHERE id=:uid"""),dict(uid=uid,**data.model_dump())).rowcount:
                raise HTTPException(404,"Пользователь не найден")
            if data.blocked: db.execute(text("DELETE FROM sessions WHERE user_id=:uid"),dict(uid=uid))
        return {"ok":True}

    @app.get("/api/me/dislikes")
    def dislikes(user=Depends(current_user)):
        with engine.connect() as db:
            return list(db.scalars(text("SELECT track_id FROM dislikes WHERE user_id=:id"),user))

    @app.put("/api/me/dislikes/{tid}")
    def dislike(tid:int,user=Depends(current_user)):
        with engine.begin() as db:
            visible_track(db,tid)
            db.execute(text("INSERT INTO dislikes VALUES(:id,:tid) ON CONFLICT DO NOTHING"),dict(id=user["id"],tid=tid))
        return {"ok":True}

    @app.delete("/api/me/dislikes/{tid}")
    def undo_dislike(tid:int,user=Depends(current_user)):
        with engine.begin() as db:
            db.execute(text("DELETE FROM dislikes WHERE user_id=:id AND track_id=:tid"),dict(id=user["id"],tid=tid))
        return {"ok":True}
    @app.get("/api/albums")
    def albums():
        with engine.connect() as db:
            return [dict(r) for r in db.execute(text("""SELECT url,title,artists,cover,released AS date,
                songs,cardinality(songs) AS count FROM albums ORDER BY released DESC""")).mappings()]

    @app.get("/api/me/library")
    def collection(user=Depends(current_user)):
        with engine.connect() as db:
            return dict(
                albums=list(db.scalars(text("SELECT url FROM saved_albums WHERE user_id=:id ORDER BY created_at DESC"),user)),
                artists=list(db.scalars(text("SELECT artist FROM subscriptions WHERE user_id=:id ORDER BY created_at DESC"),user)),
                plays=dict(db.execute(text("""SELECT a.name,count(*) FROM history h
                    JOIN tracks t ON t.id=h.track_id JOIN artists a ON a.id=t.artist_id
                    WHERE user_id=:id AND t.visible GROUP BY a.name"""),user).all()))

    @app.get("/api/artists/followers")
    def followers():
        with engine.connect() as db:
            return dict(db.execute(text("SELECT artist,count(*) FROM subscriptions GROUP BY artist")).all())

    @app.put("/api/me/albums")
    def save_album(item:Item,user=Depends(current_user)):
        with engine.begin() as db:
            args=dict(id=user["id"],v=item.value)
            if not db.scalar(text("SELECT 1 FROM albums WHERE url=:v"),args):
                raise HTTPException(404,"Альбом не найден")
            db.execute(text("INSERT INTO saved_albums(user_id,url) VALUES(:id,:v) ON CONFLICT DO NOTHING"),args)
        return {"ok":True}

    @app.delete("/api/me/albums")
    def forget_album(item:Item,user=Depends(current_user)):
        with engine.begin() as db:
            db.execute(text("DELETE FROM saved_albums WHERE user_id=:id AND url=:v"),dict(id=user["id"],v=item.value))
        return {"ok":True}

    @app.put("/api/me/artists")
    def follow(item:Item,user=Depends(current_user)):
        with engine.begin() as db:
            args=dict(id=user["id"],v=item.value)
            if not db.scalar(text("SELECT 1 FROM albums WHERE :v=ANY(artists) UNION SELECT 1 FROM artists WHERE name=:v"),args):
                raise HTTPException(404,"Исполнитель не найден")
            db.execute(text("INSERT INTO subscriptions(user_id,artist) VALUES(:id,:v) ON CONFLICT DO NOTHING"),args)
        return {"ok":True}

    @app.delete("/api/me/artists")
    def unfollow(item:Item,user=Depends(current_user)):
        with engine.begin() as db:
            db.execute(text("DELETE FROM subscriptions WHERE user_id=:id AND artist=:v"),dict(id=user["id"],v=item.value))
        return {"ok":True}

    @app.put("/api/playlists/{pid}/order")
    def reorder(pid:int,data:Order,user=Depends(current_user)):
        with engine.begin() as db:
            owner(db,pid,user)
            current=library(db,user,pid)
            if sorted(current["track_ids"])!=sorted(data.track_ids):
                raise HTTPException(409,"Состав плейлиста изменился")
            if data.track_ids:
                db.execute(text("""UPDATE playlist_tracks SET position=:pos WHERE playlist_id=:pid
                    AND track_id=:tid"""),[dict(pos=i,pid=pid,tid=t) for i,t in enumerate(data.track_ids)])
            return library(db,user,pid)

    @app.post("/api/playlists/{pid}/cover")
    def playlist_cover(pid:int,cover:UploadFile,user=Depends(current_user)):
        with engine.begin() as db:
            owner(db,pid,user)
            raw=admin.prepare_cover(cover)
            filename=uuid4().hex+".jpg"
            admin.STORAGE.mkdir(exist_ok=True)
            (admin.STORAGE/filename).write_bytes(raw)
            db.execute(text("UPDATE playlists SET cover_path=:path WHERE id=:pid"),
                       dict(pid=pid,path=f"api/playlists/{pid}/cover/{filename}"))
            return library(db,user,pid)

    @app.get("/api/playlists/{pid}/cover/{filename}")
    def get_cover(pid:int,filename:str,user=Depends(current_user)):
        with engine.connect() as db:
            if not db.scalar(text("SELECT 1 FROM playlists WHERE id=:pid AND user_id=:id AND cover_path=:path"),
                             dict(pid=pid,id=user["id"],path=f"api/playlists/{pid}/cover/{filename}")):
                raise HTTPException(404,"Обложка не найдена")
        path=admin.STORAGE/filename
        if not path.is_file():raise HTTPException(404,"Обложка не найдена")
        return FileResponse(path,media_type="image/jpeg",headers={"Cache-Control":"private"})
