"""Single-origin local deployment of the React build and API."""
from pathlib import Path
from fastapi.staticfiles import StaticFiles
from backend.main import app

app.mount("/", StaticFiles(directory=Path(__file__).resolve().parents[1] / "frontend/dist", html=True))
