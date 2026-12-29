# Clash Neo for Android

This tag contains the ARM64 Android source. The package ID is `party.mihomo.app.mobile.smoketest`. Preserve it and the signing certificate for in-place upgrades. Android 7 or later is required.

## Build

Use PowerShell 7, pnpm 11.8.0, JDK 21, the Android SDK with API 37, NDK 27.2.12479018, Go and Rust with the aarch64-linux-android target. Configure JAVA_HOME, ANDROID_HOME and NDK_HOME. Run `pnpm install --frozen-lockfile`. From the repository root run the following commands in PowerShell.

```powershell
./scripts/build-android-core.ps1 -WorkDirectory (Join-Path $env:TEMP 'neo-core-build')
$env:ORG_GRADLE_PROJECT_neoDeviceTest = 'true'
pnpm exec tauri android build --apk --target aarch64 --ci --config '{"version":"2.1.6"}'
```

The core build script pins [Mihomo](https://github.com/MetaCubeX/mihomo/tree/8800161758a6203680a83c4ed96c96b17e48576a) and applies the Android TUN overlay. Sign the release APK with Android SDK apksigner outside the source tree. A separate signing key cannot update existing official installations.

## Updates

Install this version manually. An in-place upgrade to the first updater-enabled release is required to receive automatic checks. Android releases use tag `android-vX.Y.Z` and asset `clash-neo-android-X.Y.Z-arm64-v8a.apk`. Publish as a stable release without replacing the repository's Windows Latest release.
