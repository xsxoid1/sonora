import os
import re
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path


import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy import create_engine, text

from backend.admin import register_admin

engine = create_engine("postgresql+psycopg://sonora:sonora@127.0.0.1:55432/postgres", pool_pre_ping=True)
app = FastAPI(title="Sonora")
hasher = PasswordHasher()
secret = os.getenv("SONORA_SECRET") or secrets.token_hex(32)
session_seconds = 7 * 86400
public_fields = "id, email, name, role"


@app.middleware("http")
async def local_origin(request: Request, call_next):
    origin = request.headers.get("origin")
    if origin and request.method not in {"GET", "HEAD", "OPTIONS"}:
        if origin not in {f"http://{host}:{port}" for host in ("127.0.0.1","localhost") for port in (5173,8011,8020,8021,8022)}:
            return JSONResponse({"detail": "Недопустимый источник запроса"}, status_code=403)
    return await call_next(request)


@app.exception_handler(RequestValidationError)
async def invalid_input(request, exc):
    return JSONResponse({"detail": "Проверьте заполнение полей"}, status_code=422)


def optional_user(request: Request):
    token = request.cookies.get("sonora")
    if not token:
        return None
    try:
        payload = jwt.decode(token, secret, algorithms=["HS256"], options={"require": ["exp","sub","jti"]})
    except (jwt.InvalidTokenError, ValueError):
        return None
    with engine.begin() as db:
        return db.execute(text("""UPDATE sessions s SET last_seen=now() FROM users u
            WHERE s.user_id=u.id AND s.sid=:sid AND s.expires>now() AND NOT u.blocked
            AND u.id=:uid RETURNING u.id,u.email,u.name,u.role"""),
            dict(sid=payload["jti"],uid=int(payload["sub"]))).mappings().first()


def current_user(user=Depends(optional_user)):
    if user is None:
        raise HTTPException(401, "Войдите в аккаунт")
    return dict(user)


class Credentials(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(min_length=8, max_length=128)


class Profile(BaseModel):
    name: str = Field(min_length=1, max_length=50)


class Registration(Credentials, Profile):
    pass


def clean(value):
    value = value.strip()
    if not value or "\x00" in value:
        raise HTTPException(422, "Заполните поле")
    return value


def session(response, user, db):
    expiry = datetime.now(timezone.utc) + timedelta(seconds=session_seconds)
    if user.get("blocked"):
        raise HTTPException(403,"Аккаунт заблокирован")
    sid = secrets.token_hex(24)
    db.execute(text("DELETE FROM sessions WHERE expires<=now()"))
    db.execute(text("INSERT INTO sessions(sid,user_id,expires) VALUES (:sid,:uid,:exp)"),
               dict(sid=sid,uid=user["id"],exp=expiry))
    token = jwt.encode({"jti": sid, "sub": str(user["id"]), "exp": expiry}, secret, algorithm="HS256")
    response.set_cookie("sonora", token, max_age=session_seconds, httponly=True, samesite="strict")
    return {key: user[key] for key in ("id", "email", "name", "role")}


@app.post("/api/auth/register")
def register(data: Registration, response: Response):
    email = clean(data.email).lower()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise HTTPException(422, "Укажите корректную почту")
    params = dict(email=email, name=clean(data.name), password=hasher.hash(data.password))
    with engine.begin() as db:
        user = db.execute(text(f"""
            INSERT INTO users(email, name, password_hash) VALUES (:email, :name, :password)
            ON CONFLICT (email) DO NOTHING RETURNING {public_fields}
        """), params).mappings().first()
        if not user:
            raise HTTPException(409, "Эта почта уже зарегистрирована")
        return session(response, user, db)


@app.post("/api/auth/login")
def login(data: Credentials, response: Response):
    with engine.connect() as db:
        user = db.execute(text("SELECT * FROM users WHERE email=:email"),
                          dict(email=clean(data.email).lower())).mappings().first()
    if user:
        try:
            hasher.verify(user["password_hash"], data.password)
            with engine.begin() as db:
                return session(response,user,db)
        except VerificationError:
            pass
    raise HTTPException(401, "Неверная почта или пароль")


@app.post("/api/auth/logout")
def logout(request: Request,response: Response):
    try:
        token = jwt.decode(request.cookies.get("sonora",""),secret,algorithms=["HS256"])
        with engine.begin() as db:
            db.execute(text("DELETE FROM sessions WHERE sid=:sid"),dict(sid=token.get("jti")))
    except jwt.InvalidTokenError:
        pass
    response.delete_cookie("sonora")
    return {"ok": True}


@app.get("/api/me")
def profile(user=Depends(optional_user)):
    return dict(user) if user else None


@app.patch("/api/me")
def change_name(data: Profile, user=Depends(current_user)):
    user["name"] = clean(data.name)
    with engine.begin() as db:
        db.execute(text("UPDATE users SET name=:name WHERE id=:id"), user)
    return user


@app.get("/api/tracks")
def tracks(q: str = "", genre_id: int | None = None):
    with engine.connect() as db:
        rows = db.execute(text("""
            SELECT t.id, t.title, a.name AS artist, g.name AS genre, t.duration_sec,
                   t.audio_path, t.cover_path, t.album_url, g.id AS genre_id
            FROM tracks t JOIN artists a ON t.artist_id=a.id JOIN genres g ON t.genre_id=g.id
            WHERE t.visible AND t.genre_id=coalesce(:genre, t.genre_id) ORDER BY t.id DESC
        """), {"genre": genre_id}).mappings()
        # The local database uses the C locale. Python casefold handles Cyrillic too.
        return [dict(row) for row in rows if q.strip().casefold() in
                (row["title"] + " " + row["artist"]).casefold()]


@app.get("/api/genres")
def genres():
    with engine.connect() as db:
        return [dict(row) for row in db.execute(text("SELECT * FROM genres ORDER BY id")).mappings()]


def visible_track(db, track_id):
    path = db.scalar(text("SELECT audio_path FROM tracks WHERE id=:tid AND visible"), dict(tid=track_id))
    if not path:
        raise HTTPException(404, "Трек недоступен")
    return path


@app.get("/api/tracks/{track_id}/audio")
def audio(track_id: int):
    with engine.connect() as db:
        path = visible_track(db, track_id)
    if path.startswith("api/media/"):
        return RedirectResponse("/" + path)
    file = Path(__file__).parent / path
    if not re.fullmatch(r"audio/\d+\.mp3", path) or not file.is_file():
        raise HTTPException(404, "Нет аудиофайла")
    return FileResponse(file, media_type="audio/mpeg")


@app.get("/api/me/likes")
def likes(user=Depends(current_user)):
    with engine.connect() as db:
        return list(db.scalars(text("""
            SELECT track_id FROM likes JOIN tracks ON tracks.id=track_id
            WHERE user_id=:id AND visible ORDER BY likes.created_at DESC
        """), user))


@app.put("/api/me/likes/{track_id}")
def save_like(track_id: int, user=Depends(current_user)):
    with engine.begin() as db:
        visible_track(db, track_id)
        db.execute(text("INSERT INTO likes(user_id,track_id) VALUES (:uid,:tid) ON CONFLICT DO NOTHING"),
                   dict(uid=user["id"], tid=track_id))
    return {"ok": True}


@app.delete("/api/me/likes/{track_id}")
def remove_like(track_id: int, user=Depends(current_user)):
    with engine.begin() as db:
        db.execute(text("DELETE FROM likes WHERE user_id=:uid AND track_id=:tid"),
                   dict(uid=user["id"], tid=track_id))
    return {"ok": True}


class Listening(BaseModel):
    track_id: int


@app.post("/api/me/history")
def log_play(data: Listening, user=Depends(current_user)):
    with engine.begin() as db:
        visible_track(db, data.track_id)
        db.execute(text("INSERT INTO history(user_id,track_id) VALUES (:uid,:tid)"),
                   dict(uid=user["id"], tid=data.track_id))
    return {"ok": True}


@app.get("/api/me/history")
def history(user=Depends(current_user)):
    with engine.connect() as db:
        return list(db.scalars(text("""
            SELECT track_id FROM history JOIN tracks ON tracks.id=track_id WHERE user_id=:id AND visible
            GROUP BY track_id ORDER BY max(played_at) DESC LIMIT 20
        """), user))


class PlaylistChanges(BaseModel):
    title: str | None = Field(default=None,min_length=1,max_length=100)
    pinned: bool | None = None
    description: str | None = Field(default=None,max_length=500)

class PlaylistTitle(PlaylistChanges):
    title: str = Field(min_length=1,max_length=100)


def owner(db, pid, user):
    if not db.scalar(text("SELECT id FROM playlists WHERE id=:pid AND user_id=:uid FOR UPDATE"),
                     dict(pid=pid, uid=user["id"])):
        raise HTTPException(404, "Плейлист не найден")


def library(db, user, pid=None):
    rows = db.execute(text("""
        SELECT p.id,p.title,p.pinned,p.description,p.cover_path,ARRAY(
            SELECT pt.track_id FROM playlist_tracks pt JOIN tracks t ON t.id=pt.track_id
            WHERE pt.playlist_id=p.id AND t.visible ORDER BY pt.position NULLS LAST,pt.added_at, pt.track_id
        ) AS track_ids FROM playlists p WHERE p.user_id=:uid AND p.id=coalesce(:pid,p.id)
        ORDER BY p.pinned DESC,p.id DESC
    """), dict(uid=user["id"], pid=pid)).mappings()
    items = [dict(row) for row in rows]
    if pid is None:
        return items
    if not items:
        raise HTTPException(404, "Плейлист не найден")
    return items[0]


@app.get("/api/playlists")
def playlists(user=Depends(current_user)):
    with engine.connect() as db:
        return library(db, user)


@app.get("/api/playlists/{pid}")
def playlist(pid: int, user=Depends(current_user)):
    with engine.connect() as db:
        return library(db, user, pid)


@app.post("/api/playlists")
def create_playlist(data: PlaylistTitle, user=Depends(current_user)):
    with engine.begin() as db:
        pid = db.scalar(text("INSERT INTO playlists(user_id,title,description,pinned) VALUES (:uid,:title,:descr,:pin) RETURNING id"),
                        dict(uid=user["id"], title=clean(data.title),descr=data.description or "",pin=bool(data.pinned)))
        return library(db, user, pid)


@app.patch("/api/playlists/{pid}")
def rename_playlist(pid: int, data: PlaylistChanges, user=Depends(current_user)):
    with engine.begin() as db:
        owner(db, pid, user)
        db.execute(text("""UPDATE playlists SET title=coalesce(:title,title),
            description=coalesce(:description,description), pinned=coalesce(:pinned,pinned)
            WHERE id=:pid"""),dict(pid=pid,title=clean(data.title) if data.title is not None else None,
            description=data.description,pinned=data.pinned))
        return library(db, user, pid)


@app.delete("/api/playlists/{pid}")
def delete_playlist(pid: int, user=Depends(current_user)):
    with engine.begin() as db:
        owner(db, pid, user)
        db.execute(text("DELETE FROM playlists WHERE id=:pid"), dict(pid=pid))
    return {"ok": True}


@app.put("/api/playlists/{pid}/tracks/{track_id}")
def add_track(pid: int, track_id: int, user=Depends(current_user)):
    with engine.begin() as db:
        owner(db, pid, user)
        visible_track(db, track_id)
        db.execute(text("""
            INSERT INTO playlist_tracks(playlist_id,track_id) VALUES (:pid,:tid) ON CONFLICT DO NOTHING
        """), dict(pid=pid,tid=track_id))
        return library(db, user, pid)


@app.delete("/api/playlists/{pid}/tracks/{track_id}")
def remove_track(pid: int, track_id: int, user=Depends(current_user)):
    with engine.begin() as db:
        owner(db, pid, user)
        db.execute(text("DELETE FROM playlist_tracks WHERE playlist_id=:pid AND track_id=:tid"),
                   dict(pid=pid,tid=track_id))
        return library(db, user, pid)


register_admin(app, engine, current_user)


from backend.monitor import register as register_monitor
register_monitor(app, engine, secret, current_user)

from backend.stats import register_stats
register_stats(app, engine, current_user)

@app.get("/api/popular")
def popular():
    with engine.connect() as db:
        return list(db.scalars(text("""
            SELECT track_id FROM history JOIN tracks ON tracks.id=track_id
            WHERE visible GROUP BY track_id ORDER BY count(*) DESC,max(played_at) DESC, track_id
        """)))


from backend.atmosphere import register_atmosphere
register_atmosphere(app,engine,current_user,optional_user,visible_track,owner,library)
