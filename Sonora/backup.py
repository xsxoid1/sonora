"""Export and restore Sonora data locally, excluding live session credentials."""
from datetime import datetime
import os
from pathlib import Path
import re
import shutil
import sys
import zipfile

from backend.main import engine


TABLES = ("artists","genres","albums","users","tracks","likes","history","playlists",
          "playlist_tracks","events","saved_albums","subscriptions","dislikes","listening_time")
SEQUENCES = ("artists","genres","users","tracks","history","playlists","events")
MEDIA = re.compile(r"[a-f0-9]{32}\.(mp3|jpg)")
storage = Path("storage")
backups = Path("Backups")


def export():
    backups.mkdir(exist_ok=True)
    file = backups / datetime.now().strftime("Sonora-%Y%m%d-%H%M%S-%f.zip")
    partial = file.with_suffix(".partial")
    with engine.begin() as conn, zipfile.ZipFile(partial,"x",compression=zipfile.ZIP_DEFLATED) as z:
        with conn.connection.driver_connection.cursor() as c:
            c.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
            version = c.execute("SELECT version_num FROM alembic_version").fetchone()[0]
            z.writestr("version",version)
            for table in TABLES:
                with z.open(table+".csv","w",force_zip64=True) as f, c.copy(f"COPY {table} TO STDOUT WITH (FORMAT CSV)") as copy:
                    for block in copy:
                        f.write(block)
            for path in storage.glob("*"):
                if MEDIA.fullmatch(path.name) and path.is_file() and not path.is_symlink():
                    z.write(path,"storage/"+path.name,compress_type=zipfile.ZIP_STORED)
    partial.rename(file)
    print("Копия сохранена:",file.resolve())
    return file


def restore(file):
    storage.mkdir(exist_ok=True)
    with zipfile.ZipFile(file) as z, engine.begin() as conn:
        with conn.connection.driver_connection.cursor() as c:
            version = c.execute("SELECT version_num FROM alembic_version").fetchone()[0]
            if z.read("version").decode()!=version:
                raise ValueError("Разные версии базы данных")
            if z.testzip():
                raise ValueError("Архив повреждён")
            c.execute("SET LOCAL lock_timeout='3s'")
            c.execute("TRUNCATE sessions,"+",".join(TABLES)+" RESTART IDENTITY")
            for table in TABLES:
                with z.open(table+".csv") as f, c.copy(f"COPY {table} FROM STDIN WITH (FORMAT CSV)") as copy:
                    while block:=f.read(1024*1024):
                        copy.write(block)
            for table in SEQUENCES:
                c.execute(f"SELECT setval(pg_get_serial_sequence('{table}','id'), coalesce(max(id),0)+1,false) FROM {table}")
            for item in z.infolist():
                name = item.filename.removeprefix("storage/")
                if not item.filename.startswith("storage/") or not MEDIA.fullmatch(name):
                    continue
                target=storage/name
                if target.is_symlink():
                    raise ValueError("Недопустимый путь")
                if target.exists():
                    with z.open(item) as a,target.open("rb") as b:
                        while block:=a.read(1024*1024):
                            if b.read(len(block))!=block:
                                raise ValueError(f"Файлы с одним именем различаются: {target}")
                        if b.read(1):
                            raise ValueError("Конфликт файлов")
                    continue
                with z.open(item) as src,target.open("xb") as dst:
                    shutil.copyfileobj(src,dst)
    print("Восстановление завершено. Запустите Sonora и войдите заново.")


if __name__=="__main__":
    print("Копия содержит личные данные и хеши паролей. Не публикуйте её.")
    if "--restore" in sys.argv:
        file=Path(input("Путь к доверенному ZIP из папки Backups: ").strip().strip('"'))
        if not file.is_file():
            raise SystemExit("Файл не найден")
        print("Закройте Sonora, оставьте PostgreSQL запущенным. Текущие записи будут заменены.")
        if input("Введите RESTORE для подтверждения: ").strip()!="RESTORE":
            raise SystemExit("Отменено")
        export()
        restore(file)
    else:
        export()
