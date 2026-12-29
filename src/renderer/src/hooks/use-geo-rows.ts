import { useEffect, useMemo, useRef, useState } from 'react'
import { getGeoNetworkData, getGeoSiteData, getRuntimeConfig } from '@renderer/utils/ipc'
import { GEO_SOURCE_DEFS, type GeoSourceKey } from '@renderer/utils/sources'
import GeoWorker from '@renderer/components/rules/geo-rows.worker?worker&inline'
import type {
  GeoInput,
  GeoOutput,
  GeoPage,
  GeoQuery,
  RoutingCondition
} from '@renderer/components/rules/geo-rows'

export function useGeoRows(
  source: GeoSourceKey | undefined,
  rules: IMihomoRulesDetail[],
  query: GeoQuery
) {
  const [mode, setMode] = useState<'geoip' | 'mmdb'>()
  const active = source === 'geoip' || source === 'mmdb' ? mode === source : true
  const [revision, setRevision] = useState(0)
  const [state, setState] = useState<{
    source?: GeoSourceKey
    page?: GeoPage
    error?: boolean
    loading?: boolean
  }>({})
  const [worker, setWorker] = useState<Worker>()
  const sequence = useRef(0)
  const start = useRef(0)
  useEffect(() => {
    start.current = 0
  }, [source, query])
  const label = GEO_SOURCE_DEFS.find((d) => d.key === source)?.label
  const retry = () => setRevision((r) => r + 1)
  useEffect(() => {
    if (!source) return
    const off = window.electron.ipcRenderer.on('profileConfigUpdated', retry)
    window.addEventListener('geosite-updated', retry)
    return () => {
      off?.()
      window.removeEventListener('geosite-updated', retry)
    }
  }, [source])

  useEffect(() => {
    setWorker(undefined)
    if (!source) return
    let disposed = false
    let engine: Worker | undefined
    const fail = () => {
      if (disposed) return
      setState({ source, error: true })
      engine?.terminate()
      setWorker(undefined)
    }
    setState({ source, loading: true })
    const start = async () => {
      const [bytes, backend] = await Promise.all([
        source === 'geosite' ? getGeoSiteData() : getGeoNetworkData(source),
        source === 'geoip' || source === 'mmdb'
          ? getRuntimeConfig()
              .then((config) => (config['geodata-mode'] ? ('geoip' as const) : ('mmdb' as const)))
              .catch(() => undefined)
          : undefined
      ])
      if (disposed) return
      setMode(backend)
      engine = new GeoWorker()
      engine.onerror = fail
      engine.onmessage = ({ data }: MessageEvent<GeoOutput>) => {
        if (disposed) return
        if ('error' in data) {
          fail()
          return
        }
        if (sequence.current === data.id) setState({ source, page: data.page })
      }
      // Copy only the supplied byte range, never the backing store of a pooled IPC buffer.
      const data = bytes instanceof Uint8Array ? new Uint8Array(bytes).buffer : bytes
      engine.postMessage({ task: 'load', source, bytes: data } satisfies GeoInput, [data])
      setWorker(engine)
    }
    void start().catch(fail)
    return () => {
      disposed = true
      engine?.terminate()
    }
  }, [source, revision])
  const enabledRules = useMemo(
    () =>
      !source
        ? []
        : rules
            .filter((r) => !r.extra?.disabled)
            .map(({ type, payload, proxy, extra }): RoutingCondition => ({
              type,
              payload,
              proxy,
              hits: extra?.hitCount
            })),
    [rules, source]
  )
  useEffect(() => {
    worker?.postMessage({ task: 'routes', rules: enabledRules, active } satisfies GeoInput)
  }, [worker, enabledRules, active])
  useEffect(() => {
    if (!worker) return
    const id = ++sequence.current
    const timer = setTimeout(
      () => {
        setState((s) => ({ ...s, loading: true }))
        worker.postMessage({ task: 'query', query, start: start.current, id } satisfies GeoInput)
      },
      query.search ? 110 : 0
    )
    return () => clearTimeout(timer)
  }, [worker, query, enabledRules, active])
  const changePage = (next: number) => {
    if (!worker) return
    start.current = next
    setState((s) => ({ ...s, loading: true }))
    worker.postMessage({ task: 'page', start: next, id: ++sequence.current } satisfies GeoInput)
  }
  const result = state.source === source ? state : {}
  return {
    page: result.page,
    loading: result.loading || (!result.error && !result.page),
    error: result.error,
    changePage,
    retry,
    label,
    mode,
    active
  }
}
