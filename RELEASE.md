# Clash Neo for Android

This tag contains the ARM64 Android source. The package ID is `party.mihomo.app.mobile.smoketest`. Preserve it and the signing certificate for in-place upgrades. Android 7 or later is required.

## Build

Use PowerShell 7, pnpm 11.8.0, JDK 21, the Android SDK with API 37, NDK 27.2.12479018, Go and Rust with the aarch64-linux-android target. Configure JAVA_HOME, ANDROID_HOME and NDK_HOME. Run `pnpm install --frozen-lockfile`. From the repository root run the following commands in PowerShell.

```powershell
./scripts/build-android-core.ps1 -WorkDirectory (Join-Path $env:TEMP 'neo-core-build')
$env:ORG_GRADLE_PROJECT_neoDeviceTest = 'true'
pnpm exec tauri android build --apk --target aarch64 --ci --config '{"version":"2.1.11"}'
```

The core build script pins [Mihomo](https://github.com/MetaCubeX/mihomo/tree/8800161758a6203680a83c4ed96c96b17e48576a) and applies the Android TUN overlay. Sign the release APK with Android SDK apksigner outside the source tree. A separate signing key cannot update existing official installations.

## Updates

On 2.1.6, install 2.1.11 over the existing app and open it once. Versions 2.1.7 through 2.1.10 can already check for this release. Keep the existing profile and VPN grant. Under Settings → General & Window, enable automatic checks and silent updates. Open Update permission to allow installs from Clash Neo. Android may still request confirmation.

Android schedules checks every 12 hours, subject to system background limits. The updater checks the GitHub release, size, SHA-256, package, version and installed signing certificate. It waits for the VPN to disconnect before automatic installation. Tap the update notification to install earlier. When notifications are disabled, the app offers an in-app reminder.

Android releases use tag `android-vX.Y.Z` and asset `clash-neo-android-X.Y.Z-arm64-v8a.apk`. Publish as a stable release without replacing the repository's Windows Latest release. Refresh the fallback metadata with `node scripts/refresh-stable-index.mjs` on the `stable-updates` branch after publication.

## Quick Settings

Long-press the Clash Neo tile to open the app. Tap to connect or disconnect. An authorized connection can start after Android has reclaimed the app process without opening the app window. Android still requires VPN consent on first use and after permission is revoked. Opening the app during a connection reuses the service's core and tunnel.

## Activity

The live one-hour view shows recent route decisions grouped by service. Tap a service to compare rule lookup and connection setup times, failures, and observed exits. Open the recorded rule in Routing to review changes. Rerouting an individual Android connection opens an exact-host draft in Routing. Only confirming the draft writes a rule. These measurements cover connections and do not measure page or video load time.

With traffic recording enabled, the app keeps up to five minutes of diagnostic samples in memory. Clearing history or disabling recording clears the samples. Product-specific Douyin domains are grouped locally. Shared delivery domains can belong to other apps.
