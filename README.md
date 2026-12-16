# PocketLab

Write Python on your Android phone and run it on your Windows PC. PocketLab uses your PC’s CPU or GPU over your home network. You can also work directly in the PC browser. No cloud account is needed.

![PocketLab notebook with a Hello World cell and a Python benchmark](docs/notebook.webp)

## PocketLab on Android

| Run Python cells | Open and save notebooks | Manage the runtime |
| :---: | :---: | :---: |
| ![Python version and execution time](docs/android-notebook.png) | ![File menu on Android](docs/android-files.png) | ![Runtime menu on Android](docs/android-runtime.png) |

## More screenshots

<details>
<summary><strong>Runtime and resource usage</strong></summary>

Choose between CPU and GPU, then check RAM, CPU load and GPU memory while your code runs.

![Runtime panel with CPU and DirectML options and PC resource monitors](docs/runtime.webp)

</details>

<details>
<summary><strong>Connect a phone over Wi-Fi</strong></summary>

On your PC, open **Runtime → Pair phone**. Scan the code with the Android app.

<p align="center">
  <img src="docs/pairing.webp" width="420" alt="Windows pairing dialog with the QR code hidden">
</p>

</details>

<details>
<summary><strong>Paired desktop and Android previews</strong></summary>

<p align="center">
  <img src="docs/PocketLab-Desktop.png" width="70%" alt="PocketLab pairing window on Windows">
  <img src="docs/PocketLab-Mobile.png" width="26%" alt="Choosing the GPU in the mobile editor">
</p>

*Desktop and mobile interface previews with sample data.*

</details>

## Try it

1. **Windows 0.6.5** — Install [NSIS](https://nsis.sourceforge.io/Download) on Windows x64. Run `desktop/Build.bat`, then open `desktop/PocketLab-Setup-0.6.5.exe`. Setup needs internet access and checks both the CPU and DirectML GPU environments. See the [Windows build guide](desktop/README.md).
2. **Android 0.3.0** — Open `PocketLabAndroid` in Android Studio with Android SDK 35 and JDK 17 or 21. Run `Build-Update.bat` in that folder. Install the resulting debug APK on your Android 8+ phone. See the [Android build guide](PocketLabAndroid/README.md).
3. **Pair** — Connect both devices to the same trusted network. Start PocketLab on Windows. Choose **Runtime → Pair phone → Show QR code**. Tap **Scan QR code** on your phone.
4. **Run a cell** — Try the example below on your phone. The result should show Windows and the Python environment on the PC.

```python
import platform
import sys

print(platform.system())
print(sys.executable)
```

> **Keep the QR code private.** Anyone who pairs can run Python and access files with your Windows permissions. Only pair your own phone. Never expose the server to the internet. [Pairing and access guide](PocketLabAndroid/Setup.md)

## Working with notebooks

- Switch between CPU and DirectML GPU environments in **Runtime**. Check memory use and try the [runtime check notebook](desktop/PocketLab/Runtime-check.ipynb). GPU code must send its work to the GPU.
- Run Python cells with PyTorch or OpenML. Export your work as a notebook, Python script or PDF.
- Keep the PC awake and the server running. One phone can pair at a time. Both devices share a Python session, but edits do not sync live. Save the notebook to the PC and reopen it on the other device.

## Session controls

Update Windows first, then build the phone update on the same PC as your previous debug build. Run PocketLabAndroid/Build-Update.bat or use Android Studio. Transfer the resulting APK to your phone. Use the same application ID and signing key for an in-place update.

Log out clears the saved PC on the phone. When reachable, the server also revokes the token. Jobs on the PC continue. Offline logout cannot revoke the server token until you use Runtime > Pair phone > Forget phone on the PC or pair a new phone.

If Wi-Fi drops, the app shows the Scan QR page and checks for recovery. If Python stops, tap Restart Python there. Reconnecting to an existing session does not submit code again.

## Maintenance

Run the latest setup file to manage an existing installation. Save your work and stop the PC server first.

- Update applies the version in the setup file. Working runtimes can be reused offline.
- Repair restores bundled files, reinstalls required dependencies, checks both runtimes and recreates shortcuts. Broken Python environments are moved aside when they cannot start. Check Setup.log for details.
- Uninstall removes managed environments including any custom packages, shortcuts and app files. The workspace, runtime settings and phone pairing remain. Revoke phone access first if needed.

## Release checks

- On the PC, open Runtime > Pair phone. A paired phone should show the status without a broken image.
- Show a new QR on a trusted network. Only scan with your own phone. The code grants permission to run Python on the PC.
- Confirm the image disappears after pairing or expiry. Check that an existing pairing still works after reopening the dialog.
- Run one cell in each runtime and confirm OpenML imports.

Commit changes to the files in this repository before building. Put the generated installer and APK in release downloads. Keep local notebooks, private keys and virtual environments out of Git.
