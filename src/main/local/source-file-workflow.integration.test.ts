import { execFile, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer as createSocketServer, type AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  dir: '',
  mixedPort: 0,
  check: vi.fn(),
  reload: vi.fn(),
  restart: vi.fn(),
  warn: vi.fn(),
  notify: vi.fn(),
  notification: vi.fn()
}))
vi.mock('electron', () => ({
  app: { getVersion: () => '2.0.0' },
  dialog: {},
  Notification: class {
    show(): void {
      state.notification()
    }
  },
  BrowserWindow: { getAllWindows: () => [] }
}))
vi.mock('../resolve/plugin', () => ({ installRemotePlugin: vi.fn(), loginPlugin: vi.fn() }))
vi.mock('../resolve/floatingWindow', () => ({
  floatingWindow: undefined,
  triggerFloatingWindow: vi.fn()
}))
vi.mock('../utils/init', () => ({ safeShowErrorBox: vi.fn() }))
vi.mock('../window', () => ({ mainWindow: { webContents: { send: state.notify } } }))
vi.mock('../utils/dirs', () => ({
  dataDir: () => state.dir,
  profileConfigPath: () => path.join(state.dir, 'profile.yaml'),
  profilePath: (id: string) => path.join(state.dir, 'profiles', `${id}.yaml`),
  localConfigPath: () => path.join(state.dir, 'legacy.yaml'),
  localOutputPath: () => path.join(state.dir, 'output.yaml'),
  mihomoWorkConfigPath: () => path.join(state.dir, 'work', 'work.yaml'),
  mihomoWorkDir: () => path.join(state.dir, 'work'),
  mihomoProfileWorkDir: () => path.join(state.dir, 'work'),
  mihomoCorePath: () => process.env.MIHOMO_EXECUTABLE,
  overridePath: (id: string) => path.join(state.dir, `${id}.override`),
  rulePath: (id: string) => path.join(state.dir, `${id}.rules`)
}))
vi.mock('../config/app', () => ({
  getAppConfig: async () => ({ core: 'mihomo', yamlMaxAliasCount: 100, subscriptionTimeout: 30000 })
}))
vi.mock('../config/controledMihomo', () => ({
  getControledMihomoConfig: async () => ({ 'mixed-port': state.mixedPort }),
  writeLocalSharedConfig: async () => {}
}))
vi.mock('../config/plugin', () => ({ getPluginItem: vi.fn(), pluginSchedule: vi.fn() }))
vi.mock('../config', () => ({
  getAppConfig: async () => ({ core: 'mihomo', yamlMaxAliasCount: 100 }),
  getControledMihomoConfig: async () => ({ 'mixed-port': state.mixedPort }),
  getProfileConfig: (...args: unknown[]) =>
    import('../config/profile').then((m) => m.getProfileConfig(...(args as []))),
  getProfileItem: (...args: unknown[]) =>
    import('../config/profile').then((m) => m.getProfileItem(...(args as [string]))),
  getCurrentProfileItem: () => import('../config/profile').then((m) => m.getCurrentProfileItem()),
  getProfile: (...args: unknown[]) =>
    import('../config/profile').then((m) => m.getProfile(...(args as [string]))),
  addProfileItem: (...args: unknown[]) =>
    import('../config/profile').then((m) => m.addProfileItem(...(args as [IProfileItem]))),
  refreshExistingProfileItem: (...args: unknown[]) =>
    import('../config/profile').then((m) =>
      m.refreshExistingProfileItem(...(args as [IProfileItem]))
    ),
  getOverrideConfig: async () => ({ items: [] }),
  getOverride: vi.fn(),
  getOverrideItem: vi.fn()
}))
vi.mock('../core/manager', () => ({ checkProfileConfig: state.check, restartCore: state.restart }))
vi.mock('../core/mihomoApi', () => ({
  mihomoHotReloadConfig: state.reload,
  mihomoCloseAllConnections: vi.fn()
}))
vi.mock('../core/dnsOverrideGuard', () => ({
  evaluateDnsOverrideGuard: () => ({ controlDns: false, autoDisabled: false, fingerprint: null })
}))
vi.mock('../local/proxy-location-service', () => ({ scheduleProxyLocationRefresh: vi.fn() }))
vi.mock('../resolve/server', () => ({ subStorePort: 8299 }))
vi.mock('../utils/logger', () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
  logger: { warn: state.warn }
}))

const suite = process.env.MIHOMO_EXECUTABLE ? describe : describe.skip
suite('local source workflow with an isolated core', () => {
  beforeEach(async () => {
    state.mixedPort = 0
    state.dir = await mkdtemp(path.join(os.tmpdir(), 'clash-source-workflow-'))
    await mkdir(path.join(state.dir, 'profiles'))
    await mkdir(path.join(state.dir, 'work'))
    await writeFile(
      path.join(state.dir, 'profile.yaml'),
      'current: active\nitems:\n  - {id: active, type: remote, name: Active}\n'
    )
    await writeFile(
      path.join(state.dir, 'profiles', 'active.yaml'),
      'proxies: []\nproxy-groups:\n  - {name: PICK, type: select, proxies: [DIRECT]}\nrules: ["MATCH,PICK"]\n'
    )
    state.check.mockImplementation(async (file: string) => {
      const executable = process.env.MIHOMO_EXECUTABLE
      if (!executable) throw new Error('Mihomo executable is missing')
      await promisify(execFile)(executable, ['-t', '-d', state.dir, '-f', file])
    })
    state.reload.mockImplementation(async () => {
      const { generateProfile } = await import('../core/factory')
      await generateProfile()
    })
    state.restart.mockImplementation(async () => {
      const { generateProfile } = await import('../core/factory')
      await generateProfile()
    })
    const { getProfileConfig } = await import('../config/profile')
    await getProfileConfig(true)
  })
  afterEach(async () => {
    const { getProfileConfig } = await import('../config/profile')
    const { removeProfileUpdater } = await import('../core/profileUpdater')
    for (const item of (await getProfileConfig()).items) await removeProfileUpdater(item.id)
    const resolved = path.resolve(state.dir)
    if (
      path.dirname(resolved) !== path.resolve(os.tmpdir()) ||
      !path.basename(resolved).startsWith('clash-source-workflow-')
    )
      throw new Error('Unexpected temporary directory')
    await rm(resolved, { recursive: true, force: true, maxRetries: 3 })
    vi.clearAllMocks()
  })

  it('imports the selected original through the preview connection and refreshes it', async () => {
    const { createPreviewBridge } = await import('../utils/preview-bridge')
    const { createPreviewHandlers } = await import('../utils/preview-handlers')
    const { addProfileItem, getProfileItem } = await import('../config/profile')
    const { getUnifiedProxyCatalog } = await import('./source-catalog')
    const source = path.join(state.dir, 'original.yaml')
    await writeFile(
      source,
      'proxies:\n  - {name: One, type: http, server: one.invalid, port: 8080}\n'
    )
    const token = randomBytes(32).toString('hex')
    const server = createPreviewBridge(
      token,
      createPreviewHandlers({
        chooseFile: () => [source],
        addProfileItem,
        getProfileItem,
        existing: {}
      })
    )
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const address = server.address() as AddressInfo
    const invoke = async <T>(channel: string, ...args: unknown[]): Promise<T> => {
      const response = await fetch(`http://127.0.0.1:${address.port}/invoke`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel, args })
      })
      const body = await response.json()
      if (!response.ok) throw new Error(JSON.stringify(body))
      return body as T
    }
    try {
      const selected = await invoke<{ sourcePath: string; name: string }>('selectSourceFile')
      const added = await invoke<{ id: string }>(
        'addProfileItem',
        { type: 'local', ...selected, file: '' },
        { mode: 'nodes' }
      )
      expect((await getProfileItem(added.id))?.sourcePath).toBe(source)
      expect((await getUnifiedProxyCatalog()).proxies).toHaveLength(1)
      state.notify.mockClear()
      await writeFile(
        source,
        'proxies:\n  - {name: Two, type: http, server: two.invalid, port: 8081}\n'
      )
      await vi.waitFor(
        async () => {
          // The catalog can see a new snapshot before the watcher finishes its writes.
          expect(state.notify).toHaveBeenCalledWith('profileConfigUpdated')
          const catalog = await getUnifiedProxyCatalog()
          expect(
            catalog.proxies.some((node) =>
              node.origins.some((origin) => origin.originalName === 'Two')
            )
          ).toBe(true)
        },
        { timeout: 15000 }
      )
      expect((await getProfileItem(added.id))?.sourcePath).toBe(source)
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve()))
      )
    }
  }, 30000)

  it('serializes overlapping updates from different linked sources', async () => {
    await writeFile(path.join(state.dir, 'profile.yaml'), 'items: []\n')
    const { addProfileItem, getProfileConfig, getProfileItem, refreshExistingProfileItem } =
      await import('../config/profile')
    await getProfileConfig(true)
    let requests = 0
    const server = createServer((_request, response) => {
      requests++
      response.end('proxies:\n  - {name: Remote, type: http, server: same.invalid, port: 8080}\n')
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    let entered!: () => void
    const started = new Promise<void>((resolve) => {
      entered = resolve
    })
    const operations: Promise<unknown>[] = []
    try {
      const original = path.join(state.dir, 'original.yaml')
      await writeFile(
        original,
        'proxies:\n  - {name: Local, type: http, server: same.invalid, port: 8080}\n'
      )
      const local = await addProfileItem(
        { type: 'local', name: 'original.yaml', sourcePath: original },
        { mode: 'nodes', requireLinkedFile: true }
      )
      const remote = await addProfileItem(
        {
          type: 'remote',
          name: 'Remote',
          url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/source`,
          useProxy: false
        },
        { mode: 'nodes' }
      )
      const currentLocal = await getProfileItem(local.id)
      const currentRemote = await getProfileItem(remote.id)
      if (!currentLocal || !currentRemote) throw new Error('Source missing')
      const reload = state.reload.getMockImplementation()
      state.reload.mockImplementationOnce(async () => {
        entered()
        await gate
        await reload?.()
      })
      const changed =
        'proxies:\n  - {name: Changed, type: http, server: changed.invalid, port: 8080}\n'
      const first = refreshExistingProfileItem({ ...currentLocal, file: changed })
      operations.push(first)
      await started
      const second = addProfileItem(currentRemote)
      operations.push(second)
      await new Promise((resolve) => setTimeout(resolve, 100))
      expect(requests).toBe(1)
      release()
      await Promise.all([first, second])
      expect(requests).toBe(2)
    } finally {
      release()
      await Promise.allSettled(operations)
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  }, 30000)

  it('updates both sources after their shared proxy changes', async () => {
    await writeFile(path.join(state.dir, 'profile.yaml'), 'items: []\n')
    const { addProfileItem, getProfileConfig, getProfileItem, refreshExistingProfileItem } =
      await import('../config/profile')
    await getProfileConfig(true)
    let cloud = 'proxies:\n  - {name: Remote, type: http, server: same.invalid, port: 8080}\n'
    const server = createServer((_request, response) => response.end(cloud))
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    try {
      const original = path.join(state.dir, 'original.yaml')
      const first = 'proxies:\n  - {name: Local, type: http, server: same.invalid, port: 8080}\n'
      await writeFile(original, first)
      const local = await addProfileItem(
        { type: 'local', name: 'original.yaml', sourcePath: original },
        { mode: 'nodes', requireLinkedFile: true }
      )
      const remote = await addProfileItem(
        {
          type: 'remote',
          name: 'Remote',
          url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/source`,
          useProxy: false
        },
        { mode: 'nodes' }
      )
      const changed =
        'proxies:\n  - {name: Changed, type: http, server: changed.invalid, port: 8080}\n'
      await writeFile(original, changed)
      const currentLocal = await getProfileItem(local.id)
      if (!currentLocal) throw new Error('Local source missing')
      await refreshExistingProfileItem({ ...currentLocal, file: changed })
      cloud = 'proxies:\n  - {name: CloudUpdated, type: http, server: new.invalid, port: 8080}\n'
      const currentRemote = await getProfileItem(remote.id)
      if (!currentRemote) throw new Error('Remote source missing')
      await addProfileItem(currentRemote)
      const { getUnifiedProxyCatalog } = await import('./source-catalog')
      const catalog = await getUnifiedProxyCatalog()
      expect(catalog.proxies).toHaveLength(2)
      expect(
        catalog.proxies.some((entry) =>
          entry.origins.some((origin) => origin.originalName === 'CloudUpdated')
        )
      ).toBe(true)
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  }, 30000)

  it('activates a usable configuration when the first source is imported', async () => {
    await writeFile(path.join(state.dir, 'profile.yaml'), 'items: []\n')
    const { addProfileItem, getProfileConfig } = await import('../config/profile')
    await getProfileConfig(true)
    state.reload.mockImplementation(async () => {
      const { current } = await getProfileConfig()
      if (!current) throw new Error('No running profile to reload')
      const { generateProfile } = await import('../core/factory')
      await generateProfile()
    })
    const original = path.join(state.dir, 'first-source.yaml')
    await writeFile(
      original,
      'proxies:\n  - {name: first, type: http, server: first.invalid, port: 8080}\n'
    )
    const source = await addProfileItem(
      { type: 'local', name: 'First', sourcePath: original },
      { mode: 'group', prefix: '' }
    )
    const config = await getProfileConfig()
    expect(config.current).toBe('local')
    expect(config.items.find((item) => item.id === source.id)?.sourcePath).toBe(original)
    const { parse } = await import('../utils/yaml')
    const work = parse(await readFile(path.join(state.dir, 'work', 'work.yaml'), 'utf8')) as {
      'proxy-providers': Record<string, { payload: Array<{ name: string }> }>
    }
    expect(work['proxy-providers'].First.payload).toEqual([
      expect.objectContaining({ name: 'first' })
    ])
  }, 30000)

  it('rolls back a first source if activating its configuration fails', async () => {
    await writeFile(path.join(state.dir, 'profile.yaml'), 'items: []\n')
    const { addProfileItem, getProfileConfig } = await import('../config/profile')
    await getProfileConfig(true)
    const original = path.join(state.dir, 'first-source.yaml')
    await writeFile(
      original,
      'proxies:\n  - {name: first, type: http, server: first.invalid, port: 8080}\n'
    )
    state.restart.mockRejectedValueOnce(new Error('isolated restart failure'))
    await expect(
      addProfileItem(
        { type: 'local', name: 'First', sourcePath: original },
        { mode: 'group', prefix: '' }
      )
    ).rejects.toThrow('isolated restart failure')
    const config = await getProfileConfig(true)
    expect(config.current).toBeUndefined()
    expect(config.items.some((item) => item.sourcePath === original)).toBe(false)
    const { getLocalState } = await import('./store')
    expect((await getLocalState()).published.sources).toHaveLength(0)
    expect(await readFile(original, 'utf8')).toContain('first.invalid')
  }, 30000)

  it.each(['nodes', 'group'] as const)(
    'imports and watches the original file in %s mode',
    async (mode) => {
      const original = path.join(state.dir, 'original.yaml')
      const initial = 'proxies:\n  - {name: first, type: http, server: first.invalid, port: 8080}\n'
      await writeFile(original, initial)
      const { addProfileItem, getProfileConfig, getProfileItem } = await import('../config/profile')
      const { parse } = await import('../utils/yaml')
      const source = await addProfileItem(
        { type: 'local', name: 'Original', sourcePath: original },
        { mode, prefix: '' }
      )
      expect(source.sourcePath).toBe(original)
      expect(await readFile(original, 'utf8')).toBe(initial)
      expect((await getProfileConfig()).current).toBe('active')
      const snapshot = path.join(state.dir, 'profiles', `${source.id}.yaml`)
      const renamed =
        'proxies:\n  - {name: renamed, type: http, server: first.invalid, port: 8080}\n'
      state.notify.mockClear()
      await writeFile(original, renamed)
      await vi.waitFor(
        async () => {
          expect(await readFile(snapshot, 'utf8')).toBe(renamed)
          const { getUnifiedProxyCatalog } = await import('./source-catalog')
          const catalog = await getUnifiedProxyCatalog()
          expect(
            catalog.proxies.some((proxy) =>
              proxy.origins.some((origin) => origin.originalName === 'renamed')
            )
          ).toBe(true)
          const config = parse(
            await readFile(path.join(state.dir, 'work', 'work.yaml'), 'utf8')
          ) as { proxies: Array<{ name: string }> }
          expect(config.proxies.map((proxy) => proxy.name)).toEqual(['first'])
          expect(state.notify).toHaveBeenCalledWith('profileConfigUpdated')
        },
        { timeout: 15000 }
      )
      const previousHash = (await getProfileItem(source.id))?.sourceHash
      expect(previousHash).not.toBe(source.sourceHash)
      await writeFile(original, 'proxies: [')
      await vi.waitFor(async () => {
        expect(state.warn).toHaveBeenCalled()
        expect((await getProfileItem(source.id))?.sourceHash).toBe(previousHash)
        expect(await readFile(snapshot, 'utf8')).toBe(renamed)
      })
      state.notify.mockClear()
      await writeFile(
        original,
        'proxies:\n  - {name: second, type: http, server: second.invalid, port: 8081}\n'
      )
      await vi.waitFor(
        async () => {
          const config = parse(
            await readFile(path.join(state.dir, 'work', 'work.yaml'), 'utf8')
          ) as {
            proxies: Array<{ name: string }>
          }
          expect(config.proxies.map((proxy) => proxy.name)).toEqual(['second'])
          expect(state.notify).toHaveBeenCalledWith('profileConfigUpdated')
        },
        { timeout: 15000 }
      )
      expect((await getProfileItem(source.id))?.sourcePath).toBe(original)
      expect(
        (await getProfileConfig()).items.filter((item) => item.sourcePath === original)
      ).toHaveLength(1)
      expect(state.check).toHaveBeenCalled()
    },
    30000
  )

  it('merges a URL deep link with existing sources through the configured proxy', async () => {
    const proxy = createServer((_request, response) => {
      response
        .writeHead(200, { 'Content-Type': 'text/yaml' })
        .end(
          'proxies:\n  - {name: copy, type: http, server: same.invalid, port: 8080}\n  - {name: added, type: http, server: added.invalid, port: 8081}\n'
        )
    })
    await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve))
    state.mixedPort = (proxy.address() as AddressInfo).port
    try {
      const original = path.join(state.dir, 'original.yaml')
      await writeFile(
        original,
        'proxies:\n  - {name: original, type: http, server: same.invalid, port: 8080}\n'
      )
      const { addProfileItem, getProfileConfig } = await import('../config/profile')
      await addProfileItem(
        { type: 'local', name: 'Local', sourcePath: original },
        { mode: 'nodes', requireLinkedFile: true }
      )
      const { handleDeepLink } = await import('../deeplink')
      await handleDeepLink(
        'clash://install-config?name=Cloud&url=http%3A%2F%2Fsource.invalid%2Fsubscription'
      )
      expect(state.notification).toHaveBeenCalledOnce()
      const { getUnifiedProxyCatalog } = await import('./source-catalog')
      const catalog = await getUnifiedProxyCatalog()
      expect(catalog.proxies).toHaveLength(2)
      expect(catalog.proxies.some((item) => item.origins.length === 2)).toBe(true)
      expect((await getProfileConfig()).items.find((item) => item.name === 'Cloud')).toMatchObject({
        type: 'remote',
        autoUpdate: true,
        interval: 60,
        useProxy: true
      })
      expect(await readFile(original, 'utf8')).toContain('same.invalid')
    } finally {
      await new Promise<void>((resolve) => proxy.close(() => resolve()))
    }
  }, 30000)

  it('merges local and remote sources, updates the remote source, and retains the last valid output', async () => {
    let cloud =
      'proxies:\n  - {name: cloud-copy, type: http, server: same.invalid, port: 8080}\n  - {name: cloud-only, type: http, server: cloud.invalid, port: 8081}\n'
    const server = createServer((_request, response) => {
      response.writeHead(200, { 'Content-Type': 'text/yaml' }).end(cloud)
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    let remoteId: string | undefined
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    try {
      const localFile = path.join(state.dir, 'original.yaml')
      await writeFile(
        localFile,
        'proxies:\n  - {name: local-copy, type: http, server: same.invalid, port: 8080}\n'
      )
      const { addProfileItem, getProfileConfig, getProfileItem } = await import('../config/profile')
      const { getUnifiedProxyCatalog } = await import('./source-catalog')
      const { parse } = await import('../utils/yaml')
      await addProfileItem(
        { type: 'local', name: 'Local', sourcePath: localFile },
        { mode: 'group', prefix: '' }
      )
      const remote = await addProfileItem(
        {
          type: 'remote',
          name: 'Cloud',
          url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/subscription`
        },
        { mode: 'group', prefix: '' }
      )
      remoteId = remote.id
      expect(remote.autoUpdate).toBe(true)
      expect(remote.interval).toBe(60)
      const first = await getUnifiedProxyCatalog()
      expect(first.proxies).toHaveLength(2)
      expect(first.proxies.find((proxy) => proxy.origins.length === 2)).toBeDefined()
      const work = path.join(state.dir, 'work', 'work.yaml')
      const generated = parse(await readFile(work, 'utf8')) as { proxies: Array<{ name: string }> }
      expect(generated.proxies).toHaveLength(2)
      cloud =
        'proxies:\n  - {name: cloud-updated, type: http, server: updated.invalid, port: 8082}\n'
      const latest = async () => {
        const item = await getProfileItem(remote.id)
        if (!item) throw new Error('Remote source is missing')
        return item
      }
      state.notify.mockClear()
      await vi.advanceTimersByTimeAsync(60 * 60 * 1000)
      await vi.waitFor(
        async () => {
          const catalog = await getUnifiedProxyCatalog()
          expect(
            catalog.proxies.some((proxy) =>
              proxy.origins.some((origin) => origin.originalName === 'cloud-updated')
            )
          ).toBe(true)
          expect(state.notify).toHaveBeenCalledWith('profileConfigUpdated')
        },
        { timeout: 15000 }
      )
      const updated = await getUnifiedProxyCatalog()
      expect(updated.proxies).toHaveLength(2)
      expect(
        updated.proxies.some((proxy) =>
          proxy.origins.some((origin) => origin.originalName === 'cloud-updated')
        )
      ).toBe(true)
      const lastGood = await readFile(work, 'utf8')
      cloud = 'proxies: ['
      await expect(addProfileItem(await latest())).rejects.toThrow()
      expect(await readFile(work, 'utf8')).toBe(lastGood)
      expect((await getProfileConfig()).current).toBe('active')
      expect((await getUnifiedProxyCatalog()).proxies).toHaveLength(2)
    } finally {
      if (remoteId) {
        const { removeProfileUpdater } = await import('../core/profileUpdater')
        await removeProfileUpdater(remoteId)
      }
      vi.useRealTimers()
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  }, 30000)

  it.skipIf(!process.env.SUBSTORE_BUNDLE)(
    'merges local sources, measures the actual exit, and exports the unified node',
    async () => {
      const executable = process.env.MIHOMO_EXECUTABLE
      const bundle = process.env.SUBSTORE_BUNDLE
      if (!executable || !bundle) throw new Error('Integration dependencies are missing')
      const exit = createServer((_request, response) => {
        response.writeHead(200, { 'Content-Type': 'application/json' })
        response.end(JSON.stringify({ ip: '203.0.113.8', country_code: 'SG' }))
      })
      exit.on('connect', (_request, socket) => {
        socket.on('error', () => {})
        socket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
        socket.once('data', () => {
          const body = JSON.stringify({ ip: '203.0.113.8', country_code: 'SG' })
          socket.end(
            `HTTP/1.1 200 OK\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`
          )
        })
      })
      await new Promise<void>((resolve) => exit.listen(0, '127.0.0.1', resolve))
      try {
        const port = (exit.address() as AddressInfo).port
        const { addProfileItem } = await import('../config/profile')
        for (const [file, name] of [
          ['one.yaml', 'US old label'],
          ['two.yaml', 'Tokyo old label']
        ]) {
          const original = path.join(state.dir, file)
          await writeFile(
            original,
            `proxies:\n  - {name: "${name}", type: http, server: 127.0.0.1, port: ${port}}\n`
          )
          await addProfileItem(
            { type: 'local', name: file, sourcePath: original },
            { mode: 'group', prefix: '' }
          )
        }
        const { getCatalogProbeTargets, getUnifiedProxyCatalog, recordMeasuredLocations } =
          await import('./source-catalog')
        const catalog = await getUnifiedProxyCatalog()
        expect(catalog.proxies).toHaveLength(1)
        expect(catalog.proxies[0].origins).toHaveLength(2)
        const targets = await getCatalogProbeTargets([catalog.proxies[0].id])
        const { probeProxyExit } = await import('./proxy-exit-probe')
        const location = await probeProxyExit({
          executable,
          proxy: targets[0].definition,
          dependencies: targets[0].dependencies,
          endpoint: 'http://127.0.0.1:1/location'
        })
        expect(location.country).toBe('SG')
        await recordMeasuredLocations({ [catalog.proxies[0].id]: location })
        const measured = await getUnifiedProxyCatalog()
        expect(measured.groups).toEqual([{ country: 'SG', proxyIds: [catalog.proxies[0].id] }])
        const { prepareUnifiedProxyExport } = await import('./unified-export-core')
        const { convertProxySource } = await import('./proxy-format-converter')
        const { normalizeSubscriptionInput } = await import('./subscription-format')
        const { parse } = await import('../utils/yaml')
        for (const format of ['ClashMeta', 'sing-box', 'JSON'] as const) {
          const exported = await prepareUnifiedProxyExport(
            format,
            measured,
            targets,
            (input, target) => convertProxySource({ bundle, input, target })
          )
          const imported = await normalizeSubscriptionInput(exported.text, 100, (input, target) =>
            convertProxySource({ bundle, input, target })
          )
          const config = parse(imported.data) as { proxies: Array<Record<string, unknown>> }
          expect(config.proxies).toHaveLength(1)
          expect(config.proxies[0]).toMatchObject({
            name: measured.proxies[0].name,
            type: 'http',
            server: '127.0.0.1',
            port
          })
        }
      } finally {
        await new Promise<void>((resolve) => exit.close(() => resolve()))
      }
    },
    60000
  )

  it('downloads a converted source directly when DIRECT is selected, without proxy fallback', async () => {
    let proxyRequests = 0
    const proxy = createServer((_request, response) => {
      proxyRequests++
      response.writeHead(502).end()
    })
    await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve))
    state.mixedPort = (proxy.address() as AddressInfo).port
    let available = true
    const source = createServer((_request, response) => {
      if (!available) {
        response.writeHead(500).end()
        return
      }
      response.writeHead(200, { 'Content-Type': 'application/json' }).end(
        JSON.stringify({
          outbounds: [
            {
              type: 'shadowsocks',
              tag: 'direct',
              server: 'example.invalid',
              server_port: 443,
              method: 'aes-128-gcm',
              password: 'example'
            }
          ]
        })
      )
    })
    await new Promise<void>((resolve) => source.listen(0, '127.0.0.1', resolve))
    try {
      await writeFile(
        path.join(state.dir, 'profile.yaml'),
        'current: active\nitems:\n  - {id: active, type: local, name: Active}\n'
      )
      const { addProfileItem, getProfileConfig } = await import('../config/profile')
      await getProfileConfig(true)
      const remote = await addProfileItem(
        {
          type: 'remote',
          name: 'Direct',
          useProxy: true,
          url: `http://127.0.0.1:${(source.address() as AddressInfo).port}/subscription`
        },
        { mode: 'group', prefix: '', providerOptions: { proxy: 'DIRECT' } }
      )
      const { parse } = await import('../utils/yaml')
      const workPath = path.join(state.dir, 'work', 'work.yaml')
      const config = parse(await readFile(workPath, 'utf8')) as {
        'proxy-providers': Record<string, { type: string; payload: Array<{ name: string }> }>
      }
      expect(config['proxy-providers'].Direct).toMatchObject({
        type: 'inline',
        payload: [expect.objectContaining({ name: 'direct' })]
      })
      expect(proxyRequests).toBe(0)
      const lastGood = await readFile(workPath, 'utf8')
      available = false
      await expect(addProfileItem(remote)).rejects.toThrow()
      expect(proxyRequests).toBe(0)
      expect(await readFile(workPath, 'utf8')).toBe(lastGood)
    } finally {
      state.mixedPort = 0
      await Promise.all([
        new Promise<void>((resolve) => source.close(() => resolve())),
        new Promise<void>((resolve) => proxy.close(() => resolve()))
      ])
    }
  }, 30000)

  it('imports and watches local files containing inline proxy providers', async () => {
    const original = path.join(state.dir, 'inline-source.yaml')
    const content = (name: string) =>
      `proxy-providers:\n  Embedded:\n    type: inline\n    payload:\n      - {name: ${name}, type: http, server: node.invalid, port: 8080}\n`
    await writeFile(original, content('first'))
    const { addProfileItem } = await import('../config/profile')
    await addProfileItem(
      { type: 'local', name: 'Inline', sourcePath: original },
      { mode: 'group', prefix: '' }
    )
    const { getUnifiedProxyCatalog } = await import('./source-catalog')
    const initial = await getUnifiedProxyCatalog()
    expect(initial.sources.find((source) => source.name === 'Inline')?.status).toBe('ready')
    expect(initial.proxies.some((proxy) => proxy.name === 'first')).toBe(true)
    state.notify.mockClear()
    await writeFile(original, content('renamed'))
    await vi.waitFor(
      async () => {
        const catalog = await getUnifiedProxyCatalog()
        expect(
          catalog.proxies.some((proxy) =>
            proxy.origins.some((origin) => origin.originalName === 'renamed')
          )
        ).toBe(true)
        expect(state.notify).toHaveBeenCalledWith('profileConfigUpdated')
      },
      { timeout: 15000 }
    )
  }, 30000)

  it('preserves distinct nodes that share a name when a local source is reordered', async () => {
    await writeFile(
      path.join(state.dir, 'profile.yaml'),
      'current: active\nitems:\n  - {id: active, type: local, name: Active}\n'
    )
    const { addProfileItem, getProfileConfig } = await import('../config/profile')
    await getProfileConfig(true)
    const original = path.join(state.dir, 'same-names.yaml')
    const content = (servers: string[]) =>
      'proxies:\n' +
      servers
        .map((server) => `  - {name: duplicate, type: http, server: ${server}, port: 8080}\n`)
        .join('') +
      'proxy-groups:\n  - {name: PICK, type: select, proxies: [duplicate]}\nrules: ["MATCH,PICK"]\n'
    await writeFile(original, content(['first.invalid', 'second.invalid']))
    await addProfileItem(
      { type: 'local', name: 'Duplicates', sourcePath: original },
      { mode: 'group', prefix: '' }
    )
    const { parse, stringify } = await import('../utils/yaml')
    const readNames = async () => {
      const work = parse(await readFile(path.join(state.dir, 'work', 'work.yaml'), 'utf8')) as {
        'proxy-providers': Record<string, { payload: Array<{ name: string; server: string }> }>
      }
      return Object.fromEntries(
        work['proxy-providers'].Duplicates.payload.map((node) => [node.server, node.name])
      )
    }
    const before = await readNames()
    expect(Object.keys(before)).toHaveLength(2)
    expect(new Set(Object.values(before)).size).toBe(2)
    expect(await readFile(original, 'utf8')).toBe(content(['first.invalid', 'second.invalid']))
    const { getUnifiedProxyCatalog } = await import('./source-catalog')
    expect((await getUnifiedProxyCatalog()).proxies).toHaveLength(2)
    const socket = createSocketServer()
    await new Promise<void>((resolve) => socket.listen(0, '127.0.0.1', resolve))
    const port = (socket.address() as AddressInfo).port
    await new Promise<void>((resolve) => socket.close(() => resolve()))
    const executable = process.env.MIHOMO_EXECUTABLE
    if (!executable) throw new Error('Mihomo executable is missing')
    const secret = randomBytes(24).toString('hex')
    const engineFile = path.join(state.dir, 'name-test-engine.yaml')
    const writeEngineConfig = async () => {
      const work = parse(
        await readFile(path.join(state.dir, 'work', 'work.yaml'), 'utf8')
      ) as Record<string, unknown>
      await writeFile(
        engineFile,
        stringify({
          ...work,
          'mixed-port': 0,
          dns: { enable: false },
          tun: { enable: false },
          'external-controller': `127.0.0.1:${port}`,
          secret,
          profile: { 'store-selected': true }
        })
      )
    }
    const request = (url: string, init: RequestInit = {}) =>
      fetch(`http://127.0.0.1:${port}${url}`, {
        ...init,
        headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(2000)
      })
    await writeEngineConfig()
    const child = spawn(executable, ['-d', state.dir, '-f', engineFile], {
      windowsHide: true,
      stdio: 'ignore'
    })
    try {
      await vi.waitFor(async () => expect((await request('/version')).ok).toBe(true), {
        timeout: 10000
      })
      const chosen = before['first.invalid']
      expect(
        (await request('/proxies/PICK', { method: 'PUT', body: JSON.stringify({ name: chosen }) }))
          .ok
      ).toBe(true)
      state.reload.mockImplementation(async () => {
        const { generateProfile } = await import('../core/factory')
        await generateProfile()
        await writeEngineConfig()
        const response = await request('/configs?force=true', {
          method: 'PUT',
          body: JSON.stringify({ path: engineFile })
        })
        if (!response.ok) throw new Error('Isolated core rejected the updated configuration')
      })
      state.notify.mockClear()
      await writeFile(original, content(['second.invalid', 'first.invalid']))
      await vi.waitFor(
        async () => {
          expect(state.notify).toHaveBeenCalledWith('profileConfigUpdated')
          expect(await readNames()).toEqual(before)
          const group = (await (await request('/proxies/PICK')).json()) as { now: string }
          expect(group.now).toBe(chosen)
        },
        { timeout: 15000 }
      )
      expect(await readFile(original, 'utf8')).toBe(content(['second.invalid', 'first.invalid']))
    } finally {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill()
        await new Promise<void>((resolve) => child.once('close', () => resolve()))
      }
    }
  }, 45000)

  it('retains the last working source when an update introduces conflicting names', async () => {
    await writeFile(
      path.join(state.dir, 'profile.yaml'),
      'current: active\nitems:\n  - {id: active, type: local, name: Active}\n'
    )
    const { addProfileItem, getProfileConfig } = await import('../config/profile')
    await getProfileConfig(true)
    const original = path.join(state.dir, 'name-conflict.yaml')
    const first = 'proxies:\n  - {name: same, type: http, server: first.invalid, port: 8080}\n'
    await writeFile(original, first)
    const source = await addProfileItem(
      { type: 'local', name: 'Original', sourcePath: original },
      { mode: 'group', prefix: '' }
    )
    const snapshot = path.join(state.dir, 'profiles', `${source.id}.yaml`)
    const work = path.join(state.dir, 'work', 'work.yaml')
    const lastGood = await readFile(work, 'utf8')
    state.warn.mockClear()
    await writeFile(
      original,
      first +
        '  - {name: same, type: http, server: second.invalid, port: 8080}\n' +
        '  - {name: exit, type: http, server: exit.invalid, port: 8080, dialer-proxy: same}\n'
    )
    await vi.waitFor(() => expect(state.warn).toHaveBeenCalled(), { timeout: 10000 })
    expect(await readFile(snapshot, 'utf8')).toBe(first)
    expect(await readFile(work, 'utf8')).toBe(lastGood)
    state.notify.mockClear()
    await writeFile(
      original,
      first + '  - {name: second, type: http, server: second.invalid, port: 8080}\n'
    )
    await vi.waitFor(
      async () => {
        expect(state.notify).toHaveBeenCalledWith('profileConfigUpdated')
        expect(await readFile(snapshot, 'utf8')).toContain('second.invalid')
      },
      { timeout: 15000 }
    )
  }, 30000)

  it('keeps same-name remote nodes stable across scheduled updates and config reloads', async () => {
    await writeFile(
      path.join(state.dir, 'profile.yaml'),
      'current: active\nitems:\n  - {id: active, type: local, name: Active}\n'
    )
    const { addProfileItem, getProfileConfig } = await import('../config/profile')
    await getProfileConfig(true)
    const content = (servers: string[]) =>
      'proxies:\n' +
      servers
        .map((server) => `  - {name: same, type: http, server: ${server}, port: 8080}\n`)
        .join('')
    let cloud = content(['first.invalid', 'second.invalid'])
    const server = createServer((_request, response) => response.writeHead(200).end(cloud))
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    let sourceId: string | undefined
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    try {
      const source = await addProfileItem(
        {
          type: 'remote',
          name: 'Cloud',
          url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/subscription`
        },
        { mode: 'group', prefix: '' }
      )
      sourceId = source.id
      const { parse } = await import('../utils/yaml')
      const readNames = async () => {
        const work = parse(await readFile(path.join(state.dir, 'work', 'work.yaml'), 'utf8')) as {
          'proxy-providers': Record<string, { payload: Array<{ name: string; server: string }> }>
        }
        return Object.fromEntries(
          work['proxy-providers'].Cloud.payload.map((node) => [node.server, node.name])
        )
      }
      const before = await readNames()
      expect(new Set(Object.values(before)).size).toBe(2)
      await getProfileConfig(true)
      cloud = content(['second.invalid', 'first.invalid'])
      state.notify.mockClear()
      await vi.advanceTimersByTimeAsync(60 * 60 * 1000)
      await vi.waitFor(
        async () => {
          expect(state.notify).toHaveBeenCalledWith('profileConfigUpdated')
          expect(await readNames()).toEqual(before)
        },
        { timeout: 15000 }
      )
    } finally {
      if (sourceId) {
        const { removeProfileUpdater } = await import('../core/profileUpdater')
        await removeProfileUpdater(sourceId)
      }
      vi.useRealTimers()
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  }, 30000)

  it('applies an original-file update after a transient validation failure without another edit', async () => {
    const original = path.join(state.dir, 'retry.yaml')
    await writeFile(
      original,
      'proxies:\n  - {name: first, type: http, server: first.invalid, port: 8080}\n'
    )
    const { addProfileItem } = await import('../config/profile')
    const source = await addProfileItem(
      { type: 'local', name: 'Local', sourcePath: original },
      { mode: 'group', prefix: '' }
    )
    const { refreshLocalProfileWatcher } = await import('../core/profileUpdater')
    await refreshLocalProfileWatcher(source.id)
    state.warn.mockClear()
    state.notify.mockClear()
    state.check.mockImplementationOnce(async () => {
      throw Object.assign(new Error('temporary file lock'), { code: 'EPERM' })
    })
    const changed = 'proxies:\n  - {name: second, type: http, server: second.invalid, port: 8081}\n'
    await writeFile(original, changed)
    await vi.waitFor(
      async () => {
        expect(state.warn).toHaveBeenCalled()
        expect(state.notify).toHaveBeenCalledWith('profileConfigUpdated')
        const { parse } = await import('../utils/yaml')
        const work = parse(await readFile(path.join(state.dir, 'work', 'work.yaml'), 'utf8')) as {
          proxies: Array<{ name: string }>
        }
        expect(work.proxies.map((proxy) => proxy.name)).toEqual(['second'])
      },
      { timeout: 15000 }
    )
    expect(await readFile(original, 'utf8')).toBe(changed)
  }, 30000)

  it('loads and refreshes converted URL contents in an isolated running core', async () => {
    await writeFile(
      path.join(state.dir, 'profile.yaml'),
      'current: active\nitems:\n  - {id: active, type: local, name: Active}\n'
    )
    const { addProfileItem, getProfileConfig } = await import('../config/profile')
    await getProfileConfig(true)
    let subscription = JSON.stringify({
      outbounds: [
        {
          type: 'shadowsocks',
          tag: 'demo',
          server: 'example.invalid',
          server_port: 443,
          method: 'aes-128-gcm',
          password: 'example'
        }
      ]
    })
    const headers: Array<string | undefined> = []
    const server = createServer((request, response) => {
      headers.push(request.headers['x-source-key'] as string | undefined)
      response.writeHead(200, { 'Content-Type': 'application/json' }).end(subscription)
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const socket = createSocketServer()
    await new Promise<void>((resolve) => socket.listen(0, '127.0.0.1', resolve))
    const port = (socket.address() as AddressInfo).port
    await new Promise<void>((resolve) => socket.close(() => resolve()))
    const secret = randomBytes(24).toString('hex')
    const engineFile = path.join(state.dir, 'isolated-engine.yaml')
    const executable = process.env.MIHOMO_EXECUTABLE
    if (!executable) throw new Error('Mihomo executable is missing')
    let child: ReturnType<typeof spawn> | undefined
    let remoteId: string | undefined
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    try {
      const remote = await addProfileItem(
        {
          type: 'remote',
          name: 'Cloud',
          url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/subscription`
        },
        {
          mode: 'group',
          prefix: '',
          providerOptions: { header: { 'X-Source-Key': ['test'] }, 'size-limit': 1024 }
        }
      )
      remoteId = remote.id
      const { parse, stringify } = await import('../utils/yaml')
      const work = parse(await readFile(path.join(state.dir, 'work', 'work.yaml'), 'utf8')) as {
        'proxy-providers': Record<string, { type: string; payload?: Array<{ name: string }> }>
      }
      expect(work['proxy-providers'].Cloud).toMatchObject({
        type: 'inline',
        payload: [expect.objectContaining({ name: 'demo' })]
      })
      const writeEngineConfig = async () => {
        const generated = parse(
          await readFile(path.join(state.dir, 'work', 'work.yaml'), 'utf8')
        ) as Record<string, unknown>
        await writeFile(
          engineFile,
          stringify({
            ...generated,
            'mixed-port': 0,
            dns: { enable: false },
            tun: { enable: false },
            'external-controller': `127.0.0.1:${port}`,
            secret,
            profile: { 'store-selected': true }
          })
        )
      }
      const request = (url: string, init: RequestInit = {}) =>
        fetch(`http://127.0.0.1:${port}${url}`, {
          ...init,
          headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(2000)
        })
      await writeEngineConfig()
      child = spawn(executable, ['-d', state.dir, '-f', engineFile], {
        windowsHide: true,
        stdio: 'ignore'
      })
      await vi.waitFor(async () => expect((await request('/version')).ok).toBe(true), {
        timeout: 10000
      })
      const getGroup = async () =>
        (await (await request('/proxies/PICK')).json()) as { now: string; all: string[] }
      expect((await getGroup()).all).toContain('demo')
      const { confirmAppliedProfile } = await import('../core/applied-profile')
      await confirmAppliedProfile(parse(await readFile(engineFile, 'utf8')), async () => {})
      const { getUnifiedProxyCatalog } = await import('./source-catalog')
      expect((await getUnifiedProxyCatalog()).proxies[0].runtimeNames).toContain('demo')
      expect(
        (await request('/proxies/PICK', { method: 'PUT', body: JSON.stringify({ name: 'demo' }) }))
          .ok
      ).toBe(true)
      expect(headers).toEqual(['test'])
      state.reload.mockImplementation(async () => {
        const { generateProfile } = await import('../core/factory')
        await generateProfile()
        await writeEngineConfig()
        const response = await request('/configs?force=true', {
          method: 'PUT',
          body: JSON.stringify({ path: engineFile })
        })
        if (!response.ok) throw new Error('Isolated core rejected the updated configuration')
      })
      subscription = JSON.stringify({
        outbounds: [
          ...JSON.parse(subscription).outbounds,
          {
            type: 'shadowsocks',
            tag: 'new',
            server: 'new.invalid',
            server_port: 443,
            method: 'aes-128-gcm',
            password: 'example'
          }
        ]
      })
      state.notify.mockClear()
      await vi.advanceTimersByTimeAsync(60 * 60 * 1000)
      await vi.waitFor(
        async () => {
          expect(state.notify).toHaveBeenCalledWith('profileConfigUpdated')
          const group = await getGroup()
          expect(group.all).toContain('new')
          expect(group.now).toBe('demo')
        },
        { timeout: 15000 }
      )
      expect(headers).toEqual(['test', 'test'])
      const current = (await getProfileConfig()).items.find((item) => item.id === remoteId)
      if (!current) throw new Error('Remote source is missing')
      await addProfileItem(current, { mode: 'group', prefix: '' })
      expect(headers).toEqual(['test', 'test', 'test'])
      subscription = 'x'.repeat(2048)
      await expect(addProfileItem(current, { mode: 'group', prefix: '' })).rejects.toThrow(
        /maxContentLength/
      )
      expect((await getGroup()).all).toContain('new')
      expect((await getGroup()).now).toBe('demo')
    } finally {
      const { clearAppliedProfile } = await import('../core/applied-profile')
      clearAppliedProfile()
      if (remoteId) {
        const { removeProfileUpdater } = await import('../core/profileUpdater')
        await removeProfileUpdater(remoteId)
      }
      vi.useRealTimers()
      if (child && child.exitCode === null && child.signalCode === null) {
        child.kill()
        const runningChild = child
        await new Promise<void>((resolve) => runningChild.once('close', () => resolve()))
      }
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  }, 45000)

  it('refreshes linked original files while a local configuration is active', async () => {
    await writeFile(
      path.join(state.dir, 'profile.yaml'),
      'current: active\nitems:\n  - {id: active, type: local, name: Active}\n'
    )
    const { addProfileItem, getProfileConfig } = await import('../config/profile')
    await getProfileConfig(true)
    const firstFile = path.join(state.dir, 'first.yaml')
    const secondFile = path.join(state.dir, 'second.yaml')
    await writeFile(
      firstFile,
      'proxies:\n  - {name: First, type: http, server: same.invalid, port: 8080}\n'
    )
    await writeFile(
      secondFile,
      'proxies:\n  - {name: Second, type: http, server: same.invalid, port: 8080}\n'
    )
    await addProfileItem(
      { type: 'local', name: 'First source', sourcePath: firstFile },
      { mode: 'group', prefix: '[one] ' }
    )
    await addProfileItem(
      { type: 'local', name: 'Second source', sourcePath: secondFile },
      { mode: 'group', prefix: '[two] ' }
    )
    const { getUnifiedProxyCatalog } = await import('./source-catalog')
    const first = await getUnifiedProxyCatalog()
    expect(first.usesActiveLocalConfig).toBe(true)
    expect(first.proxies).toHaveLength(1)
    expect(first.proxies[0].origins).toHaveLength(2)
    state.notify.mockClear()
    await writeFile(
      secondFile,
      'proxies:\n  - {name: Changed, type: http, server: changed.invalid, port: 8081}\n'
    )
    await vi
      .waitFor(
        async () => {
          const catalog = await getUnifiedProxyCatalog()
          expect(catalog.proxies).toHaveLength(2)
          expect(
            catalog.proxies.some((proxy) =>
              proxy.origins.some((origin) => origin.originalName === 'Changed')
            )
          ).toBe(true)
          const { parse } = await import('../utils/yaml')
          const work = parse(await readFile(path.join(state.dir, 'work', 'work.yaml'), 'utf8')) as {
            'proxy-providers': Record<string, { payload?: Array<{ name: string; server: string }> }>
          }
          expect(
            Object.values(work['proxy-providers']).some((provider) =>
              provider.payload?.some(
                (node) => node.name === '[two] Changed' && node.server === 'changed.invalid'
              )
            )
          ).toBe(true)
          expect(state.notify).toHaveBeenCalledWith('profileConfigUpdated')
        },
        { timeout: 15000 }
      )
      .catch((error) => {
        throw new Error(
          `Local source refresh did not complete: ${String(error)}; warnings: ${state.warn.mock.calls.map((call) => call.map(String).join(' ')).join(' | ')}`
        )
      })
    expect((await getProfileConfig()).current).toBe('active')
    expect(
      (await getProfileConfig()).items.filter((item) => item.sourcePath === secondFile)
    ).toHaveLength(1)
  }, 30000)
})
