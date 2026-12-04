import { describe, expect, it, vi } from 'vitest'
import { createActiveWindowRefreshController, createFocusRefreshCoordinator } from './focusRefresh'

vi.mock('../config', () => ({
  getOverrideConfig: vi.fn(),
  getProfileConfig: vi.fn(),
  addOverrideItem: vi.fn(),
  refreshExistingProfileItem: vi.fn()
}))
vi.mock('../utils/logger', () => ({ logger: { debug: vi.fn() } }))
vi.mock('./mihomoApi', () => ({}))
vi.mock('./manager', () => ({ hasCoreProcess: () => false }))
vi.mock('./profileUpdater', () => ({ refreshLocalProfileWatcher: vi.fn() }))

describe('createFocusRefreshCoordinator', () => {
  it('enforces independent cooldowns for focus notification, providers, and remote updates', async () => {
    let clock = 100_000
    const onWindowFocused = vi.fn()
    const refreshLocalProfile = vi.fn(async () => undefined)
    const refreshRemoteProfile = vi.fn(async () => true)
    const refreshPluginProfile = vi.fn(async () => undefined)
    const refreshProxyProviders = vi.fn(async () => true)
    const refreshRuleProviders = vi.fn(async () => true)
    const refreshRemoteOverrides = vi.fn(async () => false)
    const onGroupsRefreshed = vi.fn()

    const trigger = createFocusRefreshCoordinator({
      now: () => clock,
      notifyCooldownMs: 3000,
      providerCooldownMs: 15_000,
      remoteCooldownMs: 60_000,
      onWindowFocused,
      isCoreRunning: () => true,
      getProfileItems: async () => [
        { id: 'loc', name: 'Local', type: 'local', sourcePath: 'C:/tmp/local.yaml' },
        { id: 'rem', name: 'Remote', type: 'remote', url: 'https://example.test/sub' },
        { id: 'plg', name: 'Plugin', type: 'local', pluginId: 'demo-plugin' }
      ],
      refreshLocalProfile,
      refreshRemoteProfile,
      refreshPluginProfile,
      refreshProxyProviders,
      refreshRuleProviders,
      refreshRemoteOverrides,
      onGroupsRefreshed
    })

    await trigger()
    expect(onWindowFocused).toHaveBeenCalledTimes(1)
    expect(refreshLocalProfile).toHaveBeenCalledTimes(1)
    expect(refreshProxyProviders).toHaveBeenCalledTimes(1)
    expect(refreshRemoteProfile).toHaveBeenCalledTimes(1)
    expect(refreshPluginProfile).toHaveBeenCalledTimes(1)

    clock += 1000
    await trigger()
    expect(onWindowFocused).toHaveBeenCalledTimes(1)
    expect(refreshProxyProviders).toHaveBeenCalledTimes(1)

    clock += 4000
    await trigger()
    expect(onWindowFocused).toHaveBeenCalledTimes(2)
    expect(refreshProxyProviders).toHaveBeenCalledTimes(1)

    clock += 16_000
    await trigger()
    expect(refreshProxyProviders).toHaveBeenCalledTimes(2)
    expect(refreshRemoteProfile).toHaveBeenCalledTimes(1)

    clock += 61_000
    await trigger()
    expect(refreshRemoteProfile).toHaveBeenCalledTimes(2)
    expect(onGroupsRefreshed).toHaveBeenCalled()
  })

  it('coalesces concurrent focus refreshes and isolates stage failures', async () => {
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const onError = vi.fn()
    const refreshRuleProviders = vi.fn(async () => {
      await gate
      return true
    })
    const refreshRemoteProfile = vi.fn(async () => true)

    const trigger = createFocusRefreshCoordinator({
      now: () => 500_000,
      onWindowFocused: vi.fn(),
      isCoreRunning: () => true,
      getProfileItems: async () => [
        { id: 'r1', name: 'R1', type: 'remote', url: 'https://example.test' }
      ],
      refreshLocalProfile: async () => undefined,
      refreshRemoteProfile,
      refreshPluginProfile: async () => undefined,
      refreshProxyProviders: async () => {
        throw new Error('provider fail')
      },
      refreshRuleProviders,
      refreshRemoteOverrides: async () => false,
      onError
    })

    const first = trigger()
    const second = trigger()
    await vi.waitFor(() => expect(refreshRuleProviders).toHaveBeenCalledTimes(1))
    release()
    await Promise.all([first, second])

    expect(onError).toHaveBeenCalledWith('proxy-providers', expect.any(Error))
    expect(refreshRemoteProfile).toHaveBeenCalledTimes(1)
  })

  it('auto-refreshes periodically while window is active and stops on blur', () => {
    vi.useFakeTimers()
    try {
      let active = true
      const trigger = vi.fn()
      const controller = createActiveWindowRefreshController({
        trigger,
        isActive: () => active,
        intervalMs: 15_000
      })

      controller.start()
      expect(trigger).toHaveBeenCalledTimes(1)

      vi.advanceTimersByTime(15_000)
      expect(trigger).toHaveBeenCalledTimes(2)

      active = false
      vi.advanceTimersByTime(15_000)
      expect(trigger).toHaveBeenCalledTimes(2)

      controller.stop()
    } finally {
      vi.useRealTimers()
    }
  })
})
