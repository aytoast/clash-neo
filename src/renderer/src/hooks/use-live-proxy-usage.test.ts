import { describe, expect, it } from 'vitest'
import { aggregateLiveProxyUsage } from './use-live-proxy-usage'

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
