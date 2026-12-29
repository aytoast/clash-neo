import path from 'path'
import v8 from 'v8'
import { readFile } from 'fs/promises'
import { app, BrowserWindow, ipcMain } from 'electron'
import i18next from 'i18next'
import { canEditProfileFile, isLocalProfile } from '../../shared/local-config'
import {
  serviceRepairStatus,
  undoServiceRepair,
  mihomoChangeProxy,
  mihomoCloseAllConnections,
  mihomoCloseConnection,
  mihomoGroupDelay,
  mihomoGroups,
  mihomoProxies,
  mihomoProxyDelay,
  mihomoProxyProviders,
  mihomoRuleProviders,
  mihomoRules,
  mihomoUnfixedProxy,
  mihomoUpdateProxyProviders,
  mihomoUpdateRuleProviders,
  mihomoUpgrade,
  mihomoUpgradeGeo,
  mihomoUpgradeUI,
  mihomoHotReloadConfig,
  mihomoVersion,
  patchMihomoConfig,
  mihomoSmartGroupWeights,
  mihomoSmartFlushCache,
  mihomoRulesDisable
} from '../core/mihomoApi'
import { checkAutoRun, disableAutoRun, enableAutoRun } from '../sys/autoRun'
import {
  getAppConfig,
  patchAppConfig,
  getControledMihomoConfig,
  patchControledMihomoConfig,
  getProfileConfig,
  getCurrentProfileItem,
  getProfileItem,
  addProfileItem,
  removeProfileItem,
  changeCurrentProfile,
  getProfileStr,
  getProfileImportInfo,
  getFileStr,
  setFileStr,
  setProfileStr,
  updateProfileItem,
  setProfileConfig,
  getOverrideConfig,
  setOverrideConfig,
  getOverrideItem,
  addOverrideItem,
  removeOverrideItem,
  getOverride,
  setOverride,
  updateOverrideItem,
  convertMrsRuleset
} from '../config'
import {
  startSubStoreFrontendServer,
  startSubStoreBackendServer,
  stopSubStoreFrontendServer,
  stopSubStoreBackendServer,
  downloadSubStore,
  subStoreFrontendPort,
  subStorePort
} from '../resolve/server'
import {
  quitWithoutCore,
  restartCore,
  checkTunPermissions,
  grantTunPermissions,
  manualGrantCorePermition,
  checkAdminPrivileges,
  restartAsAdmin,
  checkMihomoCorePermissions,
  requestTunPermissions,
  checkHighPrivilegeCore,
  showTunPermissionDialog,
  showErrorDialog
} from '../core/manager'
import { checkUpdate, downloadAndInstallUpdate } from '../resolve/autoUpdater'
import {
  getFilePath,
  openFile,
  readImageFileDataURL,
  readTextFile,
  resetAppConfig,
  setNativeTheme,
  setupFirewall
} from '../sys/misc'
import { getRuntimeConfig, getRuntimeConfigStr } from '../core/factory'
import { setRoutingRulesDisabled } from '../core/routingRules'
import {
  localSwitchNeedsDnsConfirm,
  setControlDns,
  takeDnsOverrideAutoDisabledNotice
} from '../core/dnsOverrideGuard'
import { getSmartModelStatus, downloadSmartModel } from '../core/smartModel'
import {
  listWebdavBackups,
  webdavBackup,
  webdavDelete,
  webdavRestore,
  exportLocalBackup,
  importLocalBackup,
  reinitScheduler
} from '../resolve/backup'
import { getInterfaces } from '../sys/interface'
import {
  closeTrayIcon,
  copyEnv,
  getTrayTrafficStyle,
  showTrayIcon,
  updateTrayIcon,
  updateTrayIconImmediate
} from '../resolve/tray'
import { registerShortcut } from '../resolve/shortcut'
import { closeMainWindow, mainWindow, showMainWindow, triggerMainWindow } from '../window'
import {
  applyTheme,
  fetchThemes,
  importThemes,
  readTheme,
  resolveThemes,
  writeTheme
} from '../resolve/theme'
import {
  convertSubStoreContent,
  exportSubStoreFile,
  subStoreCollections,
  subStoreFiles,
  subStoreSubs
} from '../core/subStoreApi'
import { exportGistAgeSecretKey, generateGistAgeKeyPair, getGistUrl } from '../resolve/gistApi'
import { startMonitor } from '../resolve/trafficMonitor'
import { closeFloatingWindow, showContextMenu, showFloatingWindow } from '../resolve/floatingWindow'
import { addProfileUpdater, removeProfileUpdater } from '../core/profileUpdater'
import {
  previewPlugin,
  installPlugin,
  loginPlugin,
  removePlugin,
  updatePluginProfile,
  patchPluginItem
} from '../resolve/plugin'
import { getPluginConfig } from '../config/plugin'
import { clearTrafficUsage } from '../traffic/recorder'
import {
  importTrafficUsage,
  queryTrafficUsageBreakdown,
  queryTrafficUsageOverview
} from '../traffic/database'
import {
  getLocalConfig,
  getLocalNode,
  createLocalNodes,
  saveLocalNode,
  removeLocalNode,
  getLocalProxyGroup,
  getLocalRulesEditor,
  saveLocalRules,
  saveLocalRuleProvider,
  createLocalProxyGroup,
  saveLocalProxyGroup,
  removeLocalProxyGroup,
  reorderLocalProxyGroups,
  saveLocalDraft,
  previewLocalConfig,
  publishLocalConfig,
  exportLocalConfig,
  refreshLocalSource,
  removeLocalSource
} from '../local/service'
import { convertSourceContent } from '../local/source-conversion'
import { exportUnifiedProxies } from '../local/unified-export'
import { exportCurrentConfiguration } from '../local/export-current-configuration'
import { getUnifiedProxyCatalog } from '../local/source-catalog'
import { refreshProxyLocations } from '../local/proxy-location-service'
import { getProxyHealth, probeProxyHealth } from '../local/proxy-health-service'
import { startAgentControlServer } from '../core/agentControl'
import { createConfigFileHotReloader } from '../core/configHotReload'
import { readGeoData } from './geo-data'
import { getImageDataURL } from './image'
import { get as httpGet } from './chromeRequest'
import { getAppInfo } from './app-info'
import {
  appConfigPath,
  controledMihomoConfigPath,
  dataDir,
  logDir,
  mihomoProfileWorkDir,
  mihomoWorkDir,
  overrideConfigPath,
  profileConfigPath,
  rulePath
} from './dirs'
import { installMihomoCore, getGitHubTags, clearVersionCache } from './github'
import { atomicWriteFile } from './safeFile'
import { startSubStoreServices } from './init'
import { createPreviewHandlers } from './preview-handlers'
import { startPreviewBridge } from './preview-launch'
import { createLogger } from './logger'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AsyncFn = (...args: any[]) => Promise<any>
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SyncFn = (...args: any[]) => any

function wrapAsync<T extends AsyncFn>(
  fn: T
): (...args: Parameters<T>) => Promise<ReturnType<T> | { invokeError: unknown }> {
  return async (...args) => {
    try {
      return await fn(...args)
    } catch (e) {
      if (e && typeof e === 'object' && 'message' in e) {
        return { invokeError: e.message }
      }
      return { invokeError: typeof e === 'string' ? e : 'Unknown Error' }
    }
  }
}

function registerHandlers(handlers: Record<string, AsyncFn | SyncFn>, async = true): void {
  for (const [channel, handler] of Object.entries(handlers)) {
    if (async) {
      ipcMain.handle(channel, (_e, ...args) => wrapAsync(handler as AsyncFn)(...args))
    } else {
      ipcMain.handle(channel, (_e, ...args) => (handler as SyncFn)(...args))
    }
  }
}

async function fetchMihomoTags(
  forceRefresh = false
): Promise<{ name: string; zipball_url: string; tarball_url: string }[]> {
  return await getGitHubTags('MetaCubeX', 'mihomo', forceRefresh)
}

async function installSpecificMihomoCore(version: string): Promise<void> {
  clearVersionCache('MetaCubeX', 'mihomo')
  return await installMihomoCore(version)
}

async function clearMihomoVersionCache(): Promise<void> {
  clearVersionCache('MetaCubeX', 'mihomo')
}

async function getRuleStr(id: string): Promise<string> {
  return await readFile(rulePath(id), 'utf-8')
}

async function setRuleStr(id: string, str: string): Promise<void> {
  await atomicWriteFile(rulePath(id), str, { encoding: 'utf8' })
}

async function getSmartOverrideContent(): Promise<string | null> {
  try {
    const override = await getOverrideItem('smart-core-override')
    return override?.file || null
  } catch {
    return null
  }
}

async function fetchIPInfo(url: string, direct = false): Promise<unknown> {
  if (direct) {
    const res = await httpGet<unknown>(url, { timeout: 10000, responseType: 'json', proxy: false })
    return res.data
  }
  const { 'mixed-port': port = 0 } = await getControledMihomoConfig().catch(() => ({
    'mixed-port': 0
  }))
  const proxy =
    typeof port === 'number' && port > 0
      ? { protocol: 'http' as const, host: '127.0.0.1', port }
      : undefined
  const res = await httpGet<unknown>(url, { timeout: 10000, responseType: 'json', proxy })
  return res.data
}

async function measureLatency(url: string): Promise<number | null> {
  try {
    const t0 = Date.now()
    await httpGet<unknown>(url, { timeout: 5000, responseType: 'text' })
    return Date.now() - t0
  } catch {
    return null
  }
}

async function changeLanguage(lng: string): Promise<void> {
  await i18next.changeLanguage(lng)
  ipcMain.emit('updateTrayMenu')
}

async function setTitleBarOverlay(overlay: Electron.TitleBarOverlayOptions): Promise<void> {
  if (mainWindow && typeof mainWindow.setTitleBarOverlay === 'function') {
    mainWindow.setTitleBarOverlay(overlay)
  }
}

async function geoWorkDir(): Promise<string> {
  const [{ diffWorkDir }, profile] = await Promise.all([getAppConfig(), getCurrentProfileItem()])
  return diffWorkDir && !isLocalProfile(profile)
    ? mihomoProfileWorkDir(profile.id)
    : mihomoWorkDir()
}

const asyncHandlers: Record<string, AsyncFn> = {
  // Mihomo API
  getGeoSiteData: async () => readGeoData(await geoWorkDir(), 'geosite'),
  getGeoNetworkData: async (kind: unknown) => readGeoData(await geoWorkDir(), kind),
  serviceRepairStatus,
  undoServiceRepair,
  mihomoVersion,
  mihomoCloseConnection,
  mihomoCloseAllConnections,
  mihomoRules,
  mihomoRulesDisable,
  queryTrafficUsageOverview,
  queryTrafficUsageBreakdown,
  importTrafficUsage,
  clearTrafficUsage,
  mihomoProxies,
  mihomoGroups,
  mihomoProxyProviders,
  mihomoUpdateProxyProviders,
  mihomoRuleProviders,
  mihomoUpdateRuleProviders,
  mihomoChangeProxy,
  mihomoUnfixedProxy,
  mihomoUpgradeGeo,
  mihomoUpgrade,
  mihomoUpgradeUI,
  mihomoProxyDelay,
  mihomoGroupDelay,
  patchMihomoConfig,
  mihomoSmartGroupWeights,
  mihomoSmartFlushCache,
  // AutoRun
  checkAutoRun,
  enableAutoRun,
  disableAutoRun,
  // Config
  getAppConfig,
  patchAppConfig,
  getControledMihomoConfig,
  patchControledMihomoConfig,
  setControlDns,
  takeDnsOverrideAutoDisabledNotice,
  setRoutingRulesDisabled,
  // Profile
  localSwitchNeedsDnsConfirm,
  getProfileConfig,
  setProfileConfig,
  getCurrentProfileItem,
  getProfileItem,
  getProfileStr,
  getProfileImportInfo,
  setProfileStr: async (id: string, content: string): Promise<void> => {
    const item = await getProfileItem(id)
    if (!canEditProfileFile(item)) {
      throw new Error('Remote source profile cannot be edited')
    }
    await setProfileStr(id, content)
  },
  addProfileItem,
  removeProfileItem,
  updateProfileItem,
  changeCurrentProfile,
  addProfileUpdater,
  removeProfileUpdater,
  // Override
  getOverrideConfig,
  setOverrideConfig,
  getOverrideItem,
  addOverrideItem,
  removeOverrideItem,
  updateOverrideItem,
  getOverride,
  setOverride,
  // File
  getFileStr,
  setFileStr,
  convertMrsRuleset,
  getRuntimeConfig,
  getRuntimeConfigStr,
  getSmartOverrideContent,
  getRuleStr,
  setRuleStr,
  getLocalConfig,
  getLocalNode,
  createLocalNodes,
  saveLocalNode,
  removeLocalNode,
  getLocalProxyGroup,
  getLocalRulesEditor,
  saveLocalRules,
  saveLocalRuleProvider,
  createLocalProxyGroup,
  saveLocalProxyGroup,
  removeLocalProxyGroup,
  reorderLocalProxyGroups,
  saveLocalDraft,
  previewLocalConfig,
  publishLocalConfig,
  exportLocalConfig,
  exportUnifiedProxies,
  exportCurrentConfiguration,
  convertSourceContent,
  getUnifiedProxyCatalog,
  refreshProxyLocations,
  getProxyHealth,
  probeProxyHealth,
  refreshLocalSource,
  removeLocalSource,
  readTextFile,
  // Core
  restartCore,
  getSmartModelStatus,
  downloadSmartModel,
  mihomoHotReloadConfig,
  startMonitor,
  quitWithoutCore,
  // System
  checkTunPermissions,
  grantTunPermissions,
  manualGrantCorePermition,
  checkAdminPrivileges,
  restartAsAdmin,
  checkMihomoCorePermissions,
  requestTunPermissions,
  checkHighPrivilegeCore,
  showTunPermissionDialog,
  showErrorDialog,
  setupFirewall,
  copyEnv,
  // Update
  checkUpdate,
  downloadAndInstallUpdate,
  fetchMihomoTags,
  installSpecificMihomoCore,
  clearMihomoVersionCache,
  // Backup
  webdavBackup,
  webdavRestore,
  listWebdavBackups,
  webdavDelete,
  reinitWebdavBackupScheduler: reinitScheduler,
  exportLocalBackup,
  importLocalBackup,
  // SubStore
  startSubStoreFrontendServer,
  stopSubStoreFrontendServer,
  startSubStoreBackendServer,
  stopSubStoreBackendServer,
  ensureSubStoreServices: startSubStoreServices,
  downloadSubStore,
  subStoreSubs,
  subStoreCollections,
  subStoreFiles,
  exportSubStoreFile,
  convertSubStoreContent,
  // Theme
  resolveThemes,
  fetchThemes,
  importThemes,
  readTheme,
  writeTheme,
  applyTheme,
  // Tray
  showTrayIcon,
  closeTrayIcon,
  updateTrayIcon,
  getTrayTrafficStyle,
  // Floating Window
  showFloatingWindow,
  closeFloatingWindow,
  showContextMenu,
  // Plugin
  getPluginConfig,
  previewPlugin,
  installPlugin,
  loginPlugin,
  removePlugin,
  updatePluginProfile,
  patchPluginItem,
  // Misc
  getGistUrl,
  generateGistAgeKeyPair,
  exportGistAgeSecretKey,
  fetchIPInfo,
  measureLatency,
  getImageDataURL,
  readImageFileDataURL,
  getAppInfo,
  changeLanguage,
  setTitleBarOverlay,
  registerShortcut
}

const syncHandlers: Record<string, SyncFn> = {
  resetAppConfig,
  getFilePath,
  openFile,
  getInterfaces,
  setNativeTheme,
  getVersion: () => app.getVersion(),
  platform: () => process.platform,
  subStorePort: () => subStorePort,
  subStoreFrontendPort: () => subStoreFrontendPort,
  updateTrayIconImmediate,
  showMainWindow,
  closeMainWindow,
  triggerMainWindow,
  windowMinimize: () => mainWindow?.minimize(),
  windowMaximize: () => {
    if (!mainWindow) return
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize()
    } else {
      mainWindow.maximize()
    }
  },
  windowClose: () => mainWindow?.close(),
  windowIsMaximized: () => mainWindow?.isMaximized() ?? false,
  setAlwaysOnTop: (alwaysOnTop: boolean) => mainWindow?.setAlwaysOnTop(alwaysOnTop),
  isAlwaysOnTop: () => mainWindow?.isAlwaysOnTop(),
  openDevTools: () => mainWindow?.webContents.openDevTools(),
  createHeapSnapshot: () => v8.writeHeapSnapshot(path.join(logDir(), `${Date.now()}.heapsnapshot`)),
  relaunchApp: () => {
    app.relaunch()
    app.quit()
  },
  quitApp: () => app.quit()
}

export function registerIpcMainHandlers(): void {
  registerHandlers(asyncHandlers, true)
  registerHandlers(syncHandlers, false)
}

/** The preview connection is opt-in and reuses the normal application handlers. */
export function startNativePreviewBridge(settings: NodeJS.ProcessEnv): void {
  if (!settings.CLASH_NEO_PREVIEW_PIPE && !settings.CLASH_NEO_PREVIEW_TOKEN) return
  const channels = [
    'getAppConfig',
    'getProfileConfig',
    'getCurrentProfileItem',
    'getProfileItem',
    'updateProfileItem',
    'removeProfileItem',
    'changeCurrentProfile',
    'localSwitchNeedsDnsConfirm',
    'addProfileUpdater',
    'getProfileImportInfo',
    'getLocalConfig',
    'previewLocalConfig',
    'getUnifiedProxyCatalog',
    'refreshProxyLocations',
    'getProxyHealth',
    'probeProxyHealth',
    'exportCurrentConfiguration',
    'exportUnifiedProxies',
    'ensureSubStoreServices',
    'subStoreSubs',
    'subStoreCollections',
    'subStoreFiles',
    'exportSubStoreFile',
    'convertSubStoreContent'
  ]
  const existing = Object.fromEntries(channels.map((channel) => [channel, asyncHandlers[channel]]))
  const handlers = createPreviewHandlers({
    chooseFile: () => getFilePath(['yml', 'yaml', 'json', 'txt']),
    addProfileItem,
    getProfileItem,
    existing
  })
  const previewLogger = createLogger('Preview')
  const server = startPreviewBridge(settings, handlers, (error) => {
    void previewLogger.warn('Preview connection failed', error)
  })
  if (server) app.once('before-quit', () => server.close())
}

function broadcastUiSync(events: readonly string[]): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (win.isDestroyed()) continue
    for (const event of events) {
      win.webContents.send(event)
    }
  }
}

/** Expose local authenticated agent control and YAML file hot-reload in built and dev runs. */
export async function startAgentHotControl(): Promise<void> {
  if (process.env.CLASH_NEO_DISABLE_AGENT_CONTROL === '1') return
  const appConfig = await getAppConfig().catch(() => undefined)
  if ((appConfig as { disableAgentControl?: boolean } | undefined)?.disableAgentControl === true) {
    return
  }

  const controlLogger = createLogger('AgentControl')
  const control = await startAgentControlServer({
    version: app.getVersion(),
    dataDir: dataDir(),
    broadcastUiSync,
    handlers: {
      ...asyncHandlers,
      resetAppConfig
    },
    onError: (error) => {
      void controlLogger.warn('Agent control server error', error)
    }
  })

  const hotReloader = createConfigFileHotReloader(
    [
      {
        id: 'app',
        filePath: appConfigPath(),
        onChange: async () => {
          await getAppConfig(true)
          broadcastUiSync(['appConfigUpdated', 'controledMihomoConfigUpdated'])
        }
      },
      {
        id: 'mihomo',
        filePath: controledMihomoConfigPath(),
        onChange: async () => {
          await getControledMihomoConfig(true)
          await mihomoHotReloadConfig().catch(() => {})
          broadcastUiSync(['controledMihomoConfigUpdated', 'groupsUpdated', 'rulesUpdated'])
        }
      },
      {
        id: 'profile',
        filePath: profileConfigPath(),
        onChange: async () => {
          await getProfileConfig(true)
          await mihomoHotReloadConfig().catch(() => {})
          broadcastUiSync([
            'profileConfigUpdated',
            'groupsUpdated',
            'rulesUpdated',
            'proxyCatalogUpdated'
          ])
        }
      },
      {
        id: 'override',
        filePath: overrideConfigPath(),
        onChange: async () => {
          await getOverrideConfig(true)
          await mihomoHotReloadConfig().catch(() => {})
          broadcastUiSync(['overrideConfigUpdated', 'groupsUpdated', 'rulesUpdated'])
        }
      }
    ],
    {
      onError: (id, error) => {
        void controlLogger.warn(`Hot reload watcher error (${id})`, error)
      }
    }
  )

  app.once('before-quit', () => {
    hotReloader.close()
    void control.close().catch(() => {})
  })
}
