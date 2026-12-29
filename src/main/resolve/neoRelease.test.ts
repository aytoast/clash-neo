import { describe, expect, it } from 'vitest'
import { neoReleasePage } from '../../shared/neo-release'
import {
  neoReleaseApi,
  resolveNeoUpdate,
  type GitHubRelease,
  type UpdateTarget
} from './neoRelease'

const windows: UpdateTarget = { platform: 'win32', arch: 'x64', legacy: false, portable: false }
const builtAt = Date.parse('2026-12-20T10:00:00Z')
const uploaded = '2026-12-20T11:00:00Z'
const repo = 'https://github.com/aytoast/clash-neo'
const api = 'https://api.github.com/repos/aytoast/clash-neo/releases/'
const sha256 = 'b'.repeat(64)
const stable = '2.0.10'
const dev = '2.0.5-d1220.c781ec7'
const earlier = '2.0.5-d1220.ffdebce'
function release(
  version: string,
  name = 'clash-neo-windows-' + version + '-x64-setup.exe'
): GitHubRelease {
  const prerelease = version.includes('-d')
  const tag_name = prerelease ? 'dev' : 'v' + version
  return {
    tag_name,
    prerelease,
    draft: false,
    body: 'Notes',
    html_url: repo + '/releases/tag/' + tag_name,
    assets: [
      {
        name,
        state: 'uploaded',
        created_at: uploaded,
        digest: 'sha256:' + sha256,
        browser_download_url: repo + '/releases/download/' + tag_name + '/' + name
      }
    ]
  }
}
describe('Clash Neo release selection', () => {
  it('uses our repository for both channels and manual links', () => {
    expect(neoReleaseApi(stable)).toBe(api + 'latest')
    expect(neoReleaseApi(dev)).toBe(api + 'tags/dev')
    expect(neoReleasePage(stable)).toBe(repo + '/releases/tag/v2.0.10')
    expect(neoReleasePage(dev)).toBe(repo + '/releases/tag/dev')
  })
  it.each([
    ['win32', 'x64', false, false, 'clash-neo-windows-2.0.10-x64-setup.exe'],
    ['win32', 'arm64', false, true, 'clash-neo-windows-2.0.10-arm64-portable.7z'],
    ['win32', 'ia32', true, false, 'clash-neo-win7-2.0.10-ia32-setup.exe'],
    ['darwin', 'x64', true, false, 'clash-neo-catalina-2.0.10-x64.pkg'],
    ['darwin', 'arm64', false, false, 'clash-neo-macos-2.0.10-arm64.pkg']
  ] as const)(
    'pins %s/%s (legacy=%s portable=%s) to its matching asset',
    (platform, arch, legacy, portable, file) => {
      const target = { platform, arch, legacy, portable }
      expect(resolveNeoUpdate(release(stable, file), '2.0.9', target, builtAt)).toEqual({
        version: stable,
        file,
        sha256,
        changelog: 'Notes',
        url: repo + '/releases/download/v2.0.10/' + file
      })
    }
  )
  it('distinguishes fresh dev assets from the legacy installer and disallows both channel crossovers', () => {
    const current = release(dev)
    expect(resolveNeoUpdate(current, earlier, windows, builtAt)?.version).toBe(dev)
    expect(resolveNeoUpdate(current, dev, windows, builtAt)).toBeUndefined()
    expect(resolveNeoUpdate(current, '2.0.3', windows, builtAt)).toBeUndefined()
    expect(resolveNeoUpdate(release(stable), earlier, windows, builtAt)).toBeUndefined()
    const old = release('2.0.5-d1208.e235ea2')
    old.assets[0].created_at = '2026-12-08T07:10:00Z'
    expect(resolveNeoUpdate(old, '2.0.4-d1201.0000000', windows, builtAt)).toBeUndefined()
  })
  it.each(['2.0.10', '2.1.0', '3.0.0'])('never reinstalls or downgrades %s', (current) => {
    expect(resolveNeoUpdate(release(stable), current, windows, builtAt)).toBeUndefined()
  })
  it.each([
    'clash-party-windows-2.0.10-x64-setup.exe',
    'clash-neo-windows-2.0.10-ia32-setup.exe',
    'clash-neo-windows-2.0.10-x64-portable.7z',
    'clash-neo-windows-2.0.10/../../bad-x64-setup.exe'
  ])('ignores incompatible package %s', (file) => {
    expect(resolveNeoUpdate(release(stable, file), '2.0.9', windows, builtAt)).toBeUndefined()
  })
  it('rejects mismatched tags, foreign repositories, drafts, incomplete uploads and invalid checksums', () => {
    const r = release(stable)
    const resolve = (entry: GitHubRelease) => resolveNeoUpdate(entry, '2.0.9', windows, builtAt)
    expect(resolve({ ...r, tag_name: 'v3.0.0' })).toBeUndefined()
    expect(
      resolve({
        ...r,
        html_url: 'https://github.com/mihomo-party-org/clash-party/releases/tag/v2.0.10'
      })
    ).toBeUndefined()
    expect(resolve({ ...r, draft: true })).toBeUndefined()
    expect(resolve({ ...r, assets: [] })).toBeUndefined()
    const asset = r.assets[0]
    expect(
      resolve({ ...r, assets: [{ ...asset, browser_download_url: 'https://example.org/other' }] })
    ).toBeUndefined()
    expect(resolve({ ...r, assets: [{ ...asset, state: 'starter' }] })).toBeUndefined()
    expect(() => resolve({ ...r, assets: [{ ...asset, digest: 'sha256:123' }] })).toThrow('SHA-256')
    expect(() => resolve({ ...r, assets: [asset, asset] })).toThrow('Ambiguous')
  })
})
