@echo off
setlocal DisableDelayedExpansion
cd /d "%~dp0" || exit /b 1
title PocketLab
echo Keep this window open while using PocketLab.
echo Open http://127.0.0.1:8765/ if the browser does not start.
".venv\Scripts\python.exe" app.py
if errorlevel 1 (
 echo Close other PocketLab sessions and try again. For missing libraries, run Setup again.
 pause
)
