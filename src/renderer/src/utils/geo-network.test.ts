import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  compareGeoNetworks,
  geoNetworkCidr,
  geoNetworkRow,
  isGeoNetworkV6,
  parseGeoNetworks,
  searchGeoNetworks
} from './geo-network'

function dat(code: string, ...blocks: number[][]): number[] {
  const fields = blocks.flatMap(([mask, ...ip]) => [
    18,
    ip.length + (mask === 128 ? 5 : 4),
    10,
    ip.length,
    ...ip,
    16,
    ...(mask === 128 ? [128, 1] : [mask])
  ])
  fields.push(10, code.length, ...Buffer.from(code))
  return [10, fields.length, ...fields]
}

function mmdb(stride: number, record: number[], child = 17): Uint8Array {
  // One IPv4 node, left points at record 0, right is absent.
  const node = new Uint8Array(stride)
  node[stride === 7 ? 2 : stride / 2 - 1] = child
  node[stride - 1] = 1
  const text = (value: string) => [64 + value.length, ...Buffer.from(value)]
  return new Uint8Array([
    ...node,
    ...new Uint8Array(16),
    ...record,
    0xab,
    0xcd,
    0xef,
    ...Buffer.from('MaxMind.com'),
    0xe4,
    ...text('binary_format_major_version'),
    0xa1,
    2,
    ...text('ip_version'),
    0xa1,
    4,
    ...text('record_size'),
    0xa1,
    stride * 4,
    ...text('node_count'),
    0xc1,
    1
  ])
}

describe('local GeoIP network index', () => {
  it('merges repeated country entries, normalizes networks and supports transfer to a worker', () => {
    const raw = new Uint8Array([
      ...dat('xy', [22, 199, 0, 2, 129]),
      ...dat('ZZ', [26, 192, 0, 2, 230]),
      ...dat('XY', [32, 199, 0, 0, 0])
    ])
    const index = structuredClone(parseGeoNetworks(raw.buffer, 'geoip'))
    expect(index.groups.map((g) => [g.value, g.count, g.start])).toEqual([
      ['XY', 2, 0],
      ['ZZ', 1, 2]
    ])
    expect(geoNetworkCidr(index, 'XY', 0)).toBe('199.0.0.0/22')
    expect(geoNetworkCidr(index, 'XY', 2)).toBeUndefined()
    expect(geoNetworkRow(index, 2)?.cidr).toBe('192.0.2.192/26')
    expect(geoNetworkRow(index, -1)).toBeUndefined()
    expect(geoNetworkRow(index, 3)).toBeUndefined()
    expect([...searchGeoNetworks(index, '199.0.0.0')]).toEqual([0, 1])
    expect([...searchGeoNetworks(index, '199.0.3.255')]).toEqual([0])
    expect([...searchGeoNetworks(index, '199.0.4.0')]).toEqual([])
    expect([...searchGeoNetworks(index, 'xy')]).toEqual([0, 1])
    expect([...searchGeoNetworks(index, '0.0/22')]).toEqual([0])
    expect([
      ...searchGeoNetworks(index, '').sort((a, b) => compareGeoNetworks(index, a, b))
    ]).toEqual([2, 0, 1])
  })

  it('compresses IPv6 runs, matches subnets and distinguishes IPv4 and IPv6 default routes', () => {
    const index = parseGeoNetworks(
      new Uint8Array([
        ...dat(
          'zz',
          [128, 0x20, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 2],
          [33, 0x20, 1, 0x0d, 0xb8, 0x81, ...new Uint8Array(11)],
          [0, ...new Uint8Array(16)],
          [0, 0, 0, 0, 0]
        )
      ]),
      'geoip'
    )
    expect(geoNetworkCidr(index, 'ZZ', 0)).toBe('2001::1:0:0:1:2/128')
    expect(geoNetworkCidr(index, 'ZZ', 1)).toBe('2001:db8:8000::/33')
    expect(geoNetworkCidr(index, 'ZZ', 2)).toBe('::/0')
    expect(geoNetworkCidr(index, 'ZZ', 3)).toBe('0.0.0.0/0')
    expect([...searchGeoNetworks(index, '2001:db8:8')]).toEqual([1])
    expect([...searchGeoNetworks(index, '2001:DB8:FFFF::')]).toEqual([1, 2])
    expect([...searchGeoNetworks(index, '2001:db8:7fff::')]).toEqual([2])
    expect([...searchGeoNetworks(index, '::')]).toEqual([2])
    expect([...searchGeoNetworks(index, '0.0.0.0')]).toEqual([3])
    expect(isGeoNetworkV6(index, 0)).toBe(true)
    expect(isGeoNetworkV6(index, 3)).toBe(false)
    expect(compareGeoNetworks(index, 3, 2)).toBeLessThan(0)
  })

  it.each([6, 7, 8])(
    'supports %i-byte MaxMind tree nodes and multiple labels per network',
    (stride) => {
      const raw = mmdb(stride, [2, 4, 66, 117, 115, 66, 120, 121])
      const index = parseGeoNetworks(raw, 'mmdb')
      expect(index.count).toBe(2)
      expect(index.groups.map((g) => g.value)).toEqual(['US', 'XY'])
      expect(geoNetworkCidr(index, 'XY', 0)).toBe('0.0.0.0/1')
    }
  )

  it('rejects empty, malformed, inverted or truncated GeoIP data', () => {
    const raw = dat('US', [24, 1, 0, 1, 1])
    for (const bytes of [
      [],
      [0],
      raw.slice(0, -1),
      dat('XX', [33, 1, 1, 1, 1]),
      dat('XX', [8, 0]),
      [10, raw[1] + 2, ...raw.slice(2), 24, 1]
    ]) {
      expect(() => parseGeoNetworks(new Uint8Array(bytes), 'geoip')).toThrow()
    }
  })

  it('rejects invalid MMDB trees, pointers and metadata', () => {
    const raw = [66, 99, 110]
    for (const bytes of [
      mmdb(6, raw, 0),
      mmdb(6, raw, 2),
      mmdb(6, raw, 200),
      mmdb(6, [32, 0]),
      mmdb(6, [1, 4, 32, 0]),
      mmdb(6, raw).subarray(0, -5)
    ])
      expect(() => parseGeoNetworks(bytes, 'mmdb')).toThrow()
  })

  // These resources are downloaded during preparation. Keep the synthetic tests
  // above independent of the exact installed release and usable in a fresh clone.
  for (const [file, kind] of [
    ['geoip.dat', 'geoip'],
    ['country.mmdb', 'mmdb'],
    ['geoip.metadb', 'mmdb'],
    ['ASN.mmdb', 'asn']
  ] as const) {
    const path = 'extra/files/' + file
    it.skipIf(!existsSync(path))(
      'indexes local ' + file + ' and resolves known addresses',
      () => {
        const index = parseGeoNetworks(readFileSync(path), kind)
        expect(index.count).toBeGreaterThan(1000)
        expect(index.groups.reduce((n, group) => n + group.count, 0)).toBe(index.count)
        const rows = [...searchGeoNetworks(index, '1.1.1.1')].map((n) => geoNetworkRow(index, n))
        expect(rows.some((row) => row?.cidr === '1.1.1.0/24')).toBe(true)
        if (kind === 'asn') {
          expect(rows[0]?.group.value).toBe('13335')
          expect(rows[0]?.group.organization).toMatch(/cloudflare/i)
          expect(searchGeoNetworks(index, 'AS13335')).toContain(index.byValue.get('13335')?.start)
          expect(searchGeoNetworks(index, 'cloudflare')).toContain(
            index.byValue.get('13335')?.start
          )
        }
        const v6 = searchGeoNetworks(index, '2606:4700:4700::1111')
        expect(v6.length).toBeGreaterThan(0)
        expect(isGeoNetworkV6(index, v6[0])).toBe(true)
      },
      15000
    )
  }
})
