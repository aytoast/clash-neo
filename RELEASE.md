# Clash Neo for Windows

This tag contains the Windows x64 portable source for the stable release. The release archive includes Electron 43.8.0 and a PORTABLE marker. Extract it into its own writable folder. Start Clash Neo.exe and approve elevation to use the network tunnel.

## Build

Use Node 22 and pnpm 11.8.0 on Windows. Install dependencies with `pnpm install --frozen-lockfile`. Use `pnpm run prepare:electron` to generate the bundled core and GeoData resources. Build with `pnpm exec electron-vite build` and `pnpm exec electron-builder --win dir --x64 --publish never`. Create an empty PORTABLE file next to Clash Neo.exe. Archive the _contents_ of the fresh win-unpacked folder with 7-Zip. Keep runtime data outside the archive.

The default core is [Mihomo v1.19.34](https://github.com/MetaCubeX/mihomo/tree/0455d0d28c4526937380505153e65a843d8612e8). Optional cores come from [MetaCubeX](https://github.com/MetaCubeX/mihomo/tree/8800161758a6203680a83c4ed96c96b17e48576a) and [vernesong](https://github.com/vernesong/mihomo/tree/1348c4d2dee81f6941443b3d8b8a78a602b3d89c). The release uses the existing prepared runtime, so generating fresh resources can change binary hashes.

## Updates

Enable automatic checks and silent updates in Settings. Only a higher numeric version from the stable channel qualifies. Windows reads GitHub's latest release on aytoast/clash-neo. Use tag `vX.Y.Z`, attach `clash-neo-windows-X.Y.Z-x64-portable.7z`, and check the GitHub asset SHA-256 before making it Latest. Keep the archive root flat and exclude data. Platform-specific Android releases use their own tags and must leave Windows as Latest.

The portable client uses the [stable update index](https://github.com/aytoast/clash-neo/tree/stable-updates/updates) as a fallback if the API is unreachable or rate limited. Refresh the index after publishing.
