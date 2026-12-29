import { describe, expect, it } from 'vitest'
import { GeoRows, flattenSites, type GeoQuery } from './geo-rows'

function field(n: number, data: number[] | string) {
  const bytes = typeof data === 'string' ? [...new TextEncoder().encode(data)] : data
  return [(n << 3) | 2, bytes.length, ...bytes]
}

const query: GeoQuery = { search: '', sortBy: 'current', direction: 'asc', filters: [] }
const domain = (type: number, name: string) => field(2, [8, type, ...field(2, name)])
const site = (name: string, ...entries: number[][]) =>
  field(1, [...field(1, name), ...entries.flat()])
const bytes = Uint8Array.from([
  ...site('SERVICE', domain(2, 'example.com'), domain(3, 'a.test'), domain(0, 'xyz')),
  ...site('CN', domain(2, 'example.com'), domain(1, '^foo[.]test$'))
])

describe('database rows', () => {
  it('flattens identical conditions without losing whole-service routing scopes', () => {
    const item = { type: 2, value: 'a.test', attrs: [] }
    const rows = flattenSites([
      { name: 'ONE', entries: [item] },
      { name: 'TWO', entries: [item, { ...item, type: 3 }] }
    ])
    expect(rows).toHaveLength(2)
    expect(rows[0].scopes.map((s) => s.name)).toEqual(['ONE', 'TWO'])
    expect(rows.map((r) => r.type)).toEqual(['DOMAIN-SUFFIX', 'DOMAIN'])
  })
  it('matches a host on a label boundary and keeps exact, keyword and regex types', () => {
    const rows = new GeoRows('geosite', bytes)
    const run = (search: string) => rows.query({ ...query, search }).rows
    expect(run('Sub.Example.com.')[0]).toMatchObject({
      type: 'DOMAIN-SUFFIX',
      proxy: '',
      hits: undefined
    })
    expect(run('badexample.com')).toEqual([])
    expect(run('sub.a.test')).toEqual([])
    expect(run('x.xyz.com')[0].type).toBe('DOMAIN-KEYWORD')
    expect(run('[')[0].type).toBe('DOMAIN-REGEX')
    expect(run('service')).toHaveLength(3)
  })
  it('keeps the first applicable configured target, without assigning group hits to domains', () => {
    const rows = new GeoRows('geosite', bytes)
    const group = { type: 'GeoSite', payload: 'service', proxy: 'GROUP', hits: 120 }
    const exact = { type: 'DomainSuffix', payload: 'EXAMPLE.COM', proxy: 'SINGLE', hits: 13 }
    const selected = { ...query, search: 'example.com' }
    rows.setRoutes([{ ...group, payload: 'service@cn', proxy: 'OTHER' }, group, exact], true)
    expect(rows.query(selected).rows[0]).toMatchObject({
      proxy: 'GROUP',
      via: 'GEOSITE SERVICE',
      hits: undefined
    })
    rows.setRoutes([exact, group], true)
    expect(rows.query(selected).rows[0]).toMatchObject({ proxy: 'SINGLE', hits: 13 })
    const filtered = rows.query({
      ...query,
      sortBy: 'payload',
      filters: [{ id: 'a', propertyId: 'target', operator: 'is', value: 'GROUP' }]
    })
    expect(filtered.rows.map((r) => r.payload)).toEqual(['a.test', 'xyz'])
    expect(filtered.counts.targets.get('SINGLE')).toBe(1)
    expect(filtered.counts.types.get('DOMAIN-KEYWORD')).toBe(1)
    expect(filtered.total).toBe(2)
  })
  it('applies GEOIP only to the configured database, and IP-CIDR to either source', () => {
    const block = field(2, [...field(1, [1, 2, 3, 0]), 16, 24])
    const rows = new GeoRows('geoip', Uint8Array.from(field(1, [...field(1, 'CN'), ...block])))
    const group = { type: 'GeoIP', payload: 'cn', proxy: 'DIRECT' }
    rows.setRoutes([group], false)
    expect(rows.query(query).rows[0].proxy).toBe('')
    rows.setRoutes([group], true)
    expect(rows.query(query).rows[0]).toMatchObject({
      proxy: 'DIRECT',
      via: 'GEOIP CN',
      networkLabel: 'CN'
    })
    rows.setRoutes([{ type: 'IPCIDR', payload: '1.2.3.0/24', proxy: 'SAMPLE' }, group], false)
    expect(rows.query({ ...query, search: '1.2.3.4' }).rows[0].proxy).toBe('SAMPLE')
  })
})
