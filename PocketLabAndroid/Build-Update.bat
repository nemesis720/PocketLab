@echo off
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%~dp0" || exit /b 1
title PocketLab Android Update
set "LOG=%CD%\PocketLab-build.log"
echo PocketLab Android debug build >"%LOG%"
if not exist "gradlew.bat" goto incomplete
if not exist "gradle\wrapper\gradle-wrapper.jar" goto incomplete
if not defined ANDROID_HOME if defined ANDROID_SDK_ROOT set "ANDROID_HOME=%ANDROID_SDK_ROOT%"
if not defined ANDROID_HOME if exist "%LOCALAPPDATA%\Android\Sdk" set "ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk"
set "PLJDK="
if defined JAVA_HOME call :check "%JAVA_HOME%"
call :check "%ProgramFiles%\Android\Android Studio\jbr"
for /d %%D in ("%USERPROFILE%\.jdks\*" "%USERPROFILE%\.gradle\jdks\*" "%LOCALAPPDATA%\PocketLab\BuildJDK\*" "%ProgramFiles%\Java\*" "%ProgramFiles%\Eclipse Adoptium\*" "%ProgramFiles%\Microsoft\jdk*" "%ProgramFiles%\Amazon Corretto\*" "%ProgramFiles%\Zulu\*") do call :check "%%~fD"
for /f "delims=" %%J in ('where.exe javac.exe 2^>nul') do call :check "%%~dpJ.."
if defined PLJDK goto build
echo Gradle 8.11.1 needs a compatible JDK. Java 25 will not work here.
echo An isolated JDK download will not change your system Java.
choice /c YN /m "Download Eclipse Temurin JDK 21 for Windows x64 into your user folder"
if errorlevel 2 goto missing
echo Downloading and verifying JDK 21. This can take several minutes.
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; $root=Join-Path $env:LOCALAPPDATA 'PocketLab\BuildJDK'; $tmp=Join-Path $env:TEMP ([guid]::NewGuid().ToString()+'.zip'); try { $r=Invoke-RestMethod 'https://api.adoptium.net/v3/assets/latest/21/hotspot?architecture=x64&image_type=jdk&os=windows&vendor=eclipse'; $p=$r[0].binary.package; if(!$p.link.StartsWith('https://github.com/adoptium/temurin21-binaries/') -or $p.checksum.Length -ne 64){throw 'Unexpected JDK download'}; $ProgressPreference='SilentlyContinue'; Invoke-WebRequest -UseBasicParsing $p.link -OutFile $tmp; if((Get-FileHash -Algorithm SHA256 $tmp).Hash -ne $p.checksum){throw 'JDK checksum mismatch'}; Expand-Archive -Path $tmp -DestinationPath $root -Force } finally {Remove-Item -LiteralPath $tmp -ErrorAction SilentlyContinue}" >>"%LOG%" 2>&1
if errorlevel 1 goto fail
for /d %%D in ("%LOCALAPPDATA%\PocketLab\BuildJDK\*") do call :check "%%~fD"
if not defined PLJDK goto missing
:build
set "JAVA_HOME=%PLJDK%"
set "PATH=%JAVA_HOME%\bin;%PATH%"
echo Using "%JAVA_HOME%"
"%JAVA_HOME%\bin\java.exe" -version >>"%LOG%" 2>&1
echo Building the update. Progress is recorded in PocketLab-build.log.
call gradlew.bat --no-daemon --console=plain --stacktrace "-Dorg.gradle.java.home=%JAVA_HOME%" :app:assembleDebug >>"%LOG%" 2>&1
if errorlevel 1 goto fail
if not exist "app\build\outputs\apk\debug\app-debug.apk" goto fail
copy /y "app\build\outputs\apk\debug\app-debug.apk" "PocketLab-Update-0.3.0.apk" >>"%LOG%" 2>&1
if errorlevel 1 goto fail
echo Ready. Transfer PocketLab-Update-0.3.0.apk to your phone.
start "" explorer.exe /select,"%CD%\PocketLab-Update-0.3.0.apk"
pause
exit /b 0
:check
if defined PLJDK exit /b 0
if not exist "%~f1\bin\javac.exe" exit /b 0
if not exist "%~f1\release" exit /b 0
for /f "tokens=1,2 delims==" %%V in ('findstr /b "JAVA_VERSION=" "%~f1\release"') do for /f "tokens=1 delims=." %%M in ("%%~W") do if "%%M"=="17" set "PLJDK=%~f1"
for /f "tokens=1,2 delims==" %%V in ('findstr /b "JAVA_VERSION=" "%~f1\release"') do for /f "tokens=1 delims=." %%M in ("%%~W") do if "%%M"=="21" set "PLJDK=%~f1"
exit /b 0
:incomplete
echo Extract the full Android project before running the script. >>"%LOG%"
goto fail
:missing
echo Select JDK 17 or 21 in Android Studio or install one and run again. >>"%LOG%"
:fail
echo See "%LOG%" for details.
start "" notepad.exe "%LOG%"
pause
exit /b 1
