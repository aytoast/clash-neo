import path from 'node:path'
import { app, dialog } from 'electron'
import { atomicWriteFile } from '../utils/safeFile'
import { PROXY_EXPORT_FORMATS, type ProxyExportFormat } from './proxy-format-converter'
import { convertSourceContent } from './source-conversion'
import { getCatalogProbeTargets, getUnifiedProxyCatalog } from './source-catalog'
import { assertExportable, prepareUnifiedProxyExport } from './unified-export-core'

/** Export the unified node list; source profiles and routing configuration are not changed. */
export async function exportUnifiedProxies(
  target: ProxyExportFormat
): Promise<{ path?: string; usedSavedSnapshot?: boolean }> {
  if (!PROXY_EXPORT_FORMATS.includes(target)) throw new Error('Unsupported export format')
  const catalog = await getUnifiedProxyCatalog()
  assertExportable(target, catalog)
  const prepared = await prepareUnifiedProxyExport(
    target,
    catalog,
    await getCatalogProbeTargets(catalog.proxies.map((proxy) => proxy.id)),
    convertSourceContent
  )
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: 'Export proxies',
    defaultPath: path.join(app.getPath('documents'), `clash-neo-proxies.${prepared.extension}`),
    filters: [{ name: target, extensions: [prepared.extension] }]
  })
  if (canceled || !filePath) return {}
  await atomicWriteFile(filePath, prepared.text, { encoding: 'utf8', mode: 0o600 })
  return {
    path: filePath,
    ...(prepared.usedSavedSnapshot ? { usedSavedSnapshot: true } : {})
  }
}
