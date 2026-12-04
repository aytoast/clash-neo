import { beforeEach, describe, expect, it, vi } from 'vitest'
import { selectPrimaryProxyTarget, setRoutingRulesDisabled } from './routingRules'

const mocks = vi.hoisted(() => ({
  appConfig: { autoCloseConnection: true, disableRoutingRules: false },
  mihomoConfig: { mode: 'rule' as OutboundMode },
  patchAppConfig: vi.fn(async (patch: Partial<IAppConfig>) => {
    Object.assign(mocks.appConfig, patch)
  }),
  patchControledMihomoConfig: vi.fn(async (patch: Partial<IMihomoConfig>) => {
    Object.assign(mocks.mihomoConfig, patch)
  }),
  mihomoHotReloadConfig: vi.fn(async () => undefined),
  mihomoCloseAllConnections: vi.fn(async () => undefined),
  updateTrayIcon: vi.fn(async () => undefined),
  ipcEmit: vi.fn(),
  webContentsSend: vi.fn()
}))

vi.mock('electron', () => ({
  ipcMain: { emit: mocks.ipcEmit }
}))
vi.mock('../config/app', () => ({
  getAppConfig: async () => mocks.appConfig,
  patchAppConfig: mocks.patchAppConfig
}))
vi.mock('../config/controledMihomo', () => ({
  getControledMihomoConfig: async () => mocks.mihomoConfig,
  patchControledMihomoConfig: mocks.patchControledMihomoConfig
}))
vi.mock('../window', () => ({
  mainWindow: { webContents: { send: mocks.webContentsSend } }
}))
vi.mock('../resolve/tray', () => ({
  updateTrayIcon: mocks.updateTrayIcon
}))
vi.mock('./mihomoApi', () => ({
  mihomoHotReloadConfig: mocks.mihomoHotReloadConfig,
  mihomoCloseAllConnections: mocks.mihomoCloseAllConnections
}))

describe('routingRules', () => {
  beforeEach(() => {
    mocks.appConfig = { autoCloseConnection: true, disableRoutingRules: false }
    mocks.mihomoConfig = { mode: 'rule' }
    vi.clearAllMocks()
  })

  it('prefers non-GLOBAL select group over other groups and nodes', () => {
    expect(
      selectPrimaryProxyTarget({
        'proxy-groups': [
          { name: 'GLOBAL', type: 'select' },
          { name: 'Auto', type: 'url-test' },
          { name: 'Proxy', type: 'select' }
        ],
        proxies: [{ name: 'HK-01' }]
      })
    ).toBe('Proxy')
  })

  it('falls back to non-GLOBAL group, then first proxy, then DIRECT', () => {
    expect(
      selectPrimaryProxyTarget({
        'proxy-groups': [
          { name: 'GLOBAL', type: 'select' },
          { name: 'Auto', type: 'url-test' }
        ]
      })
    ).toBe('Auto')

    expect(selectPrimaryProxyTarget({ proxies: [{ name: 'Tokyo-01' }] })).toBe('Tokyo-01')
    expect(selectPrimaryProxyTarget({})).toBe('DIRECT')
  })

  it('persists disableRoutingRules, hot reloads core, closes active connections, and notifies UI', async () => {
    mocks.mihomoConfig = { mode: 'global' }

    await setRoutingRulesDisabled(true)

    expect(mocks.patchAppConfig).toHaveBeenCalledWith({ disableRoutingRules: true })
    expect(mocks.patchControledMihomoConfig).toHaveBeenCalledWith({ mode: 'rule' })
    expect(mocks.mihomoHotReloadConfig).toHaveBeenCalledOnce()
    expect(mocks.mihomoCloseAllConnections).toHaveBeenCalledOnce()
    expect(mocks.webContentsSend).toHaveBeenCalledWith('appConfigUpdated')
    expect(mocks.webContentsSend).toHaveBeenCalledWith('rulesUpdated')
    expect(mocks.ipcEmit).toHaveBeenCalledWith('updateTrayMenu')
    expect(mocks.updateTrayIcon).toHaveBeenCalledOnce()
  })
})
