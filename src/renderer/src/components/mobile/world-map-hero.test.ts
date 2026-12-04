import { describe, expect, it } from 'vitest'
import { MAP_HEIGHT, MAP_WIDTH, projectGeo, resolveGeoCoordinates } from './world-map-hero'

describe('resolveGeoCoordinates', () => {
  it('prefers exact live egress coordinates over node name hints', () => {
    const res = resolveGeoCoordinates({
      latitude: 48.8566,
      longitude: 2.3522,
      countryCode: 'FR',
      city: 'Paris',
      nodeName: 'HK 01 IPLC'
    })
    expect(res).toEqual({
      latitude: 48.8566,
      longitude: 2.3522,
      countryCode: 'FR',
      label: 'Paris',
      isApproximate: false
    })
  })

  it.each([
    ['Los Angeles 01', 'US', 'Los Angeles'],
    ['San Jose 02', 'US', 'San Jose'],
    ['Osaka 02', 'JP', 'Osaka'],
    ['Hong Kong 01', 'HK', 'Hong Kong'],
    ['Singapore 01', 'SG', 'Singapore'],
    ['US 01 Los Angeles', 'US', 'Los Angeles'],
    ['HK 01 IPLC', 'HK', 'Hong Kong']
  ])('matches city keyword fallback for %s', (nodeName, expectedCode, expectedLabel) => {
    const res = resolveGeoCoordinates({ nodeName })
    expect(res.countryCode).toBe(expectedCode)
    expect(res.label).toBe(expectedLabel)
    expect(res.isApproximate).toBe(true)
  })

  it.each([
    ['DE 01 Relay', 'DE', 'Germany'],
    ['GB 01 Exit', 'GB', 'United Kingdom']
  ])('falls back to country coordinates for %s', (nodeName, expectedCode, expectedLabel) => {
    const res = resolveGeoCoordinates({ nodeName })
    expect(res.countryCode).toBe(expectedCode)
    expect(res.label).toBe(expectedLabel)
    expect(res.isApproximate).toBe(true)
  })

  it('handles direct mode with fallback and with live coordinates', () => {
    const fallback = resolveGeoCoordinates({ isDirect: true })
    expect(fallback.label).toBe('Direct Local')
    expect(fallback.isApproximate).toBe(true)

    const live = resolveGeoCoordinates({
      isDirect: true,
      latitude: 31.2304,
      longitude: 121.4737,
      countryCode: 'CN',
      city: 'Shanghai'
    })
    expect(live.label).toBe('Shanghai')
    expect(live.countryCode).toBe('CN')
    expect(live.isApproximate).toBe(false)
  })
})

describe('projectGeo', () => {
  it('keeps major global hubs inside map bounds with monotonic lon/lat ordering', () => {
    const la = projectGeo(-118.2437, 34.0522)
    const london = projectGeo(-0.1276, 51.5072)
    const singapore = projectGeo(103.8198, 1.3521)
    const hongKong = projectGeo(114.1694, 22.3193)
    const tokyo = projectGeo(139.6503, 35.6762)
    const sydney = projectGeo(151.2093, -33.8688)

    for (const [x, y] of [la, london, singapore, hongKong, tokyo, sydney]) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(MAP_WIDTH)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(MAP_HEIGHT)
    }

    expect(la[0]).toBeLessThan(london[0])
    expect(london[0]).toBeLessThan(singapore[0])
    expect(singapore[0]).toBeLessThan(hongKong[0])
    expect(hongKong[0]).toBeLessThan(tokyo[0])

    expect(london[1]).toBeLessThan(tokyo[1])
    expect(tokyo[1]).toBeLessThan(hongKong[1])
    expect(hongKong[1]).toBeLessThan(singapore[1])
    expect(singapore[1]).toBeLessThan(sydney[1])
  })
})
