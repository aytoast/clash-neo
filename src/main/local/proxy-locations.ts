import type { ProxyLocation } from './proxy-catalog'

export type LocationProxy = { id: string; name: string; location?: ProxyLocation }
export type LocationGroup<T extends LocationProxy> = { country: string | null; proxies: T[] }

type Probe = (id: string, signal?: AbortSignal) => Promise<ProxyLocation>
type Options = {
  concurrency?: number
  signal?: AbortSignal
  isCurrent?: (id: string) => boolean
  onResult?: (id: string, location: ProxyLocation | null) => Promise<void>
}

export function groupByMeasuredLocation<T extends LocationProxy>(
  proxies: readonly T[]
): LocationGroup<T>[] {
  const groups = new Map<string | null, T[]>()
  for (const proxy of proxies) {
    const country =
      proxy.location &&
      /^[A-Z]{2}$/.test(proxy.location.country) &&
      Number.isFinite(proxy.location.checkedAt)
        ? proxy.location.country
        : null
    const items = groups.get(country) ?? []
    items.push(proxy)
    groups.set(country, items)
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : a.localeCompare(b)))
    .map(([country, items]) => ({ country, proxies: items }))
}

export async function measureLocations(
  ids: readonly string[],
  previous: Record<string, ProxyLocation>,
  probe: Probe,
  options: Options = {}
): Promise<{ locations: Record<string, ProxyLocation>; failures: string[] }> {
  const locations = { ...previous }
  const failures: string[] = []
  const unique = [...new Set(ids)]
  const concurrency = Math.max(1, Math.min(8, Math.floor(options.concurrency || 4)))
  let index = 0
  async function worker(): Promise<void> {
    while (!options.signal?.aborted) {
      const id = unique[index++]
      if (id === undefined) return
      let location: ProxyLocation | null = null
      try {
        location = await probe(id, options.signal)
        if (
          !/^[A-Z]{2}$/.test(location.country) ||
          !Number.isFinite(location.checkedAt) ||
          location.checkedAt <= 0
        )
          throw new Error('Invalid exit location')
      } catch {
        location = null
      }
      if (options.signal?.aborted || !(options.isCurrent?.(id) ?? true)) continue
      await options.onResult?.(id, location)
      if (location) locations[id] = location
      else failures.push(id)
    }
  }
  const workers = await Promise.allSettled(
    Array.from({ length: Math.min(concurrency, unique.length) }, () => worker())
  )
  const failed = workers.find((worker) => worker.status === 'rejected')
  if (failed?.status === 'rejected') throw failed.reason
  return { locations, failures }
}
