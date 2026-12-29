import {
  NEO_GITHUB_URL,
  NEO_REPOSITORY,
  neoReleasePage,
  neoReleaseTag
} from '../../shared/neo-release'

export interface UpdateTarget {
  platform: NodeJS.Platform
  arch: string
  legacy: boolean
  portable: boolean
}

interface ReleaseAsset {
  name: string
  browser_download_url: string
  digest?: string | null
  state: string
  created_at: string
}

export interface GitHubRelease {
  tag_name: string
  html_url: string
  draft: boolean
  prerelease: boolean
  body?: string | null
  assets: ReleaseAsset[]
}

export interface NeoUpdate {
  version: string
  changelog: string
  file: string
  url: string
  sha256: string
}

const versionPattern = /^(\d{1,8})\.(\d{1,8})\.(\d{1,8})(-d\d{4}\.[a-f0-9]{7,40})?$/

export function neoReleaseApi(current: string): string {
  const channel = neoReleaseTag(current) === 'dev' ? 'tags/dev' : 'latest'
  return 'https://api.github.com/repos/' + NEO_REPOSITORY + '/releases/' + channel
}

function assetPattern(target: UpdateTarget): { prefix: string; suffix: string } | undefined {
  const { platform, arch, legacy, portable } = target
  if (platform === 'win32' && ['x64', 'ia32', 'arm64'].includes(arch)) {
    return {
      prefix: legacy ? 'clash-neo-win7-' : 'clash-neo-windows-',
      suffix: '-' + arch + (portable ? '-portable.7z' : '-setup.exe')
    }
  }
  if (platform === 'darwin' && ['x64', 'arm64'].includes(arch)) {
    return {
      prefix: legacy ? 'clash-neo-catalina-' : 'clash-neo-macos-',
      suffix: '-' + arch + '.pkg'
    }
  }
  // Linux announcements use the tarball published by our workflow. Installation stays manual.
  if (platform === 'linux' && ['x64', 'arm64'].includes(arch)) {
    return { prefix: 'clash-party-linux-', suffix: '-' + arch + '.tar.gz' }
  }
  return undefined
}

function newer(current: string, version: string, uploaded: string, builtAt: number): boolean {
  const installed = versionPattern.exec(current)
  const candidate = versionPattern.exec(version)
  if (!installed || !candidate || Boolean(installed[4]) !== Boolean(candidate[4])) return false
  // A rolling dev tag can be reused across builds on the same day. A hash is not an ordinal.
  if (candidate[4] && !(Date.parse(uploaded) > builtAt)) return false
  for (let i = 1; i <= 3; i++) {
    const diff = Number(candidate[i]) - Number(installed[i])
    if (diff !== 0) return diff > 0
  }
  return Boolean(candidate[4]) && installed[4] !== candidate[4]
}

export function resolveNeoUpdate(
  release: GitHubRelease,
  current: string,
  target: UpdateTarget,
  builtAt: number
): NeoUpdate | undefined {
  const pattern = assetPattern(target)
  const dev = neoReleaseTag(current) === 'dev'
  if (
    !pattern ||
    release?.draft !== false ||
    release.prerelease !== dev ||
    !Array.isArray(release.assets)
  )
    return
  const { prefix, suffix } = pattern
  const candidates: NeoUpdate[] = []
  for (const asset of release.assets) {
    const name = asset?.name
    if (
      asset?.state !== 'uploaded' ||
      typeof name !== 'string' ||
      !name.startsWith(prefix) ||
      !name.endsWith(suffix)
    )
      continue
    const version = name.slice(prefix.length, -suffix.length)
    if (!newer(current, version, asset.created_at, builtAt)) continue
    const tag = neoReleaseTag(version)
    if (release.tag_name !== tag || release.html_url !== neoReleasePage(version)) continue
    const url = NEO_GITHUB_URL + '/releases/download/' + tag + '/' + name
    if (asset.browser_download_url !== url) continue
    const sha256 = asset.digest?.match(/^sha256:([a-f0-9]{64})$/i)?.[1]?.toLowerCase()
    if (!sha256) throw new Error('Missing GitHub SHA-256 for ' + name)
    candidates.push({ version, changelog: release.body ?? '', file: name, url, sha256 })
  }
  if (candidates.length > 1) throw new Error('Ambiguous Clash Neo release assets')
  return candidates[0]
}
