import path from 'node:path'
import { mihomoWorkDir } from '../utils/dirs'
import { convertProxySource, type ProxyExportFormat } from './proxy-format-converter'

/** Convert an explicitly supplied source without changing subscriptions or app state. */
export function convertSourceContent(
  input: string,
  target: ProxyExportFormat
): Promise<{ text: string; omittedConfig: string[] }> {
  return convertProxySource({
    bundle: path.join(mihomoWorkDir(), 'sub-store.bundle.cjs'),
    input,
    target
  })
}
