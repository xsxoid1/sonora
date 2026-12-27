from pathlib import Path
import os, subprocess, sys, socket

root = Path(__file__).resolve().parents[1]
os.chdir(root)
data = root / "data"
ctl = root / "native/bin/pg_ctl.exe"
def run(*args, check=True):
    return subprocess.run([ctl, "-D", data, *args], check=check)

if not (data / "PG_VERSION").is_file():
    sys.exit("Missing data folder. Copy the complete Sonora directory.")
running = run("status", check=False).returncode == 0
if "stop" in sys.argv:
    if running:
        run("stop","-m","fast","-w")
    sys.exit()
if not running:
    with socket.socket() as sock:
        if sock.connect_ex(("127.0.0.1",55432)) == 0:
            sys.exit("Port 55432 is busy. Stop the other Sonora database first.")
    run("start","-w","-t","120","-l","postgres.log","-o","-p 55432 -h 127.0.0.1")
subprocess.run([sys.executable,"-m","alembic","upgrade","head"],check=True)
