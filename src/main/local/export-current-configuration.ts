import path from 'node:path'
import { app, dialog } from 'electron'
import { getAppliedProfile } from '../core/applied-profile'
import { atomicWriteFile } from '../utils/safeFile'
import { stringify } from '../utils/yaml'
import { exportSingBoxConfiguration } from './sing-box-config'

/** Save the last configuration confirmed by the running engine, including routing and settings. */
export async function exportCurrentConfiguration(
  format: 'Clash' | 'sing-box' = 'Clash'
): Promise<{ path?: string }> {
  if (!['Clash', 'sing-box'].includes(format)) throw new Error('Unsupported export format')
  const initial = getAppliedProfile()
  if (!initial) throw new Error('runtime_unavailable')
  if (format === 'sing-box') exportSingBoxConfiguration(initial)
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: 'Export configuration',
    defaultPath: path.join(
      app.getPath('documents'),
      `clash-neo-config.${format === 'Clash' ? 'yaml' : 'json'}`
    ),
    filters:
      format === 'Clash'
        ? [{ name: 'Clash configuration', extensions: ['yaml', 'yml'] }]
        : [{ name: 'sing-box configuration', extensions: ['json'] }]
  })
  if (canceled || !filePath) return {}
  const profile = getAppliedProfile()
  if (!profile) throw new Error('runtime_unavailable')
  const content =
    format === 'Clash'
      ? stringify(profile)
      : JSON.stringify(exportSingBoxConfiguration(profile), null, 2)
  await atomicWriteFile(filePath, content, { encoding: 'utf8', mode: 0o600 })
  return { path: filePath }
}
