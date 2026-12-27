import sys, subprocess, webbrowser, threading, time, urllib.request
import uvicorn

if __name__=="__main__":
    def launch():
        for _ in range(35):
            try:
                with urllib.request.urlopen("http://127.0.0.1:8022/",timeout=1):
                    webbrowser.open("http://127.0.0.1:8022/")
                break
            except OSError:
                time.sleep(.4)
    subprocess.run([sys.executable,"backend/db.py"],check=True)
    if "admin" in sys.argv:
        subprocess.run([sys.executable,"-m","backend.admin",input("Sonora admin email: ").strip()],check=True)
    else:
        if "test" not in sys.argv:
            threading.Thread(target=launch,daemon=True).start()
        uvicorn.run("backend.site:app",host="127.0.0.1",port=8022,access_log=False)

