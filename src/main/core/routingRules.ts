import { ipcMain } from 'electron'
import { getAppConfig, patchAppConfig } from '../config/app'
import { getControledMihomoConfig, patchControledMihomoConfig } from '../config/controledMihomo'
import { mainWindow } from '../window'
import { updateTrayIcon } from '../resolve/tray'
import { mihomoCloseAllConnections, mihomoHotReloadConfig } from './mihomoApi'

export function selectPrimaryProxyTarget(profile: Record<string, unknown>): string {
  const proxyGroups = Array.isArray(profile['proxy-groups'])
    ? (profile['proxy-groups'] as Array<Record<string, unknown>>)
    : []
  const primarySelector =
    proxyGroups.find(
      (g) =>
        typeof g?.name === 'string' &&
        g.name !== 'GLOBAL' &&
        String(g.type ?? '').toLowerCase() === 'select'
    ) ?? proxyGroups.find((g) => typeof g?.name === 'string' && g.name !== 'GLOBAL')
  if (typeof primarySelector?.name === 'string' && primarySelector.name.trim()) {
    return primarySelector.name.trim()
  }
  const proxies = Array.isArray(profile.proxies)
    ? (profile.proxies as Array<Record<string, unknown>>)
    : []
  const firstProxy = proxies.find((p) => typeof p?.name === 'string' && p.name.trim())
  if (typeof firstProxy?.name === 'string') {
    return firstProxy.name.trim()
  }
  return 'DIRECT'
}

export async function setRoutingRulesDisabled(disabled: boolean): Promise<void> {
  await patchAppConfig({ disableRoutingRules: disabled })
  const [{ autoCloseConnection = true }, mihomoConfig] = await Promise.all([
    getAppConfig(),
    getControledMihomoConfig()
  ])
  if (mihomoConfig.mode && mihomoConfig.mode !== 'rule') {
    await patchControledMihomoConfig({ mode: 'rule' })
  }
  await mihomoHotReloadConfig()
  if (autoCloseConnection) {
    try {
      await mihomoCloseAllConnections()
    } catch {
      // Core may not have active connections
    }
  }
  mainWindow?.webContents.send('appConfigUpdated')
  mainWindow?.webContents.send('controledMihomoConfigUpdated')
  mainWindow?.webContents.send('rulesUpdated')
  mainWindow?.webContents.send('groupsUpdated')
  ipcMain.emit('updateTrayMenu')
  await updateTrayIcon()
}
