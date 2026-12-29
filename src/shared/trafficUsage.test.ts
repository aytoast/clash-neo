import { describe, expect, it } from 'vitest'
import {
  TRAFFIC_USAGE_RESOLUTIONS,
  TrafficUsageAccumulator,
  trafficUsageResolution
} from './trafficUsage'

describe('trafficUsage 1-minute resolution', () => {
  it('stores 1-minute buckets as the finest resolution', () => {
    expect(TRAFFIC_USAGE_RESOLUTIONS[0]).toBe(60_000)
  })

  it('selects resolution matching query range', () => {
    const end = 1_700_000_000_000
    expect(trafficUsageResolution(end - 60 * 60_000, end)).toBe(60_000)
    expect(trafficUsageResolution(end - 24 * 60 * 60_000, end)).toBe(300_000)
    expect(trafficUsageResolution(end - 7 * 24 * 60 * 60_000, end)).toBe(3_600_000)
    expect(trafficUsageResolution(end - 30 * 24 * 60 * 60_000, end)).toBe(86_400_000)
  })

  it('aligns accumulated connection samples to 1-minute boundaries', () => {
    const acc = new TrafficUsageAccumulator()
    const baseMs = 1_700_000_040_000 // 1_700_000_000_000 + 40s
    acc.setEnabled(true, baseMs)
    acc.addSnapshot(
      {
        downloadTotal: 1024,
        uploadTotal: 512,
        connections: [
          {
            id: 'c1',
            start: new Date(baseMs + 1000).toISOString(),
            upload: 512,
            download: 1024,
            chains: ['Proxy'],
            rule: 'MATCH',
            rulePayload: '',
            metadata: {
              sourceIP: '127.0.0.1',
              destinationIP: '1.1.1.1',
              host: 'example.com',
              process: 'curl'
            }
          }
        ]
      } as unknown as IMihomoConnectionsInfo,
      baseMs + 25_000 // +65s -> next minute bucket
    )

    const samples = acc.takePending()
    expect(samples).toHaveLength(1)
    expect(samples[0].bucket).toBe(Math.floor((baseMs + 25_000) / 60_000) * 60_000)
    expect(samples[0].bucket % 60_000).toBe(0)
  })
})
