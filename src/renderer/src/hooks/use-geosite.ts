import { useEffect, useMemo, useRef, useState } from 'react'
import useSWR from 'swr'
import { getGeoSiteData } from '@renderer/utils/ipc'
import {
  createGeoSiteMatcher,
  normalizeGeoSiteHost,
  parseGeoSite,
  type GeoSiteCategory
} from '@renderer/utils/geosite'
import PatternWorker from '@renderer/utils/geosite-patterns.worker?worker&inline'

export type { GeoSiteCategory } from '@renderer/utils/geosite'

const empty: GeoSiteCategory[] = []
const noMatch = (_host: string): undefined => undefined

async function loadGeoSite() {
  const bytes = await getGeoSiteData()
  const categories = parseGeoSite(bytes)
  return { categories, ...createGeoSiteMatcher(categories) }
}

export function useGeoSite(enabled = true) {
  const { data, error, isLoading, mutate } = useSWR(
    enabled ? 'getGeoSiteData' : null,
    loadGeoSite,
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      shouldRetryOnError: false,
      dedupingInterval: 10000
    }
  )
  useEffect(() => {
    if (!enabled) return
    const reload = (): void => {
      void mutate()
    }
    const unsubscribe = window.electron.ipcRenderer.on('profileConfigUpdated', reload)
    window.addEventListener('geosite-updated', reload)
    return () => {
      unsubscribe?.()
      window.removeEventListener('geosite-updated', reload)
    }
  }, [enabled, mutate])
  return {
    categories: error ? empty : (data?.categories ?? empty),
    match: error ? noMatch : (data?.match ?? noMatch),
    patterns: error ? undefined : data?.patterns,
    loading: isLoading,
    error: error
      ? 'Cannot read the local GeoSite database. Update GeoSite and try again.'
      : undefined,
    retry: (): void => {
      void mutate()
    }
  }
}

// Never execute expressions from a user-selected database on the UI thread.
// Only send unresolved hosts from the current view to the local worker.
export function useGeoSitePatterns(
  patterns: Map<string, string> | undefined,
  match: (host: string) => string | undefined,
  hosts: string[]
) {
  const worker = useRef<Worker | undefined>(undefined)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [hits, setHits] = useState<{ source: Map<string, string>; labels: Map<string, string> }>()
  const pending = useMemo(() => {
    if (!patterns?.size) return ''
    const names = new Set<string>()
    for (const raw of hosts) {
      const host = normalizeGeoSiteHost(raw)
      if (host && !names.has(host) && !match(host)) names.add(host)
    }
    return [...names].sort().join('\n')
  }, [patterns, match, hosts])
  useEffect(() => {
    if (!patterns?.size) return
    let engine: Worker
    try {
      engine = new PatternWorker()
    } catch {
      // Some web views disallow workers. Exact, suffix and keyword lookup still work.
      return
    }
    worker.current = engine
    engine.onmessage = (event: MessageEvent<Map<string, string>>) => {
      clearTimeout(timer.current)
      timer.current = undefined
      setHits({ source: patterns, labels: event.data })
    }
    engine.postMessage(patterns)
    return () => {
      clearTimeout(timer.current)
      timer.current = undefined
      engine.terminate()
      worker.current = undefined
    }
  }, [patterns])
  useEffect(() => {
    const engine = worker.current
    if (!engine || !patterns || !pending) return
    timer.current ??= setTimeout(() => {
      engine.terminate()
      worker.current = undefined
    }, 1500)
    engine.postMessage(pending.split('\n'))
  }, [pending, patterns])
  return useMemo(() => {
    if (!hits || hits.source !== patterns || !pending) return match
    return (host: string) => match(host) ?? hits.labels.get(normalizeGeoSiteHost(host))
  }, [match, patterns, hits, pending])
}
