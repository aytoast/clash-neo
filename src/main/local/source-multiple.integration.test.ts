import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parse } from '../utils/yaml'
const ctx = vi.hoisted(() => ({
  dir: '',
  duplicate: false,
  failSource: '',
  missingSource: '',
  sourceBase: false,
  fixtures: {} as Record<string, Record<string, unknown>>,
  firstNames: ['one'] as string[],
  current: 'local',
  reload: vi.fn()
}))
const items = [
  { id: 'one', type: 'local', name: 'One' },
  { id: 'two', type: 'local', name: 'Two' },
  { id: 'local', type: 'local', name: 'Combined' },
  { id: 'remote', type: 'remote', name: 'Current' }
]
vi.mock('electron', () => ({ app: {}, dialog: {}, BrowserWindow: { getAllWindows: () => [] } }))
vi.mock('@electron-toolkit/utils', () => ({
  is: { dev: false },
  electronApp: {},
  optimizer: {}
}))
vi.mock('../window', () => ({
  mainWindow: undefined,
  showMainWindow: vi.fn(),
  triggerMainWindow: vi.fn(),
  closeMainWindow: vi.fn(),
  saveMainWindowState: vi.fn()
}))
vi.mock('../resolve/floatingWindow', () => ({
  floatingWindow: undefined,
  triggerFloatingWindow: vi.fn()
}))
vi.mock('../utils/dirs', () => ({
  dataDir: () => ctx.dir,
  profilePath: (id: string) => path.join(ctx.dir, `${id}.yaml`),
  localConfigPath: () => path.join(ctx.dir, 'legacy.yaml'),
  localOutputPath: () => path.join(ctx.dir, 'output.yaml'),
  mihomoWorkConfigPath: () => path.join(ctx.dir, 'work.yaml'),
  mihomoWorkDir: () => ctx.dir,
  mihomoProfileWorkDir: () => ctx.dir,
  overridePath: (id: string) => path.join(ctx.dir, `${id}.override`),
  rulePath: (id: string) => path.join(ctx.dir, `${id}.rules`)
}))
vi.mock('../config/profile', () => ({
  getProfileConfig: vi.fn(async () => ({
    current: ctx.current,
    items: items.filter((item) => item.id !== ctx.missingSource)
  })),
  getProfileItem: vi.fn(async (id: string) => {
    const item = items.find(
      (candidate) => candidate.id === id && candidate.id !== ctx.missingSource
    )
    return item && id === 'one' && ctx.sourceBase ? { ...item, sourceBase: true } : item
  }),
  getProfile: vi.fn(async (id: string) => {
    if (ctx.failSource === id) throw new Error('source temporarily unavailable')
    if (ctx.fixtures[id]) return structuredClone(ctx.fixtures[id])
    return {
      proxies: (id === 'one' ? ctx.firstNames : [id]).map((name) => ({
        name,
        type: 'http',
        server: ctx.duplicate ? 'same.invalid' : `${name}.invalid`,
        port: 8080
      })),
      ...(id === 'remote'
        ? {
            'proxy-groups': [{ name: 'PICK', type: 'select', proxies: ['remote'] }],
            rules: ['MATCH,PICK']
          }
        : {})
    }
  })
}))
vi.mock('../config/controledMihomo', () => ({
  getControledMihomoConfig: vi.fn(async () => ({})),
  writeLocalSharedConfig: vi.fn()
}))
vi.mock('../config/app', () => ({ getAppConfig: vi.fn(async () => ({ core: 'mihomo' })) }))
vi.mock('../core/manager', () => ({ checkProfileConfig: vi.fn(async () => {}) }))
vi.mock('../core/mihomoApi', () => ({ mihomoHotReloadConfig: ctx.reload }))
vi.mock('../config', async () => {
  const profile = await import('../config/profile')
  const controlled = await import('../config/controledMihomo')
  const app = await import('../config/app')
  return {
    ...profile,
    ...controlled,
    ...app,
    getOverrideConfig: async () => ({ items: [] }),
    getOverride: vi.fn(),
    getOverrideItem: vi.fn()
  }
})
vi.mock('../core/dnsOverrideGuard', () => ({
  evaluateDnsOverrideGuard: () => ({ controlDns: false, autoDisabled: false, fingerprint: null })
}))
vi.mock('../utils/logger', () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() })
}))
import { configureLocalSource, previewLocalConfig, removeLocalSource } from './service'
import { getLocalState } from './store'
import { getUnifiedProxyCatalog } from './source-catalog'
import { applyLinkedSourcesToProfile } from './runtime-source-adapter'

beforeEach(async () => {
  ctx.dir = await mkdtemp(path.join(os.tmpdir(), 'clash-multi-source-test-'))
  ctx.duplicate = false
  ctx.failSource = ''
  ctx.missingSource = ''
  ctx.sourceBase = false
  ctx.fixtures = {}
  ctx.firstNames = ['one']
  ctx.current = 'local'
  ctx.reload.mockReset().mockResolvedValue(undefined)
})
afterEach(async () => {
  await rm(ctx.dir, { recursive: true, force: true })
})
describe('linked source integration', () => {
  it('applies a linked full configuration as the base while merging and updating sources', async () => {
    ctx.current = 'one'
    ctx.sourceBase = true
    ctx.fixtures.one = {
      proxies: [{ name: 'one', type: 'http', server: 'one.invalid', port: 8080 }],
      'proxy-groups': [{ name: 'PICK', type: 'select', proxies: ['one', 'DIRECT'] }],
      rules: ['DOMAIN,example.org,PICK', 'MATCH,DIRECT']
    }
    const { generateProfile } = await import('../core/factory')
    ctx.reload.mockImplementation(async () => {
      await generateProfile()
    })
    await configureLocalSource('one', { mode: 'nodes' })
    await configureLocalSource('two', { mode: 'nodes' })
    let work = parse(await readFile(path.join(ctx.dir, 'work.yaml'), 'utf8')) as {
      proxies: Array<{ name: string }>
      'proxy-groups': Array<{ name: string; proxies: string[] }>
      rules: string[]
    }
    expect(work.proxies.map((proxy) => proxy.name)).toEqual(['one', 'two'])
    expect(work['proxy-groups'].find((group) => group.name === 'Auto')?.proxies).toEqual([
      'one',
      'two'
    ])
    expect(work.rules).toEqual(['DOMAIN,example.org,Proxy', 'MATCH,DIRECT'])

    ctx.fixtures.one.rules = ['DOMAIN,updated.example.org,PICK', 'MATCH,DIRECT']
    await configureLocalSource('one')
    work = parse(await readFile(path.join(ctx.dir, 'work.yaml'), 'utf8')) as typeof work
    expect(work.proxies.map((proxy) => proxy.name)).toEqual(['one', 'two'])
    expect(work.rules).toEqual(['DOMAIN,updated.example.org,Proxy', 'MATCH,DIRECT'])
  })
  it('combines matching chains from linked sources while retaining the first selected names', async () => {
    ctx.fixtures.one = {
      proxies: [
        { name: 'hop-one', type: 'http', server: 'hop.invalid', port: 8080 },
        {
          name: 'exit-one',
          type: 'http',
          server: 'exit.invalid',
          port: 8081,
          'dialer-proxy': 'hop-one'
        }
      ]
    }
    ctx.fixtures.two = {
      proxies: [
        { name: 'hop-two', type: 'http', server: 'hop.invalid', port: 8080 },
        {
          name: 'exit-two',
          type: 'http',
          server: 'exit.invalid',
          port: 8081,
          'dialer-proxy': 'hop-two'
        }
      ]
    }
    await configureLocalSource('one', { mode: 'nodes', prefix: '' })
    await configureLocalSource('two', { mode: 'nodes', prefix: '' })
    const preview = await previewLocalConfig()
    expect(preview.errors).toEqual([])
    const config = parse(preview.yaml) as {
      proxies: Array<Record<string, unknown>>
      'proxy-groups': Array<{ proxies: string[] }>
    }
    expect(config.proxies).toEqual(ctx.fixtures.one.proxies)
    expect(config['proxy-groups'][0].proxies).toEqual(['DIRECT', 'hop-one', 'exit-one'])
  })
  it('merges a provider that explicitly uses DIRECT as its dialer', async () => {
    ctx.current = 'remote'
    const { generateProfile } = await import('../core/factory')
    ctx.reload.mockImplementation(async () => {
      await generateProfile()
    })
    await configureLocalSource('one', {
      mode: 'group',
      prefix: '',
      providerOptions: { override: { 'dialer-proxy': 'DIRECT' } }
    })
    const catalog = await getUnifiedProxyCatalog()
    expect(catalog.sources.every((source) => source.status === 'ready')).toBe(true)
    const work = parse(await readFile(path.join(ctx.dir, 'work.yaml'), 'utf8')) as {
      proxies: Array<Record<string, unknown>>
    }
    expect(work.proxies.find((proxy) => proxy.name === 'one')?.['dialer-proxy']).toBe('DIRECT')
  })
  it('applies supported provider overrides when merging into the active profile', async () => {
    ctx.current = 'remote'
    const { generateProfile } = await import('../core/factory')
    ctx.reload.mockImplementation(async () => {
      await generateProfile()
    })
    await configureLocalSource('one', {
      mode: 'group',
      prefix: 'HK-',
      providerOptions: {
        filter: 'HK-one',
        override: { udp: false, 'routing-mark': 123, 'additional-suffix': '-new' }
      }
    })
    const catalog = await getUnifiedProxyCatalog()
    expect(catalog.sources.every((source) => source.status === 'ready')).toBe(true)
    const work = parse(await readFile(path.join(ctx.dir, 'work.yaml'), 'utf8')) as {
      proxies: Array<Record<string, unknown>>
      'proxy-groups': Array<{ name: string; proxies: string[] }>
    }
    expect(work.proxies).toContainEqual(
      expect.objectContaining({ name: 'one-new', udp: false, 'routing-mark': 123 })
    )
    expect(work['proxy-groups'].find((group) => group.name === 'Auto')?.proxies).toContain(
      'one-new'
    )
  })
  it('keeps same-endpoint nodes distinct when their source overrides change their behavior', async () => {
    ctx.current = 'remote'
    ctx.fixtures.one = {
      proxies: [{ name: 'one', type: 'http', server: 'same.invalid', port: 8080 }]
    }
    ctx.fixtures.two = {
      proxies: [{ name: 'two', type: 'http', server: 'same.invalid', port: 8080 }]
    }
    const { generateProfile } = await import('../core/factory')
    ctx.reload.mockImplementation(async () => {
      await generateProfile()
    })
    await configureLocalSource('one', {
      mode: 'group',
      prefix: '',
      providerOptions: { override: { udp: false } }
    })
    await configureLocalSource('two', {
      mode: 'group',
      prefix: '',
      providerOptions: { override: { udp: true } }
    })
    const catalog = await getUnifiedProxyCatalog()
    expect(catalog.sources.every((source) => source.status === 'ready')).toBe(true)
    const work = parse(await readFile(path.join(ctx.dir, 'work.yaml'), 'utf8')) as {
      proxies: Array<Record<string, unknown>>
    }
    expect(
      work.proxies
        .filter((node) => node.server === 'same.invalid')
        .map((node) => node.udp)
        .sort()
    ).toEqual([false, true])
  })
  it('merges same-endpoint nodes when their source overrides have the same effect', async () => {
    ctx.current = 'remote'
    ctx.fixtures.one = {
      proxies: [{ name: 'one', type: 'http', server: 'same.invalid', port: 8080 }]
    }
    ctx.fixtures.two = {
      proxies: [{ name: 'two', type: 'http', server: 'same.invalid', port: 8080 }]
    }
    const { generateProfile } = await import('../core/factory')
    ctx.reload.mockImplementation(async () => {
      await generateProfile()
    })
    for (const id of ['one', 'two'])
      await configureLocalSource(id, {
        mode: 'group',
        prefix: '',
        providerOptions: { override: { udp: false } }
      })
    const work = parse(await readFile(path.join(ctx.dir, 'work.yaml'), 'utf8')) as {
      proxies: Array<Record<string, unknown>>
    }
    expect(work.proxies.filter((node) => node.server === 'same.invalid')).toEqual([
      expect.objectContaining({ udp: false })
    ])
  })
  it('assigns distinct provider names when multiple new sources request the same name', async () => {
    await configureLocalSource('one', { mode: 'group', prefix: '', providerName: 'Cloud' })
    await configureLocalSource('two', { mode: 'group', prefix: '', providerName: 'Cloud' })
    const result = await previewLocalConfig()
    expect(result.errors).toEqual([])
    const config = parse(result.yaml) as { 'proxy-providers': Record<string, unknown> }
    expect(Object.keys(config['proxy-providers']).sort()).toEqual(['Cloud', 'Cloud (2)'])
  })
  it('merges only source nodes selected by plain-text filters', async () => {
    ctx.current = 'remote'
    ctx.fixtures.one = {
      proxies: [
        { name: 'keep', type: 'http', server: 'kept.invalid', port: 8080 },
        { name: 'keep slow', type: 'http', server: 'slow.invalid', port: 8080 },
        { name: 'other', type: 'http', server: 'other.invalid', port: 8080 }
      ]
    }
    const { generateProfile } = await import('../core/factory')
    ctx.reload.mockImplementation(async () => {
      await generateProfile()
    })
    await configureLocalSource('one', {
      mode: 'group',
      prefix: 'HK-',
      providerOptions: { filter: 'HK-keep', 'exclude-filter': 'slow' }
    })
    const work = parse(await readFile(path.join(ctx.dir, 'work.yaml'), 'utf8')) as {
      proxies: Array<{ name: string }>
      'proxy-groups': Array<{ name: string; proxies: string[] }>
    }
    expect(work.proxies.map((node) => node.name).sort()).toEqual(['keep', 'remote'])
    expect(work['proxy-groups'].find((group) => group.name === 'Auto')?.proxies).toContain('keep')
    expect(work['proxy-groups'].find((group) => group.name === 'Auto')?.proxies).not.toContain(
      'keep slow'
    )
  })
  it('applies a source type exclusion before merging into the active profile', async () => {
    ctx.current = 'remote'
    ctx.fixtures.one = {
      proxies: [
        { name: 'kept', type: 'http', server: 'kept.invalid', port: 8080 },
        {
          name: 'excluded',
          type: 'ss',
          server: 'excluded.invalid',
          port: 443,
          cipher: 'aes-128-gcm',
          password: 'example'
        }
      ]
    }
    const { generateProfile } = await import('../core/factory')
    ctx.reload.mockImplementation(async () => {
      await generateProfile()
    })
    await configureLocalSource('one', {
      mode: 'group',
      prefix: '',
      providerOptions: { 'exclude-type': 'SS' }
    })
    const work = parse(await readFile(path.join(ctx.dir, 'work.yaml'), 'utf8')) as {
      proxies: Array<{ name: string }>
      'proxy-groups': Array<{ name: string; proxies: string[] }>
    }
    expect(work.proxies.map((node) => node.name).sort()).toEqual(['kept', 'remote'])
    expect(work['proxy-groups'].find((group) => group.name === 'Auto')?.proxies).toContain('kept')
    expect(work['proxy-groups'].find((group) => group.name === 'Auto')?.proxies).not.toContain(
      'excluded'
    )
  })
  it('merges a linked source with a remote profile using an inline provider', async () => {
    ctx.current = 'remote'
    ctx.fixtures.remote = {
      proxies: [],
      'proxy-providers': {
        Cloud: {
          type: 'inline',
          payload: [{ name: 'existing', type: 'http', server: 'same.invalid', port: 8080 }]
        }
      },
      'proxy-groups': [{ name: 'PICK', type: 'select', proxies: ['DIRECT'], use: ['Cloud'] }],
      rules: ['MATCH,PICK']
    }
    ctx.fixtures.one = {
      proxies: [
        { name: 'duplicate', type: 'http', server: 'same.invalid', port: 8080 },
        { name: 'new', type: 'http', server: 'new.invalid', port: 8081 }
      ]
    }
    const { generateProfile } = await import('../core/factory')
    ctx.reload.mockImplementation(async () => {
      await generateProfile()
    })
    await configureLocalSource('one', { mode: 'nodes', prefix: '' })
    const catalog = await getUnifiedProxyCatalog()
    expect(catalog.sources.every((source) => source.status === 'ready')).toBe(true)
    expect(catalog.proxies).toHaveLength(2)
    expect(catalog.proxies.find((node) => node.origins.length === 2)).toBeDefined()
    const work = parse(await readFile(path.join(ctx.dir, 'work.yaml'), 'utf8')) as {
      proxies: Array<{ name: string }>
      'proxy-groups': Array<{ name: string; proxies: string[]; use: string[] }>
    }
    expect(work.proxies).toEqual([expect.objectContaining({ name: 'new' })])
    expect(work['proxy-groups'].find((group) => group.name === 'Proxy')?.use).toContain('Cloud')
    expect(work['proxy-groups'].find((group) => group.name === 'Auto')?.proxies).toContain('new')
  })
  it('reuses an existing provider node after its options are applied', async () => {
    ctx.current = 'remote'
    ctx.fixtures.remote = {
      proxies: [],
      'proxy-providers': {
        Cloud: {
          type: 'inline',
          payload: [{ name: 'existing', type: 'http', server: 'same.invalid', port: 8080 }],
          override: { udp: false, 'additional-suffix': '-live' }
        }
      },
      'proxy-groups': [{ name: 'PICK', type: 'select', proxies: ['DIRECT'], use: ['Cloud'] }],
      rules: ['MATCH,PICK']
    }
    ctx.fixtures.one = {
      proxies: [{ name: 'duplicate', type: 'http', server: 'same.invalid', port: 8080 }]
    }
    const { generateProfile } = await import('../core/factory')
    ctx.reload.mockImplementation(async () => {
      await generateProfile()
    })
    await configureLocalSource('one', {
      mode: 'group',
      prefix: '',
      providerOptions: { override: { udp: false } }
    })
    const catalog = await getUnifiedProxyCatalog()
    expect(catalog.sources.every((source) => source.status === 'ready')).toBe(true)
    expect(catalog.proxies).toHaveLength(1)
    const work = parse(await readFile(path.join(ctx.dir, 'work.yaml'), 'utf8')) as {
      proxies: unknown[]
      'proxy-groups': Array<{ use: string[] }>
    }
    expect(work.proxies).toEqual([])
    expect(work['proxy-groups'][0].use).toEqual(['Cloud'])
  })
  it('indexes matching nodes from two persisted sources once while retaining both origins', async () => {
    ctx.duplicate = true
    await configureLocalSource('one', { mode: 'nodes', prefix: '' })
    await configureLocalSource('two', { mode: 'nodes', prefix: '' })
    const catalog = await getUnifiedProxyCatalog()
    expect(catalog.proxies).toHaveLength(1)
    expect(catalog.proxies[0].origins.map((origin) => origin.sourceId).sort()).toEqual([
      'profile-one',
      'profile-two'
    ])
  })
  it('merges identical same-name nodes from local sources into one running proxy', async () => {
    const proxy = { name: 'same', type: 'http', server: 'same.invalid', port: 8080 }
    ctx.fixtures.one = { proxies: [proxy] }
    ctx.fixtures.two = { proxies: [proxy] }
    const { generateProfile } = await import('../core/factory')
    ctx.reload.mockImplementation(async () => {
      await generateProfile()
    })
    await configureLocalSource('one', { mode: 'nodes', prefix: '' })
    await configureLocalSource('two', { mode: 'nodes', prefix: '' })
    const profile = parse(await readFile(path.join(ctx.dir, 'work.yaml'), 'utf8')) as {
      proxies: Array<{ name: string }>
      'proxy-groups': Array<{ proxies: string[] }>
    }
    expect(profile.proxies.map((node) => node.name)).toEqual(['same'])
    expect(profile['proxy-groups'].find((group) => group.proxies.includes('same'))).toBeDefined()
    expect((await getLocalState()).published.sources).toHaveLength(2)
  })
  it('keeps one running proxy and the original selection name across differently named sources', async () => {
    ctx.fixtures.one = {
      proxies: [{ name: 'first', type: 'http', server: 'same.invalid', port: 8080 }]
    }
    ctx.fixtures.two = {
      proxies: [{ name: 'second', type: 'http', server: 'same.invalid', port: 8080 }]
    }
    const { generateProfile } = await import('../core/factory')
    ctx.reload.mockImplementation(async () => {
      await generateProfile()
    })
    await configureLocalSource('one', { mode: 'nodes', prefix: '' })
    await configureLocalSource('two', { mode: 'nodes', prefix: '' })
    const readRuntime = async () =>
      parse(await readFile(path.join(ctx.dir, 'work.yaml'), 'utf8')) as {
        proxies: Array<{ name: string }>
        'proxy-groups': Array<{ proxies: string[] }>
      }
    expect((await readRuntime()).proxies.map((node) => node.name)).toEqual(['first'])
    await removeLocalSource('profile-one')
    const remaining = await readRuntime()
    expect(remaining.proxies.map((node) => node.name)).toEqual(['first'])
    expect(remaining['proxy-groups'].some((group) => group.proxies.includes('first'))).toBe(true)
  })
  it('deduplicates imported nodes with default source prefixes and retains the name when a source disappears', async () => {
    ctx.fixtures.one = {
      proxies: [{ name: 'first', type: 'http', server: 'same.invalid', port: 8080 }]
    }
    ctx.fixtures.two = {
      proxies: [{ name: 'second', type: 'http', server: 'same.invalid', port: 8080 }]
    }
    const { generateProfile } = await import('../core/factory')
    ctx.reload.mockImplementation(async () => {
      await generateProfile()
    })
    await configureLocalSource('one', { mode: 'nodes' })
    await configureLocalSource('two', { mode: 'nodes' })
    const runtime = async () =>
      parse(await readFile(path.join(ctx.dir, 'work.yaml'), 'utf8')) as {
        proxies: Array<{ name: string }>
        'proxy-groups': Array<{ proxies: string[] }>
      }
    expect((await runtime()).proxies.map((node) => node.name)).toEqual(['[One] first'])
    await removeLocalSource('profile-one')
    const remaining = await runtime()
    expect(remaining.proxies.map((node) => node.name)).toEqual(['[One] first'])
    expect(remaining['proxy-groups'].some((group) => group.proxies.includes('[One] first'))).toBe(
      true
    )
  })
  it('keeps a shared proxy selectable when one of its sources updates', async () => {
    const proxy = { name: 'same', type: 'http', server: 'same.invalid', port: 8080 }
    ctx.fixtures.one = { proxies: [proxy] }
    ctx.fixtures.two = { proxies: [proxy] }
    await configureLocalSource('one', { mode: 'nodes', prefix: '' })
    await configureLocalSource('two', { mode: 'nodes', prefix: '' })
    ctx.fixtures.one = {
      proxies: [{ name: 'new', type: 'http', server: 'new.invalid', port: 8080 }]
    }
    await configureLocalSource('one')
    const result = await previewLocalConfig()
    expect(result.errors).toEqual([])
    const profile = parse(result.yaml) as { 'proxy-groups': Array<{ proxies: string[] }> }
    const group = profile['proxy-groups'].find((candidate) => candidate.proxies.includes('new'))
    expect(group?.proxies).toContain('same')
  })
  it('keeps a shared proxy selectable when one of its sources is removed', async () => {
    const proxy = { name: 'same', type: 'http', server: 'same.invalid', port: 8080 }
    ctx.fixtures.one = { proxies: [proxy] }
    ctx.fixtures.two = { proxies: [proxy] }
    await configureLocalSource('one', { mode: 'nodes', prefix: '' })
    await configureLocalSource('two', { mode: 'nodes', prefix: '' })
    const result = await removeLocalSource('profile-one')
    expect(result.errors).toEqual([])
    const profile = parse(result.yaml) as {
      proxies: Array<{ name: string }>
      'proxy-groups': Array<{ proxies: string[] }>
    }
    expect(profile.proxies.map((node) => node.name)).toEqual(['same'])
    expect(profile['proxy-groups'].some((group) => group.proxies.includes('same'))).toBe(true)
  })
  it('keeps an existing group member when another source adds the same node without targeting that group', async () => {
    const proxy = { name: 'same', type: 'http', server: 'same.invalid', port: 8080 }
    ctx.fixtures.one = { proxies: [proxy] }
    ctx.fixtures.two = { proxies: [proxy] }
    await configureLocalSource('one', { mode: 'nodes', prefix: '' })
    await configureLocalSource('two', { mode: 'nodes', prefix: '', targetGroups: [] })
    const profile = parse((await previewLocalConfig()).yaml) as {
      'proxy-groups': Array<{ proxies: string[] }>
    }
    expect(profile['proxy-groups'].some((group) => group.proxies.includes('same'))).toBe(true)
  })
  it('does not merge same-name nodes with different connection settings', async () => {
    ctx.fixtures.one = {
      proxies: [{ name: 'same', type: 'http', server: 'one.invalid', port: 8080 }]
    }
    ctx.fixtures.two = {
      proxies: [{ name: 'same', type: 'http', server: 'two.invalid', port: 8080 }]
    }
    await configureLocalSource('one', { mode: 'nodes', prefix: '' })
    await expect(configureLocalSource('two', { mode: 'nodes', prefix: '' })).rejects.toThrow('重复')
    expect((await getLocalState()).published.sources).toHaveLength(1)
  })
  it('keeps both sources and both proxy lists after saving and reloading', async () => {
    await configureLocalSource('one', { mode: 'nodes', prefix: '' })
    await configureLocalSource('two', { mode: 'nodes', prefix: '' })
    const state = await getLocalState()
    expect(state.published.sources.map((source) => source.profileId).sort()).toEqual(['one', 'two'])
    const result = await previewLocalConfig()
    expect(result.errors).toEqual([])
    const config = parse(result.yaml) as { proxies: Array<{ name: string }> }
    expect(config.proxies.map((node) => node.name).sort()).toEqual(['one', 'two'])
  })
  it('keeps the previous local configuration when a linked source disappears', async () => {
    await writeFile(
      path.join(ctx.dir, 'local.yaml'),
      'proxies: []\nproxy-groups: []\nrules: ["MATCH,DIRECT"]\n'
    )
    const { generateProfile } = await import('../core/factory')
    ctx.reload.mockImplementation(async () => {
      await generateProfile()
    })
    await configureLocalSource('one', { mode: 'nodes', prefix: '' })
    const previous = await readFile(path.join(ctx.dir, 'work.yaml'), 'utf8')
    expect((parse(previous) as { proxies: unknown[] }).proxies).toHaveLength(1)
    ctx.missingSource = 'one'
    await expect(generateProfile()).rejects.toThrow()
    expect(await readFile(path.join(ctx.dir, 'work.yaml'), 'utf8')).toBe(previous)
    const result = await removeLocalSource('profile-one')
    expect(result.errors).toEqual([])
    expect((await getLocalState()).published.sources).toEqual([])
  })
  it('allows removing a linked source whose saved snapshot cannot be read', async () => {
    const { generateProfile } = await import('../core/factory')
    ctx.reload.mockImplementation(async () => {
      await generateProfile()
    })
    await configureLocalSource('one', { mode: 'nodes', prefix: '' })
    const previous = await readFile(path.join(ctx.dir, 'work.yaml'), 'utf8')
    ctx.failSource = 'one'
    await expect(generateProfile()).rejects.toThrow()
    expect(await readFile(path.join(ctx.dir, 'work.yaml'), 'utf8')).toBe(previous)
    const result = await removeLocalSource('profile-one')
    expect(result.errors).toEqual([])
    expect((await getLocalState()).published.sources).toEqual([])
  })
  it('keeps other unavailable sources when removing a different source', async () => {
    const { generateProfile } = await import('../core/factory')
    ctx.reload.mockImplementation(async () => {
      await generateProfile()
    })
    await configureLocalSource('one', { mode: 'nodes', prefix: '' })
    await configureLocalSource('two', { mode: 'nodes', prefix: '' })
    const previous = await readFile(path.join(ctx.dir, 'work.yaml'), 'utf8')
    ctx.failSource = 'one'
    await expect(removeLocalSource('profile-two')).rejects.toThrow('unavailable')
    expect(await readFile(path.join(ctx.dir, 'work.yaml'), 'utf8')).toBe(previous)
    expect((await getLocalState()).published.sources).toHaveLength(2)
  })
  it('updates a source-backed group when the original source replaces a node', async () => {
    ctx.firstNames = ['stable', 'old']
    await configureLocalSource('one', { mode: 'nodes', prefix: '', targetGroups: ['PROXY'] })
    ctx.firstNames = ['stable', 'new']
    await configureLocalSource('one')
    const result = await previewLocalConfig()
    expect(result.errors).toEqual([])
    const config = parse(result.yaml) as {
      proxies: Array<{ name: string }>
      'proxy-groups': Array<{ name: string; proxies: string[] }>
    }
    expect(config.proxies.map((node) => node.name).sort()).toEqual(['new', 'stable'])
    const group = config['proxy-groups'].find((candidate) => candidate.name === 'PROXY')
    if (!group) throw new Error('PROXY group missing')
    expect(group.proxies).toContain('stable')
    expect(group.proxies).toContain('new')
    expect(group.proxies).not.toContain('old')
  })
  it('makes newly imported nodes selectable in an existing local profile', async () => {
    await writeFile(
      path.join(ctx.dir, 'local.yaml'),
      'proxies: []\nproxy-groups:\n  - {name: PICK, type: select, proxies: [DIRECT]}\nrules: ["MATCH,PICK"]\n'
    )
    await configureLocalSource('one', { mode: 'nodes', prefix: '' })
    const result = await previewLocalConfig()
    expect(result.errors).toEqual([])
    const config = parse(result.yaml) as {
      'proxy-groups': Array<{ name: string; proxies: string[] }>
    }
    const group = config['proxy-groups'].find((candidate) => candidate.name === 'PICK')
    expect(group?.proxies).toContain('one')
    expect(group?.proxies).toContain('DIRECT')
  })
  it('adds inline sources to selectors without changing automatic groups', async () => {
    await writeFile(
      path.join(ctx.dir, 'local.yaml'),
      'proxies: []\nproxy-groups:\n  - {name: PICK, type: select, proxies: [DIRECT]}\n  - {name: AUTO, type: url-test, proxies: [DIRECT], url: "https://example.invalid", interval: 300}\nrules: ["MATCH,PICK"]\n'
    )
    await configureLocalSource('one', { mode: 'group', prefix: '' })
    const result = await previewLocalConfig()
    expect(result.errors).toEqual([])
    const config = parse(result.yaml) as {
      'proxy-groups': Array<{ name: string; proxies: string[]; use?: string[] }>
    }
    expect(config['proxy-groups'].find((group) => group.name === 'PICK')?.use).toContain('One')
    expect(config['proxy-groups'].find((group) => group.name === 'AUTO')?.use).toBeUndefined()
  })
  it('applies added sources to an active remote profile and reloads it', async () => {
    ctx.current = 'remote'
    await configureLocalSource('one', { mode: 'nodes', prefix: '' })
    await configureLocalSource('two', { mode: 'nodes', prefix: '' })
    expect(ctx.reload).toHaveBeenCalledTimes(2)
    const result = await applyLinkedSourcesToProfile({
      proxies: [{ name: 'remote', type: 'http', server: 'remote.invalid', port: 8080 }],
      'proxy-groups': [{ name: 'PICK', type: 'select', proxies: ['remote'] }],
      rules: ['MATCH,PICK']
    })
    expect(result.incomplete).toBe(false)
    expect(result.profile.proxies.map((proxy) => proxy.name).sort()).toEqual([
      'one',
      'remote',
      'two'
    ])
    expect(result.profile['proxy-groups'][0].proxies.sort()).toEqual(['one', 'remote', 'two'])
    expect(result.profile.rules).toEqual(['MATCH,PICK'])
  })
  it('writes the merged active profile during real configuration generation', async () => {
    ctx.current = 'remote'
    const { generateProfile } = await import('../core/factory')
    ctx.reload.mockImplementation(async () => {
      await generateProfile()
    })
    await configureLocalSource('one', { mode: 'nodes', prefix: '' })
    await configureLocalSource('two', { mode: 'nodes', prefix: '' })
    const profile = parse(await readFile(path.join(ctx.dir, 'work.yaml'), 'utf8')) as {
      proxies: Array<{ name: string }>
      'proxy-groups': Array<{ name: string; proxies: string[] }>
      rules: string[]
    }
    expect(profile.proxies.map((proxy) => proxy.name).sort()).toEqual(['one', 'remote', 'two'])
    expect(profile['proxy-groups'].find((group) => group.name === 'Auto')?.proxies.sort()).toEqual([
      'one',
      'remote',
      'two'
    ])
    expect(profile.rules).toEqual(['MATCH,Proxy'])
  })
  it('writes only one connection when linked sources duplicate an active proxy', async () => {
    ctx.current = 'remote'
    ctx.duplicate = true
    const { generateProfile } = await import('../core/factory')
    ctx.reload.mockImplementation(async () => {
      await generateProfile()
    })
    await configureLocalSource('one', { mode: 'nodes', prefix: '' })
    await configureLocalSource('two', { mode: 'nodes', prefix: '' })
    const profile = parse(await readFile(path.join(ctx.dir, 'work.yaml'), 'utf8')) as {
      proxies: Array<{ name: string }>
      'proxy-groups': Array<{ name: string; proxies: string[] }>
    }
    expect(profile.proxies.map((node) => node.name)).toEqual(['remote'])
    expect(profile['proxy-groups'].find((group) => group.name === 'Auto')?.proxies).toEqual([
      'remote'
    ])
  })
  it('merges sources with matching node names without crossing their proxy chains', async () => {
    ctx.current = 'remote'
    for (const id of ['one', 'two']) {
      ctx.fixtures[id] = {
        proxies: [
          { name: 'hop', type: 'http', server: `${id}-hop.invalid`, port: 8080 },
          {
            name: 'exit',
            type: 'http',
            server: `${id}-exit.invalid`,
            port: 8081,
            'dialer-proxy': 'hop'
          }
        ]
      }
    }
    const { generateProfile } = await import('../core/factory')
    ctx.reload.mockImplementation(async () => {
      await generateProfile()
    })
    await configureLocalSource('one', { mode: 'group', prefix: '' })
    await configureLocalSource('two', { mode: 'group', prefix: '' })
    const profile = parse(await readFile(path.join(ctx.dir, 'work.yaml'), 'utf8')) as {
      proxies: Array<{ name: string; server: string; 'dialer-proxy'?: string }>
    }
    for (const id of ['one', 'two']) {
      const exit = profile.proxies.find((node) => node.server === `${id}-exit.invalid`)
      const hop = profile.proxies.find((node) => node.server === `${id}-hop.invalid`)
      expect(exit?.['dialer-proxy']).toBe(hop?.name)
      expect(hop).toBeDefined()
    }
  })
  it('does not add a renamed source chain that already exists in the active profile', async () => {
    ctx.current = 'remote'
    const nodes = (hop: string, exit: string) => [
      { name: hop, type: 'http', server: 'hop.invalid', port: 8080 },
      { name: exit, type: 'http', server: 'exit.invalid', port: 8081, 'dialer-proxy': hop }
    ]
    ctx.fixtures.remote = {
      proxies: nodes('old-hop', 'old-exit'),
      'proxy-groups': [{ name: 'PICK', type: 'select', proxies: ['old-exit'] }],
      rules: ['MATCH,PICK']
    }
    ctx.fixtures.one = { proxies: nodes('new-hop', 'new-exit') }
    const { generateProfile } = await import('../core/factory')
    ctx.reload.mockImplementation(async () => {
      await generateProfile()
    })
    await configureLocalSource('one', { mode: 'group', prefix: '' })
    const profile = parse(await readFile(path.join(ctx.dir, 'work.yaml'), 'utf8')) as {
      proxies: Array<{ name: string }>
      'proxy-groups': Array<{ name: string; proxies: string[] }>
    }
    expect(profile.proxies.map((proxy) => proxy.name)).toEqual(['old-hop', 'old-exit'])
    expect(profile['proxy-groups'].find((group) => group.name === 'Auto')?.proxies).toContain(
      'old-exit'
    )
  })
  it('keeps the last available linked nodes in the generated profile when reading a source fails', async () => {
    ctx.current = 'remote'
    const { generateProfile } = await import('../core/factory')
    ctx.reload.mockImplementation(async () => {
      await generateProfile()
    })
    await configureLocalSource('one', { mode: 'nodes', prefix: '' })
    ctx.failSource = 'one'
    await generateProfile()
    const profile = parse(await readFile(path.join(ctx.dir, 'work.yaml'), 'utf8')) as {
      proxies: Array<{ name: string }>
      'proxy-groups': Array<{ name: string; proxies: string[] }>
    }
    expect(profile.proxies.map((node) => node.name)).toEqual(['remote', 'one'])
    expect(profile['proxy-groups'].find((group) => group.name === 'Auto')?.proxies).toEqual([
      'remote',
      'one'
    ])

    ctx.failSource = ''
    ctx.firstNames = ['updated']
    await generateProfile()
    const recovered = parse(await readFile(path.join(ctx.dir, 'work.yaml'), 'utf8')) as {
      proxies: Array<{ name: string }>
      'proxy-groups': Array<{ name: string; proxies: string[] }>
    }
    expect(recovered.proxies.map((node) => node.name)).toEqual(['remote', 'updated'])
    expect(recovered['proxy-groups'].find((group) => group.name === 'Auto')?.proxies).toEqual([
      'remote',
      'updated'
    ])
  })
  it('does not replace the last generated profile when a source has no available snapshot', async () => {
    ctx.current = 'remote'
    const { generateProfile } = await import('../core/factory')
    ctx.reload.mockImplementation(async () => {
      await generateProfile()
    })
    await configureLocalSource('one', { mode: 'nodes', prefix: '' })
    const { saveLocalState } = await import('./store')
    const saved = await getLocalState()
    saved.draft.sources[0].proxies = []
    saved.published.sources[0].proxies = []
    await saveLocalState(saved)
    const originalDir = ctx.dir
    const original = await readFile(path.join(originalDir, 'work.yaml'), 'utf8')
    const otherDir = await mkdtemp(path.join(os.tmpdir(), 'clash-empty-cache-'))
    try {
      ctx.dir = otherDir
      await getUnifiedProxyCatalog()
      ctx.dir = originalDir
      ctx.failSource = 'one'
      await expect(generateProfile()).rejects.toThrow('incomplete')
      expect(await readFile(path.join(originalDir, 'work.yaml'), 'utf8')).toBe(original)
    } finally {
      ctx.dir = originalDir
      await rm(otherDir, { recursive: true, force: true })
    }
  })
  it('uses the saved source after the catalog cache is reset and the source becomes unavailable', async () => {
    ctx.current = 'remote'
    const { generateProfile } = await import('../core/factory')
    ctx.reload.mockImplementation(async () => {
      await generateProfile()
    })
    await configureLocalSource('one', { mode: 'nodes', prefix: '' })
    const originalDir = ctx.dir
    const otherDir = await mkdtemp(path.join(os.tmpdir(), 'clash-reset-cache-'))
    try {
      ctx.dir = otherDir
      await getUnifiedProxyCatalog()
      ctx.dir = originalDir
      ctx.failSource = 'one'
      await generateProfile()
      const profile = parse(await readFile(path.join(originalDir, 'work.yaml'), 'utf8')) as {
        proxies: Array<{ name: string }>
        'proxy-groups': Array<{ name: string; proxies: string[] }>
      }
      expect(profile.proxies.map((node) => node.name)).toEqual(['remote', 'one'])
      expect(profile['proxy-groups'].find((group) => group.name === 'Auto')?.proxies).toEqual([
        'remote',
        'one'
      ])
      const catalog = await getUnifiedProxyCatalog()
      expect(catalog.sources.find((source) => source.name === 'One')?.status).toBe('error')
      expect(catalog.sources.find((source) => source.name === 'One')?.usingSnapshot).toBe(true)
      const { getCatalogProbeTargets } = await import('./source-catalog')
      const { prepareUnifiedProxyExport } = await import('./unified-export-core')
      const targets = await getCatalogProbeTargets(catalog.proxies.map((proxy) => proxy.id))
      const exported = await prepareUnifiedProxyExport('JSON', catalog, targets, async (input) => ({
        text: input,
        omittedConfig: []
      }))
      const result = parse(exported.text) as { proxies: Array<{ name: string }> }
      expect(result.proxies.map((node) => node.name)).toEqual(
        expect.arrayContaining(['remote', 'one'])
      )
    } finally {
      ctx.dir = originalDir
      await rm(otherDir, { recursive: true, force: true })
    }
  })
  it('leaves the original remote profile alone when no sources are linked', async () => {
    ctx.current = 'remote'
    const { generateProfile } = await import('../core/factory')
    await generateProfile()
    await expect(readFile(path.join(ctx.dir, 'proxy-catalog.json'), 'utf8')).rejects.toMatchObject({
      code: 'ENOENT'
    })
  })
  it('rolls back an unsupported source instead of silently applying the old remote profile', async () => {
    ctx.current = 'remote'
    await expect(
      configureLocalSource('one', {
        mode: 'group',
        providerOptions: { override: { 'dialer-proxy': 'REJECT' } }
      })
    ).rejects.toThrow('incomplete')
    expect((await getLocalState()).published.sources).toEqual([])
  })
})
