# Windows build

For installation, optional services, troubleshooting and hardware checks see the [Windows guide](Windows-Guide.md).

1. Extract the full source ZIP or use your Git working tree on Windows x64.
2. Install [NSIS](https://nsis.sourceforge.io/Download) and double-click Build.bat. This release used NSIS 3.11. Windows PowerShell downloads uv 0.13.15 from PyPI when missing and verifies both the wheel and executable against the pinned SHA-256 values in Fetch-uv.bat.
3. Build.bat produces PocketLab-Setup-0.7.1.exe. Code signing is separate. Do not run Start.bat in the source directory. The installer assembles the app under the user's profile and places Start.bat alongside app.py.

## Source map

- PocketLab/app.py handles local HTTP, session lifecycle, file transfers, PC saves and model requests. PocketLab/wireless.py controls the optional phone TLS listener.
- PocketLab/index.html and ui.js contain the editor. The server embeds studio.css and assistant.css, then serves ui.js, studio.js and assistant.js as one script for the Android transport. The Assistant panel uses the same server routes on both devices.
- PocketLab/worker.py runs one persistent Python process. verify.py checks the backend and benchmarks matrix multiplication. hardware.py queries nvidia-smi independently of PyTorch.
- PocketLab/assistant.py supports Ollama and compatible local NVIDIA inference servers. PocketLab/projects.py handles Workbench archives, environment snapshots and opt-in containers.
- prepare.py provisions the server plus separate CPU, DirectML and CUDA environments. The installer renames notebook.in to cpu.in. gpu.in and cuda.in are separate to avoid overwriting the working DirectML stack.
- setup.nsi manages shortcuts and the per-user install, update, repair and uninstall flow. The Windows SDK is unnecessary to build the installer.

The uv Windows x64 executable has SHA-256 `45c687af6312f73abf226c5ac9f5cb982511106ffd129e1116126db670feb607`. LICENSE-APACHE and LICENSE-MIT in this directory are uv notices. The archive excludes binaries, user data, runtime folders, signing keys and private configuration.
