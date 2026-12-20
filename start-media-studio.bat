@echo off
cd /d "%~dp0"
start http://localhost:8777
python scripts\media_studio.py
pause
