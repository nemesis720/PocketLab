@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set "WHEEL=https://files.pythonhosted.org/packages/c6/3b/0c1e2fe29bb0d87f6ba80b278c70f1d6b773646b548c56e8c99c5e48ac4c/uv-0.13.15-py3-none-win_amd64.whl"
set "WHEEL_HASH=6183584b554ee33119f58fde4fb7b30bbabc31515a8b4f6bcc7933dc9810c97b"
set "UV_HASH=45c687af6312f73abf226c5ac9f5cb982511106ffd129e1116126db670feb607"
powershell.exe -NoProfile -Command ^
  "$ErrorActionPreference='Stop';" ^
  "if(Test-Path -LiteralPath './uv.exe'){if((Get-FileHash './uv.exe').Hash -ne $env:UV_HASH){throw 'Unexpected desktop/uv.exe. Move it aside and retry.'}; exit 0};" ^
  "$dir=Join-Path $env:TEMP ([guid]::NewGuid().ToString()); New-Item -ItemType Directory -Path $dir | Out-Null;" ^
  "try { $zip=Join-Path $dir 'uv.zip'; Write-Host 'Downloading uv 0.13.15 from PyPI...';" ^
  "Invoke-WebRequest -UseBasicParsing -Uri $env:WHEEL -OutFile $zip;" ^
  "if((Get-FileHash -LiteralPath $zip).Hash -ne $env:WHEEL_HASH){throw 'Wheel checksum failed'};" ^
  "Expand-Archive -LiteralPath $zip -DestinationPath $dir;" ^
  "$exe=Join-Path $dir 'uv-0.13.15.data/scripts/uv.exe';" ^
  "if((Get-FileHash -LiteralPath $exe).Hash -ne $env:UV_HASH){throw 'uv.exe checksum failed'};" ^
  "Move-Item -LiteralPath $exe -Destination './uv.exe' } finally { Remove-Item -LiteralPath $dir -Recurse -Force }"
exit /b %errorlevel%
