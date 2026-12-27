# PocketLab Android 0.4.0

The preview APK uses dev.pocketlab.mobile.preview and a test signing key. It can coexist with dev.pocketlab.mobile.debug. Pair it again after installation. The PC supports only one paired phone, so access for the earlier app will end when you pair the preview. The earlier app and its drafts stay installed.

For a same-ID update, run Build-Update.bat on the same Windows PC and account you used to build app-debug.apk. The script builds PocketLab-Update-0.4.0.apk using your local Android Studio debug signing key and opens File Explorer. Keep your key private. If your installed copy used another signing certificate or application ID, Android cannot apply this build as an in-place update. Save all drafts before switching installations.

Open this folder in Android Studio with JDK 17 and Android SDK 35. Sync Gradle, then use Build APK or run gradlew.bat assembleDebug. The debug build uses dev.pocketlab.mobile.debug and installs separately. Signing secrets are excluded. Use your own private signing key for distribution.

The scanner uses ZXing Core 3.5.3 under Apache License 2.0. The Android app uses Kotlin and the Android SDK. Camera decoding happens on the phone. The development APK is built for Android 8 and newer. USB scripts are optional.

Build-Update.bat looks for JDK 17 or 21. If neither is available, it offers a private Temurin 21 download for Windows x64 and checks its SHA-256. It logs failures in PocketLab-build.log.

The supplied preview was compiled directly from the same Kotlin and assets using Kotlin 2.1.20, ZXing 3.5.3, Android SDK 35, D8 8.9.35 and Android Build Tools 35. Its application ID and label were set during packaging. It is signed with a separate test key. To build your own preview with Gradle, use the preview variant. Local builds use a different key. See [Setup](Setup.md) for pairing.
