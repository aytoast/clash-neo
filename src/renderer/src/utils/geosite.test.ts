import { describe, expect, it } from 'vitest'
import { createGeoSiteMatcher, parseGeoSite, type GeoSiteCategory } from './geosite'

describe('local GeoSite database', () => {
  it('reads a protobuf list with attributes and an unknown field', () => {
    // GeoSiteList: SITE, suffix of "x.io", tagged ads. Field 4 is not in our schema.
    const raw = Buffer.from('0a190a0453495445120f08021204782e696f1a050a036164732001', 'hex')
    expect(parseGeoSite(raw)).toEqual([
      { name: 'SITE', entries: [{ type: 2, value: 'x.io', attrs: ['ads'] }] }
    ])
    expect(() => parseGeoSite(raw.subarray(0, -1))).toThrow()
  })
  it('rejects empty, invalid and truncated data without returning partial results', () => {
    for (const bytes of ['', '0a8080808080', '0a03120541', '0a010f', '0a070a014112020801']) {
      expect(() => parseGeoSite(Buffer.from(bytes, 'hex'))).toThrow()
    }
  })
  it('resolves one service per host with suffix boundaries and more specific entries first', () => {
    const group = (name: string, ...values: string[]): GeoSiteCategory => ({
      name,
      entries: values.map((value) => ({ type: 2, value, attrs: [] }))
    })
    const { match, patterns } = createGeoSiteMatcher([
      group('CN', 'example.org'),
      group('CATEGORY-VIDEO', 'example.org'),
      group('PARENT', 'example.org', 'another.org', 'parent.org'),
      group('SERVICE', 'example.org', 'static.org'),
      group('CHILD', 'media.example.org'),
      {
        name: 'EXTRA',
        entries: [
          { type: 3, value: 'one.example.org', attrs: [] },
          { type: 0, value: 'unique-keyword', attrs: [] },
          { type: 1, value: '^test[0-9]+$', attrs: [] }
        ]
      }
    ])
    expect(match('IMG.EXAMPLE.ORG.')).toBe('SERVICE')
    expect(match('fakeexample.org')).toBeUndefined()
    expect(match('media.example.org')).toBe('CHILD')
    expect(match('one.example.org')).toBe('EXTRA')
    expect(match('sub.one.example.org')).toBe('SERVICE')
    expect(match('unique-keyword.net')).toBe('EXTRA')
    expect(match('127.0.0.1')).toBeUndefined()
    expect(match('2001:db8::1')).toBeUndefined()
    expect(patterns.get('^test[0-9]+$')).toBe('EXTRA')
  })
})
