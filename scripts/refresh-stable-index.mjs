import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import assert from 'node:assert/strict'

const repo = 'aytoast/clash-neo'
const api = (endpoint) =>
  JSON.parse(
    execFileSync('gh', ['api', 'repos/' + repo + endpoint], {
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024
    })
  )

function stableEntry(release, android) {
  assert.equal(release.draft, false)
  assert.equal(release.prerelease, false)
  assert.ok(release.published_at)
  const tag = release.tag_name
  const version = tag.slice(android ? 'android-v'.length : 1)
  assert.match(version, /^(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})$/)
  assert.equal(tag, (android ? 'android-v' : 'v') + version)
  const prefix = 'https://github.com/' + repo + '/releases/'
  assert.equal(release.html_url, prefix + 'tag/' + tag)
  const name = android
    ? 'clash-neo-android-' + version + '-arm64-v8a.apk'
    : 'clash-neo-windows-' + version + '-x64-portable.7z'
  const matches = release.assets.filter((asset) => asset.name === name)
  assert.equal(matches.length, 1, 'Expected a single release asset for ' + tag)
  const { state, digest, browser_download_url, size, created_at } = matches[0]
  assert.equal(state, 'uploaded')
  assert.equal(browser_download_url, prefix + 'download/' + tag + '/' + name)
  assert.match(digest, /^sha256:[0-9a-f]{64}$/)
  assert.ok(Number.isSafeInteger(size) && size > 0)
  return {
    tag_name: tag,
    html_url: release.html_url,
    draft: false,
    prerelease: false,
    body: release.body || '',
    assets: [{ name, browser_download_url, digest, size, state, created_at }]
  }
}

const latest = api('/releases/latest')
const android = api('/releases?per_page=100')
  .filter((r) => !r.draft && !r.prerelease && /^android-v\d+[.]\d+[.]\d+$/.test(r.tag_name))
  .sort((a, b) => b.tag_name.localeCompare(a.tag_name, 'en', { numeric: true }))[0]

const windows = stableEntry(latest, false)
const mobile = stableEntry(android, true)
const entries = [
  ['updates/windows.json', windows],
  ['updates/android.json', [mobile]]
]
for (const [file, entry] of entries) {
  if (fs.existsSync(file)) {
    const previous = JSON.parse(fs.readFileSync(file, 'utf8'))
    const old = Array.isArray(previous) ? previous[0] : previous
    const next = Array.isArray(entry) ? entry[0] : entry
    assert.ok(next.tag_name.localeCompare(old.tag_name, 'en', { numeric: true }) >= 0)
    if (old.tag_name === next.tag_name) assert.equal(old.assets[0].digest, next.assets[0].digest)
  }
}
fs.mkdirSync('updates', { recursive: true })
for (const [file, entry] of entries) fs.writeFileSync(file, JSON.stringify(entry, null, 2) + '\n')
console.log('Verified', windows.tag_name, mobile.tag_name)
