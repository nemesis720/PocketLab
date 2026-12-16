@echo off
setlocal EnableExtensions DisableDelayedExpansion
title PocketLab - Android USB connection
set "ADB=adb.exe"
if exist "%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe" set "ADB=%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe"
if exist "%ANDROID_HOME%\platform-tools\adb.exe" set "ADB=%ANDROID_HOME%\platform-tools\adb.exe"
if exist "%ANDROID_SDK_ROOT%\platform-tools\adb.exe" set "ADB=%ANDROID_SDK_ROOT%\platform-tools\adb.exe"
if exist "%~dp0platform-tools\adb.exe" set "ADB=%~dp0platform-tools\adb.exe"
"%ADB%" version >nul 2>&1
if errorlevel 1 goto missing
echo Start your existing PocketLab server with Start.bat. Unlock the phone and approve USB debugging.
"%ADB%" devices
if /i "%~1"=="install" call :install
if errorlevel 1 goto failed
"%ADB%" -d reverse tcp:8765 tcp:8765
if errorlevel 1 goto failed
echo Connected. Open PocketLab on your phone. Keep this window open.
echo Press any key here to disconnect.
pause >nul
"%ADB%" -d reverse --remove tcp:8765
exit /b
:missing
echo Install Android SDK Platform-Tools or set ANDROID_HOME to the Android SDK folder.
pause
exit /b 1
:failed
echo Connect one Android phone with a USB data cable. Check USB debugging and driver.
echo Approve the PC on the phone, then try again.
pause
exit /b 1

:install
if not exist "%~dp0PocketLab-Update-0.3.0.apk" (
    echo The APK must be beside Install-USB.bat.
    exit /b 1
)
"%ADB%" -d install -r "%~dp0PocketLab-Update-0.3.0.apk"
if errorlevel 1 exit /b 1
exit /b 0
