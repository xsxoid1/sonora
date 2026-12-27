@echo off
cd /d "%~dp0"
runtime\python.exe backend/db.py && runtime\python.exe backup.py --restore
pause
