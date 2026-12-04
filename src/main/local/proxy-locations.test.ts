import { describe, expect, it, vi } from 'vitest'
import { groupByMeasuredLocation, measureLocations } from './proxy-locations'

describe('proxy exit locations', () => {
  it('groups only verified locations and keeps failed or untested nodes accessible', () => {
    const groups = groupByMeasuredLocation([
      { id: 'a', name: 'A', location: { country: 'JP', checkedAt: 4 } },
      { id: 'b', name: 'B' },
      { id: 'c', name: 'C', location: { country: 'SG', checkedAt: 3 } },
      { id: 'd', name: 'D', location: { country: 'JP', checkedAt: 5 } }
    ])
    expect(groups.map((g) => [g.country, g.proxies.map((p) => p.id)])).toEqual([
      ['JP', ['a', 'd']],
      ['SG', ['c']],
      [null, ['b']]
    ])
  })
  it('uses bounded concurrency and keeps the last verified result on failure', async () => {
    let active = 0,
      maxActive = 0
    const probe = vi.fn(async (id: string) => {
      active++
      maxActive = Math.max(active, maxActive)
      await new Promise((resolve) => setTimeout(resolve, 3))
      active--
      if (id === 'b') throw new Error('timeout')
      return { country: 'JP', checkedAt: 10 }
    })
    const results = await measureLocations(
      ['a', 'b', 'c'],
      { b: { country: 'US', checkedAt: 1 } },
      probe,
      { concurrency: 2 }
    )
    expect(maxActive).toBeLessThanOrEqual(2)
    expect(results.locations.b).toEqual({ country: 'US', checkedAt: 1 })
    expect(results.failures).toEqual(['b'])
    expect(results.locations.a.country).toBe('JP')
  })
  it('ignores results for removed nodes and stops scheduling after cancellation', async () => {
    const controller = new AbortController()
    const probe = vi.fn(async () => {
      controller.abort()
      return { country: 'JP', checkedAt: 10 }
    })
    const result = await measureLocations(['removed', 'later'], {}, probe, {
      concurrency: 1,
      signal: controller.signal,
      isCurrent: (id) => id !== 'removed'
    })
    expect(probe).toHaveBeenCalledTimes(1)
    expect(result.locations).toEqual({})
  })
  it('reports persistence errors rather than treating them as proxy failures', async () => {
    const onResult = vi.fn(async () => {
      throw new Error('storage unavailable')
    })
    await expect(
      measureLocations(['a'], {}, async () => ({ country: 'JP', checkedAt: 10 }), { onResult })
    ).rejects.toThrow('storage unavailable')
    expect(onResult).toHaveBeenCalledOnce()
  })
})
