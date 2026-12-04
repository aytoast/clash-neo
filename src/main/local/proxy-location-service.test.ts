import { describe, expect, it, vi } from 'vitest'
import type { UnifiedProxyCatalog } from '../../shared/proxy-catalog'
vi.mock('../utils/dirs', () => ({ dataDir: () => 'unused', mihomoCorePath: () => 'unused' }))
vi.mock('../config/app', () => ({ getAppConfig: vi.fn() }))
import {
  createProxyLocationRefresher,
  createProxyLocationScheduler
} from './proxy-location-service'

describe('automatic exit location refresh', () => {
  it('passes the source-specific proxy chain to the exit probe', async () => {
    const definition = { name: 'exit', 'dialer-proxy': 'hop' }
    const dependencies = [{ name: 'hop', server: 'hop.invalid' }]
    const probe = vi.fn(async () => ({ country: 'JP', checkedAt: 1000 }))
    const refresh = createProxyLocationRefresher({
      catalog: async () => ({
        usesActiveLocalConfig: true,
        sources: [],
        groups: [],
        proxies: [{ id: 'exit', name: 'Exit', origins: [], locationStatus: 'unknown' }]
      }),
      targets: async () => [{ id: 'exit', definition, dependencies }],
      record: async () => {},
      probe,
      now: () => 1000
    })
    await refresh()
    expect(probe).toHaveBeenCalledWith(definition, undefined, dependencies)
  })
  it('checks stale nodes once, retains failed locations, and saves only successful results', async () => {
    const catalog: UnifiedProxyCatalog = {
      usesActiveLocalConfig: true,
      sources: [],
      groups: [],
      proxies: [
        { id: 'a', name: 'A', origins: [], locationStatus: 'unknown' },
        {
          id: 'b',
          name: 'B',
          origins: [],
          location: { country: 'SG', checkedAt: 1 },
          locationStatus: 'ready'
        },
        {
          id: 'c',
          name: 'C',
          origins: [],
          location: { country: 'US', checkedAt: 999999999 },
          locationStatus: 'ready'
        }
      ]
    }
    const record = vi.fn(async () => {})
    const failures = vi.fn(async () => {})
    const notify = vi.fn()
    const probe = vi.fn(async (definition: Record<string, unknown>) => {
      if (definition.id === 'b') throw new Error('offline')
      return { country: 'JP', checkedAt: 1000000000 }
    })
    const refresh = createProxyLocationRefresher({
      catalog: vi.fn(async () => catalog),
      targets: vi.fn(async (ids) => ids.map((id) => ({ id, definition: { id } }))),
      record,
      failures,
      notify,
      probe,
      now: () => 1000000000
    })
    const result = await refresh()
    expect(result).toEqual({ checked: 2, failed: 1 })
    expect(probe).toHaveBeenCalledTimes(2)
    expect(record).toHaveBeenCalledWith({ a: { country: 'JP', checkedAt: 1000000000 } })
    expect(failures).toHaveBeenCalledWith(['b'])
    expect(notify).toHaveBeenCalledTimes(2)
  })
  it('coalesces overlapping refresh requests', async () => {
    let finish!: (value: { country: string; checkedAt: number }) => void
    const probe = vi.fn(
      () =>
        new Promise<{ country: string; checkedAt: number }>((resolve) => {
          finish = resolve
        })
    )
    const refresh = createProxyLocationRefresher({
      catalog: vi.fn(async () => ({
        usesActiveLocalConfig: true,
        sources: [],
        groups: [],
        proxies: [{ id: 'a', name: 'A', origins: [], locationStatus: 'unknown' as const }]
      })),
      targets: vi.fn(async () => [{ id: 'a', definition: {} }]),
      record: vi.fn(async () => {}),
      probe,
      now: () => 1000
    })
    const a = refresh()
    const b = refresh()
    await vi.waitFor(() => expect(probe).toHaveBeenCalledOnce())
    finish({ country: 'JP', checkedAt: 1000 })
    await Promise.all([a, b])
    expect(probe).toHaveBeenCalledOnce()
  })
  it('checks newly added nodes when a source update arrives during a manual scan', async () => {
    let finish!: (value: { country: string; checkedAt: number }) => void
    const locations: Record<string, { country: string; checkedAt: number }> = {}
    let ids = ['a']
    const probe = vi.fn(async (node: Record<string, unknown>) => {
      if (node.id === 'a')
        return new Promise<{ country: string; checkedAt: number }>((resolve) => {
          finish = resolve
        })
      return { country: 'US', checkedAt: 1000 }
    })
    const refresh = createProxyLocationRefresher({
      catalog: async () => ({
        usesActiveLocalConfig: true,
        sources: [],
        groups: [],
        proxies: ids.map((id) => ({
          id,
          name: id,
          origins: [],
          location: locations[id],
          locationStatus: locations[id] ? ('ready' as const) : ('unknown' as const)
        }))
      }),
      targets: async (requested) => requested.map((id) => ({ id, definition: { id } })),
      record: async (result) => {
        Object.assign(locations, result)
      },
      probe,
      now: () => 1000
    })
    const manual = refresh()
    await vi.waitFor(() => expect(probe).toHaveBeenCalledOnce())
    ids = ['a', 'b']
    const scan = vi.fn(() => refresh.afterCurrent())
    const scheduler = createProxyLocationScheduler(scan, () => {}, 0)
    try {
      scheduler.schedule()
      await vi.waitFor(() => expect(scan).toHaveBeenCalledOnce())
      finish({ country: 'JP', checkedAt: 1000 })
      await manual
      await vi.waitFor(() => expect(locations.b).toEqual({ country: 'US', checkedAt: 1000 }))
      expect(locations.a).toEqual({ country: 'JP', checkedAt: 1000 })
      expect(probe).toHaveBeenCalledTimes(2)
    } finally {
      scheduler.stop()
    }
  })
  it('runs a scheduled follow-up even if the in-flight scan fails', async () => {
    let fail!: (error: Error) => void
    const catalog = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise((_resolve, reject) => {
            fail = reject
          })
      )
      .mockResolvedValue({ usesActiveLocalConfig: true, sources: [], groups: [], proxies: [] })
    const refresh = createProxyLocationRefresher({
      catalog,
      targets: async () => [],
      record: async () => {},
      probe: async () => ({ country: 'JP', checkedAt: 1000 }),
      now: () => 1000
    })
    const manual = refresh().catch(() => undefined)
    const followUp = refresh.afterCurrent()
    fail(new Error('temporary failure'))
    await manual
    await expect(followUp).resolves.toEqual({ checked: 0, failed: 0 })
    expect(catalog).toHaveBeenCalledTimes(2)
  })
  it('saves completed measurements while other nodes are still being checked', async () => {
    let finish!: (value: { country: string; checkedAt: number }) => void
    const record = vi.fn(async () => {})
    const notify = vi.fn()
    const refresh = createProxyLocationRefresher({
      catalog: vi.fn(async () => ({
        usesActiveLocalConfig: true,
        sources: [],
        groups: [],
        proxies: ['a', 'b'].map((id) => ({
          id,
          name: id,
          origins: [],
          locationStatus: 'unknown' as const
        }))
      })),
      targets: vi.fn(async (ids) => ids.map((id) => ({ id, definition: { id } }))),
      record,
      notify,
      probe: vi.fn(async (definition) => {
        if (definition.id === 'a') return { country: 'JP', checkedAt: 1000 }
        return new Promise<{ country: string; checkedAt: number }>((resolve) => {
          finish = resolve
        })
      }),
      now: () => 1000
    })
    const pending = refresh()
    await vi.waitFor(() =>
      expect(record).toHaveBeenCalledWith({ a: { country: 'JP', checkedAt: 1000 } })
    )
    expect(notify).toHaveBeenCalled()
    finish({ country: 'US', checkedAt: 1000 })
    await pending
    expect(record).toHaveBeenCalledWith({ b: { country: 'US', checkedAt: 1000 } })
  })
  it('does not save partial results after shutdown', async () => {
    const controller = new AbortController()
    const record = vi.fn(async () => {})
    const refresh = createProxyLocationRefresher({
      catalog: vi.fn(async () => ({
        usesActiveLocalConfig: true,
        sources: [],
        groups: [],
        proxies: [{ id: 'a', name: 'A', origins: [], locationStatus: 'unknown' as const }]
      })),
      targets: vi.fn(async () => [{ id: 'a', definition: {} }]),
      record,
      probe: vi.fn(async () => {
        controller.abort()
        return { country: 'JP', checkedAt: 1000 }
      }),
      now: () => 1000,
      signal: controller.signal
    })
    await refresh()
    expect(record).not.toHaveBeenCalled()
  })
})

describe('location scheduling', () => {
  it('retries checks periodically and stops scheduling after shutdown', async () => {
    vi.useFakeTimers()
    const scan = vi.fn(async () => {})
    const scheduler = createProxyLocationScheduler(scan, () => {}, 0, 60_000)
    try {
      scheduler.schedule()
      await vi.advanceTimersByTimeAsync(1)
      expect(scan).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(60_000)
      expect(scan).toHaveBeenCalledTimes(2)
      scheduler.stop()
      await vi.advanceTimersByTimeAsync(120_000)
      expect(scan).toHaveBeenCalledTimes(2)
    } finally {
      scheduler.stop()
      vi.useRealTimers()
    }
  })
  it('retries failed nodes without checking fresh successful nodes again', async () => {
    vi.useFakeTimers()
    const locations: Record<string, { country: string; checkedAt: number }> = {}
    const probe = vi.fn(async (definition: Record<string, unknown>) => {
      if (
        definition.id === 'a' &&
        probe.mock.calls.filter(([item]) => item.id === 'a').length === 1
      )
        throw new Error('offline')
      return { country: 'JP', checkedAt: Date.now() }
    })
    const refresh = createProxyLocationRefresher({
      catalog: async () => ({
        usesActiveLocalConfig: true,
        sources: [],
        groups: [],
        proxies: ['a', 'b'].map((id) => ({
          id,
          name: id,
          origins: [],
          location: locations[id],
          locationStatus: locations[id] ? 'ready' : 'unknown'
        }))
      }),
      targets: async (ids) => ids.map((id) => ({ id, definition: { id } })),
      record: async (result) => {
        Object.assign(locations, result)
      },
      probe,
      now: Date.now
    })
    const scheduler = createProxyLocationScheduler(refresh, () => {}, 0, 60_000)
    try {
      scheduler.schedule()
      await vi.advanceTimersByTimeAsync(1)
      expect(Object.keys(locations)).toEqual(['b'])
      await vi.advanceTimersByTimeAsync(60_000)
      expect(Object.keys(locations).sort()).toEqual(['a', 'b'])
      expect(probe.mock.calls.filter(([item]) => item.id === 'b')).toHaveLength(1)
    } finally {
      scheduler.stop()
      vi.useRealTimers()
    }
  })
  it('runs another scan when sources change during an active scan', async () => {
    let finish!: () => void
    const scan = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            finish = resolve
          })
      )
      .mockResolvedValue(undefined)
    const scheduler = createProxyLocationScheduler(scan, () => {}, 0)
    try {
      scheduler.schedule()
      await vi.waitFor(() => expect(scan).toHaveBeenCalledOnce())
      scheduler.schedule()
      finish()
      await vi.waitFor(() => expect(scan).toHaveBeenCalledTimes(2))
    } finally {
      scheduler.stop()
    }
  })
})
