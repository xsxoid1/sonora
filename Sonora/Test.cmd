@echo off
cd /d "%~dp0"
runtime\python.exe test_api.py
pause
