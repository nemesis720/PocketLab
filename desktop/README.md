# PocketLab desktop source and Windows installer 0.6.5

Run the installer again to update, repair or uninstall. Update checks existing runtimes first. Repair installs the bundled files and reinstalls the required packages. Uninstall removes managed environments including extra packages. It preserves settings, workspace and pairing. Revoke phone access before uninstalling if needed.

## Rebuild on Windows

1. Clone the repository or extract the entire ZIP to a writable folder.
2. Install [NSIS](https://nsis.sourceforge.io/Download). This build used NSIS 3.11.
3. Double-click Build.bat. It uses Windows PowerShell to download uv from PyPI on the first build and checks the SHA-256 of the download and executable. If you already have the matching uv.exe, place it beside Build.bat.
4. Find PocketLab-Setup-0.6.5.exe beside setup.nsi. The generated installer is unsigned.

Building does not require Python. Running the installer requires internet for Python and the libraries. Close the running PC app before installing a new build. The installer targets the same per-user folder as 0.6.1.

## Where to edit

- PocketLab/index.html and ui.js contain the editor, menus, runtime panel and mobile controls.
- PocketLab/app.py handles the notebook server. wireless.py handles pairing and HTTPS.
- PocketLab/worker.py runs Python cells. notebook_pdf.py exports notebooks.
- PocketLab/runtimes.json sets default environments and the DirectML adapter. Setup keeps an existing config and looks for a Radeon 7600.
- PocketLab/requirements.txt lists server packages. notebook.in is installed as cpu.in. gpu.in adds DirectML. Both use NumPy 1.26.4 and PyArrow 17.0.0. Other package ranges can resolve to newer versions during installation.
- prepare.py creates and checks runtimes. setup.nsi packages the files, sets up shortcuts and defines uninstall behavior.
- Start.bat is the launcher copied into the installed app folder. Use it there after setup.
- ReadMe.txt is the installed user guide, including an OpenML example.

## Installer dependency

uv.exe is the Windows x64 package manager from the uv 0.13.15 wheel on PyPI. LICENSE-APACHE and LICENSE-MIT apply to uv. Its SHA-256 is 45c687af6312f73abf226c5ac9f5cb982511106ffd129e1116126db670feb607.

No personal notebooks, paired-device keys, Python environments or Android signing keys are included.
