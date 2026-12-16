@echo off
setlocal DisableDelayedExpansion
cd /d "%~dp0" || exit /b 1
call Fetch-uv.bat
if errorlevel 1 (
  echo Could not prepare uv.exe. Check the error above.
  pause
  exit /b 1
)
set "NSIS=%ProgramFiles(x86)%\NSIS\makensis.exe"
if not exist "%NSIS%" set "NSIS=%ProgramFiles%\NSIS\makensis.exe"
if not exist "%NSIS%" set "NSIS=makensis.exe"
"%NSIS%" setup.nsi
if errorlevel 1 (
  echo Build failed. Check that NSIS is installed and review the messages above.
  pause
  exit /b 1
)
echo Built PocketLab-Setup-0.6.5.exe
pause
