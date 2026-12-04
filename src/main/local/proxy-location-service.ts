import type { UnifiedProxyCatalog } from '../../shared/proxy-catalog'
import { getAppConfig } from '../config/app'
import { mihomoCorePath } from '../utils/dirs'
import { probeProxyExit } from './proxy-exit-probe'
import { measureLocations } from './proxy-locations'
import {
  getCatalogProbeTargets,
  getUnifiedProxyCatalog,
  recordLocationFailures,
  recordMeasuredLocations
} from './source-catalog'
import type { ProxyLocation } from './proxy-catalog'

type Dependencies = {
  catalog: () => Promise<UnifiedProxyCatalog>
  targets: (ids: readonly string[]) => Promise<
    Array<{
      id: string
      definition: Record<string, unknown>
      dependencies?: Record<string, unknown>[]
    }>
  >
  record: (locations: Record<string, ProxyLocation>) => Promise<void>
  failures?: (ids: readonly string[]) => Promise<void>
  notify?: () => void | Promise<void>
  probe: (
    definition: Record<string, unknown>,
    signal?: AbortSignal,
    dependencies?: Record<string, unknown>[]
  ) => Promise<ProxyLocation>
  now: () => number
  signal?: AbortSignal
}
export function createProxyLocationRefresher(deps: Dependencies): (() => Promise<{
  checked: number
  failed: number
}>) & {
  afterCurrent: () => Promise<{ checked: number; failed: number }>
} {
  let pending: Promise<{ checked: number; failed: number }> | undefined
  const refresh = (): Promise<{ checked: number; failed: number }> => {
    if (pending) return pending
    const run = async (): Promise<{ checked: number; failed: number }> => {
      if (deps.signal?.aborted) return { checked: 0, failed: 0 }
      const view = await deps.catalog()
      const staleBefore = deps.now() - 24 * 60 * 60 * 1000
      const ids = view.proxies
        .filter((proxy) => !proxy.location || proxy.location.checkedAt < staleBefore)
        .map((proxy) => proxy.id)
      const targets = await deps.targets(ids)
      const byId = new Map(targets.map((target) => [target.id, target]))
      const result = await measureLocations(
        [...byId.keys()],
        {},
        (id, signal) => {
          const target = byId.get(id)
          if (!target) throw new Error('Proxy is no longer available')
          return deps.probe(target.definition, signal, target.dependencies)
        },
        {
          concurrency: 2,
          signal: deps.signal,
          onResult: async (id, location) => {
            if (deps.signal?.aborted) return
            if (location) await deps.record({ [id]: location })
            else await deps.failures?.([id])
            if (!deps.signal?.aborted) await deps.notify?.()
          }
        }
      )
      return { checked: byId.size, failed: result.failures.length }
    }
    pending = run().finally(() => {
      pending = undefined
    })
    return pending
  }
  return Object.assign(refresh, {
    // A source change during a manual scan must be checked after that scan's snapshot.
    afterCurrent: () => (pending ? pending.then(refresh, refresh) : refresh())
  })
}

export function createProxyLocationScheduler(
  scan: () => Promise<unknown>,
  onError: (error: unknown) => void,
  delayMs = 1000,
  intervalMs = 60 * 60 * 1000
): { schedule: () => void; stop: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined
  let running = false
  let dirty = false
  let stopped = false
  const run = async (): Promise<void> => {
    timer = undefined
    if (running || stopped) return
    running = true
    try {
      while (dirty && !stopped) {
        dirty = false
        try {
          await scan()
        } catch (error) {
          onError(error)
        }
      }
    } finally {
      running = false
    }
  }
  const schedule = (): void => {
    if (stopped) return
    dirty = true
    if (!running && !timer) {
      timer = setTimeout(() => {
        void run()
      }, delayMs)
      timer.unref?.()
    }
  }
  const periodic = setInterval(schedule, intervalMs)
  periodic.unref?.()
  return {
    schedule,
    stop: () => {
      stopped = true
      dirty = false
      if (timer) clearTimeout(timer)
      clearInterval(periodic)
    }
  }
}

const stopController = new AbortController()

export const refreshProxyLocations = createProxyLocationRefresher({
  catalog: getUnifiedProxyCatalog,
  targets: getCatalogProbeTargets,
  record: recordMeasuredLocations,
  failures: recordLocationFailures,
  notify: async () => {
    const { BrowserWindow } = await import('electron')
    for (const window of BrowserWindow.getAllWindows())
      window.webContents.send('proxyCatalogUpdated')
  },
  probe: async (definition, signal, dependencies) => {
    const { core = 'mihomo' } = await getAppConfig()
    return probeProxyExit({
      executable: mihomoCorePath(core),
      proxy: definition,
      dependencies,
      signal
    })
  },
  now: Date.now,
  signal: stopController.signal
})

const scheduler = createProxyLocationScheduler(
  () => refreshProxyLocations.afterCurrent(),
  (error) => {
    void import('../utils/logger').then(({ logger }) =>
      logger.warn('[Proxy locations] Check failed:', error)
    )
  }
)
export const scheduleProxyLocationRefresh = scheduler.schedule
export function stopProxyLocationChecks(): void {
  scheduler.stop()
  stopController.abort()
}
