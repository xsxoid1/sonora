@echo off
cd /d "%~dp0"
runtime\python.exe backend/db.py stop
pause
