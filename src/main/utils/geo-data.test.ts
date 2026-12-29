import { mkdtemp, rm, truncate, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readGeoData } from './geo-data'

describe('local geo database IPC', () => {
  let dir: string
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'clash-neo-geo-'))
  })
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('selects the first matching MMDB in Mihomo directory order', async () => {
    for (const name of ['geoip.metadb', 'geoip.db', 'Country.mmdb']) {
      await writeFile(join(dir, name), name)
      expect(new TextDecoder().decode(await readGeoData(dir, 'mmdb'))).toBe(name)
    }
  })

  it('reads all three other databases with case-insensitive filenames', async () => {
    for (const [name, kind] of [
      ['GeoSite.dat', 'geosite'],
      ['GeoIP.dat', 'geoip'],
      ['ASN.mmdb', 'asn']
    ]) {
      await writeFile(join(dir, name), kind)
      expect(new TextDecoder().decode(await readGeoData(dir, kind))).toBe(kind)
    }
  })

  it('rejects paths, missing databases and invalid sizes', async () => {
    await expect(readGeoData(dir, '../config')).rejects.toThrow('Unknown database')
    await expect(readGeoData(dir, '__proto__')).rejects.toThrow('Unknown database')
    await expect(readGeoData(dir, 'asn')).rejects.toThrow('unavailable')
    const file = join(dir, 'geoip.dat')
    await writeFile(file, '')
    await expect(readGeoData(dir, 'geoip')).rejects.toThrow('size')
    await truncate(file, 64 * 1024 * 1024 + 1)
    await expect(readGeoData(dir, 'geoip')).rejects.toThrow('size')
  })
})
