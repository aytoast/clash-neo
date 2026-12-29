import { mkdtemp, rm, truncate, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readGeoSiteData } from './geo-data'

describe('local GeoSite IPC', () => {
  let dir: string
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'clash-neo-geosite-'))
  })
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('returns raw binary bytes from a case-insensitive GeoSite filename', async () => {
    const data = Uint8Array.of(0, 1, 127, 128, 255)
    await writeFile(join(dir, 'GeoSite.dat'), data)
    expect(await readGeoSiteData(dir)).toEqual(data)
  })

  it('rejects other files, empty data and oversized data', async () => {
    await writeFile(join(dir, 'geoip.dat'), 'other')
    await expect(readGeoSiteData(dir)).rejects.toThrow('unavailable')
    const file = join(dir, 'geosite.dat')
    await writeFile(file, '')
    await expect(readGeoSiteData(dir)).rejects.toThrow('size')
    await truncate(file, 32 * 1024 * 1024 + 1)
    await expect(readGeoSiteData(dir)).rejects.toThrow('size')
  })
})
