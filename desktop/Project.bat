@echo off
setlocal DisableDelayedExpansion
cd /d "%~dp0" || exit /b 1
".venv\Scripts\python.exe" projects.py %*
exit /b %errorlevel%
