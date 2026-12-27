@echo off
setlocal DisableDelayedExpansion
cd /d "%~dp0" || exit /b 1
if not exist ".venv-cuda\Scripts\python.exe" (
  echo No managed CUDA runtime. Check the NVIDIA driver and Setup.log, then run Update.
  pause
  exit /b 1
)
if not exist workspace mkdir workspace
".venv-cuda\Scripts\python.exe" verify.py cuda >"workspace\RTX-check.tmp"
if errorlevel 1 (
  del /q "workspace\RTX-check.tmp" 2>nul
  echo CUDA did not pass. Do not use an old report.
  pause
  exit /b 1
)
move /y "workspace\RTX-check.tmp" "workspace\RTX-check.json" >nul
if errorlevel 1 (
  echo Could not save the new report. Check write permissions.
  pause
  exit /b 1
)
type "workspace\RTX-check.json"
echo Verified. Review workspace\RTX-check.json before sharing.
pause
