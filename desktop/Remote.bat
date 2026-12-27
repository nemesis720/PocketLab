@echo off
setlocal DisableDelayedExpansion
cd /d "%~dp0" || exit /b 1
echo Once connected, open http://127.0.0.1:8765 in a separate browser profile.
echo Enter a trusted SSH host alias or user@host. Confirm the server fingerprint with its owner.
set /p "PL_TARGET=SSH destination: "
powershell.exe -NoProfile -Command "if ($env:PL_TARGET -notmatch '^[a-zA-Z0-9_][a-zA-Z0-9_.@-]*$') {exit 1}; ssh.exe -o ExitOnForwardFailure=yes -N -L 127.0.0.1:8765:127.0.0.1:8765 $env:PL_TARGET; exit $LASTEXITCODE"
if errorlevel 1 echo Tunnel failed. Close local PocketLab and check your SSH destination.
pause
