import { describe, expect, it, vi } from 'vitest'
import { aggregateLiveProxyUsage, createLiveProxyUsageStore } from './use-live-proxy-usage'

describe('aggregateLiveProxyUsage', () => {
  it('tracks multiple simultaneously in-use proxy nodes and ignores DIRECT/REJECT', () => {
    const usage = aggregateLiveProxyUsage([
      { chains: ['🇯🇵 JP 01', 'JP', 'Proxy'] },
      { chains: ['🇯🇵 JP 01', 'JP', 'Proxy'] },
      { chains: ['🇸🇬 SG 01', 'SG', 'Proxy'] },
      { chains: ['DIRECT'] },
      { chains: ['REJECT'] }
    ])

    expect(usage.totalProxiedConnections).toBe(3)
    expect(usage.nodeCounts['🇯🇵 JP 01']).toBe(2)
    expect(usage.nodeCounts['🇸🇬 SG 01']).toBe(1)
    expect(usage.groupCounts.JP).toBe(2)
    expect(usage.groupCounts.SG).toBe(1)
    expect(usage.groupCounts.Proxy).toBe(3)
    expect(usage.activeProxyNodes.map((n) => [n.name, n.count])).toEqual([
      ['🇯🇵 JP 01', 2],
      ['🇸🇬 SG 01', 1]
    ])
  })

  it('returns empty usage when no proxied connections are active', () => {
    const usage = aggregateLiveProxyUsage([{ chains: ['DIRECT'] }])
    expect(usage.totalProxiedConnections).toBe(0)
    expect(usage.activeProxyNodes).toEqual([])
  })
})

it('counts proxy and group names that overlap Object properties', () => {
  const usage = aggregateLiveProxyUsage([{ chains: ['constructor', '__proto__', 'toString'] }])
  expect(usage.nodeCounts['constructor']).toBe(1)
  expect(usage.groupCounts['__proto__']).toBe(1)
  expect(usage.groupCounts['toString']).toBe(1)
})

it('shares one subscription and only publishes changed usage', () => {
  const stop = vi.fn()
  const listen = vi.fn((_onSnapshot: (info: IMihomoConnectionsInfo) => void) => stop)
  const store = createLiveProxyUsageStore(listen)
  const first = vi.fn()
  const second = vi.fn()
  const offFirst = store.subscribe(first)
  const offSecond = store.subscribe(second)
  expect(listen).toHaveBeenCalledOnce()
  const emit = (chains: string[]) =>
    listen.mock.calls[0][0]({ connections: [{ chains }] } as IMihomoConnectionsInfo)
  emit(['node', 'JP'])
  emit(['node', 'JP'])
  expect(first).toHaveBeenCalledOnce()
  offFirst()
  expect(stop).not.toHaveBeenCalled()
  emit(['node', 'SG'])
  expect(second).toHaveBeenCalledTimes(2)
  expect(store.getSnapshot().groupCounts.SG).toBe(1)
  offSecond()
  expect(stop).toHaveBeenCalledOnce()
  expect(store.getSnapshot().totalProxiedConnections).toBe(0)
})
