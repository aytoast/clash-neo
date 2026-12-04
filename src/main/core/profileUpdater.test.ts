import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { describe, it, expect, beforeEach, vi } from 'vitest'
const mocks = vi.hoisted(() => ({
  auditPluginVault: vi.fn(),
  updatePluginProfile: vi.fn(),
  getAppConfig: vi.fn(),
  getProfileConfig: vi.fn(),
  getCurrentProfileItem: vi.fn(),
  getProfileItem: vi.fn(),
  refreshExistingProfileItem: vi.fn()
}))

vi.mock('../config', () => ({
  getAppConfig: mocks.getAppConfig,
  getProfileConfig: mocks.getProfileConfig,
  getCurrentProfileItem: mocks.getCurrentProfileItem,
  getProfileItem: mocks.getProfileItem,
  refreshExistingProfileItem: mocks.refreshExistingProfileItem
}))

vi.mock('../resolve/plugin', () => ({
  auditPluginVault: mocks.auditPluginVault,
  updatePluginProfile: mocks.updatePluginProfile
}))

vi.mock('../utils/logger', () => ({
  logger: { warn: vi.fn() }
}))
vi.mock('../window', () => ({ mainWindow: { webContents: { send: vi.fn() } } }))
vi.mock('../local/proxy-location-service', () => ({ scheduleProxyLocationRefresh: vi.fn() }))

describe('initProfileUpdater', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getAppConfig.mockResolvedValue({ autoUpdateProfileOnStart: true })
    mocks.getProfileConfig.mockResolvedValue({
      current: 'default',
      items: [
        {
          id: 'profile-plugin',
          type: 'local',
          name: 'Demo',
          pluginId: 'plugin-id',
          autoUpdate: false,
          interval: 0
        }
      ]
    })
    mocks.getCurrentProfileItem.mockResolvedValue({
      id: 'default',
      type: 'local' as const,
      name: 'Empty'
    })
    mocks.getProfileItem.mockResolvedValue(undefined)
  })

  it('audits plugin vault availability on startup even when auto update is disabled', async () => {
    const { initProfileUpdater } = await import('./profileUpdater')
    await initProfileUpdater()

    expect(mocks.auditPluginVault).toHaveBeenCalledWith('plugin-id')
    expect(mocks.updatePluginProfile).not.toHaveBeenCalled()
  })
  it('schedules location checks after startup', async () => {
    const { initProfileUpdater } = await import('./profileUpdater')
    const { scheduleProxyLocationRefresh } = await import('../local/proxy-location-service')
    await initProfileUpdater()
    await vi.waitFor(() => expect(scheduleProxyLocationRefresh).toHaveBeenCalled())
  })

  it('skips remote profile updates on startup when disabled', async () => {
    const remoteProfile = {
      id: 'profile-remote',
      type: 'remote',
      name: 'Remote',
      autoUpdate: true,
      interval: 'invalid cron'
    }
    mocks.getAppConfig.mockResolvedValue({ autoUpdateProfileOnStart: false })
    mocks.getProfileConfig.mockResolvedValue({ current: remoteProfile.id, items: [remoteProfile] })
    mocks.getCurrentProfileItem.mockResolvedValue(remoteProfile)
    mocks.getProfileItem.mockResolvedValue(remoteProfile)

    const { initProfileUpdater } = await import('./profileUpdater')
    await initProfileUpdater()

    expect(mocks.refreshExistingProfileItem).not.toHaveBeenCalled()
  })

  it('updates remote profiles on startup by default', async () => {
    const remoteProfile = {
      id: 'profile-remote',
      type: 'remote',
      name: 'Remote',
      autoUpdate: true,
      interval: 'invalid cron'
    }
    mocks.getProfileConfig.mockResolvedValue({ current: remoteProfile.id, items: [remoteProfile] })
    mocks.getCurrentProfileItem.mockResolvedValue(remoteProfile)
    mocks.getProfileItem.mockResolvedValue(remoteProfile)

    const { initProfileUpdater } = await import('./profileUpdater')
    await initProfileUpdater()

    expect(mocks.refreshExistingProfileItem).toHaveBeenCalledWith(remoteProfile)
  })
  it('refreshes an automatically updated remote source at its scheduled interval', async () => {
    vi.useFakeTimers()
    const item = {
      id: 'scheduled-source',
      type: 'remote' as const,
      name: 'Source',
      autoUpdate: true,
      interval: 60
    }
    mocks.getProfileItem.mockResolvedValue(item)
    const { addProfileUpdater, removeProfileUpdater } = await import('./profileUpdater')
    try {
      await addProfileUpdater(item)
      await vi.advanceTimersByTimeAsync(59 * 60 * 1000)
      expect(mocks.refreshExistingProfileItem).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(60 * 1000)
      expect(mocks.refreshExistingProfileItem).toHaveBeenCalledOnce()
      expect(mocks.refreshExistingProfileItem).toHaveBeenCalledWith(item)
    } finally {
      await removeProfileUpdater(item.id)
      vi.useRealTimers()
    }
  })
  it('watches a linked local file and refreshes it at startup and on change', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'clash-update-test-'))
    const file = path.join(dir, 'source.yaml')
    const item = { id: 'local-watch-test', type: 'local', name: 'Local', sourcePath: file }
    await writeFile(file, 'first')
    mocks.getProfileConfig.mockResolvedValue({ current: 'default', items: [item] })
    mocks.getProfileItem.mockResolvedValue(item)
    const { initProfileUpdater, removeProfileUpdater } = await import('./profileUpdater')
    try {
      await initProfileUpdater()
      await vi.waitFor(
        () =>
          expect(mocks.refreshExistingProfileItem).toHaveBeenCalledWith({ ...item, file: 'first' }),
        { timeout: 3000 }
      )
      await writeFile(file, 'second')
      await vi.waitFor(
        () =>
          expect(mocks.refreshExistingProfileItem).toHaveBeenCalledWith({
            ...item,
            file: 'second'
          }),
        { timeout: 3000 }
      )
    } finally {
      await removeProfileUpdater(item.id)
      await rm(dir, { recursive: true, force: true })
    }
  })
  it('catches a source change made before its watcher was attached', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'clash-update-test-'))
    const file = path.join(dir, 'source.yaml')
    const item = {
      id: 'local-watch-race',
      type: 'local' as const,
      name: 'Local',
      sourcePath: file,
      sourceHash: createHash('sha256').update('first').digest('hex')
    }
    await writeFile(file, 'second')
    mocks.getProfileItem.mockResolvedValue(item)
    const { addProfileUpdater, refreshLocalProfileWatcher, removeProfileUpdater } =
      await import('./profileUpdater')
    try {
      await addProfileUpdater(item)
      await refreshLocalProfileWatcher(item.id)
      expect(mocks.refreshExistingProfileItem).toHaveBeenCalledWith({ ...item, file: 'second' })
    } finally {
      await removeProfileUpdater(item.id)
      await rm(dir, { recursive: true, force: true })
    }
  })
  it('keeps a watcher for a linked source whose parent directory is temporarily unavailable', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'clash-update-test-'))
    const parent = path.join(dir, 'missing')
    const file = path.join(parent, 'source.yaml')
    const item = {
      id: 'local-missing-parent',
      type: 'local' as const,
      name: 'Local',
      sourcePath: file
    }
    mocks.getProfileItem.mockResolvedValue(item)
    const { addProfileUpdater, refreshLocalProfileWatcher, removeProfileUpdater } =
      await import('./profileUpdater')
    try {
      await addProfileUpdater(item)
      await mkdir(parent)
      await writeFile(file, 'restored')
      await refreshLocalProfileWatcher(item.id)
      expect(mocks.refreshExistingProfileItem).toHaveBeenCalledWith({ ...item, file: 'restored' })
    } finally {
      await removeProfileUpdater(item.id)
      await rm(dir, { recursive: true, force: true })
    }
  })
  it('does not reimport unchanged linked content when the app starts', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'clash-update-test-'))
    const file = path.join(dir, 'source.yaml')
    const hash = createHash('sha256').update('first', 'utf8').digest('hex')
    const item = {
      id: 'local-unchanged-test',
      type: 'local',
      name: 'Local',
      sourcePath: file,
      sourceHash: hash
    }
    await writeFile(file, 'first')
    mocks.getProfileConfig.mockResolvedValue({ current: 'default', items: [item] })
    mocks.getProfileItem.mockResolvedValue(item)
    const { initProfileUpdater, removeProfileUpdater } = await import('./profileUpdater')
    try {
      await initProfileUpdater()
      await vi.waitFor(() => expect(mocks.getProfileItem).toHaveBeenCalledWith(item.id), {
        timeout: 3000
      })
      expect(mocks.refreshExistingProfileItem).not.toHaveBeenCalled()
      await writeFile(file, 'second')
      await vi.waitFor(
        () =>
          expect(mocks.refreshExistingProfileItem).toHaveBeenCalledWith({
            ...item,
            file: 'second'
          }),
        { timeout: 3000 }
      )
    } finally {
      await removeProfileUpdater(item.id)
      await rm(dir, { recursive: true, force: true })
    }
  })
})
