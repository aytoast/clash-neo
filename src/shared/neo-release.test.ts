import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { NEO_GITHUB_URL, NEO_REPOSITORY, neoReleasePage } from './neo-release'

describe('Clash Neo distribution links', () => {
  it('keeps mobile and desktop tags separate', () => {
    expect(NEO_REPOSITORY).toBe('aytoast/clash-neo')
    expect(neoReleasePage('2.1.8', true)).toBe(
      'https://github.com/aytoast/clash-neo/releases/tag/android-v2.1.8'
    )
    expect(neoReleasePage('2.0.6', false)).toBe(
      'https://github.com/aytoast/clash-neo/releases/tag/v2.0.6'
    )
  })

  it('uses the same repository for the Android updater and every localized guide', () => {
    const native = readFileSync(
      'src-tauri/gen/android/app/src/main/java/party/mihomo/app/StableApk.kt',
      'utf8'
    )
    expect(native).toContain(`const val REPO = "${NEO_GITHUB_URL}"`)
    expect(native).toContain(`https://api.github.com/repos/${NEO_REPOSITORY}/releases?`)
    expect(native).toContain(`https://raw.githubusercontent.com/${NEO_REPOSITORY}/stable-updates/`)
    const dir = 'src/shared/locales'
    const locales = readdirSync(dir).filter((f) => f.endsWith('.json'))
    expect(locales.length).toBeGreaterThan(0)
    for (const file of locales) {
      const strings = JSON.parse(readFileSync(join(dir, file), 'utf8'))
      expect(strings['guide.end.description'], file).toContain(`href="${NEO_GITHUB_URL}"`)
    }
  })
})
