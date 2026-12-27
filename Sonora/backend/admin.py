"""Каталог администратора. Для выдачи прав запустите python -m backend.admin EMAIL."""
import argparse
import re
from io import BytesIO
from pathlib import Path
from uuid import uuid4

from fastapi import Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from mutagen.mp3 import MP3
from PIL import Image, ImageOps
from pydantic import BaseModel, StrictBool
from sqlalchemy import text

STORAGE = Path(__file__).resolve().parents[1] / "storage"
MB = 1024 * 1024


class Visibility(BaseModel):
    visible: StrictBool


def read_limited(file, limit):
    data = file.file.read(limit * MB + 1)
    if len(data) > limit * MB:
        raise HTTPException(413, f"Размер файла превышает {limit} МБ")
    return data


def prepare_cover(file):
    data = read_limited(file, 5)
    try:
        with Image.open(BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as img:
            if img.width * img.height > 16_000_000:
                raise ValueError()
            img.thumbnail((900, 900))
            result = BytesIO()
            ImageOps.exif_transpose(img).convert("RGB").save(result, "JPEG", quality=90)
            return result.getvalue()
    except (ValueError, OSError, Image.DecompressionBombError) as exc:
        raise HTTPException(400, "Нужна обложка JPEG, PNG или WebP до 16 мегапикселей") from exc


def register_admin(app, engine, current_user):
    def admin(user=Depends(current_user)):
        if user["role"] != "admin":
            raise HTTPException(403, "Требуются права администратора")

    @app.get("/api/admin/tracks", dependencies=[Depends(admin)])
    def catalog():
        with engine.connect() as conn:
            tracks = conn.execute(text("""
                SELECT t.id, t.title, t.visible, t.source, a.name AS artist, g.name AS genre
                FROM tracks t JOIN artists a ON a.id=t.artist_id JOIN genres g ON g.id=t.genre_id
                WHERE t.audio_path <> 'demo.mp3' ORDER BY t.id DESC
            """)).mappings()
            return {"tracks": [dict(row) for row in tracks],
                    "users": conn.scalar(text("SELECT count(*) FROM users"))}

    @app.patch("/api/admin/tracks/{track_id}", dependencies=[Depends(admin)])
    def change_visibility(track_id: int, data: Visibility):
        with engine.begin() as conn:
            changed = conn.execute(text("""
                UPDATE tracks SET visible=:visible WHERE id=:id AND audio_path <> 'demo.mp3'
            """), dict(id=track_id, visible=data.visible))
            if not changed.rowcount:
                raise HTTPException(404, "Трек не найден")
        return {"visible": data.visible}

    @app.post("/api/admin/tracks", status_code=201, dependencies=[Depends(admin)])
    def publish(title: str = Form(...), artist: str = Form(...), genre: str = Form(...),
                audio: UploadFile = File(...), cover: UploadFile | None = File(None)):
        title, artist, genre = (s.strip() for s in (title, artist, genre))
        if not all(0 < len(s) <= 120 and s.isprintable() for s in (title, artist, genre)):
            raise HTTPException(400, "Проверьте название, исполнителя и жанр")
        raw = read_limited(audio, 20)
        try:
            info = MP3(BytesIO(raw), ID3=None).info
            if info.layer != 3 or info.sketchy or info.length <= 0:
                raise ValueError()
            duration = max(1, round(info.length))
        except Exception as exc:
            raise HTTPException(400, "Не удалось прочитать аудиофайл MP3") from exc
        key = uuid4().hex
        files = {key + ".mp3": raw}
        if cover and cover.filename:
            files[key + ".jpg"] = prepare_cover(cover)
        STORAGE.mkdir(exist_ok=True)
        try:
            with engine.begin() as conn:
                for name, data in files.items():
                    (STORAGE / name).write_bytes(data)
                artist_id = conn.scalar(text("SELECT min(id) FROM artists WHERE name=:n"), {"n": artist})
                if artist_id is None:
                    artist_id = conn.scalar(text("INSERT INTO artists(name) VALUES (:n) RETURNING id"), {"n": artist})
                genre_id = conn.scalar(text("""
                    INSERT INTO genres(name) VALUES (:n)
                    ON CONFLICT(name) DO UPDATE SET name=excluded.name RETURNING id
                """), {"n": genre})
                track_id = conn.scalar(text("""
                    INSERT INTO tracks(title,artist_id,genre_id,audio_path,cover_path,source,duration_sec)
                    VALUES (:title,:artist,:genre,:audio,:cover,'Загрузка администратора',:duration)
                    RETURNING id
                """), dict(title=title, artist=artist_id, genre=genre_id, audio=f"api/media/{key}.mp3",
                           cover=f"api/media/{key}.jpg" if len(files)>1 else None, duration=duration))
                conn.execute(text("""UPDATE tracks SET album_url=(
                    SELECT url FROM albums WHERE array_to_string(artists,' & ')=:artist AND :song=ANY(songs)
                    ORDER BY released DESC LIMIT 1) WHERE id=:tid"""),dict(artist=artist,song=title,tid=track_id))
        except Exception:
            for name in files:
                (STORAGE / name).unlink(missing_ok=True)
            raise
        return {"id": track_id}

    @app.get("/api/media/{filename}")
    def media(filename: str):
        missing = HTTPException(404, "Файл недоступен")
        if not re.fullmatch(r"[a-f0-9]{32}\.(mp3|jpg)", filename):
            raise missing
        with engine.connect() as conn:
            if not conn.scalar(text("""
                SELECT 1 FROM tracks WHERE visible AND (audio_path=:p OR cover_path=:p)
            """), {"p": f"api/media/{filename}"}):
                raise missing
        path = STORAGE / filename
        if not path.is_file():
            raise missing
        return FileResponse(path, headers={"Cache-Control": "no-store"},
                            media_type="audio/mpeg" if filename.endswith(".mp3") else "image/jpeg")


if __name__ == "__main__":
    from backend.main import engine
    parser = argparse.ArgumentParser(description="Назначить администратора Sonora")
    parser.add_argument("email")
    args = parser.parse_args()
    with engine.begin() as db:
        if not db.execute(text("UPDATE users SET role='admin' WHERE email=:email"),
                          {"email": args.email.strip().lower()}).rowcount:
            parser.error("Сначала зарегистрируйте пользователя")
    print("Роль администратора назначена. Войдите в приложение заново.")

