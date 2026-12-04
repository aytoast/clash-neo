import type { UnifiedProxyCatalog } from '../../shared/proxy-catalog'
import { stringify } from '../utils/yaml'
import { PROXY_EXPORT_FORMATS, type ProxyExportFormat } from './proxy-format-converter'

type ExportCatalog = Pick<UnifiedProxyCatalog, 'sources' | 'proxies'>
type Target = { id: string; definition: Record<string, unknown> }
type Converter = (
  input: string,
  target: ProxyExportFormat
) => Promise<{ text: string; omittedConfig: string[] }>

export function assertExportable(target: ProxyExportFormat, catalog: ExportCatalog): void {
  if (!PROXY_EXPORT_FORMATS.includes(target)) throw new Error('Unsupported export format')
  if (
    catalog.sources.some(
      (source) => source.status !== 'ready' && !(source.status === 'error' && source.usingSnapshot)
    )
  )
    throw new Error('Source processing is incomplete; refresh the affected sources and try again')
  if (!catalog.proxies.length) throw new Error('There are no proxies to export')
}

export async function prepareUnifiedProxyExport(
  target: ProxyExportFormat,
  catalog: ExportCatalog,
  targets: readonly Target[],
  convert: Converter
): Promise<{ text: string; extension: string; usedSavedSnapshot?: boolean }> {
  assertExportable(target, catalog)
  const definitions = new Map(targets.map((proxy) => [proxy.id, proxy.definition]))
  const proxies = catalog.proxies.map((proxy) => {
    const definition = definitions.get(proxy.id)
    if (!definition) throw new Error('Proxy list changed during export; try again')
    const result = { ...definition, name: proxy.name }
    const dialer = definition['dialer-proxy']
    if (typeof dialer === 'string' && dialer && dialer !== 'DIRECT') {
      const sourceId = proxy.origins?.[0]?.sourceId
      const matches = catalog.proxies.filter((candidate) =>
        (candidate.origins || []).some(
          (origin) => origin.sourceId === sourceId && origin.originalName === dialer
        )
      )
      if (matches.length !== 1)
        throw new Error('A proxy reference cannot be preserved in this export')
      result['dialer-proxy'] = matches[0].name
    }
    return result
  })
  const converted = await convert(stringify({ proxies }), target)
  const extension = ['ClashMeta', 'Stash', 'Egern'].includes(target)
    ? 'yaml'
    : ['sing-box', 'V2Ray', 'JSON'].includes(target)
      ? 'json'
      : 'txt'
  return {
    text: converted.text,
    extension,
    ...(catalog.sources.some((source) => source.usingSnapshot) ? { usedSavedSnapshot: true } : {})
  }
}
