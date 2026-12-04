export type UnifiedProxyCatalog = {
  usesActiveLocalConfig: boolean
  sources: Array<{
    id: string
    name: string
    status: 'ready' | 'partial' | 'error'
    usingSnapshot?: boolean
  }>
  groups: Array<{ country: string | null; proxyIds: string[] }>
  proxies: Array<{
    id: string
    name: string
    runtimeNames?: string[]
    origins: Array<{
      sourceId: string
      sourceName: string
      originalName: string
      runtimeName: string
    }>
    location?: { country: string; checkedAt: number }
    locationStatus: 'ready' | 'unknown' | 'failed'
  }>
}
