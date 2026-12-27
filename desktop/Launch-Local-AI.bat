@echo off
setlocal
set "OLLAMA_NO_CLOUD=1"
set "OLLAMA_HOST=127.0.0.1:11434"
echo Quit the Ollama tray app first. Keep this terminal open for local-only inference.
ollama.exe serve
if errorlevel 1 echo Install Ollama or close the existing server, then retry.
pause
