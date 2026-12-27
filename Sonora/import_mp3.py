"""Batch import local MP3 files into a running Sonora server."""
import csv
import getpass
import json
import re
import sys
import unicodedata
from pathlib import Path
import httpx
from mutagen import File

def norm(value):
    return re.sub(r'[\W_]+','',unicodedata.normalize("NFKC",value).casefold().replace("ё","е"))

def base(value):
    return norm(re.split(r'\s*[\[(]?\b(?:feat|ft)\.?\s+',value,flags=re.I)[0])

catalog=json.loads(Path("frontend/releases.json").read_text(encoding="utf-8-sig"))
songs=[(a["artists"],a["title"],title) for a in catalog for title in a["songs"]]

def match(path,tags):
    title=tags.get("title",[""])[0]
    artist=" ".join(tags.get("artist",[])+tags.get("albumartist",[]))
    album=norm(tags.get("album",[""])[0])
    stem=re.sub(r'^\s*\d{1,3}[ ._-]+','',path.stem)
    options={norm(title)} if title else {norm(path.stem),norm(stem)}
    found=[]
    for names,release,track in songs:
        artists=list(map(norm,names))
        source=norm(artist) if artist else norm(" ".join(path.parts[-3:]))
        if not any(n in source for n in artists): continue
        keys=set(options)
        if not title:
            for n in artists+[norm(" ".join(names)),norm(" ".join(reversed(names)))]:
                keys.update([norm(stem).removeprefix(n),norm(stem).removesuffix(n)])
        if norm(track) not in keys and (not base(track) or base(track) not in keys):continue
        if album and album!=norm(release) and album!=norm(re.sub(r' - (EP|Single)$','',release)):continue
        found.append((" & ".join(names),release,track))
    return found

def run(folder,client):
    response=client.get("/api/admin/tracks")
    response.raise_for_status()
    known={(x["artist"],x["title"]) for x in response.json()["tracks"] if not x.get("source","").startswith("SoundCloud:")}
    with open("import-report.csv","w",encoding="utf-8-sig",newline="") as out:
        report=csv.writer(out,delimiter=";")
        report.writerow(["Файл","Исполнитель","Альбом","Трек","Итог"])
        count=0
        for path in folder.rglob("*"):
            if not path.is_file() or path.suffix.casefold()!=".mp3":continue
            row=("","","")
            try:
                if path.stat().st_size>20*1024**2:raise ValueError("Больше 20 МБ")
                matches=match(path,File(path,easy=True).tags or {})
                if len(matches)!=1:
                    status="Несколько совпадений" if matches else "Нет совпадения"
                else:
                    row=matches[0]
                    artist,album,title=row
                    if (artist,title) in known:
                        status="Уже в базе"
                    else:
                        with path.open("rb") as f:
                            result=client.post("/api/admin/tracks",data=dict(title=title,artist=artist,genre="Хип-хоп"),files={"audio":("track.mp3",f,"audio/mpeg")})
                        result.raise_for_status()
                        count+=1
                        known.add((artist,title))
                        status="Добавлено"
            except Exception as exc:
                status="Ошибка: "+str(exc).splitlines()[0]
            report.writerow([("'"+v if v.startswith(("=","+","-","@")) else v) for v in (str(path.relative_to(folder)),*row,status)])
            out.flush()
    return count

if __name__=="__main__":
    folder=Path(input("Папка с MP3 (Enter = Music): ").strip().strip('"') or "Music")
    if not folder.is_dir():sys.exit("Папка не найдена")
    with httpx.Client(base_url="http://127.0.0.1:8022",timeout=60,trust_env=False) as client:
        try:
            r=client.post("/api/auth/login",json=dict(email=input("Почта администратора: ").strip(),password=getpass.getpass("Пароль: ")))
            if not r.is_success or r.json()["role"]!="admin":sys.exit("Нужна учётная запись администратора")
            print("Добавлено:",run(folder,client)," • Отчёт: import-report.csv")
        except httpx.HTTPError as e:
            sys.exit("Проверьте запуск START.cmd и подключение к Sonora. "+str(e))



