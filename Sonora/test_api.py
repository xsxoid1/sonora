r"""Run from the repository root with .venv\Scripts\python test_api.py."""
import tempfile
import os
import subprocess
import sys
import uuid
from pathlib import Path
from sqlalchemy import text
from fastapi.testclient import TestClient

schema = "test_" + uuid.uuid4().hex
os.environ["PGOPTIONS"] = "-c search_path=" + schema
from backend.main import app, engine


def check():
    with engine.begin() as conn:
        assert conn.scalar(text("select current_schema()")) == schema
    a = TestClient(app, base_url="http://localhost:8011")
    b = TestClient(app, base_url="http://localhost:8011")
    assert any("soundcloud.com" in t["audio_path"] for t in a.get("/api/tracks").json())
    with engine.begin() as conn:
        conn.execute(text("UPDATE tracks SET visible=false WHERE source LIKE 'SoundCloud:%'"))
    payload=(bytes.fromhex("fffb9000")+bytes(413))*100
    with engine.begin() as conn:
        conn.execute(text("INSERT INTO artists(name) VALUES ('Test')"))
        for i in range(12):
            name=uuid.uuid4().hex+".mp3"
            (admin.STORAGE/name).write_bytes(payload)
            conn.execute(text("""INSERT INTO tracks(title,artist_id,genre_id,audio_path,source,duration_sec)
             VALUES ('test',(SELECT min(id) FROM artists),(SELECT min(id) FROM genres),:path,'test',3)"""),{"path":"api/media/"+name})
    tracks = a.get("/api/tracks").json()
    for t in tracks:
        r = a.get(f"/api/tracks/{t['id']}/audio", headers={"Range":"bytes=0-63"})
        assert r.status_code == 206 and len(r.content) == 64
    tid = tracks[0]["id"]
    assert a.get("/api/playlists").status_code == 401
    users = [dict(name="Слушатель", email=f"user{i}@example.org", password=uuid.uuid4().hex) for i in range(2)]
    for client, user in zip([a,b],users):
        assert client.post("/api/auth/register",json=user).is_success
        assert client.get("/api/me").json()["role"] == "listener"
    assert b.post("/api/auth/register",json=users[0]).is_error
    assert a.patch("/api/me",json={"name":"Вега"}).is_success
    assert a.get("/api/admin/tracks").status_code == 403
    for _ in range(2):
        assert a.put(f"/api/me/likes/{tid}").is_success
    assert a.get("/api/me/likes").json() == [tid]
    assert b.get("/api/me/likes").json() == []
    assert a.post("/api/me/history",json={"track_id":tid}).is_success
    assert tid in a.get("/api/me/history").json()
    wave = a.get("/api/wave").json()
    assert wave and tid not in wave and len(wave)==len(set(wave))
    assert next(t["genre"] for t in tracks if t["id"]==wave[0])==tracks[0]["genre"]
    song=tracks[1]["id"]
    assert a.post("/api/me/listen",json={"track_id":tid,"seconds":15}).is_success
    week=a.get("/api/me/week").json()
    assert week["seconds"]==15 and week["plays"]==1 and week["likes"]==1
    assert a.get("/api/me/mixes").json()["repeat"]==[tid]
    assert a.put(f"/api/me/dislikes/{song}").is_success
    assert song not in a.get("/api/wave?mode=known&source=local").json()
    assert a.delete(f"/api/me/dislikes/{song}").is_success
    album=a.get("/api/albums").json()[0]
    assert a.put("/api/me/albums",json={"value":album["url"]}).is_success
    assert a.put("/api/me/artists",json={"value":album["artists"][0]}).is_success
    assert a.get("/api/me/library").json()["albums"]==[album["url"]]
    assert a.get("/api/artists/followers").json()[album["artists"][0]]==1
    pid = a.post("/api/playlists",json={"title":"В дорогу"}).json()["id"]
    url = f"/api/playlists/{pid}"
    for _ in range(2):
        assert a.put(f"{url}/tracks/{tid}").is_success
    assert a.get("/api/playlists").json()[0]["track_ids"] == [tid]
    assert a.patch(url,json={"description":"hello","pinned":True}).json()["pinned"]
    assert a.put(f"{url}/tracks/{song}").is_success
    assert a.put(url+"/order",json={"track_ids":[song,tid]}).json()["track_ids"]==[song,tid]
    from PIL import Image
    from io import BytesIO
    cover=BytesIO()
    Image.new("RGB",(2,2)).save(cover,format="PNG")
    art=a.post(url+"/cover",files={"cover":("album.png",cover.getvalue(),"image/png")}).json()["cover_path"]
    assert a.get("/"+art).is_success and b.get("/"+art).status_code==404
    assert b.delete(url).status_code in (403,404)
    assert b.put(f"{url}/tracks/{tid}").status_code in (403,404)
    assert a.patch(url,json={"title":"Вечер"}).is_success
    assert a.delete(f"{url}/tracks/{tid}").is_success
    assert a.delete(url).is_success
    assert a.post("/api/auth/logout").is_success
    assert a.get("/api/me").json() is None
    with engine.begin() as c:
        c.execute(text("update users set role='admin' where email=:email"),{"email":users[0]["email"]})
    assert a.post("/api/auth/login",json=users[0]).is_success
    assert a.get("/api/admin/tracks").is_success
    assert b.get("/api/admin/monitor").status_code == 403
    monitor = a.get("/api/admin/monitor").json()
    assert monitor["analytics"]["plays"]==1
    listener=b.get("/api/me").json()["id"]
    assert a.patch(f"/api/admin/users/{listener}",json={"blocked":True}).is_success
    assert b.get("/api/me").json() is None
    assert b.post("/api/auth/login",json=users[1]).status_code==403
    assert a.patch(f"/api/admin/users/{listener}",json={"blocked":False}).is_success
    assert b.post("/api/auth/login",json=users[1]).is_success
    assert len(monitor["users"]) == 2 and monitor["users"][0]["joined"]
    assert all("password" not in str(x) for x in monitor["events"])
    assert a.get("/api/admin/monitor?errors=true").json()["events"]
    data = dict(title="Проверка",artist="Тест",genre="Эмбиент")
    assert a.post("/api/admin/tracks",data=data,files={"audio":("x.mp3",b"bad","audio/mpeg")}).is_error

    result = a.post("/api/admin/tracks",data=data,files={"audio":("sample.mp3",payload,"audio/mpeg")})
    assert result.is_success, result.text
    new_id = result.json()["id"]
    path = f"/api/tracks/{new_id}/audio"
    assert b.get(path).content == payload
    for visible in (False,True):
        assert a.patch(f"/api/admin/tracks/{new_id}",json=dict(visible=visible)).is_success
        assert b.get(path).is_success == visible
    print("PASS: range, auth, privacy, profile, likes, history, wave, playlists, admin, upload, visibility")


if __name__ == "__main__":
    with engine.begin() as c:
        c.execute(text(f"CREATE SCHEMA {schema}"))
    try:
        subprocess.run([sys.executable,"-m","alembic","upgrade","head"],check=True)
        from backend import admin
        with tempfile.TemporaryDirectory() as folder:
            admin.STORAGE = Path(folder)
            check()
            import backup
            backup.storage=admin.STORAGE
            backup.backups=Path(folder)/"Backups"
            saved=backup.export()
            with engine.begin() as c:
                c.execute(text("DELETE FROM users"))
            backup.restore(saved)
            with engine.connect() as c:
                assert c.scalar(text("select count(*) from users"))==2
            print("PASS: restore, library, sessions, playlists, week and mixes")
    finally:
        with engine.begin() as c:
            c.execute(text(f"DROP SCHEMA {schema} CASCADE"))




