# PocketLab PC 0.7.1 and Android 0.4.0

Run PocketLab-Setup-0.7.1.exe on Windows and choose Update for an existing installation. Close any running PocketLab session first.

For an existing paired 0.4.0 companion, save drafts and reopen the app after updating the PC. Chat and Models load from the PC. The phone can send a question, insert code or unload a model. Download and deletion are available on the PC.

## Connect without USB

1. Put both devices on the same trusted home network. A PC connected by Ethernet also works if the router allows devices to reach each other.
2. Open PocketLab on the PC using Start.bat. Press Ctrl + Shift + R if the previous interface is cached.
3. Choose Runtime > Pair phone. Select your PC's home network IPv4 address. Use ipconfig to check the right adapter if there are several. Click Show QR code. Leave the dialog open.
4. Install PocketLab-Android-0.4.0-preview.apk (separate app) or your own signed PocketLab-Update-0.4.0.apk on Android 8 or newer. Allow notifications for cell alerts and use Scan QR code. Allow camera access. Point the camera at the PC code within two minutes.
5. Check that the PC says Phone paired. Run a cell on your phone. The phone and PC share one Python session. Use one editor at a time. Save to PC and open the saved notebook on the other device to transfer changes. Local drafts and open editors are separate.
6. Next time start the PC server and open the phone app. If the PC address changes, make a new QR code. On Android, Back > Connection settings lets you rescan or forget the PC. For optional USB, forget the PC on the phone first, set up ADB reverse with Connect-USB.bat, then tap Connect by USB.

## Trust and access

Anyone with the QR code can run Python with your Windows permissions, including access outside the notebook workspace. Only pair your own phone. Never share a screenshot. Wi-Fi uses TLS with a certificate fingerprint in the QR. The phone encrypts its access token with Android Keystore. The PC keeps the token hash and its own TLS key under your local user profile. One phone can be paired at a time. The server reopens on the saved address at startup if paired. Closing the QR dialog cancels an unused code.

Use Runtime > Pair phone > Forget phone and stop Wi-Fi to block future phone requests. Use that control if your phone is lost. A running cell continues until you stop it. Log out clears this phone and requests revocation from the PC. If offline, revoke access manually on the PC. If Python stops, the Scan QR screen offers Restart Python. Save important work before switching runtimes or reloading.

## If pairing fails

Check the chosen IP, avoid guest networks that isolate devices, and confirm the PC is awake. Allow the server through Windows Firewall on private networks only. Wi-Fi uses TCP 8766 on the selected address. Keep port 8765 on loopback. Never forward either port through your router. If the code timed out or was used, generate another. Verify your phone clock if the identity check fails.

## What to expect

- Runtime shows CPU, CUDA, DirectML and configured project backends. Use **Insert device test** to check which device ran an operation. Windows counters cover the whole PC and may lag by several seconds. The GPU runtime still requires putting tensors and models on device.
- A row of coding keys appears while editing on Android. Swipe across it for more symbols.
- Cell monitoring checks the last job on the PC. Short Wi-Fi gaps trigger status retries without resending the cell. If the connection drops during submission, check the PC before running it again. A disconnected phone cannot receive a live alert.
- The current cell continues on the PC while Android is in the background. Run all submits cells one at a time from the editor and can pause between cells until you return. Keep the app open for long queues. Android may stop background monitoring. It also ends after about five hours or several minutes offline. Reopening a killed app may lose unsaved outputs.
- Wi-Fi uploads and Android exports are limited to 32 MiB each. Use Save to PC for larger notebooks. The PC still enforces its own size limits.
- This is a personal test build. Physical Android, Windows DirectML and home Wi-Fi checks remain open. The automated tests cover the protocol on loopback.
