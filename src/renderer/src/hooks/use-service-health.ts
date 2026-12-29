import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { createServiceMatcher } from '../utils/service-attribution'
import { ServiceAssociations } from '../utils/service-associations'
import { serviceRepairStatus } from '../utils/ipc'
import { parseDialFailure, ServiceHealth, type RepairStatus } from '../../../shared/service-health'
import { useGeoSite, type GeoSiteCategory } from './use-geosite'

const cacheKey = 'activity.service-links.v1'
const matchers = new WeakMap<GeoSiteCategory[], ReturnType<typeof createServiceMatcher>>()
const listeners = new Set<() => void>()
let learned = new ServiceAssociations()
let health = new ServiceHealth()
let repair: RepairStatus | undefined
let revision = 0
let dirty = false
const notify = () => {
  revision++
  for (const listener of listeners) listener()
}
const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
const snapshot = () => revision

function known(categories: GeoSiteCategory[]) {
  let match = matchers.get(categories)
  if (!match) {
    match = createServiceMatcher(categories)
    matchers.set(categories, match)
  }
  return match
}

export const supportsRepair = () =>
  typeof window !== 'undefined' &&
  !!window.electron &&
  !('__TAURI_INTERNALS__' in window) &&
  !('__isBrowserShim' in window.electron) &&
  /Electron\//.test(navigator.userAgent)

export function useServiceMatcher(categories: GeoSiteCategory[]) {
  const current = useSyncExternalStore(subscribe, snapshot)
  return useMemo(() => {
    const deterministic = known(categories)
    const associations = learned
    // Each revision publishes a fresh resolver so memoized Activity rows are updated.
    if (current !== revision) return deterministic
    return (host: string, process?: string, sniffHost?: string) =>
      deterministic(host, process, sniffHost) ?? associations.match(host, process)
  }, [categories, current])
}

export function useServiceHealth() {
  useSyncExternalStore(subscribe, snapshot)
  return { recent: health.recent, repair }
}

export function clearServiceLearning() {
  learned = new ServiceAssociations()
  dirty = false
  try {
    localStorage.removeItem(cacheKey)
  } catch {
    /* Storage is optional. */
  }
  notify()
}

// One subscription for the main window. Changing pages must not count open sockets again.
export function useServiceMonitor(config: IAppConfig | undefined, profile?: string) {
  const enabled =
    !!config && config.enableTrafficLogger !== false && config.serviceLearning !== false
  const { categories } = useGeoSite(enabled)
  const ready = !!config
  useEffect(() => {
    if (!ready) return
    if (enabled) {
      let saved = ''
      try {
        saved = localStorage.getItem(cacheKey) ?? ''
      } catch {
        /* Use memory only. */
      }
      learned = new ServiceAssociations(saved)
    } else clearServiceLearning()
    const persist = () => {
      if (!enabled || !dirty) return
      const serialized = learned.serialize()
      try {
        if (serialized) localStorage.setItem(cacheKey, serialized)
        else localStorage.removeItem(cacheKey)
        dirty = false
      } catch {
        /* Private or full storage. */
      }
    }
    const clock = setInterval(persist, 30_000)
    window.addEventListener('pagehide', persist)
    return () => {
      clearInterval(clock)
      window.removeEventListener('pagehide', persist)
      persist()
    }
  }, [enabled, ready])

  useEffect(() => {
    if (!ready) return
    health = new ServiceHealth()
    repair = undefined
    notify()
    const api = window.electron.ipcRenderer
    let previous = new Set<string>()
    let disposed = false
    let updated = false
    const releases = [
      api.on('mihomoLogs', (_event, ...args) => {
        const entry = args[0] as IMihomoLogInfo | undefined
        const failure = entry && parseDialFailure(entry)
        if (failure && health.fail(failure, Date.now())) updated = true
      }),
      api.on('mihomoConnections', (_event, ...args) => {
        const info = args[0] as IMihomoConnectionsInfo | undefined
        if (!info || (!enabled && !health.recent.size)) return
        const now = Date.now()
        const next = new Set<string>()
        const observations: Parameters<ServiceAssociations['observe']>[1] = []
        for (const c of info.connections ?? []) {
          if (health.recent.size && health.received(c, now)) updated = true
          if (!enabled) continue
          next.add(c.id)
          if (previous.has(c.id)) continue
          const { host, process, sniffHost } = c.metadata
          if (host && process && Date.parse(c.start) >= now - 30_000)
            observations.push({
              host,
              process,
              service: known(categories)(host, process, sniffHost)
            })
        }
        previous = next
        if (enabled) {
          const start = learned.revision
          learned.observe(now, observations)
          if (start !== learned.revision) dirty = updated = true
        }
      })
    ]
    if (supportsRepair()) {
      let live = false
      releases.push(
        api.on('serviceRepairUpdated', (_event, ...args) => {
          live = true
          repair = args[0] as RepairStatus | undefined
          notify()
        })
      )
      void serviceRepairStatus()
        .then((value) => {
          if (!disposed && !live) {
            repair = value
            notify()
          }
        })
        .catch(() => {})
    }
    const tick = setInterval(() => {
      const now = Date.now()
      if (repair && now >= repair.until && ['restored', 'unchanged'].includes(repair.phase)) {
        repair = undefined
        updated = true
      }
      if (health.expire(now) || updated) {
        updated = false
        notify()
      }
    }, 1000)
    return () => {
      disposed = true
      clearInterval(tick)
      releases.forEach((release) => release?.())
    }
  }, [categories, enabled, ready, profile])
}
