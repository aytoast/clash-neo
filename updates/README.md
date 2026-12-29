# Stable update index

Windows and Android use the public GitHub releases API. If GitHub limits anonymous requests, they also accept release metadata from these files on the stable-updates branch. The client validates repository, version, asset name and checksum. Android additionally checks the app ID and the installed signing certificate.

After publishing a stable release, use a clean checkout of this branch. Keep the Windows release marked Latest. Give Android releases a separate android-vX.Y.Z tag and leave Latest unchanged.

Run `node scripts/refresh-stable-index.mjs` with GitHub CLI authenticated to read the repository. Review the two JSON files, run `pnpm run format:check && pnpm run lint:check && pnpm run typecheck`, commit and push the index to stable-updates. The script reads GitHub metadata without accepting user-supplied download links. It refuses downgrades and changed hashes for an existing version.
