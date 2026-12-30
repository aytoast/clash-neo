import { describe, it, expect, vi } from 'vitest'
import { createServiceMatcher } from '../../utils/service-attribution'
import type { RouteSample } from '../../../../shared/trafficUsage'
import {
  groupRoutes,
  matchedRule,
  signalFor,
  routePurpose,
  laterSetup,
  reviewInRouting,
  takeActivityRequest,
  exactHostRule
} from './recent-routes'

describe('Activity links to Routing', () => {
  it('prefills a single address, never a parent suffix or subnet', () => {
    expect(exactHostRule('api.media.example.co.uk.')).toEqual({
      type: 'DOMAIN',
      payload: 'api.media.example.co.uk'
    })
    expect(exactHostRule('198.51.100.5')).toEqual({ type: 'IP-CIDR', payload: '198.51.100.5/32' })
    expect(exactHostRule('2001:db8::2')).toEqual({ type: 'IP-CIDR6', payload: '2001:db8::2/128' })
    expect(exactHostRule('example.org,REJECT').payload).toBe('')
  })
  it('keeps hostnames out of the navigation state and consumes a request once', () => {
    const request = { kind: 'override' as const, host: 'v3.douyinvod.com' }
    const obsolete = reviewInRouting(request)
    const active = reviewInRouting(request)
    expect(JSON.stringify(active)).not.toContain(request.host)
    expect(takeActivityRequest(obsolete.state)).toBeUndefined()
    expect(takeActivityRequest(null)).toBeUndefined()
    expect(takeActivityRequest(active.state)).toEqual(request)
    expect(takeActivityRequest(active.state)).toBeUndefined()
  })
  it('expires an abandoned draft without waiting for another navigation', () => {
    vi.useFakeTimers()
    try {
      const { state } = reviewInRouting({ kind: 'override', host: 'example.org' })
      vi.advanceTimersByTime(30001)
      expect(takeActivityRequest(state)).toBeUndefined()
    } finally {
      vi.useRealTimers()
    }
  })
})
const resolve = createServiceMatcher([])
const now = 1_800_000_000_000
const row = (patch: Partial<RouteSample> = {}): RouteSample => ({
  at: now - 2000,
  host: 'v3.douyinvod.com',
  network: 'tcp',
  rule: 'DomainSuffix',
  payload: 'douyinvod.com',
  group: 'Proxy',
  node: 'JP',
  lookup: 100,
  dial: 90,
  attempts: 1,
  error: '',
  waitMs: 0,
  ...patch
})
describe('Recent Android routes', () => {
  it('keeps a slow successful connection, later faster attempts and different exits distinct', () => {
    const groups = groupRoutes(
      [
        row({ dial: 3100 }),
        row({ at: now - 500 }),
        row({ node: 'DIRECT', group: 'DIRECT' }),
        row({ host: 'p.douyinpic.com', dial: 2200 })
      ],
      resolve,
      now
    )
    expect(groups).toHaveLength(1)
    expect(groups[0].service?.name).toBe('抖音')
    expect(groups[0].rows).toHaveLength(3)
    expect(groups[0].rows[0].worst.dial).toBe(3100)
    expect(groups[0].rows[0].last.dial).toBe(90)
    expect(groups[0].rows[0].count).toBe(2)
    expect(laterSetup(groups[0].rows[0])).toBe(190)
  })
  it('does not label blocked ads or later bytes as a slow TCP dial', () => {
    expect(signalFor(row({ error: 'blocked', dial: 3000 }))).toBe('blocked')
    expect(signalFor(row({ error: 'waiting', dial: 0, waitMs: 3000 }))).toBe('waiting')
    expect(signalFor(row({ lookup: 1900, dial: 20 }))).toBe('lookup')
    expect(signalFor(row({ attempts: 2 }))).toBe('retry')
    expect(signalFor(row({ error: 'dns', dial: 2300 }))).toBe('dns')
    expect(signalFor(row({ dial: 150 }))).toBe('ok')
  })
  it('uses a five-minute window and filters by aliases without attributing publisher domains', () => {
    const samples = [
      row({ at: now - 301000, error: 'timeout' }),
      row(),
      row({ host: 'a.byteimg.com', payload: 'byteimg.com', error: 'refused' }),
      row({ at: now + 500 })
    ]
    for (const q of ['Douyin', '抖音', 'douyinvod']) {
      const filtered = groupRoutes(samples, resolve, now, undefined, q)
      expect(filtered).toHaveLength(1)
      expect(filtered[0].rows[0].count).toBe(1)
    }
    expect(groupRoutes(samples, resolve, now, 'douyin')).toHaveLength(1)
    expect(groupRoutes(samples, resolve, now, 'chatgpt')).toHaveLength(0)
  })
  it('only describes dedicated video, image or static hosts and distinguishes later connections', () => {
    expect(routePurpose('v3.douyinvod.com')).toBe('video')
    expect(routePurpose('p3.douyinpic.com')).toBe('image')
    expect(routePurpose('static.idouyinstatic.com')).toBe('static')
    for (const host of [
      'd.douyinvod.com.evil.net',
      'nondouyinpic.com',
      'api.amemv.com',
      'img.byteimg.com'
    ])
      expect(routePurpose(host)).toBeUndefined()
    const waiting = row({ waitMs: 3600, error: 'waiting', replied: false })
    const rows = groupRoutes([waiting, row({ at: now - 300 })], resolve, now)[0].rows
    expect(laterSetup(rows[0])).toBeUndefined()
  })
  it('matches the empty core payload to the override editor label for a final MATCH', () => {
    const sample = row({ rule: 'Match', payload: '' })
    expect(matchedRule(sample, { type: 'MATCH', payload: 'MATCH', proxy: 'Proxy' })).toBe(true)
    expect(matchedRule(sample, { type: 'MATCH', payload: 'MATCH', proxy: 'DIRECT' })).toBe(false)
  })
  it('matches only the recorded rule type, payload and policy, never just the exit', () => {
    expect(
      matchedRule(row(), { type: 'DOMAIN-SUFFIX', payload: 'douyinvod.com', proxy: 'Proxy' })
    ).toBe(true)
    expect(matchedRule(row(), { type: 'Domain', payload: 'douyinvod.com', proxy: 'Proxy' })).toBe(
      false
    )
    expect(
      matchedRule(row(), { type: 'DomainSuffix', payload: 'douyinvod.com', proxy: 'JP' })
    ).toBe(false)
    expect(
      matchedRule(row({ rule: 'Match', payload: '' }), {
        type: 'MATCH',
        payload: '',
        proxy: 'Proxy'
      })
    ).toBe(true)
  })
})
