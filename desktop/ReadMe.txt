PocketLab for Windows x64 | Desktop 0.7.1

Run this installer again to update, repair or uninstall PocketLab.
Update applies the bundled version and checks your runtimes.
Repair reinstalls required packages and may need several GB of downloads.
Uninstall removes the managed environments and keeps settings, phone pairing
and workspace files. Forget your phone before uninstalling to revoke access.

Close any other copy of PocketLab, then use the PocketLab shortcut.
The PC runs one Python session at a time. Keep the console open.
To connect the Android app, use Runtime > Pair phone on a trusted network.
Anyone with the QR code can run Python as your Windows user. Keep it private.

This installation has its own workspace. Open an existing .ipynb file
using File > Open, then save a copy to the PC. The original folder stays
where it was. Copy supporting datasets to the new workspace as needed.

Initial setup needs PyPI and the PyTorch wheel index.
uv finds or downloads Python 3.11 and prepares separate environments for
the server, CPU and optional CUDA / DirectML. Managed notebook runtimes include OpenML,
NumPy, pandas, Matplotlib, SciPy, scikit-learn, PyTorch and torchvision.
No account, API key or dataset is required for local notebook execution.

Choose Runtime > Change runtime type or click the device status.
Select CUDA to check a compatible NVIDIA GPU. Verify-RTX.bat writes a
shareable hardware test to workspace after a successful calculation.
Install Ollama separately. To enforce local-only AI, exit its tray app
and use Start > PocketLab > Launch Local AI. Open Assistant > Models to
download or select a model. A download needs internet access.
Use the sliders in Assistant to adjust reply length and memory retention.
The existing Android 0.4.0 companion loads the new UI from the PC.
See Windows-Guide.md for project, SSH and container commands.

Example cell to fetch the public Iris data when you choose to run it

import openml
iris = openml.datasets.get_dataset(61)
X, y, _, _ = iris.get_data(target=iris.default_target_attribute)
print(X.shape)

For setup failures, check Setup.log beside this file. Check your internet
connection, AMD driver and Microsoft Visual C++ x64 runtime if DLL loading
fails. Close PocketLab before running the installer again.
The uninstaller keeps your workspace, configuration, shared Python installs
and download caches. Export notebooks before removing your own files.
