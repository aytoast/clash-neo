import {
  getOverrideConfig,
  getProfileConfig,
  addOverrideItem,
  refreshExistingProfileItem
} from '../config'
import { logger } from '../utils/logger'
import {
  mihomoHotReloadConfig,
  mihomoProxyProviders,
  mihomoRuleProviders,
  mihomoUpdateProxyProviders,
  mihomoUpdateRuleProviders
} from './mihomoApi'
import { hasCoreProcess } from './manager'
import { refreshLocalProfileWatcher } from './profileUpdater'

export interface FocusRefreshDependencies {
  now?: () => number
  notifyCooldownMs?: number
  providerCooldownMs?: number
  remoteCooldownMs?: number
  onWindowFocused: () => void
  isCoreRunning: () => boolean
  getProfileItems: () => Promise<IProfileItem[]>
  refreshLocalProfile: (id: string) => Promise<void>
  refreshRemoteProfile: (item: IProfileItem) => Promise<boolean>
  refreshPluginProfile: (pluginId: string) => Promise<void>
  refreshProxyProviders: () => Promise<boolean>
  refreshRuleProviders: () => Promise<boolean>
  refreshRemoteOverrides: () => Promise<boolean>
  onProfilesRefreshed?: () => void
  onGroupsRefreshed?: () => void
  onRulesRefreshed?: () => void
  onOverridesRefreshed?: () => void
  onError?: (stage: string, error: unknown) => void
}

export function createFocusRefreshCoordinator(deps: FocusRefreshDependencies): () => Promise<void> {
  const now = deps.now ?? Date.now
  const notifyCooldownMs = deps.notifyCooldownMs ?? 3000
  const providerCooldownMs = deps.providerCooldownMs ?? 15_000
  const remoteCooldownMs = deps.remoteCooldownMs ?? 60_000

  let lastNotifyAt = -Infinity
  let lastProviderAt = -Infinity
  let lastRemoteAt = -Infinity
  let inflight: Promise<void> | null = null

  return (): Promise<void> => {
    const timestamp = now()
    if (timestamp - lastNotifyAt >= notifyCooldownMs) {
      lastNotifyAt = timestamp
      deps.onWindowFocused()
    }

    if (inflight) return inflight

    const dueProviders = timestamp - lastProviderAt >= providerCooldownMs
    const dueRemote = timestamp - lastRemoteAt >= remoteCooldownMs
    if (!dueProviders && !dueRemote) return Promise.resolve()

    if (dueProviders) lastProviderAt = timestamp
    if (dueRemote) lastRemoteAt = timestamp

    const run = async (): Promise<void> => {
      let profileItems: IProfileItem[] = []
      try {
        profileItems = await deps.getProfileItems()
      } catch (error) {
        deps.onError?.('profiles', error)
      }

      if (dueProviders) {
        for (const item of profileItems) {
          if (item.type === 'local' && item.sourcePath && !item.pluginId) {
            try {
              await deps.refreshLocalProfile(item.id)
            } catch (error) {
              deps.onError?.(`local:${item.id}`, error)
            }
          }
        }

        if (deps.isCoreRunning()) {
          try {
            if (await deps.refreshProxyProviders()) {
              deps.onGroupsRefreshed?.()
            }
          } catch (error) {
            deps.onError?.('proxy-providers', error)
          }

          try {
            if (await deps.refreshRuleProviders()) {
              deps.onRulesRefreshed?.()
            }
          } catch (error) {
            deps.onError?.('rule-providers', error)
          }
        }
      }

      if (dueRemote) {
        let anyProfileUpdated = false
        for (const item of profileItems) {
          if (item.type === 'remote') {
            try {
              if (await deps.refreshRemoteProfile(item)) {
                anyProfileUpdated = true
              }
            } catch (error) {
              deps.onError?.(`remote:${item.id}`, error)
            }
          } else if (item.pluginId && item.autoUpdate !== false) {
            try {
              await deps.refreshPluginProfile(item.pluginId)
              anyProfileUpdated = true
            } catch (error) {
              deps.onError?.(`plugin:${item.pluginId}`, error)
            }
          }
        }
        if (anyProfileUpdated) {
          deps.onProfilesRefreshed?.()
          deps.onGroupsRefreshed?.()
          deps.onRulesRefreshed?.()
        }

        try {
          if (await deps.refreshRemoteOverrides()) {
            deps.onOverridesRefreshed?.()
            deps.onRulesRefreshed?.()
          }
        } catch (error) {
          deps.onError?.('overrides', error)
        }
      }
    }

    inflight = run().finally(() => {
      inflight = null
    })
    return inflight
  }
}

async function sendToMainWindow(channel: string): Promise<void> {
  const { mainWindow } = await import('../window')
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel)
  }
}

const runWindowFocusRefresh = createFocusRefreshCoordinator({
  onWindowFocused: () => {
    void sendToMainWindow('windowFocused')
  },
  isCoreRunning: hasCoreProcess,
  getProfileItems: async () => (await getProfileConfig()).items ?? [],
  refreshLocalProfile: refreshLocalProfileWatcher,
  refreshRemoteProfile: refreshExistingProfileItem,
  refreshPluginProfile: async (pluginId: string) => {
    const { updatePluginProfile } = await import('../resolve/plugin')
    await updatePluginProfile(pluginId, true)
  },
  refreshProxyProviders: async () => {
    const data = await mihomoProxyProviders()
    const httpProviders = Object.values(data?.providers ?? {}).filter(
      (provider) => provider.vehicleType === 'HTTP'
    )
    if (httpProviders.length === 0) return false
    await Promise.allSettled(
      httpProviders.map((provider) => mihomoUpdateProxyProviders(provider.name))
    )
    return true
  },
  refreshRuleProviders: async () => {
    const data = await mihomoRuleProviders()
    const httpProviders = Object.values(data?.providers ?? {}).filter(
      (provider) => provider.vehicleType === 'HTTP'
    )
    if (httpProviders.length === 0) return false
    await Promise.allSettled(
      httpProviders.map((provider) => mihomoUpdateRuleProviders(provider.name))
    )
    return true
  },
  refreshRemoteOverrides: async () => {
    const { items = [] } = await getOverrideConfig()
    const remoteItems = items.filter((item) => item.type === 'remote' && item.url)
    if (remoteItems.length === 0) return false
    let updated = false
    for (const item of remoteItems) {
      await addOverrideItem(item)
      updated = true
    }
    if (updated && hasCoreProcess()) {
      await mihomoHotReloadConfig()
    }
    return updated
  },
  onProfilesRefreshed: () => {
    void sendToMainWindow('profileConfigUpdated')
  },
  onGroupsRefreshed: () => {
    void sendToMainWindow('groupsUpdated')
  },
  onRulesRefreshed: () => {
    void sendToMainWindow('rulesUpdated')
  },
  onOverridesRefreshed: () => {
    void sendToMainWindow('overrideConfigUpdated')
  },
  onError: (stage, error) => {
    void logger.debug(`[FocusRefresh:${stage}]`, error)
  }
})

export function refreshOnWindowFocus(): Promise<void> {
  return runWindowFocusRefresh()
}

export const ACTIVE_WINDOW_REFRESH_INTERVAL_MS = 15_000

export interface ActiveWindowRefreshController {
  start: () => void
  stop: () => void
}

export function createActiveWindowRefreshController(options: {
  trigger: () => Promise<void> | void
  isActive: () => boolean
  intervalMs?: number
}): ActiveWindowRefreshController {
  const intervalMs = options.intervalMs ?? ACTIVE_WINDOW_REFRESH_INTERVAL_MS
  let timer: ReturnType<typeof setInterval> | null = null

  const stop = (): void => {
    if (timer !== null) {
      clearInterval(timer)
      timer = null
    }
  }

  const start = (): void => {
    if (!options.isActive()) {
      stop()
      return
    }
    void options.trigger()
    if (timer !== null) return
    timer = setInterval(() => {
      if (!options.isActive()) {
        stop()
        return
      }
      void options.trigger()
    }, intervalMs)
    if (typeof (timer as { unref?: () => void }).unref === 'function') {
      ;(timer as { unref: () => void }).unref()
    }
  }

  return { start, stop }
}
