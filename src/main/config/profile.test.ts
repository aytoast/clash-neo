import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addProfileUpdater, removeProfileUpdater } from '../core/profileUpdater'
import { watchLocalProfile } from '../core/local-profile-watcher'
import { defaultLocalDraft } from '../../shared/local-config'
import { getOverrideConfig, updateOverrideConfig } from './override'
import {
  addProfileItem,
  changeCurrentProfile,
  createProfile,
  getProfileImportInfo,
  getProfileConfig,
  getProfileItem,
  removeProfileItem,
  refreshExistingProfileItem,
  setProfileStr,
  updateProfileConfig,
  updateProfileItem,
  upsertPluginProfile,
  syncPluginProfileSchedule
} from './profile'

let testDir = ''

async function requireProfileItem(id: string) {
  const item = await getProfileItem(id)
  if (!item) throw new Error(`Profile ${id} was not found`)
  return item
}

const mocks = vi.hoisted(() => ({
  axiosHead: vi.fn(),
  axiosGet: vi.fn(),
  checkProfileConfig: vi.fn(),
  getPluginItem: vi.fn(),
  // fires on every profile.yaml path resolution (i.e. at the start of each config read/write)
  onProfileConfigPath: vi.fn(),
  // awaited right after every fs/promises readFile completes (lets a test commit a write "during" a read)
  afterRead: vi.fn(),
  // awaited right before every atomicWriteFile (lets a test race something against a write in flight)
  beforeWrite: vi.fn(),
  generateProfile: vi.fn(),
  hotReload: vi.fn(),
  restartCore: vi.fn(),
  convertSourceContent: vi.fn(),
  refreshLocalProfileWatcher: vi.fn(),
  yamlMaxAliasCount: 100
}))

vi.mock('electron', () => ({
  app: { getVersion: () => '2.0.0' },
  BrowserWindow: { getAllWindows: () => [] }
}))
vi.mock('fs/promises', async (importOriginal) => {
  const orig = await importOriginal<typeof import('fs/promises')>()
  const readFile = orig.readFile as (p: string, o?: unknown) => Promise<unknown>
  return {
    ...orig,
    readFile: async (p: string, o?: unknown) => {
      const r = await readFile(p, o)
      await mocks.afterRead(p)
      return r
    }
  }
})
vi.mock('../utils/safeFile', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../utils/safeFile')>()
  return {
    ...orig,
    atomicWriteFile: async (...args: Parameters<typeof orig.atomicWriteFile>) => {
      await mocks.beforeWrite(String(args[0]))
      return orig.atomicWriteFile(...args)
    }
  }
})
// the real override module backs the global override set (override.yaml lives in the test dir)
vi.mock('../core/factory', async () => {
  const { getOverrideConfig } = await import('./override')
  return {
    generateProfile: mocks.generateProfile,
    globalOverrideIdsNow: async () =>
      (await getOverrideConfig()).items
        .filter((o: { global?: boolean }) => o.global)
        .map((o: { id: string }) => o.id)
  }
})
vi.mock('i18next', () => ({ default: { t: (key: string) => key } }))
vi.mock('axios', () => ({ default: { get: mocks.axiosGet, head: mocks.axiosHead } }))
vi.mock('../utils/age', () => ({
  decryptAgeContent: (content: string) => Promise.resolve(content)
}))
vi.mock('../local/source-conversion', () => ({ convertSourceContent: mocks.convertSourceContent }))
vi.mock('../local/proxy-location-service', () => ({ scheduleProxyLocationRefresh: vi.fn() }))
vi.mock('../utils/dirs', () => ({
  dataDir: () => testDir,
  mihomoCorePath: () => join(testDir, 'mihomo'),
  mihomoProfileWorkDir: (id: string) => join(testDir, 'work', id),
  mihomoWorkDir: () => join(testDir, 'work'),
  profileConfigPath: () => {
    mocks.onProfileConfigPath()
    return join(testDir, 'profile.yaml')
  },
  profilePath: (id: string) => join(testDir, 'profiles', `${id}.yaml`),
  localConfigPath: () => join(testDir, 'local-config.yaml'),
  localOutputPath: () => join(testDir, 'output.yaml'),
  mihomoWorkConfigPath: () => join(testDir, 'work', 'work.yaml'),
  overrideConfigPath: () => join(testDir, 'override.yaml'),
  overridePath: (id: string, ext: string) => join(testDir, 'overrides', `${id}.${ext}`)
}))
vi.mock('../utils/logger', () => ({
  logger: { warn: vi.fn() },
  createLogger: () => ({
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn()
  })
}))
vi.mock('../resolve/server', () => ({ subStorePort: 8299 }))
vi.mock('../core/mihomoApi', () => ({
  mihomoCloseAllConnections: vi.fn(),
  mihomoHotReloadConfig: mocks.hotReload
}))
vi.mock('../core/manager', () => ({
  checkProfileConfig: mocks.checkProfileConfig,
  restartCore: mocks.restartCore
}))
vi.mock('../core/profileUpdater', () => ({
  addProfileUpdater: vi.fn(),
  refreshLocalProfileWatcher: mocks.refreshLocalProfileWatcher,
  removeProfileUpdater: vi.fn()
}))
vi.mock('./app', () => ({
  getAppConfig: () =>
    Promise.resolve({
      core: 'mihomo',
      subscriptionTimeout: 30000,
      userAgent: 'mihomo.party/v2.0.0 (clash.meta)',
      yamlMaxAliasCount: mocks.yamlMaxAliasCount
    })
}))
vi.mock('./controledMihomo', () => ({
  getControledMihomoConfig: () => Promise.resolve({ 'mixed-port': 7890 }),
  writeLocalSharedConfig: vi.fn()
}))
vi.mock('./plugin', () => ({
  getPluginItem: mocks.getPluginItem,
  pluginSchedule: (item?: { interval?: number; autoUpdate?: boolean }) => ({
    interval: item?.interval ?? 1440,
    autoUpdate: item?.autoUpdate ?? true
  })
}))

const oldProfile = `proxies:
  - name: old
    type: http
    server: 127.0.0.1
    port: 8080
`

const newProfile = `proxies:
  - name: new
    type: http
    server: 127.0.0.1
    port: 8081
`

beforeEach(async () => {
  testDir = mkdtempSync(join(tmpdir(), 'mihomo-party-profile-test-'))
  mkdirSync(join(testDir, 'profiles'), { recursive: true })
  writeFileSync(
    join(testDir, 'profile.yaml'),
    'current: remote\nitems:\n  - id: remote\n    type: remote\n    name: Remote\n'
  )
  writeFileSync(join(testDir, 'profiles', 'remote.yaml'), oldProfile)
  writeFileSync(join(testDir, 'override.yaml'), 'items: []\n')

  vi.clearAllMocks()
  mocks.onProfileConfigPath.mockReset()
  mocks.afterRead.mockReset()
  mocks.beforeWrite.mockReset()
  mocks.axiosGet.mockResolvedValue({
    status: 200,
    data: newProfile,
    headers: { 'content-type': 'text/yaml' }
  })
  mocks.axiosHead.mockResolvedValue({ status: 200, headers: {} })
  mocks.generateProfile.mockResolvedValue('remote')
  mocks.checkProfileConfig.mockResolvedValue(undefined)
  mocks.hotReload.mockResolvedValue(undefined)
  mocks.refreshLocalProfileWatcher.mockResolvedValue(undefined)
  mocks.yamlMaxAliasCount = 100
  // the plugin record the schedule is read from at write time
  mocks.getPluginItem.mockResolvedValue({ id: 'pg', interval: 60, autoUpdate: true })
  // the module caches must match the freshly written files (all real writes go through the queue and keep them in sync)
  await getProfileConfig(true)
  await getOverrideConfig(true)
})

const globalOverride = (id: string) =>
  ({
    id,
    type: 'local',
    ext: 'yaml',
    name: id,
    updated: 1,
    global: true
  }) as const

afterEach(() => {
  rmSync(testDir, { recursive: true, force: true })
})

describe('remote profile candidate validation', () => {
  it('does not recreate a linked local source deleted during its refresh', async () => {
    const original = join(testDir, 'linked-original.yaml')
    writeFileSync(original, oldProfile)
    const source = await addProfileItem(
      { id: 'linked-race', type: 'local', name: 'Linked', sourcePath: original },
      { mode: 'nodes', requireLinkedFile: true }
    )
    writeFileSync(original, newProfile)
    let entered!: () => void
    let release!: () => void
    const checking = new Promise<void>((resolve) => {
      entered = resolve
    })
    const resume = new Promise<void>((resolve) => {
      release = resolve
    })
    mocks.checkProfileConfig.mockImplementationOnce(async () => {
      entered()
      await resume
    })
    vi.mocked(removeProfileUpdater).mockClear()
    const refreshing = refreshExistingProfileItem({ ...source, file: newProfile })
    await checking
    const removing = removeProfileItem(source.id)
    await new Promise<void>((resolve) => setImmediate(resolve))
    const removalWaitedForRefresh = vi.mocked(removeProfileUpdater).mock.calls.length === 0
    release()
    await Promise.all([refreshing, removing])
    expect(removalWaitedForRefresh).toBe(true)
    expect(await getProfileItem(source.id)).toBeUndefined()
    expect(existsSync(join(testDir, 'profiles', `${source.id}.yaml`))).toBe(false)
    expect(readFileSync(original, 'utf8')).toBe(newProfile)
  })
  it('ignores a queued local refresh when the source was already deleted', async () => {
    const original = join(testDir, 'linked-removed.yaml')
    writeFileSync(original, oldProfile)
    const source = await addProfileItem(
      { id: 'linked-removed', type: 'local', name: 'Linked', sourcePath: original },
      { mode: 'nodes', requireLinkedFile: true }
    )
    await removeProfileItem(source.id)
    await expect(refreshExistingProfileItem({ ...source, file: newProfile })).resolves.toBe(false)
    expect(await getProfileItem(source.id)).toBeUndefined()
    expect(readFileSync(original, 'utf8')).toBe(oldProfile)
  })
  it('waits for a cloud refresh before removing its profile', async () => {
    const source = {
      id: 'remote',
      type: 'remote' as const,
      name: 'Remote',
      url: 'https://example.test',
      autoUpdate: true
    }
    await updateProfileConfig((config) => ({ ...config, items: [source] }))
    let entered!: () => void
    let release!: () => void
    const downloading = new Promise<void>((resolve) => {
      entered = resolve
    })
    const resume = new Promise<void>((resolve) => {
      release = resolve
    })
    mocks.axiosGet.mockImplementationOnce(async () => {
      entered()
      await resume
      return { status: 200, data: newProfile, headers: { 'content-type': 'text/yaml' } }
    })
    vi.mocked(removeProfileUpdater).mockClear()
    const refreshing = refreshExistingProfileItem(source)
    await downloading
    const removing = removeProfileItem(source.id)
    await new Promise<void>((resolve) => setImmediate(resolve))
    const removalWaitedForRefresh = vi.mocked(removeProfileUpdater).mock.calls.length === 0
    release()
    await Promise.all([refreshing, removing])
    expect(removalWaitedForRefresh).toBe(true)
    expect(await getProfileItem(source.id)).toBeUndefined()
    expect(existsSync(join(testDir, 'profiles', `${source.id}.yaml`))).toBe(false)
  })
  it('preserves source edits and refreshed metadata when a cloud refresh overlaps a save', async () => {
    const source = {
      id: 'remote',
      type: 'remote' as const,
      name: 'Remote',
      url: 'https://old.example.test',
      autoUpdate: true,
      updated: 1
    }
    await updateProfileConfig((config) => ({ ...config, items: [source] }))
    let entered!: () => void
    let release!: () => void
    const downloading = new Promise<void>((resolve) => {
      entered = resolve
    })
    const resume = new Promise<void>((resolve) => {
      release = resolve
    })
    mocks.axiosGet.mockImplementationOnce(async () => {
      entered()
      await resume
      return {
        status: 200,
        data: newProfile,
        headers: {
          'content-type': 'text/yaml',
          'profile-web-page-url': 'https://provider.example.test'
        }
      }
    })
    const refreshing = refreshExistingProfileItem(source)
    await downloading
    const saving = updateProfileItem({
      ...source,
      name: 'Renamed',
      url: 'https://new.example.test'
    })
    const savedWhileDownloading = await Promise.race([
      saving.then(() => true),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 100))
    ])
    release()
    await Promise.all([refreshing, saving])
    const saved = await getProfileItem(source.id)
    expect(savedWhileDownloading).toBe(false)
    expect(saved).toMatchObject({
      name: 'Renamed',
      url: 'https://new.example.test',
      home: 'https://provider.example.test'
    })
    expect(saved?.updated).not.toBe(1)
  })
  it('preserves the latest linked-file fingerprint when a refresh overlaps a save', async () => {
    const original = join(testDir, 'linked-edited.yaml')
    writeFileSync(original, oldProfile)
    const source = await addProfileItem(
      { id: 'linked-edited', type: 'local', name: 'Linked', sourcePath: original },
      { mode: 'nodes', requireLinkedFile: true }
    )
    writeFileSync(original, newProfile)
    let entered!: () => void
    let release!: () => void
    const checking = new Promise<void>((resolve) => {
      entered = resolve
    })
    const resume = new Promise<void>((resolve) => {
      release = resolve
    })
    mocks.checkProfileConfig.mockImplementationOnce(async () => {
      entered()
      await resume
    })
    const refreshing = refreshExistingProfileItem({ ...source, file: newProfile })
    await checking
    const saving = updateProfileItem({ ...source, name: 'Renamed' })
    const savedWhileChecking = await Promise.race([
      saving.then(() => true),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 100))
    ])
    release()
    await Promise.all([refreshing, saving])
    const saved = await getProfileItem(source.id)
    expect(savedWhileChecking).toBe(false)
    expect(saved).toMatchObject({ name: 'Renamed', sourcePath: original })
    expect(saved?.sourceHash).not.toBe(source.sourceHash)
    expect(readFileSync(original, 'utf8')).toBe(newProfile)
    await expect(refreshExistingProfileItem({ ...source, file: newProfile })).resolves.toBe(false)
  })
  it('rolls back a failed source-settings save and accepts a later save', async () => {
    const original = await requireProfileItem('remote')
    await expect(
      updateProfileItem({ ...original, name: 'Unsuccessful' }, { mode: 'invalid' as 'nodes' })
    ).rejects.toThrow()
    expect((await requireProfileItem('remote')).name).toBe(original.name)
    await updateProfileItem({ ...original, name: 'Saved' })
    expect((await requireProfileItem('remote')).name).toBe('Saved')
  })
  it('does not download a cloud source after it has been removed', async () => {
    const source = {
      id: 'remote',
      type: 'remote' as const,
      name: 'Remote',
      url: 'https://example.test',
      autoUpdate: true
    }
    await updateProfileConfig((config) => ({ ...config, items: [source] }))
    await removeProfileItem(source.id)
    mocks.axiosGet.mockClear()
    await expect(refreshExistingProfileItem(source)).resolves.toBe(false)
    expect(mocks.axiosGet).not.toHaveBeenCalled()
  })
  it('ignores a background cloud refresh after its URL or automatic-update setting changes', async () => {
    const old = {
      id: 'remote',
      type: 'remote' as const,
      name: 'Remote',
      url: 'https://old.example.test',
      autoUpdate: true
    }
    await updateProfileConfig((config) => ({
      ...config,
      items: [{ ...old, url: 'https://new.example.test' }]
    }))
    await expect(refreshExistingProfileItem(old)).resolves.toBe(false)
    await updateProfileConfig((config) => ({ ...config, items: [{ ...old, autoUpdate: false }] }))
    await expect(refreshExistingProfileItem(old)).resolves.toBe(false)
    expect(mocks.axiosGet).not.toHaveBeenCalled()
  })
  it('ignores a background local refresh after its original path changes', async () => {
    const old = {
      id: 'linked-moved',
      type: 'local' as const,
      name: 'Local',
      sourcePath: join(testDir, 'old.yaml'),
      file: newProfile
    }
    const replacement = join(testDir, 'new.yaml')
    await updateProfileConfig((config) => ({
      ...config,
      items: [...config.items, { ...old, sourcePath: replacement }]
    }))
    await expect(refreshExistingProfileItem(old)).resolves.toBe(false)
    expect(existsSync(join(testDir, 'profiles', `${old.id}.yaml`))).toBe(false)
    expect((await getProfileItem(old.id))?.sourcePath).toBe(replacement)
  })
  it('imports a linked sing-box configuration with selectors and routes as the first base', async () => {
    await updateProfileConfig((config) => {
      config.current = undefined
      config.items = []
      return config
    })
    const original = join(testDir, 'sing-box.json')
    const content = JSON.stringify({
      outbounds: [
        { type: 'selector', tag: 'pick', outbounds: ['node', 'direct'] },
        {
          type: 'shadowsocks',
          tag: 'node',
          server: 'example.invalid',
          server_port: 443,
          method: 'aes-128-gcm',
          password: 'example'
        },
        { type: 'direct', tag: 'direct' }
      ],
      route: { rules: [{ domain: 'example.org', outbound: 'direct' }], final: 'pick' }
    })
    writeFileSync(original, content)

    const source = await addProfileItem(
      { id: 'sing-box-source', type: 'local', name: 'Sing-box', sourcePath: original },
      { mode: 'nodes', requireLinkedFile: true }
    )

    const { parse } = await import('../utils/yaml')
    const saved = parse(
      readFileSync(join(testDir, 'profiles', 'sing-box-source.yaml'), 'utf8')
    ) as {
      rules: string[]
      'proxy-groups': Array<{ name: string; proxies: string[] }>
    }
    expect((await getProfileConfig()).current).toBe(source.id)
    expect(saved.rules).toEqual(['DOMAIN,example.org,DIRECT', 'MATCH,pick'])
    expect(saved['proxy-groups'][0]).toMatchObject({ name: 'pick', proxies: ['node', 'DIRECT'] })
    expect(readFileSync(original, 'utf8')).toBe(content)

    const updated = content.replace('example.org', 'updated.example.org')
    writeFileSync(original, updated)
    await addProfileItem(source)
    const refreshed = readFileSync(join(testDir, 'profiles', 'sing-box-source.yaml'), 'utf8')
    expect((parse(refreshed) as { rules: string[] }).rules[0]).toBe(
      'DOMAIN,updated.example.org,DIRECT'
    )
    const unsupported = JSON.parse(updated)
    unsupported.route.auto_detect_interface = true
    writeFileSync(original, JSON.stringify(unsupported))
    await expect(addProfileItem(source)).rejects.toThrow('discard configuration')
    expect(readFileSync(join(testDir, 'profiles', 'sing-box-source.yaml'), 'utf8')).toBe(refreshed)
  }, 15000)
  it('activates a first linked full configuration with its rules and keeps it linked on update', async () => {
    await updateProfileConfig((config) => {
      config.current = undefined
      config.items = []
      return config
    })
    const original = join(testDir, 'original.yaml')
    const content = `proxies:
  - {name: node, type: http, server: example.invalid, port: 8080}
proxy-groups:
  - {name: Pick, type: select, proxies: [node, DIRECT]}
rules:
  - DOMAIN,example.org,Pick
  - MATCH,DIRECT
`
    writeFileSync(original, content)
    const source = await addProfileItem(
      { id: 'first-full', type: 'local', name: 'First', sourcePath: original },
      { mode: 'nodes', prefix: '', requireLinkedFile: true }
    )
    const { isLocalProfile } = await import('../../shared/local-config')
    const { getLocalState } = await import('../local/store')
    expect((await getProfileConfig()).current).toBe(source.id)
    expect(isLocalProfile(await getProfileItem(source.id))).toBe(false)
    expect((await getLocalState()).published.sources.map((entry) => entry.profileId)).toEqual([
      source.id
    ])
    expect(readFileSync(join(testDir, 'profiles', 'first-full.yaml'), 'utf8')).toContain(
      'DOMAIN,example.org,Pick'
    )

    const updated = content.replace('example.org', 'updated.example.org')
    writeFileSync(original, updated)
    await addProfileItem(source)
    expect((await getProfileConfig()).current).toBe(source.id)
    expect(isLocalProfile(await getProfileItem(source.id))).toBe(false)
    expect(readFileSync(join(testDir, 'profiles', 'first-full.yaml'), 'utf8')).toContain(
      'DOMAIN,updated.example.org,Pick'
    )
    expect(readFileSync(original, 'utf8')).toBe(updated)
  })
  it('keeps the original file and rolls back when activating a first full configuration fails', async () => {
    await updateProfileConfig((config) => {
      config.current = undefined
      config.items = []
      return config
    })
    const original = join(testDir, 'first-full.yaml')
    const content = `${oldProfile}proxy-groups: [{name: PICK, type: select, proxies: [old]}]\nrules: [MATCH,PICK]\n`
    writeFileSync(original, content)
    mocks.restartCore.mockRejectedValueOnce(new Error('restart failed'))

    await expect(
      addProfileItem(
        { id: 'first-full', type: 'local', name: 'First', sourcePath: original },
        { mode: 'nodes', prefix: '', requireLinkedFile: true }
      )
    ).rejects.toThrow('restart failed')

    const { getLocalState } = await import('../local/store')
    expect((await getProfileConfig()).current).toBeUndefined()
    expect((await getProfileConfig()).items.some((item) => item.id === 'first-full')).toBe(false)
    expect((await getLocalState()).published.sources).toEqual([])
    expect(readFileSync(original, 'utf8')).toBe(content)
  })
  it('keeps an existing active profile when importing another full configuration', async () => {
    const original = join(testDir, 'second-full.yaml')
    writeFileSync(
      original,
      `${newProfile}proxy-groups: [{name: PICK, type: select, proxies: [new]}]\nrules: [MATCH,PICK]\n`
    )
    await addProfileItem(
      { id: 'second-full', type: 'local', name: 'Second', sourcePath: original },
      { mode: 'nodes', prefix: '', requireLinkedFile: true }
    )
    expect((await getProfileConfig()).current).toBe('remote')
    expect((await getProfileItem('second-full'))?.sourceBase).toBeUndefined()
  })
  it('keeps same-name distinct source nodes when a simple provider override is enabled', async () => {
    const { parse } = await import('../utils/yaml')
    const service = await import('../local/service')
    const configure = vi.spyOn(service, 'configureLocalSource').mockResolvedValue(undefined)
    mocks.axiosGet.mockResolvedValueOnce({
      status: 200,
      data: 'proxies:\n  - {name: same, type: http, server: one.invalid, port: 8080}\n  - {name: same, type: http, server: two.invalid, port: 8080}\n',
      headers: { 'content-type': 'text/yaml' }
    })
    try {
      await addProfileItem(
        { id: 'overridden', type: 'remote', name: 'File', url: 'https://example.test' },
        { mode: 'group', prefix: '', providerOptions: { override: { udp: false } } }
      )
      const snapshot = parse(
        readFileSync(join(testDir, 'profiles', 'overridden.yaml'), 'utf8')
      ) as {
        proxies: Array<{ name: string; server: string }>
      }
      expect(snapshot.proxies).toHaveLength(2)
      expect(new Set(snapshot.proxies.map((node) => node.name)).size).toBe(2)
    } finally {
      configure.mockRestore()
    }
  })
  it('rejects a new local source when the original file cannot be linked', async () => {
    await expect(
      addProfileItem(
        { id: 'unlinked', type: 'local', name: 'File', file: newProfile },
        { mode: 'nodes', requireLinkedFile: true }
      )
    ).rejects.toThrow('original')
    expect(existsSync(join(testDir, 'profiles', 'unlinked.yaml'))).toBe(false)
    expect((await getProfileConfig()).items.some((item) => item.id === 'unlinked')).toBe(false)
  })
  it('retains the original path when updating a linked source without resending it', async () => {
    const sourcePath = join(testDir, 'linked-again.yaml')
    writeFileSync(sourcePath, newProfile)
    const service = await import('../local/service')
    const configure = vi.spyOn(service, 'configureLocalSource').mockResolvedValue(undefined)
    try {
      const item = await addProfileItem(
        { id: 'linked-again', type: 'local', name: 'File', sourcePath },
        { mode: 'nodes' }
      )
      const updated = await addProfileItem(
        { ...item, sourcePath: undefined, file: oldProfile },
        { mode: 'nodes' }
      )
      expect(updated.sourcePath).toBe(sourcePath)
      expect(readFileSync(join(testDir, 'profiles', 'linked-again.yaml'), 'utf8')).toBe(newProfile)
      expect(readFileSync(sourcePath, 'utf8')).toBe(newProfile)
    } finally {
      configure.mockRestore()
    }
  })
  it('deduplicates a new linked file without changing the original and retains its node name on refresh', async () => {
    const { parse } = await import('../utils/yaml')
    const service = await import('../local/service')
    const configure = vi.spyOn(service, 'configureLocalSource').mockResolvedValue(undefined)
    const sourcePath = join(testDir, 'linked.yaml')
    const lines = [
      '  - {name: first, type: http, server: a.invalid, port: 8080}',
      '  - {name: second, type: http, server: a.invalid, port: 8080}'
    ]
    const initial = `proxies:\n${lines.join('\n')}\n`
    writeFileSync(sourcePath, initial)
    try {
      const item = await addProfileItem(
        { id: 'linked', type: 'local', name: 'Linked', sourcePath },
        { mode: 'nodes', prefix: '' }
      )
      const snapshotPath = join(testDir, 'profiles', 'linked.yaml')
      expect(
        (parse(readFileSync(snapshotPath, 'utf8')) as { proxies: unknown[] }).proxies
      ).toHaveLength(1)
      expect(readFileSync(sourcePath, 'utf8')).toBe(initial)
      writeFileSync(sourcePath, `proxies:\n${lines.reverse().join('\n')}\n`)
      await addProfileItem(item, { mode: 'nodes', prefix: '' })
      expect(
        (parse(readFileSync(snapshotPath, 'utf8')) as { proxies: Array<{ name: string }> }).proxies
      ).toEqual([expect.objectContaining({ name: 'first' })])
    } finally {
      configure.mockRestore()
    }
  })
  it('does not replace a profile selected before first-source activation', async () => {
    await changeCurrentProfile('local', { onlyIfUnset: true })
    expect((await getProfileConfig()).current).toBe('remote')
    expect(mocks.restartCore).not.toHaveBeenCalled()
    expect(mocks.hotReload).not.toHaveBeenCalled()
  })
  it('schedules location checks after switching the active profile', async () => {
    await updateProfileConfig((config) => ({
      ...config,
      items: [...config.items, { id: 'other', type: 'remote', name: 'Other' }]
    }))
    const { scheduleProxyLocationRefresh } = await import('../local/proxy-location-service')
    await changeCurrentProfile('other')
    await vi.waitFor(() => expect(scheduleProxyLocationRefresh).toHaveBeenCalled())
  })
  it('schedules a location refresh after a subscription update', async () => {
    const { scheduleProxyLocationRefresh } = await import('../local/proxy-location-service')
    await addProfileItem({
      id: 'remote',
      type: 'remote',
      name: 'Remote',
      url: 'https://example.test'
    })
    await vi.waitFor(() => expect(scheduleProxyLocationRefresh).toHaveBeenCalled())
  })
  it('uses custom request headers on the first source import', async () => {
    const service = await import('../local/service')
    const configure = vi.spyOn(service, 'configureLocalSource').mockResolvedValue(undefined)
    try {
      await addProfileItem(
        { id: 'source', type: 'remote', name: 'Source', url: 'https://example.test' },
        { mode: 'nodes', providerOptions: { header: { 'X-Provider-Key': ['first', 'second'] } } }
      )
      expect(mocks.axiosGet).toHaveBeenCalledWith(
        'https://example.test',
        expect.objectContaining({
          headers: expect.objectContaining({ 'X-Provider-Key': ['first', 'second'] })
        })
      )
    } finally {
      configure.mockRestore()
    }
  })
  it('schedules a new remote source hourly when the provider supplies no interval', async () => {
    const service = await import('../local/service')
    const configure = vi.spyOn(service, 'configureLocalSource').mockResolvedValue(undefined)
    try {
      const item = await addProfileItem(
        { id: 'source', type: 'remote', name: 'Source', url: 'https://example.test' },
        { mode: 'nodes' }
      )
      expect(item).toMatchObject({ autoUpdate: true, interval: 60 })
      expect(addProfileUpdater).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'source', autoUpdate: true, interval: 60 })
      )
    } finally {
      configure.mockRestore()
    }
  })
  it('keeps automatic updates disabled when explicitly requested', async () => {
    const service = await import('../local/service')
    const configure = vi.spyOn(service, 'configureLocalSource').mockResolvedValue(undefined)
    try {
      const item = await addProfileItem(
        {
          id: 'source',
          type: 'remote',
          name: 'Source',
          url: 'https://example.test',
          autoUpdate: false
        },
        { mode: 'nodes' }
      )
      expect(item).toMatchObject({ autoUpdate: false, interval: 0 })
    } finally {
      configure.mockRestore()
    }
  })
  it('respects an update interval supplied by the source', async () => {
    const service = await import('../local/service')
    const configure = vi.spyOn(service, 'configureLocalSource').mockResolvedValue(undefined)
    mocks.axiosGet.mockResolvedValueOnce({
      status: 200,
      data: newProfile,
      headers: { 'profile-update-interval': '6' }
    })
    try {
      const item = await addProfileItem(
        { id: 'source', type: 'remote', name: 'Source', url: 'https://example.test' },
        { mode: 'nodes' }
      )
      expect(item.interval).toBe(360)
    } finally {
      configure.mockRestore()
    }
  })
  it('uses saved published request headers when refreshing a linked source', async () => {
    const draft = defaultLocalDraft()
    draft.sources = [
      {
        id: 'source',
        profileId: 'remote',
        name: 'Remote',
        mode: 'extract',
        prefix: '',
        interval: 0,
        proxies: [],
        providerOptions: { header: { 'X-Provider-Key': ['saved'] } }
      }
    ]
    const store = await import('../local/store')
    const service = await import('../local/service')
    const state = vi
      .spyOn(store, 'getLocalState')
      .mockResolvedValue({ version: 2, revision: 1, draft, published: structuredClone(draft) })
    const configure = vi.spyOn(service, 'configureLocalSource').mockResolvedValue(undefined)
    try {
      await addProfileItem({
        id: 'remote',
        type: 'remote',
        name: 'Remote',
        url: 'https://example.test'
      })
      expect(mocks.axiosGet).toHaveBeenCalledWith(
        'https://example.test',
        expect.objectContaining({
          headers: expect.objectContaining({ 'X-Provider-Key': ['saved'] })
        })
      )
    } finally {
      state.mockRestore()
      configure.mockRestore()
    }
  })
  it('rejects malformed custom headers before sending a source request', async () => {
    await expect(
      addProfileItem(
        { id: 'unsafe-source', type: 'remote', name: 'Source', url: 'https://example.test' },
        { mode: 'nodes', providerOptions: { header: { 'X-Provider-Key': ['good\r\nbad'] } } }
      )
    ).rejects.toThrow()
    expect(mocks.axiosGet).not.toHaveBeenCalled()
  })
  it('imports and refreshes a source through a real local server with its saved headers', async () => {
    const { createServer } = await import('node:http')
    const { default: realAxios } = await vi.importActual<typeof import('axios')>('axios')
    const requests: string[][] = []
    let body = oldProfile
    const server = createServer((request, response) => {
      requests.push(request.rawHeaders)
      response.writeHead(200, { 'Content-Type': 'text/yaml' }).end(body)
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Local server unavailable')
    const url = `http://127.0.0.1:${address.port}/subscription`
    const draft = defaultLocalDraft()
    const published = structuredClone(draft)
    const store = await import('../local/store')
    const service = await import('../local/service')
    const state = vi
      .spyOn(store, 'getLocalState')
      .mockResolvedValue({ version: 2, revision: 1, draft, published })
    const configure = vi
      .spyOn(service, 'configureLocalSource')
      .mockImplementation(async (id, options) => {
        if (draft.sources.length) return
        const source = {
          id: `profile-${id}`,
          profileId: id,
          name: 'Source',
          mode: 'extract' as const,
          prefix: '',
          interval: 0,
          proxies: [],
          providerOptions: options?.providerOptions
        }
        draft.sources.push(source)
        published.sources.push(structuredClone(source))
      })
    mocks.axiosGet.mockImplementation((requestUrl, options) => realAxios.get(requestUrl, options))
    try {
      const imported = await addProfileItem(
        { id: 'source', type: 'remote', name: 'Source', url, authToken: 'Bearer example' },
        { mode: 'nodes', providerOptions: { header: { 'X-Provider-Key': ['one', 'two'] } } }
      )
      expect(readFileSync(join(testDir, 'profiles', 'source.yaml'), 'utf8')).toBe(oldProfile)
      body = newProfile
      await addProfileItem(imported)
      expect(readFileSync(join(testDir, 'profiles', 'source.yaml'), 'utf8')).toBe(newProfile)
      expect(requests).toHaveLength(2)
      for (const raw of requests) {
        const pairs = Array.from({ length: raw.length / 2 }, (_, i) => [
          raw[i * 2].toLowerCase(),
          raw[i * 2 + 1]
        ])
        expect(
          pairs.filter(([name]) => name === 'x-provider-key').map(([, value]) => value)
        ).toEqual(['one', 'two'])
        expect(pairs).toContainEqual(['authorization', 'Bearer example'])
      }
      mocks.checkProfileConfig.mockRejectedValueOnce(new Error('invalid candidate'))
      body = oldProfile
      await expect(addProfileItem(await requireProfileItem('source'))).rejects.toThrow(
        'invalid candidate'
      )
      expect(readFileSync(join(testDir, 'profiles', 'source.yaml'), 'utf8')).toBe(newProfile)
      expect((await getProfileConfig()).current).toBe('remote')
    } finally {
      state.mockRestore()
      configure.mockRestore()
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  }, 20000)
  it('restores a linked source if applying its updated configuration fails', async () => {
    const draft = defaultLocalDraft()
    draft.sources = [
      {
        id: 'src',
        profileId: 'remote',
        name: 'Remote',
        mode: 'extract',
        prefix: '',
        interval: 0,
        proxies: []
      }
    ]
    const store = await import('../local/store')
    const service = await import('../local/service')
    const state = vi
      .spyOn(store, 'getLocalState')
      .mockResolvedValue({ version: 2, revision: 1, draft, published: structuredClone(draft) })
    const configure = vi
      .spyOn(service, 'configureLocalSource')
      .mockRejectedValueOnce(new Error('apply failed'))
    try {
      await expect(
        addProfileItem({
          id: 'remote',
          type: 'remote',
          name: 'Remote',
          url: 'https://example.test'
        })
      ).rejects.toThrow('apply failed')
      expect(readFileSync(join(testDir, 'profiles', 'remote.yaml'), 'utf8')).toBe(oldProfile)
      expect((await getProfileItem('remote'))?.url).toBeUndefined()
    } finally {
      state.mockRestore()
      configure.mockRestore()
    }
  })
  it('updates linked source groups before reloading an active local configuration', async () => {
    await updateProfileConfig((config) => ({
      ...config,
      current: 'local-file',
      items: [...config.items, { id: 'local-file', type: 'local', name: 'Local' }]
    }))
    const draft = defaultLocalDraft()
    draft.modules['proxy-groups'] = '- name: PROXY\n  type: select\n  proxies: [old]\n'
    draft.sources = [
      {
        id: 'src',
        profileId: 'remote',
        name: 'Remote',
        mode: 'extract',
        prefix: '',
        interval: 0,
        proxies: [{ name: 'old', type: 'http', server: '127.0.0.1', port: 8080 }]
      }
    ]
    const store = await import('../local/store')
    const service = await import('../local/service')
    const state = vi
      .spyOn(store, 'getLocalState')
      .mockResolvedValue({ version: 2, revision: 1, draft, published: structuredClone(draft) })
    let configured = false
    mocks.hotReload.mockImplementation(async () => {
      if (!configured) throw new Error('reloaded before updating source groups')
    })
    const configure = vi.spyOn(service, 'configureLocalSource').mockImplementation(async () => {
      configured = true
      await mocks.hotReload()
    })
    try {
      await addProfileItem({
        id: 'remote',
        type: 'remote',
        name: 'Remote',
        url: 'https://example.test'
      })
      expect(configure).toHaveBeenCalledOnce()
      expect(mocks.hotReload).toHaveBeenCalledOnce()
      expect(readFileSync(join(testDir, 'profiles', 'remote.yaml'), 'utf8')).toBe(newProfile)
    } finally {
      state.mockRestore()
      configure.mockRestore()
    }
  })
  it('updates an active local configuration from a changed linked subscription', async () => {
    const localId = 'local-file'
    writeFileSync(
      join(testDir, 'profiles', `${localId}.yaml`),
      'proxies: []\nproxy-groups:\n  - {name: PROXY, type: select, proxies: [DIRECT]}\nrules: ["MATCH,PROXY"]\n'
    )
    await updateProfileConfig((config) => ({
      ...config,
      current: localId,
      items: [...config.items, { id: localId, type: 'local', name: 'Local' }]
    }))
    const { configureLocalSource, compileLocalRuntime } = await import('../local/service')
    await configureLocalSource('remote', { mode: 'nodes', prefix: '', targetGroups: ['PROXY'] })
    mocks.hotReload.mockClear()
    mocks.hotReload.mockImplementation(async () => {
      const result = await compileLocalRuntime()
      if (result.errors.length) throw new Error(result.errors.join('\n'))
    })
    await addProfileItem({
      id: 'remote',
      type: 'remote',
      name: 'Remote',
      url: 'https://example.test'
    })
    expect(mocks.hotReload).toHaveBeenCalledOnce()
    const output = readFileSync(join(testDir, 'work', 'work.yaml'), 'utf8')
    expect(output).toContain('name: new')
    expect(output).not.toContain('name: old')
    expect(output).toContain('- new')
    expect(output).toContain('MATCH,PROXY')
  })
  it('restores the linked source and groups if applying an update fails', async () => {
    const localId = 'local-file'
    writeFileSync(
      join(testDir, 'profiles', `${localId}.yaml`),
      'proxies: []\nproxy-groups:\n  - {name: PROXY, type: select, proxies: [DIRECT]}\nrules: ["MATCH,PROXY"]\n'
    )
    await updateProfileConfig((config) => ({
      ...config,
      current: localId,
      items: [...config.items, { id: localId, type: 'local', name: 'Local' }]
    }))
    const { configureLocalSource, compileLocalRuntime, previewLocalConfig } =
      await import('../local/service')
    mocks.hotReload.mockImplementation(async () => {
      const result = await compileLocalRuntime()
      if (result.errors.length) throw new Error(result.errors.join('\n'))
    })
    await configureLocalSource('remote', { mode: 'nodes', prefix: '', targetGroups: ['PROXY'] })
    mocks.hotReload.mockRejectedValueOnce(new Error('simulated reload failure'))
    await expect(
      addProfileItem({ id: 'remote', type: 'remote', name: 'Remote', url: 'https://example.test' })
    ).rejects.toThrow('simulated reload failure')
    expect(readFileSync(join(testDir, 'profiles', 'remote.yaml'), 'utf8')).toBe(oldProfile)
    const preview = await previewLocalConfig()
    expect(preview.errors).toEqual([])
    expect(preview.yaml).toContain('name: old')
    expect(preview.yaml).toContain('- old')
    expect(preview.yaml).not.toContain('name: new')
  })
  it('rebuilds the active configuration when an imported original file changes', async () => {
    const localId = 'local-file'
    const original = join(testDir, 'original.yaml')
    writeFileSync(original, oldProfile)
    writeFileSync(
      join(testDir, 'profiles', `${localId}.yaml`),
      'proxies: []\nproxy-groups:\n  - {name: PROXY, type: select, proxies: [DIRECT]}\nrules: ["MATCH,PROXY"]\n'
    )
    await updateProfileConfig((config) => ({
      ...config,
      current: localId,
      items: [...config.items, { id: localId, type: 'local', name: 'Local' }]
    }))
    const { compileLocalRuntime } = await import('../local/service')
    mocks.hotReload.mockImplementation(async () => {
      const result = await compileLocalRuntime()
      if (result.errors.length) throw new Error(result.errors.join('\n'))
    })
    await addProfileItem(
      { id: 'linked-file', type: 'local', name: 'File', sourcePath: original },
      { mode: 'nodes', prefix: '' }
    )
    const watcher = watchLocalProfile(
      original,
      async (file) => {
        const item = await requireProfileItem('linked-file')
        await addProfileItem({ ...item, file })
      },
      { debounceMs: 5 }
    )
    try {
      writeFileSync(original, newProfile)
      await vi.waitFor(
        () => {
          const output = readFileSync(join(testDir, 'work', 'work.yaml'), 'utf8')
          expect(output).toContain('name: new')
          expect(output).toContain('- new')
          expect(output).not.toContain('name: old')
        },
        { timeout: 5000, interval: 25 }
      )
      expect(
        (await getProfileConfig()).items.filter((item) => item.id === 'linked-file')
      ).toHaveLength(1)
      expect(readFileSync(original, 'utf8')).toBe(newProfile)
    } finally {
      watcher.close()
    }
  })
  it('removes a newly imported source if applying it fails', async () => {
    const service = await import('../local/service')
    const configure = vi
      .spyOn(service, 'configureLocalSource')
      .mockRejectedValueOnce(new Error('source cannot be applied'))
    try {
      await expect(
        addProfileItem(
          { id: 'new-source', type: 'remote', name: 'New', url: 'https://example.test' },
          { mode: 'nodes' }
        )
      ).rejects.toThrow('source cannot be applied')
      expect((await getProfileConfig(true)).items.some((item) => item.id === 'new-source')).toBe(
        false
      )
      expect(existsSync(join(testDir, 'profiles', 'new-source.yaml'))).toBe(false)
      expect((await getProfileConfig()).current).toBe('remote')
    } finally {
      configure.mockRestore()
    }
  })
  it('creates different IDs for sources imported in the same millisecond', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
    try {
      const first = await addProfileItem({ type: 'local', name: 'First', file: oldProfile })
      const second = await addProfileItem({ type: 'local', name: 'Second', file: oldProfile })
      expect(second.id).not.toBe(first.id)
      expect(
        (await getProfileConfig()).items.filter((item) => [first.id, second.id].includes(item.id))
      ).toHaveLength(2)
    } finally {
      vi.useRealTimers()
    }
  })
  it('does not overwrite an active local profile before validating the replacement', async () => {
    writeFileSync(
      join(testDir, 'profile.yaml'),
      'current: local-file\nitems:\n  - id: local-file\n    type: local\n    name: Local\n'
    )
    writeFileSync(join(testDir, 'profiles', 'local-file.yaml'), oldProfile)
    await getProfileConfig(true)
    const store = await import('../local/store')
    const save = vi
      .spyOn(store, 'importLocalProfileContent')
      .mockRejectedValueOnce(new Error('invalid candidate'))
    try {
      await expect(setProfileStr('local-file', newProfile)).rejects.toThrow('invalid candidate')
      expect(readFileSync(join(testDir, 'profiles', 'local-file.yaml'), 'utf8')).toBe(oldProfile)
    } finally {
      save.mockRestore()
    }
  })
  it('retains the original local source path and validates before saving', async () => {
    const sourcePath = join(testDir, 'source.yaml')
    writeFileSync(sourcePath, newProfile)
    const result = await createProfile({
      id: 'local-file',
      type: 'local',
      name: 'File',
      file: newProfile,
      sourcePath
    })
    expect(result.sourcePath).toBe(sourcePath)
    expect(result.sourceHash).toHaveLength(64)
    expect(mocks.checkProfileConfig).toHaveBeenCalledOnce()
  })
  it('imports current original file contents when they changed after file selection', async () => {
    const sourcePath = join(testDir, 'source.yaml')
    writeFileSync(sourcePath, newProfile)
    const result = await createProfile({
      id: 'local-file',
      type: 'local',
      name: 'File',
      file: oldProfile,
      sourcePath
    })
    expect(readFileSync(join(testDir, 'profiles', 'local-file.yaml'), 'utf8')).toBe(newProfile)
    expect(readFileSync(sourcePath, 'utf8')).toBe(newProfile)
    expect(result.sourcePath).toBe(sourcePath)
  })
  it('rejects invalid updates from local files without overwriting the previous profile', async () => {
    const sourcePath = join(testDir, 'source.yaml')
    writeFileSync(sourcePath, newProfile)
    mocks.checkProfileConfig.mockRejectedValueOnce(new Error('invalid candidate'))
    await expect(
      createProfile({ id: 'remote', type: 'local', name: 'File', file: newProfile, sourcePath })
    ).rejects.toThrow('invalid candidate')
    expect(readFileSync(join(testDir, 'profiles', 'remote.yaml'), 'utf8')).toBe(oldProfile)
  })
  it('rejects watching the profile file itself', async () => {
    const sourcePath = join(testDir, 'profiles', 'remote.yaml')
    await expect(
      createProfile({ id: 'remote', type: 'local', name: 'File', file: newProfile, sourcePath })
    ).rejects.toThrow('itself')
    expect(readFileSync(sourcePath, 'utf8')).toBe(oldProfile)
  })
  it('keeps the last valid local file after a watched update fails validation', async () => {
    const sourcePath = join(testDir, 'source.yaml')
    const savedPath = join(testDir, 'profiles', 'local-watch.yaml')
    writeFileSync(sourcePath, newProfile)
    const watcher = watchLocalProfile(
      sourcePath,
      async (file) => {
        await createProfile({ id: 'local-watch', type: 'local', name: 'File', file, sourcePath })
      },
      { debounceMs: 10000 }
    )
    try {
      await watcher.refresh()
      expect(readFileSync(savedPath, 'utf8')).toBe(newProfile)
      writeFileSync(sourcePath, oldProfile)
      mocks.checkProfileConfig.mockRejectedValueOnce(new Error('invalid candidate'))
      await expect(watcher.refresh()).rejects.toThrow('invalid candidate')
      expect(readFileSync(savedPath, 'utf8')).toBe(newProfile)
    } finally {
      watcher.close()
    }
  })
  it('updates the same linked profile when the original file changes', async () => {
    const sourcePath = join(testDir, 'source.yaml')
    const initial = {
      id: 'local-watch',
      type: 'local' as const,
      name: 'File',
      file: newProfile,
      sourcePath
    }
    writeFileSync(sourcePath, newProfile)
    await addProfileItem(initial)
    const watcher = watchLocalProfile(
      sourcePath,
      async (file) => {
        await addProfileItem({ ...initial, file })
      },
      { debounceMs: 10000 }
    )
    try {
      await watcher.refresh()
      writeFileSync(sourcePath, oldProfile)
      await watcher.refresh()
      const config = await getProfileConfig(true)
      expect(config.items.filter((item) => item.id === initial.id)).toHaveLength(1)
      expect(config.items.find((item) => item.id === initial.id)?.sourcePath).toBe(sourcePath)
      expect(readFileSync(sourcePath, 'utf8')).toBe(oldProfile)
      expect(readFileSync(join(testDir, 'profiles', 'local-watch.yaml'), 'utf8')).toBe(oldProfile)
      expect(mocks.refreshLocalProfileWatcher).toHaveBeenCalledWith(initial.id)
    } finally {
      watcher.close()
    }
  })
  it('converts a local node-link file before saving it', async () => {
    const uri = 'ss://YWVzLTEyOC1nY206ZXhhbXBsZQ==@example.invalid:443#demo'
    mocks.convertSourceContent.mockResolvedValue({ text: newProfile, omittedConfig: [] })
    await createProfile({ id: 'local-file', type: 'local', name: 'File', file: uri })
    expect(readFileSync(join(testDir, 'profiles', 'local-file.yaml'), 'utf8')).toBe(newProfile)
    expect(mocks.checkProfileConfig).toHaveBeenCalledOnce()
  })
  it('preserves the original local file if conversion fails', async () => {
    mocks.convertSourceContent.mockRejectedValue(new Error('Conversion failed'))
    await expect(
      createProfile({ id: 'remote', type: 'local', name: 'File', file: 'ss://invalid' })
    ).rejects.toThrow('Conversion failed')
    expect(readFileSync(join(testDir, 'profiles', 'remote.yaml'), 'utf8')).toBe(oldProfile)
  })
  it('keeps a native subscription and its routing configuration unchanged', async () => {
    const config = `${newProfile}proxy-groups:\n  - {name: PICK, type: select, proxies: [new]}\nrules:\n  - MATCH,PICK\n`
    mocks.axiosGet.mockResolvedValue({ status: 200, data: config, headers: {} })
    await createProfile({
      id: 'remote',
      type: 'remote',
      name: 'Remote',
      url: 'https://example.test'
    })
    expect(readFileSync(join(testDir, 'profiles', 'remote.yaml'), 'utf8')).toBe(config)
    expect(mocks.convertSourceContent).not.toHaveBeenCalled()
  })
  it('converts a node-link subscription before validating and saving it', async () => {
    const uri = 'ss://YWVzLTEyOC1nY206ZXhhbXBsZQ==@example.invalid:443#demo'
    mocks.axiosGet.mockResolvedValue({ status: 200, data: uri, headers: {} })
    mocks.convertSourceContent.mockResolvedValue({ text: newProfile, omittedConfig: [] })
    await createProfile({
      id: 'remote',
      type: 'remote',
      name: 'Remote',
      url: 'https://example.test'
    })
    expect(mocks.convertSourceContent).toHaveBeenCalledWith(uri, 'ClashMeta')
    expect(readFileSync(join(testDir, 'profiles', 'remote.yaml'), 'utf8')).toBe(newProfile)
    expect(mocks.checkProfileConfig).toHaveBeenCalledOnce()
  })
  it('keeps the existing profile when subscription conversion fails', async () => {
    mocks.axiosGet.mockResolvedValue({ status: 200, data: 'ss://invalid', headers: {} })
    mocks.convertSourceContent.mockRejectedValue(new Error('Conversion failed'))
    await expect(
      createProfile({ id: 'remote', type: 'remote', name: 'Remote', url: 'https://example.test' })
    ).rejects.toThrow('Conversion failed')
    expect(readFileSync(join(testDir, 'profiles', 'remote.yaml'), 'utf8')).toBe(oldProfile)
  })
  const aliasedProfile = [
    'base: &base',
    '  type: http',
    '  server: 127.0.0.1',
    '  port: 8080',
    'proxies:',
    ...Array.from({ length: 120 }, (_, i) => `  - <<: *base\n    name: p${i}`),
    ''
  ].join('\n')

  it('uses the configured YAML alias limit for trusted subscriptions', async () => {
    mocks.axiosGet.mockResolvedValue({
      status: 200,
      data: aliasedProfile,
      headers: { 'content-type': 'text/yaml' }
    })

    await expect(
      createProfile({ id: 'remote', type: 'remote', name: 'Remote', url: 'https://example.test' })
    ).rejects.toThrow('Excessive alias count')

    mocks.yamlMaxAliasCount = 200
    await expect(
      createProfile({ id: 'remote', type: 'remote', name: 'Remote', url: 'https://example.test' })
    ).resolves.toMatchObject({ id: 'remote' })
    expect(readFileSync(join(testDir, 'profiles', 'remote.yaml'), 'utf8')).toBe(aliasedProfile)

    mocks.yamlMaxAliasCount = -1
    await expect(
      createProfile({ id: 'remote', type: 'remote', name: 'Remote', url: 'https://example.test' })
    ).resolves.toMatchObject({ id: 'remote' })
  })

  it('keeps the last-known-good profile when semantic validation fails', async () => {
    mocks.checkProfileConfig.mockRejectedValueOnce(new Error("proxy 'missing-group' not found"))

    await expect(
      createProfile({ id: 'remote', type: 'remote', name: 'Remote', url: 'https://example.test' })
    ).rejects.toThrow("proxy 'missing-group' not found")

    expect(readFileSync(join(testDir, 'profiles', 'remote.yaml'), 'utf8')).toBe(oldProfile)
    expect(mocks.generateProfile).toHaveBeenCalledWith(
      undefined,
      expect.objectContaining({ profileId: 'remote', updateRuntimeConfig: false })
    )
    expect(mocks.hotReload).not.toHaveBeenCalled()
  })

  it('restores the previous profile if both reload and restart fail', async () => {
    mocks.hotReload.mockRejectedValueOnce(new Error('reload failed'))
    mocks.restartCore.mockRejectedValueOnce(new Error('restart failed'))
    await expect(
      createProfile({ id: 'remote', type: 'remote', name: 'Remote', url: 'https://example.test' })
    ).rejects.toThrow('restart failed')
    expect(readFileSync(join(testDir, 'profiles', 'remote.yaml'), 'utf8')).toBe(oldProfile)
    expect(mocks.hotReload).toHaveBeenCalledTimes(2)
  })

  it('replaces the profile only after semantic validation succeeds', async () => {
    await createProfile({
      id: 'remote',
      type: 'remote',
      name: 'Remote',
      url: 'https://example.test'
    })

    expect(mocks.checkProfileConfig).toHaveBeenCalledOnce()
    expect(readFileSync(join(testDir, 'profiles', 'remote.yaml'), 'utf8')).toBe(newProfile)
    expect(mocks.hotReload).toHaveBeenCalledOnce()
  })
})

describe('custom profile homepage', () => {
  const getRemoteProfile = async () => {
    const item = await getProfileItem('remote')
    if (!item) throw new Error('Missing remote profile')
    return item
  }

  it('preserves a custom homepage across subscription updates and restores the supplied homepage when cleared', async () => {
    const item = {
      ...(await getRemoteProfile()),
      url: 'https://example.test/subscription',
      customHome: '  https://custom.example.test  '
    }
    await updateProfileItem(item)
    for (const home of ['https://provider.example.test', undefined]) {
      mocks.axiosGet.mockResolvedValueOnce({
        status: 200,
        data: newProfile,
        headers: { 'content-type': 'text/yaml', 'profile-web-page-url': home }
      })
      await addProfileItem(await getRemoteProfile())
      expect(await getProfileItem('remote')).toMatchObject({
        customHome: 'https://custom.example.test'
      })
    }

    mocks.axiosGet.mockResolvedValueOnce({
      status: 200,
      data: newProfile,
      headers: { 'content-type': 'text/yaml', 'profile-web-page-url': 'https://new.example.test' }
    })
    await updateProfileItem({ ...(await getRemoteProfile()), customHome: '' })
    await addProfileItem(await getRemoteProfile())
    expect((await getProfileConfig(true)).items[0]).toMatchObject({
      home: 'https://new.example.test'
    })
    expect((await getRemoteProfile()).customHome).toBeUndefined()
  })

  it.each(['invalid', 'javascript:alert(1)', 'file:///tmp/example'])(
    'rejects unsupported homepage %s without changing the saved profile',
    async (customHome) => {
      const original = await getRemoteProfile()
      await expect(updateProfileItem({ ...original, customHome })).rejects.toThrow()
      await expect(createProfile({ ...original, customHome })).rejects.toThrow()
      expect(await getProfileItem('remote')).toEqual(original)
      expect(mocks.axiosGet).not.toHaveBeenCalled()
    }
  )
})

describe('remote profile import metadata', () => {
  it('reads metadata from HEAD before importing', async () => {
    mocks.axiosHead.mockResolvedValueOnce({
      status: 200,
      headers: {
        'content-disposition': 'attachment; filename="my-profile.yaml"',
        'profile-web-page-url': 'https://example.test/home',
        'profile-update-interval': '12',
        'subscription-userinfo': 'upload=1; download=2; total=3; expire=4'
      }
    })

    await expect(
      getProfileImportInfo({
        url: 'https://example.test/sub',
        useProxy: false,
        substore: false,
        allowFixedInterval: false
      })
    ).resolves.toMatchObject({
      name: 'my-profile.yaml',
      home: 'https://example.test/home',
      interval: 720,
      extra: { upload: 1, download: 2, total: 3, expire: 4 }
    })
    expect(mocks.axiosHead).toHaveBeenCalledOnce()
    expect(mocks.axiosGet).not.toHaveBeenCalled()
  })

  it('uses response headers and URL name when HEAD has no metadata', async () => {
    mocks.axiosHead.mockResolvedValueOnce({ status: 200, headers: {} })
    mocks.axiosGet.mockResolvedValueOnce({
      status: 200,
      data: '',
      headers: { 'profile-web-page-url': 'https://example.test/home' }
    })

    await expect(
      getProfileImportInfo({
        url: 'https://example.test/my-profile.yaml',
        useProxy: false,
        substore: false,
        allowFixedInterval: false
      })
    ).resolves.toMatchObject({
      name: 'my-profile',
      home: 'https://example.test/home'
    })
  })
})

describe('profile deletion (R2-ISS-034 / R2-ISS-067)', () => {
  it('removes a linked remote source without leaving a broken source reference', async () => {
    await updateProfileConfig((config) => {
      config.items.push({ id: 'other', type: 'remote', name: 'Other' })
      return config
    })
    writeFileSync(join(testDir, 'profiles', 'other.yaml'), newProfile)
    const { configureLocalSource } = await import('../local/service')
    const { getLocalState } = await import('../local/store')
    await configureLocalSource('other', { mode: 'nodes', prefix: '' })
    expect((await getLocalState()).published.sources.map((source) => source.profileId)).toEqual([
      'other'
    ])

    await removeProfileItem('other')

    expect((await getLocalState()).published.sources).toEqual([])
    expect((await getProfileConfig()).current).toBe('remote')
    expect(existsSync(join(testDir, 'profiles', 'other.yaml'))).toBe(false)
  })
  it('retains another linked source when deleting a remote source from a local configuration', async () => {
    await updateProfileConfig((config) => {
      config.current = 'local'
      config.items.push(
        { id: 'local', type: 'local', name: 'Local' },
        { id: 'other', type: 'remote', name: 'Other' }
      )
      return config
    })
    writeFileSync(join(testDir, 'profiles', 'other.yaml'), newProfile)
    const { configureLocalSource, previewLocalConfig } = await import('../local/service')
    const { getLocalState } = await import('../local/store')
    await configureLocalSource('remote', { mode: 'nodes', prefix: '' })
    await configureLocalSource('other', { mode: 'nodes', prefix: '' })

    await removeProfileItem('other')

    expect((await getLocalState()).published.sources.map((source) => source.profileId)).toEqual([
      'remote'
    ])
    const { parse } = await import('../utils/yaml')
    const preview = await previewLocalConfig()
    expect(preview.errors).toEqual([])
    expect(
      (parse(preview.yaml) as { proxies: Array<{ name: string }> }).proxies.map((p) => p.name)
    ).toEqual(['old'])
    expect((await getProfileConfig()).current).toBe('local')
  })
  it('keeps a remote source and its file when detaching it cannot be applied', async () => {
    await updateProfileConfig((config) => {
      config.items.push({ id: 'other', type: 'remote', name: 'Other' })
      return config
    })
    writeFileSync(join(testDir, 'profiles', 'other.yaml'), newProfile)
    const { configureLocalSource } = await import('../local/service')
    const { getLocalState } = await import('../local/store')
    await configureLocalSource('other', { mode: 'nodes', prefix: '' })
    mocks.hotReload.mockRejectedValueOnce(new Error('reload failed'))

    await expect(removeProfileItem('other')).rejects.toThrow('reload failed')

    expect((await getLocalState()).published.sources.map((source) => source.profileId)).toEqual([
      'other'
    ])
    expect(existsSync(join(testDir, 'profiles', 'other.yaml'))).toBe(true)
    expect((await getProfileConfig()).items.some((item) => item.id === 'other')).toBe(true)
  })
  it('also removes source state metadata when deleting a profile', async () => {
    const metadata = join(testDir, 'profiles', 'remote.yaml.clash-neo-state.json')
    writeFileSync(metadata, '{"version":1,"entries":[]}')
    await removeProfileItem('remote')
    expect(existsSync(metadata)).toBe(false)
  })
  it('a failed core restart deletes nothing: the record stays for a retry, and the retry completes the deletion', async () => {
    const workDir = join(testDir, 'work', 'remote')
    mkdirSync(workDir, { recursive: true })
    writeFileSync(join(workDir, 'config.yaml'), 'proxies: []\n')
    mocks.restartCore.mockRejectedValueOnce(new Error('restart failed'))

    await expect(removeProfileItem('remote')).rejects.toThrow('restart failed')
    expect(existsSync(workDir)).toBe(true)
    expect(existsSync(join(testDir, 'profiles', 'remote.yaml'))).toBe(true)
    expect(readFileSync(join(testDir, 'profile.yaml'), 'utf8')).toContain('id: remote')
    expect(vi.mocked(addProfileUpdater)).toHaveBeenCalledOnce() // timer re-armed

    await removeProfileItem('remote') // current already moved away → no restart needed
    expect(existsSync(workDir)).toBe(false)
    expect(existsSync(join(testDir, 'profiles', 'remote.yaml'))).toBe(false)
    expect(readFileSync(join(testDir, 'profile.yaml'), 'utf8')).not.toContain('id: remote')
  })

  it('R2-ISS-071: concurrent deletions never leave current pointing at a deleted profile', async () => {
    writeFileSync(
      join(testDir, 'profile.yaml'),
      'current: A\nitems:\n  - id: A\n    type: remote\n    name: A\n  - id: B\n    type: remote\n    name: B\n'
    )
    await getProfileConfig(true)
    const results = await Promise.allSettled([removeProfileItem('A'), removeProfileItem('B')])
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled'])
    expect(await getProfileConfig()).toEqual({ current: undefined, items: [] })
  })

  it.each([1, 2])(
    'R2-ISS-072 (V2): a failed profile.yaml write (#%s) during deletion keeps the record and re-arms its updater',
    async (failing) => {
      let writes = 0
      mocks.beforeWrite.mockImplementation(async (p: string) => {
        if (!p.endsWith('profile.yaml')) return
        writes++
        if (writes === failing) throw new Error('disk full')
      })
      await expect(removeProfileItem('remote')).rejects.toThrow('disk full')
      expect(readFileSync(join(testDir, 'profile.yaml'), 'utf8')).toContain('id: remote')
      expect(vi.mocked(addProfileUpdater)).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'remote' })
      )
    }
  )

  it('R2-ISS-067: a failed subscription-file removal keeps the record (and the work dir) so the user can retry', async () => {
    const workDir = join(testDir, 'work', 'remote')
    mkdirSync(workDir, { recursive: true })
    writeFileSync(join(workDir, 'config.yaml'), 'proxies: []\n')
    // a directory where the file should be: rm() without recursive fails (EISDIR / EPERM-like)
    rmSync(join(testDir, 'profiles', 'remote.yaml'))
    mkdirSync(join(testDir, 'profiles', 'remote.yaml'))

    await expect(removeProfileItem('remote')).rejects.toThrow()
    expect(readFileSync(join(testDir, 'profile.yaml'), 'utf8')).toContain('id: remote')
    expect(existsSync(workDir)).toBe(true)
    // the record stays → its updater is re-armed (R2-ISS-072)
    expect(vi.mocked(addProfileUpdater)).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'remote' })
    )

    rmSync(join(testDir, 'profiles', 'remote.yaml'), { recursive: true })
    await removeProfileItem('remote')
    expect(existsSync(workDir)).toBe(false)
    expect(readFileSync(join(testDir, 'profile.yaml'), 'utf8')).not.toContain('id: remote')
  })
})

describe('plugin subscription validation (BL-002)', () => {
  const meta = { profileId: 'plugin1', pluginId: 'pg', name: 'P' }

  it('rejects a subscription that fails core validation and keeps the old file', async () => {
    writeFileSync(join(testDir, 'profiles', 'plugin1.yaml'), oldProfile)
    mocks.checkProfileConfig.mockRejectedValueOnce(new Error("proxy 'missing' not found"))
    await expect(upsertPluginProfile(meta, newProfile)).rejects.toMatchObject({
      code: 'PLUGIN_PROFILE_INVALID'
    })
    expect(readFileSync(join(testDir, 'profiles', 'plugin1.yaml'), 'utf8')).toBe(oldProfile)
    expect(mocks.generateProfile).toHaveBeenCalledWith(
      undefined,
      expect.objectContaining({ profileId: 'plugin1', updateRuntimeConfig: false })
    )
    expect(mocks.checkProfileConfig).toHaveBeenCalledOnce()
    // the item was never inserted, so no updater was armed
    expect(vi.mocked(addProfileUpdater)).not.toHaveBeenCalled()
  })

  it('writes a subscription that passes validation and arms the updater on first insert', async () => {
    await upsertPluginProfile(meta, newProfile)
    expect(readFileSync(join(testDir, 'profiles', 'plugin1.yaml'), 'utf8')).toBe(newProfile)
    expect(vi.mocked(addProfileUpdater)).toHaveBeenCalledOnce()
    expect(vi.mocked(addProfileUpdater).mock.calls[0][0]).toMatchObject({
      id: 'plugin1',
      type: 'local',
      autoUpdate: true,
      interval: 60
    })
  })
})

describe('plugin schedule sync (BL-003)', () => {
  it('updates the profile item and always re-arms (idempotent); unknown profile is a no-op', async () => {
    await upsertPluginProfile({ profileId: 'plugin1', pluginId: 'pg', name: 'P' }, newProfile)
    vi.mocked(addProfileUpdater).mockClear()
    await syncPluginProfileSchedule('plugin1', { autoUpdate: false })
    expect(vi.mocked(addProfileUpdater)).toHaveBeenCalledOnce()
    expect(vi.mocked(addProfileUpdater).mock.calls[0][0]).toMatchObject({
      id: 'plugin1',
      autoUpdate: false,
      interval: 60
    })
    expect(readFileSync(join(testDir, 'profile.yaml'), 'utf8')).toContain('autoUpdate: false')
    // an unchanged sync still re-arms: the decision is never based on a possibly stale cache
    await syncPluginProfileSchedule('plugin1', { autoUpdate: false })
    expect(vi.mocked(addProfileUpdater)).toHaveBeenCalledTimes(2)
    await syncPluginProfileSchedule('nope', { autoUpdate: false }) // unknown profile → no-op
    expect(vi.mocked(addProfileUpdater)).toHaveBeenCalledTimes(2)
  })
})

describe('plugin subscription validation follow-ups (V6 regressions)', () => {
  const meta = { profileId: 'plugin1', pluginId: 'pg', name: 'P' }

  it('forwards the caller signal and a hard timeout to the core validator', async () => {
    const ac = new AbortController()
    await upsertPluginProfile(meta, newProfile, ac.signal)
    expect(mocks.checkProfileConfig).toHaveBeenLastCalledWith(
      expect.any(String),
      'mihomo',
      undefined,
      expect.objectContaining({ signal: ac.signal, timeoutMs: expect.any(Number) })
    )
  })

  it('does not revert a user override changed while the core was validating', async () => {
    await upsertPluginProfile(meta, newProfile)
    await updateProfileItem({ ...(await requireProfileItem('plugin1')), override: ['A'] })
    // the validator "takes a while"; meanwhile the user switches the override to B
    mocks.checkProfileConfig.mockImplementationOnce(async () => {
      await updateProfileItem({ ...(await requireProfileItem('plugin1')), override: ['B'] })
    })
    await upsertPluginProfile(meta, oldProfile)
    expect((await getProfileItem('plugin1'))?.override).toEqual(['B'])
    expect(readFileSync(join(testDir, 'profiles', 'plugin1.yaml'), 'utf8')).toBe(oldProfile)
  })

  it('concurrent off→on schedule toggles end with the updater armed (last writer wins)', async () => {
    await upsertPluginProfile(meta, newProfile)
    vi.mocked(addProfileUpdater).mockClear()
    await Promise.all([
      syncPluginProfileSchedule('plugin1', { autoUpdate: false }),
      syncPluginProfileSchedule('plugin1', { autoUpdate: true })
    ])
    const calls = vi.mocked(addProfileUpdater).mock.calls
    expect(calls).toHaveLength(2)
    expect(calls[calls.length - 1][0]).toMatchObject({ id: 'plugin1', autoUpdate: true })
    expect((await getProfileItem('plugin1'))?.autoUpdate).toBe(true)
  })
})

describe('plugin subscription validation follow-ups (V7 regressions)', () => {
  const meta = { profileId: 'plugin1', pluginId: 'pg', name: 'P' }

  it('R2-ISS-051: refuses to write when the budget ran out after validation succeeded', async () => {
    writeFileSync(join(testDir, 'profiles', 'plugin1.yaml'), oldProfile)
    const ac = new AbortController()
    // the core check itself passed; the budget expires while the candidate dir is being cleaned up
    mocks.checkProfileConfig.mockImplementationOnce(async () => ac.abort())
    await expect(upsertPluginProfile(meta, newProfile, ac.signal)).rejects.toMatchObject({
      code: 'PLUGIN_PROFILE_INVALID'
    })
    expect(readFileSync(join(testDir, 'profiles', 'plugin1.yaml'), 'utf8')).toBe(oldProfile)
    expect(readFileSync(join(testDir, 'profile.yaml'), 'utf8')).not.toContain('plugin1')
    expect(vi.mocked(addProfileUpdater)).not.toHaveBeenCalled()
  })

  it('R2-ISS-051: refuses to write when the budget runs out during the config read that precedes the write', async () => {
    writeFileSync(join(testDir, 'profiles', 'plugin1.yaml'), oldProfile)
    const ac = new AbortController()
    let validated = false
    mocks.checkProfileConfig.mockImplementationOnce(async () => {
      validated = true
    })
    // the first config read after validation is setProfileStr's; the budget expires while it is in flight
    mocks.onProfileConfigPath.mockImplementation(() => {
      if (validated && !ac.signal.aborted) ac.abort()
    })
    await expect(upsertPluginProfile(meta, newProfile, ac.signal)).rejects.toMatchObject({
      code: 'PLUGIN_PROFILE_INVALID'
    })
    expect(readFileSync(join(testDir, 'profiles', 'plugin1.yaml'), 'utf8')).toBe(oldProfile)
    expect(readFileSync(join(testDir, 'profile.yaml'), 'utf8')).not.toContain('plugin1')
    expect(vi.mocked(addProfileUpdater)).not.toHaveBeenCalled()
  })

  it('R2-ISS-053: an override enabled during validation triggers a re-validation against the new set before the write', async () => {
    await upsertPluginProfile(meta, newProfile)
    await updateProfileItem({ ...(await requireProfileItem('plugin1')), override: ['A'] })
    mocks.generateProfile.mockClear()
    mocks.checkProfileConfig.mockImplementationOnce(async () => {
      await updateProfileItem({ ...(await requireProfileItem('plugin1')), override: ['A', 'B'] })
    })
    await upsertPluginProfile(meta, oldProfile)
    // validated once against [A], then again against [A, B]; the write happened after the second pass
    expect(mocks.generateProfile).toHaveBeenCalledTimes(2)
    expect(mocks.generateProfile.mock.calls[0][1]).toMatchObject({ profileOverrideIds: ['A'] })
    expect(mocks.generateProfile.mock.calls[1][1]).toMatchObject({ profileOverrideIds: ['A', 'B'] })
    expect((await getProfileItem('plugin1'))?.override).toEqual(['A', 'B'])
    expect(readFileSync(join(testDir, 'profiles', 'plugin1.yaml'), 'utf8')).toBe(oldProfile)
  })

  it('R2-ISS-053: a global override toggled during validation also forces a re-validation', async () => {
    await upsertPluginProfile(meta, newProfile)
    mocks.generateProfile.mockClear()
    mocks.checkProfileConfig.mockImplementationOnce(async () => {
      await updateOverrideConfig(() => ({ items: [globalOverride('G')] }))
    })
    await upsertPluginProfile(meta, oldProfile)
    expect(mocks.generateProfile).toHaveBeenCalledTimes(2)
    // the global set the core validated against is the one the caller recorded, passed in explicitly
    expect(mocks.generateProfile.mock.calls[0][1]).toMatchObject({ globalOverrideIds: [] })
    expect(mocks.generateProfile.mock.calls[1][1]).toMatchObject({ globalOverrideIds: ['G'] })
    expect(readFileSync(join(testDir, 'profiles', 'plugin1.yaml'), 'utf8')).toBe(oldProfile)
  })

  it('R2-ISS-053 (V1-R5): a global override flipped off and back on around the generation step is still caught', async () => {
    await updateOverrideConfig(() => ({ items: [globalOverride('G')] }))
    await upsertPluginProfile(meta, newProfile)
    mocks.generateProfile.mockClear()
    // the recorded set is [G]; G is off while the config is generated and back on before the commit check
    mocks.generateProfile.mockImplementationOnce(
      async (_c: unknown, o?: { globalOverrideIds?: string[] }) => {
        expect(o?.globalOverrideIds).toEqual(['G']) // generation uses the recorded set, not a fresh read
        await updateOverrideConfig(() => ({ items: [] }))
        return 'remote'
      }
    )
    mocks.checkProfileConfig.mockImplementationOnce(async () => {
      await updateOverrideConfig(() => ({ items: [globalOverride('G')] }))
    })
    await upsertPluginProfile(meta, oldProfile)
    expect(mocks.generateProfile).toHaveBeenCalledTimes(1)
    expect(readFileSync(join(testDir, 'profiles', 'plugin1.yaml'), 'utf8')).toBe(oldProfile)
  })

  it('R2-ISS-053 (V2-R5): a global override toggle cannot land between the final check and the file write', async () => {
    await upsertPluginProfile(meta, newProfile)
    mocks.generateProfile.mockClear()
    let toggle: Promise<void> | undefined
    let landedDuringWrite: boolean | undefined
    mocks.beforeWrite.mockImplementation(async (p: string) => {
      if (toggle || !p.endsWith(join('profiles', 'plugin1.yaml'))) return
      // the commit passed its final check and is about to replace the file: flip a global override now
      toggle = updateOverrideConfig(() => ({ items: [globalOverride('G')] }))
      await new Promise((r) => setTimeout(r, 30))
      landedDuringWrite = (await getOverrideConfig()).items.length > 0
    })
    await upsertPluginProfile(meta, oldProfile)
    // the toggle was queued behind the commit's critical section (shared runtime-config write queue)
    expect(landedDuringWrite).toBe(false)
    await toggle
    expect((await getOverrideConfig()).items.map((i: { id: string }) => i.id)).toEqual(['G'])
    // what landed was validated against the set that was current at the write: no globals
    expect(mocks.generateProfile).toHaveBeenCalledTimes(1)
    expect(mocks.generateProfile.mock.calls[0][1]).toMatchObject({ globalOverrideIds: [] })
    expect(readFileSync(join(testDir, 'profiles', 'plugin1.yaml'), 'utf8')).toBe(oldProfile)
  })

  it('R2-ISS-063: a forced override read that completes after a queued write does not roll the cache back', async () => {
    let injected = false
    mocks.afterRead.mockImplementation(async (p: string) => {
      if (injected || !p.endsWith('override.yaml')) return
      injected = true
      await updateOverrideConfig(() => ({ items: [globalOverride('NEW')] }))
    })
    const forced = await getOverrideConfig(true)
    expect(forced.items.map((i: { id: string }) => i.id)).toEqual(['NEW'])
    expect((await getOverrideConfig()).items.map((i: { id: string }) => i.id)).toEqual(['NEW'])
  })

  it('R2-ISS-065: a budget that expires while the commit waits for the write queue aborts the commit without writing', async () => {
    await upsertPluginProfile(meta, newProfile)
    let release!: () => void
    const held = updateProfileConfig(async (c) => {
      await new Promise<void>((r) => {
        release = r
      })
      return c
    })
    await new Promise((r) => setTimeout(r, 5)) // the holder is inside the queue
    const ac = new AbortController()
    const commit = upsertPluginProfile(meta, oldProfile, ac.signal)
    await new Promise((r) => setTimeout(r, 20)) // validated; now queued behind the holder
    ac.abort(new Error('budget exhausted'))
    await expect(commit).rejects.toMatchObject({ code: 'PLUGIN_PROFILE_INVALID' })
    release()
    await held
    expect(readFileSync(join(testDir, 'profiles', 'plugin1.yaml'), 'utf8')).toBe(newProfile)
  })

  it('R2-ISS-073: a commit error after the subscription file was written is reported as-is, even if the budget expired meanwhile', async () => {
    await upsertPluginProfile(meta, newProfile)
    const ac = new AbortController()
    let subscriptionWritten = false
    mocks.beforeWrite.mockImplementation(async (p: string) => {
      if (p.endsWith(join('profiles', 'plugin1.yaml'))) subscriptionWritten = true
      else if (subscriptionWritten && p.endsWith('profile.yaml')) {
        ac.abort(new Error('budget exhausted'))
        throw new Error('disk full')
      }
    })
    await expect(upsertPluginProfile(meta, oldProfile, ac.signal)).rejects.toThrow('disk full')
  })

  it('R2-ISS-060: a failed first activation does not lose the auto-update timer on the retry', async () => {
    writeFileSync(join(testDir, 'profile.yaml'), 'items: []\n')
    mocks.restartCore.mockRejectedValueOnce(new Error('core refused to start'))
    await expect(upsertPluginProfile(meta, newProfile)).rejects.toThrow('core refused to start')
    // the item and its schedule were committed; the updater was armed before the activation attempt
    expect(await getProfileItem('plugin1')).toMatchObject({ interval: 60, autoUpdate: true })
    expect(vi.mocked(addProfileUpdater)).toHaveBeenCalledOnce()
    expect((await getProfileConfig()).current).toBeUndefined()
    await upsertPluginProfile(meta, newProfile) // next login: activation succeeds
    expect((await getProfileConfig()).current).toBe('plugin1')
    expect(vi.mocked(addProfileUpdater)).toHaveBeenCalledOnce() // nothing changed → not re-armed, but armed
  })

  it('R2-ISS-053: gives up after bounded re-validations when the override set keeps changing; old file kept', async () => {
    await upsertPluginProfile(meta, newProfile)
    mocks.generateProfile.mockClear()
    let n = 0
    mocks.checkProfileConfig.mockImplementation(async () => {
      n++
      await updateProfileItem({ ...(await requireProfileItem('plugin1')), override: [`O${n}`] })
    })
    await expect(upsertPluginProfile(meta, oldProfile)).rejects.toMatchObject({
      code: 'PLUGIN_PROFILE_INVALID'
    })
    expect(mocks.generateProfile).toHaveBeenCalledTimes(3) // 1 + MAX_PLUGIN_PROFILE_REVALIDATIONS
    expect(readFileSync(join(testDir, 'profiles', 'plugin1.yaml'), 'utf8')).toBe(newProfile)
  })

  it('R2-ISS-057: the first subscription (no current profile yet) is activated through the real switch flow', async () => {
    writeFileSync(join(testDir, 'profile.yaml'), 'items: []\n')
    await upsertPluginProfile(meta, newProfile)
    expect((await getProfileConfig()).current).toBe('plugin1')
    // useHotReloadProfile is off in this harness → the switch flow restarts the core
    expect(mocks.restartCore).toHaveBeenCalledOnce()
  })

  it('R2-ISS-057: a re-fetch of the current plugin profile hot-reloads; a non-current one leaves the core alone', async () => {
    await upsertPluginProfile(meta, newProfile) // current stays "remote"
    expect(mocks.hotReload).not.toHaveBeenCalled()
    expect(mocks.restartCore).not.toHaveBeenCalled()
    await updateProfileConfig((c) => {
      c.current = 'plugin1'
      return c
    })
    await upsertPluginProfile(meta, oldProfile)
    expect(mocks.hotReload).toHaveBeenCalledOnce()
  })

  it('R2-ISS-056: a forced config read that completes after a queued write does not roll the cache back', async () => {
    await getProfileConfig(true)
    let injected = false
    mocks.afterRead.mockImplementation(async (p: string) => {
      if (injected || !p.endsWith('profile.yaml')) return
      injected = true
      // commits (and caches) a newer config while the forced read's file content is already in hand
      await updateProfileConfig((c) => {
        c.current = 'newer'
        return c
      })
    })
    const forced = await getProfileConfig(true)
    expect(forced.current).toBe('newer')
    expect((await getProfileConfig()).current).toBe('newer')
    expect(readFileSync(join(testDir, 'profile.yaml'), 'utf8')).toContain('current: newer')
  })

  it('R2-ISS-052: an in-flight fetch does not revert a schedule the user changed during validation', async () => {
    mocks.getPluginItem.mockResolvedValue({ id: 'pg', interval: 60, autoUpdate: false })
    await upsertPluginProfile(meta, newProfile)
    expect((await getProfileItem('plugin1'))?.autoUpdate).toBe(false)
    vi.mocked(addProfileUpdater).mockClear()
    // the next fetch is validating; meanwhile the user turns auto-update on (plugin record + schedule sync)
    mocks.checkProfileConfig.mockImplementationOnce(async () => {
      mocks.getPluginItem.mockResolvedValue({ id: 'pg', interval: 60, autoUpdate: true })
      await syncPluginProfileSchedule('plugin1', { autoUpdate: true })
    })
    await upsertPluginProfile(meta, oldProfile)
    expect((await getProfileItem('plugin1'))?.autoUpdate).toBe(true)
    // the sync armed it; the fetch saw the same schedule at write time and did not re-arm it to off
    const calls = vi.mocked(addProfileUpdater).mock.calls
    expect(calls.length).toBeGreaterThanOrEqual(1)
    expect(calls[calls.length - 1][0]).toMatchObject({ id: 'plugin1', autoUpdate: true })
  })

  it('R2-ISS-052: a first insert takes the schedule from the plugin record at write time', async () => {
    mocks.getPluginItem.mockResolvedValue({ id: 'pg', interval: 30, autoUpdate: false })
    await upsertPluginProfile(meta, newProfile)
    expect(await getProfileItem('plugin1')).toMatchObject({ interval: 30, autoUpdate: false })
    expect(vi.mocked(addProfileUpdater).mock.calls[0][0]).toMatchObject({
      interval: 30,
      autoUpdate: false
    })
  })
})
