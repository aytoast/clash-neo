import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createServer } from 'node:http'
import { createHmac } from 'node:crypto'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultLocalDraft } from '../../shared/local-config'
const ctx = vi.hoisted(() => ({
  dir: '',
  state: vi.fn(),
  profile: vi.fn(),
  runtime: vi.fn(),
  config: vi.fn(),
  item: vi.fn()
}))
vi.mock('../utils/dirs', () => ({ dataDir: () => ctx.dir }))
vi.mock('./store', () => ({ getLocalState: ctx.state }))
vi.mock('../config/profile', () => ({
  getProfileConfig: ctx.config,
  getProfileItem: ctx.item,
  getProfile: ctx.profile
}))
vi.mock('../config/app', () => ({ getAppConfig: vi.fn() }))
vi.mock('../core/applied-profile', () => ({ getAppliedProfile: ctx.runtime }))
import {
  getCatalogProbeTargets,
  getUnifiedProxyCatalog,
  recordLocationFailures,
  recordMeasuredLocations
} from './source-catalog'
import { createProxyLocationRefresher } from './proxy-location-service'
import { probeProxyExit } from './proxy-exit-probe'

beforeEach(async () => {
  ctx.dir = await mkdtemp(path.join(os.tmpdir(), 'clash-catalog-test-'))
  const draft = defaultLocalDraft()
  draft.sources = [
    {
      id: 'first',
      profileId: 'one',
      name: 'One',
      mode: 'extract',
      prefix: '[one]',
      interval: 0,
      proxies: []
    },
    {
      id: 'second',
      profileId: 'two',
      name: 'Two',
      mode: 'extract',
      prefix: '[two]',
      interval: 0,
      proxies: []
    }
  ]
  ctx.state.mockResolvedValue({ version: 2, revision: 1, draft, published: structuredClone(draft) })
  ctx.config.mockResolvedValue({ current: 'local', items: [] })
  ctx.item.mockResolvedValue({ id: 'local', type: 'local', name: 'Combined' })
  ctx.runtime.mockResolvedValue({})
  ctx.profile.mockImplementation(async (id: string) => ({
    proxies: [
      {
        name: id === 'one' ? '[推广] Tokyo' : 'Other name',
        type: 'ss',
        server: 'secret-host.invalid',
        port: 443,
        cipher: 'aes-128-gcm',
        password: 'secret-value'
      }
    ]
  }))
})
afterEach(async () => {
  await rm(ctx.dir, { recursive: true, force: true })
  vi.clearAllMocks()
})

describe('application proxy catalog', () => {
  it('matches a running Hysteria2 node that has hopping ports but no single port', async () => {
    const definition = {
      type: 'hysteria2',
      server: 'example.invalid',
      ports: '10000-10100',
      password: 'secret'
    }
    ctx.profile.mockImplementation(async (id: string) => ({
      proxies: [{ name: id, ...definition }]
    }))
    ctx.runtime.mockResolvedValue({ proxies: [{ name: 'Active', ...definition }] })
    const catalog = await getUnifiedProxyCatalog()
    expect(catalog.proxies).toHaveLength(1)
    expect(catalog.proxies[0].runtimeNames).toEqual(['Active'])
  })
  it('persists migrated location and name for a saved range-only node', async () => {
    const state = await ctx.state()
    state.published.sources = [state.published.sources[0]]
    ctx.state.mockResolvedValue(state)
    const connection = {
      password: 'secret',
      ports: '10000-10100',
      server: 'example.invalid',
      type: 'hysteria2'
    }
    ctx.profile.mockResolvedValue({ proxies: [{ name: 'Source name', ...connection }] })
    const key = '2'.repeat(64)
    const oldId =
      'proxy-' +
      createHmac('sha256', Buffer.from(key, 'hex'))
        .update('incomplete:' + JSON.stringify(['first', 0, connection, []]))
        .digest('hex')
    await writeFile(
      path.join(ctx.dir, 'proxy-catalog.json'),
      JSON.stringify({
        identityKey: key,
        names: { [oldId]: 'Saved name' },
        locations: { [oldId]: { country: 'JP', checkedAt: 100 } }
      })
    )
    const first = await getUnifiedProxyCatalog()
    expect(first.proxies[0]).toMatchObject({
      name: 'Saved name',
      location: { country: 'JP', checkedAt: 100 }
    })
    const second = await getUnifiedProxyCatalog()
    expect(second.proxies[0]).toMatchObject({
      name: 'Saved name',
      location: { country: 'JP', checkedAt: 100 }
    })
    expect(second.proxies[0].id).toBe(first.proxies[0].id)
  })
  it('matches nodes in applied inline providers', async () => {
    ctx.runtime.mockResolvedValue({
      'proxy-providers': {
        Cloud: {
          type: 'inline',
          'health-check': { enable: false },
          payload: [
            {
              name: 'Running Tokyo',
              type: 'ss',
              server: 'secret-host.invalid',
              port: 443,
              cipher: 'aes-128-gcm',
              password: 'secret-value'
            }
          ]
        }
      }
    })
    const catalog = await getUnifiedProxyCatalog()
    expect(catalog.proxies[0].runtimeNames).toEqual(['Running Tokyo'])
  })
  it('does not guess provider nodes when provider transforms may change them', async () => {
    ctx.runtime.mockResolvedValue({
      'proxy-providers': {
        Cloud: {
          type: 'inline',
          filter: 'different',
          payload: [
            {
              name: 'Running Tokyo',
              type: 'ss',
              server: 'secret-host.invalid',
              port: 443,
              cipher: 'aes-128-gcm',
              password: 'secret-value'
            }
          ]
        }
      }
    })
    const catalog = await getUnifiedProxyCatalog()
    expect(catalog.proxies[0].runtimeNames || []).toEqual([])
  })
  it('reports the running name for a connection even when it differs from the source label', async () => {
    ctx.runtime.mockResolvedValue({
      proxies: [
        {
          name: 'Running Tokyo',
          type: 'ss',
          server: 'secret-host.invalid',
          port: 443,
          cipher: 'aes-128-gcm',
          password: 'secret-value'
        }
      ]
    })
    const catalog = await getUnifiedProxyCatalog()
    expect(catalog.proxies[0].runtimeNames).toEqual(['Running Tokyo'])
    expect(JSON.stringify(catalog)).not.toContain('secret-value')
  })
  it('does not match a running name when its connection settings differ', async () => {
    ctx.runtime.mockResolvedValue({
      proxies: [
        {
          name: 'Other',
          type: 'ss',
          server: 'different.invalid',
          port: 443,
          cipher: 'aes-128-gcm',
          password: 'secret-value'
        }
      ]
    })
    const catalog = await getUnifiedProxyCatalog()
    expect(catalog.proxies[0].runtimeNames || []).toEqual([])
  })
  it('matches a renamed running chain using every hop in its own source', async () => {
    ctx.profile.mockImplementation(async (id: string) => ({
      proxies: [
        { name: 'hop', type: 'http', server: `${id}-hop.invalid`, port: 8080 },
        { name: 'exit', type: 'http', server: 'exit.invalid', port: 8081, 'dialer-proxy': 'hop' }
      ]
    }))
    ctx.runtime.mockResolvedValue({
      proxies: [
        { name: 'runtime-hop', type: 'http', server: 'one-hop.invalid', port: 8080 },
        {
          name: 'runtime-exit',
          type: 'http',
          server: 'exit.invalid',
          port: 8081,
          'dialer-proxy': 'runtime-hop'
        }
      ]
    })
    const catalog = await getUnifiedProxyCatalog()
    const first = catalog.proxies.find((proxy) =>
      proxy.origins.some((origin) => origin.sourceId === 'first' && origin.originalName === 'exit')
    )
    const second = catalog.proxies.find((proxy) =>
      proxy.origins.some((origin) => origin.sourceId === 'second' && origin.originalName === 'exit')
    )
    expect(first?.runtimeNames).toEqual(['runtime-exit'])
    expect(second?.runtimeNames || []).toEqual([])
  })
  it('resolves chained proxy dependencies within the same source', async () => {
    ctx.profile.mockImplementation(async (id: string) => ({
      proxies: [
        { name: 'hop', type: 'http', server: `${id}.invalid`, port: 8080 },
        { name: 'exit', type: 'http', server: 'exit.invalid', port: 8081, 'dialer-proxy': 'hop' }
      ]
    }))
    const catalog = await getUnifiedProxyCatalog()
    const chained = catalog.proxies.find((proxy) =>
      proxy.origins.some((origin) => origin.sourceId === 'first' && origin.originalName === 'exit')
    )
    if (!chained) throw new Error('Chained proxy missing')
    const [target] = await getCatalogProbeTargets([chained.id])
    expect(target.dependencies).toEqual([
      { name: 'hop', type: 'http', server: 'one.invalid', port: 8080 }
    ])
  })
  it('invalidates a chained proxy location if its dependency changes', async () => {
    let server = 'first.invalid'
    ctx.profile.mockImplementation(async () => ({
      proxies: [
        { name: 'hop', type: 'http', server, port: 8080 },
        { name: 'exit', type: 'http', server: 'exit.invalid', port: 8081, 'dialer-proxy': 'hop' }
      ]
    }))
    const before = await getUnifiedProxyCatalog()
    const first = before.proxies.find((proxy) =>
      proxy.origins.some((origin) => origin.sourceId === 'first' && origin.originalName === 'exit')
    )
    if (!first) throw new Error('Chained proxy missing')
    await recordMeasuredLocations({ [first.id]: { country: 'JP', checkedAt: 200 } })
    server = 'changed.invalid'
    const after = await getUnifiedProxyCatalog()
    const next = after.proxies.find((proxy) =>
      proxy.origins.some((origin) => origin.sourceId === 'first' && origin.originalName === 'exit')
    )
    expect(next?.id).not.toBe(first.id)
    expect(next?.location).toBeUndefined()
  })
  it('retains a chained proxy location when the source only reorders its nodes', async () => {
    let reverse = false
    ctx.profile.mockImplementation(async () => {
      const proxies = [
        { name: 'hop', type: 'http', server: 'hop.invalid', port: 8080 },
        { name: 'exit', type: 'http', server: 'exit.invalid', port: 8081, 'dialer-proxy': 'hop' }
      ]
      return { proxies: reverse ? proxies.reverse() : proxies }
    })
    const before = await getUnifiedProxyCatalog()
    const first = before.proxies.find((proxy) =>
      proxy.origins.some((origin) => origin.sourceId === 'first' && origin.originalName === 'exit')
    )
    if (!first) throw new Error('Chained proxy missing')
    await recordMeasuredLocations({ [first.id]: { country: 'JP', checkedAt: 200 } })
    reverse = true
    const after = await getUnifiedProxyCatalog()
    const next = after.proxies.find((proxy) =>
      proxy.origins.some((origin) => origin.sourceId === 'first' && origin.originalName === 'exit')
    )
    expect(next?.id).toBe(first.id)
    expect(next?.location).toEqual({ country: 'JP', checkedAt: 200 })
  })
  it('retains a chained proxy location when source labels change but the chain does not', async () => {
    let renamed = false
    ctx.profile.mockImplementation(async () => ({
      proxies: [
        { name: renamed ? 'new-hop' : 'hop', type: 'http', server: 'hop.invalid', port: 8080 },
        {
          name: renamed ? 'new-exit' : 'exit',
          type: 'http',
          server: 'exit.invalid',
          port: 8081,
          'dialer-proxy': renamed ? 'new-hop' : 'hop'
        }
      ]
    }))
    const before = await getUnifiedProxyCatalog()
    const first = before.proxies.find((proxy) =>
      proxy.origins.some((origin) => origin.sourceId === 'first' && origin.originalName === 'exit')
    )
    if (!first) throw new Error('Chained proxy missing')
    await recordMeasuredLocations({ [first.id]: { country: 'JP', checkedAt: 200 } })
    renamed = true
    const after = await getUnifiedProxyCatalog()
    const next = after.proxies.find((proxy) =>
      proxy.origins.some(
        (origin) => origin.sourceId === 'first' && origin.originalName === 'new-exit'
      )
    )
    expect(next?.id).toBe(first.id)
    expect(next?.location).toEqual({ country: 'JP', checkedAt: 200 })
  })
  it('does not guess which dependency to use when source names are ambiguous', async () => {
    ctx.profile.mockImplementation(async () => ({
      proxies: [
        { name: 'hop', type: 'http', server: 'one.invalid', port: 8080 },
        { name: 'hop', type: 'http', server: 'two.invalid', port: 8080 },
        { name: 'exit', type: 'http', server: 'exit.invalid', port: 8081, 'dialer-proxy': 'hop' }
      ]
    }))
    const catalog = await getUnifiedProxyCatalog()
    const exit = catalog.proxies.find((proxy) =>
      proxy.origins.some((origin) => origin.sourceId === 'first' && origin.originalName === 'exit')
    )
    if (!exit) throw new Error('Chained proxy missing')
    const [target] = await getCatalogProbeTargets([exit.id])
    expect(target.dependencies).toBeUndefined()
  })
  it('combines duplicate nodes across sources, retaining origins without exposing credentials', async () => {
    const result = await getUnifiedProxyCatalog()
    expect(result.proxies).toHaveLength(1)
    expect(result.proxies[0].origins.map((origin) => origin.sourceId).sort()).toEqual([
      'first',
      'second'
    ])
    expect(result.proxies[0].origins.map((origin) => origin.runtimeName).sort()).toEqual(
      ['[one][推广] Tokyo', '[two]Other name'].sort()
    )
    expect(result.proxies[0].name).toBe('Tokyo')
    expect(JSON.stringify(result)).not.toContain('secret-value')
    expect(JSON.stringify(result)).not.toContain('secret-host.invalid')
    const metadata = await readFile(path.join(ctx.dir, 'proxy-catalog.json'), 'utf8')
    expect(metadata).not.toContain('secret-value')
    expect(metadata).not.toContain('secret-host.invalid')
    const again = await getUnifiedProxyCatalog()
    expect(again.proxies[0].id).toBe(result.proxies[0].id)
  })
  it('does not imply that inactive local sources are applied to a remote profile', async () => {
    ctx.config.mockResolvedValue({ current: 'remote', items: [] })
    ctx.item.mockResolvedValue({ id: 'remote', type: 'remote', name: 'Current' })
    const result = await getUnifiedProxyCatalog()
    expect(result.usesActiveLocalConfig).toBe(false)
  })
  it('includes untransformed inline providers in the active remote profile', async () => {
    const state = await ctx.state()
    state.published.sources = []
    ctx.state.mockResolvedValue(state)
    ctx.config.mockResolvedValue({ current: 'remote', items: [] })
    ctx.item.mockResolvedValue({ id: 'remote', type: 'remote', name: 'Current' })
    ctx.profile.mockResolvedValue({
      proxies: [],
      'proxy-providers': {
        inline: {
          type: 'inline',
          'health-check': { enable: false },
          payload: [{ name: 'inline node', type: 'http', server: 'inline.invalid', port: 8080 }]
        }
      }
    })
    const result = await getUnifiedProxyCatalog()
    expect(result.sources.find((source) => source.id === '@base')?.status).toBe('ready')
    expect(result.proxies.map((proxy) => proxy.name)).toEqual(['inline node'])
  })
  it('includes inline providers in the active local configuration', async () => {
    const state = await ctx.state()
    state.published.sources = []
    state.published.modules['proxy-providers'] = `inline:
  type: inline
  payload:
    - {name: inline, type: http, server: local.invalid, port: 8080}
`
    ctx.state.mockResolvedValue(state)
    const result = await getUnifiedProxyCatalog()
    expect(result.sources.find((source) => source.id === '@base')?.status).toBe('ready')
    expect(result.proxies.map((proxy) => proxy.name)).toEqual(['inline'])
  })
  it('does not assume filtered inline provider contents are complete', async () => {
    const state = await ctx.state()
    state.published.sources = []
    ctx.state.mockResolvedValue(state)
    ctx.config.mockResolvedValue({ current: 'remote', items: [] })
    ctx.item.mockResolvedValue({ id: 'remote', type: 'remote', name: 'Current' })
    ctx.profile.mockResolvedValue({
      proxies: [],
      'proxy-providers': {
        inline: {
          type: 'inline',
          filter: 'wanted',
          payload: [{ name: 'other', type: 'http', server: 'inline.invalid', port: 8080 }]
        }
      }
    })
    const result = await getUnifiedProxyCatalog()
    expect(result.sources.find((source) => source.id === '@base')?.status).toBe('partial')
    expect(result.proxies).toHaveLength(0)
  })
  it('does not reuse the previous active profile when switching to an unreadable profile', async () => {
    ctx.config.mockResolvedValue({ current: 'old-active', items: [] })
    ctx.item.mockResolvedValue({ id: 'old-active', type: 'remote', name: 'Old' })
    ctx.profile.mockImplementation(async () => ({
      proxies: [{ name: 'old', type: 'http', server: 'old.invalid', port: 8080 }]
    }))
    await getUnifiedProxyCatalog()
    ctx.config.mockResolvedValue({ current: 'new-active', items: [] })
    ctx.item.mockResolvedValue({ id: 'new-active', type: 'remote', name: 'New' })
    ctx.profile.mockRejectedValue(new Error('unavailable'))
    const result = await getUnifiedProxyCatalog()
    expect(
      result.proxies.some((proxy) => proxy.origins.some((origin) => origin.sourceId === '@base'))
    ).toBe(false)
  })
  it('reports a source that cannot be read rather than inventing nodes', async () => {
    ctx.profile.mockImplementation(async (id: string) => {
      if (id === 'two') throw new Error('unavailable')
      return { proxies: [{ name: 'node', type: 'http', server: 'one.invalid', port: 8080 }] }
    })
    const result = await getUnifiedProxyCatalog()
    expect(result.sources.find((source) => source.id === 'second')?.status).toBe('error')
    expect(result.sources.find((source) => source.id === 'second')?.usingSnapshot).not.toBe(true)
    expect(result.proxies).toHaveLength(1)
  })
  it('retains the saved nodes when a source is unavailable on the first catalog load', async () => {
    const state = await ctx.state()
    state.published.sources = [state.published.sources[0]]
    state.published.sources[0].proxies = [
      { name: 'saved', type: 'http', server: 'saved.invalid', port: 8080 }
    ]
    ctx.state.mockResolvedValue(state)
    ctx.profile.mockRejectedValue(new Error('unavailable'))

    const result = await getUnifiedProxyCatalog()
    expect(result.sources.find((source) => source.id === 'first')?.status).toBe('error')
    expect(result.sources.find((source) => source.id === 'first')?.usingSnapshot).toBe(true)
    expect(result.proxies.map((proxy) => proxy.name)).toEqual(['saved'])
    expect(result.proxies[0].origins[0].sourceId).toBe('first')
  })
  it('marks provider-backed snapshots as partial when their nodes are not in the source file', async () => {
    ctx.profile.mockImplementation(async () => ({
      proxies: [],
      'proxy-providers': { provider: { type: 'http' } }
    }))
    const result = await getUnifiedProxyCatalog()
    expect(
      result.sources.filter((source) => source.id !== '@base').map((source) => source.status)
    ).toEqual(['partial', 'partial'])
    expect(result.proxies).toHaveLength(0)
  })
  it('does not report raw nodes as actual provider nodes when provider transforms are configured', async () => {
    const state = await ctx.state()
    state.published.sources[0].mode = 'inline'
    state.published.sources[0].providerOptions = { override: { 'dialer-proxy': 'other' } }
    ctx.state.mockResolvedValue(state)
    const result = await getUnifiedProxyCatalog()
    expect(result.sources.find((source) => source.id === 'first')?.status).toBe('partial')
    expect(
      result.proxies.flatMap((proxy) => proxy.origins.map((origin) => origin.sourceId))
    ).not.toContain('first')
  })
  it('indexes only nodes allowed by a source type exclusion', async () => {
    const state = await ctx.state()
    state.published.sources = [state.published.sources[0]]
    state.published.sources[0].mode = 'inline'
    state.published.sources[0].providerOptions = { 'exclude-type': 'SS' }
    ctx.state.mockResolvedValue(state)
    ctx.profile.mockResolvedValue({
      proxies: [
        { name: 'http', type: 'http', server: 'one.invalid', port: 8080 },
        {
          name: 'ss',
          type: 'ss',
          server: 'two.invalid',
          port: 443,
          cipher: 'aes-128-gcm',
          password: 'x'
        }
      ]
    })
    const result = await getUnifiedProxyCatalog()
    expect(result.sources.find((source) => source.id === 'first')?.status).toBe('ready')
    expect(result.proxies.map((proxy) => proxy.name)).toEqual(['http'])
  })
  it('applies plain-text source filters to the prefixed names used by the core', async () => {
    const state = await ctx.state()
    state.published.sources = [state.published.sources[0]]
    state.published.sources[0].mode = 'inline'
    state.published.sources[0].prefix = 'HK-'
    state.published.sources[0].providerOptions = { filter: 'HK-keep', 'exclude-filter': 'slow' }
    ctx.state.mockResolvedValue(state)
    ctx.profile.mockResolvedValue({
      proxies: [
        { name: 'keep', type: 'http', server: 'one.invalid', port: 8080 },
        { name: 'keep slow', type: 'http', server: 'two.invalid', port: 8080 },
        { name: 'other', type: 'http', server: 'three.invalid', port: 8080 }
      ]
    })
    const result = await getUnifiedProxyCatalog()
    expect(result.sources.find((source) => source.id === 'first')?.status).toBe('ready')
    expect(result.proxies.map((proxy) => proxy.name)).toEqual(['keep'])
  })
  it('does not present distinct same-name source nodes as fully processed', async () => {
    const state = await ctx.state()
    state.published.sources = [state.published.sources[0]]
    state.published.sources[0].mode = 'inline'
    ctx.state.mockResolvedValue(state)
    ctx.profile.mockResolvedValue({
      proxies: [
        { name: 'duplicate', type: 'http', server: 'one.invalid', port: 8080 },
        { name: 'duplicate', type: 'http', server: 'two.invalid', port: 8080 }
      ]
    })
    const result = await getUnifiedProxyCatalog()
    expect(result.sources.find((source) => source.id === 'first')?.status).toBe('partial')
    expect(result.proxies).toHaveLength(0)
  })
  it('ignores same-name conflicts removed by the type exclusion', async () => {
    const state = await ctx.state()
    state.published.sources = [state.published.sources[0]]
    state.published.sources[0].mode = 'inline'
    state.published.sources[0].providerOptions = { 'exclude-type': 'ss' }
    ctx.state.mockResolvedValue(state)
    ctx.profile.mockResolvedValue({
      proxies: [
        { name: 'same', type: 'ss', server: 'one.invalid', port: 443 },
        { name: 'same', type: 'http', server: 'two.invalid', port: 8080 }
      ]
    })
    const result = await getUnifiedProxyCatalog()
    expect(result.sources.find((source) => source.id === 'first')?.status).toBe('ready')
    expect(result.proxies.map((proxy) => proxy.name)).toEqual(['same'])
  })
  it('reports empty or malformed source snapshots as failures', async () => {
    ctx.profile.mockImplementation(async (id: string) => ({
      proxies:
        id === 'one' ? [] : [{ name: 'ok', type: 'http', server: 'x.invalid', port: 8080 }, null]
    }))
    const result = await getUnifiedProxyCatalog()
    expect(
      result.sources.filter((source) => source.id !== '@base').map((source) => source.status)
    ).toEqual(['error', 'error'])
    expect(result.proxies).toHaveLength(0)
  })
  it('does not discard previously measured locations when a source is unavailable', async () => {
    const file = path.join(ctx.dir, 'proxy-catalog.json')
    const first = await getUnifiedProxyCatalog()
    const metadata = JSON.parse(await readFile(file, 'utf8'))
    metadata.locations[first.proxies[0].id] = { country: 'JP', checkedAt: 100 }
    await writeFile(file, JSON.stringify(metadata))
    ctx.profile.mockRejectedValue(new Error('unavailable'))
    await getUnifiedProxyCatalog()
    expect((await getUnifiedProxyCatalog()).proxies).toHaveLength(1)
    const after = JSON.parse(await readFile(file, 'utf8'))
    expect(after.locations[first.proxies[0].id].country).toBe('JP')
  })
  it('records only valid locations for nodes still present and does not replace newer measurements', async () => {
    const first = await getUnifiedProxyCatalog()
    const id = first.proxies[0].id
    await recordMeasuredLocations({
      [id]: { country: 'JP', checkedAt: 200 },
      missing: { country: 'US', checkedAt: 200 }
    })
    await recordMeasuredLocations({ [id]: { country: 'SG', checkedAt: 100 } })
    expect((await getUnifiedProxyCatalog()).proxies[0].location).toEqual({
      country: 'JP',
      checkedAt: 200
    })
    ctx.profile.mockImplementation(async () => ({
      proxies: [{ name: 'new', type: 'http', server: 'different.invalid', port: 8080 }]
    }))
    await recordMeasuredLocations({ [id]: { country: 'US', checkedAt: 300 } })
    const next = await getUnifiedProxyCatalog()
    expect(next.proxies[0].id).not.toBe(id)
    expect(next.proxies[0].location).toBeUndefined()
  })
  it('restores measured locations from the shared cache when the catalog is first created', async () => {
    const first = await getUnifiedProxyCatalog()
    const id = first.proxies[0].id
    const main = path.join(ctx.dir, 'proxy-catalog.json')
    const { identityKey } = JSON.parse(await readFile(main, 'utf8'))
    await writeFile(
      path.join(ctx.dir, 'proxy-location-cache.json'),
      JSON.stringify({ identityKey, locations: { [id]: { country: 'JP', checkedAt: 200 } } })
    )
    await rm(main)
    const restored = await getUnifiedProxyCatalog()
    expect(restored.proxies[0].id).toBe(id)
    expect(restored.proxies[0].location).toEqual({ country: 'JP', checkedAt: 200 })
  })
  it('ignores mismatched cache identities and keeps the newest valid measurement', async () => {
    const first = await getUnifiedProxyCatalog()
    const id = first.proxies[0].id
    const main = path.join(ctx.dir, 'proxy-catalog.json')
    const { identityKey } = JSON.parse(await readFile(main, 'utf8'))
    const sidecar = path.join(ctx.dir, 'proxy-location-cache.json')
    await writeFile(
      sidecar,
      JSON.stringify({
        identityKey: 'f'.repeat(64),
        locations: { [id]: { country: 'US', checkedAt: 300 } }
      })
    )
    expect((await getUnifiedProxyCatalog()).proxies[0].location).toBeUndefined()
    await recordMeasuredLocations({ [id]: { country: 'JP', checkedAt: 200 } })
    await writeFile(
      sidecar,
      JSON.stringify({ identityKey, locations: { [id]: { country: 'SG', checkedAt: 300 } } })
    )
    expect((await getUnifiedProxyCatalog()).proxies[0].location).toEqual({
      country: 'SG',
      checkedAt: 300
    })
    await recordMeasuredLocations({ [id]: { country: 'US', checkedAt: 400 } })
    expect((await getUnifiedProxyCatalog()).proxies[0].location).toEqual({
      country: 'US',
      checkedAt: 400
    })
  })
  it('groups by measured country and marks failed rechecks without discarding the previous location', async () => {
    const first = await getUnifiedProxyCatalog()
    const id = first.proxies[0].id
    await recordMeasuredLocations({ [id]: { country: 'JP', checkedAt: 200 } })
    await recordLocationFailures([id])
    const result = await getUnifiedProxyCatalog()
    expect(result.proxies[0].location).toEqual({ country: 'JP', checkedAt: 200 })
    expect(result.proxies[0].locationStatus).toBe('failed')
    expect(result.groups).toEqual([{ country: 'JP', proxyIds: [id] }])
    await recordMeasuredLocations({ [id]: { country: 'SG', checkedAt: 300 } })
    expect((await getUnifiedProxyCatalog()).proxies[0].locationStatus).toBe('ready')
  })
})

describe.skipIf(!process.env.MIHOMO_EXECUTABLE)(
  'location integration with an isolated core',
  () => {
    it('measures a test proxy and records its observed exit country', async () => {
      const executable = process.env.MIHOMO_EXECUTABLE
      if (!executable) throw new Error('Mihomo executable is missing')
      let forwarded = 0
      const server = createServer((_request, response) => {
        forwarded++
        response.writeHead(200, { 'Content-Type': 'application/json' })
        response.end(JSON.stringify({ ip: '203.0.113.7', country_code: 'JP' }))
      })
      server.on('connect', (_request, socket) => {
        forwarded++
        socket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
        socket.once('data', () => {
          const body = JSON.stringify({ ip: '203.0.113.7', country_code: 'JP' })
          socket.end(
            `HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`
          )
        })
      })
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
      try {
        const port = (server.address() as AddressInfo).port
        ctx.profile.mockImplementation(async (id: string) => ({
          proxies: [{ name: id, type: 'http', server: '127.0.0.1', port }]
        }))
        let probeError: unknown
        const refresh = createProxyLocationRefresher({
          catalog: getUnifiedProxyCatalog,
          targets: getCatalogProbeTargets,
          record: recordMeasuredLocations,
          probe: async (definition, signal) => {
            try {
              return await probeProxyExit({
                executable,
                proxy: definition,
                endpoint: `http://127.0.0.1:${port}/location`,
                signal
              })
            } catch (error) {
              probeError = error
              throw error
            }
          },
          now: Date.now
        })
        const summary = await refresh()
        if (probeError) throw probeError
        expect(summary).toEqual({ checked: 1, failed: 0 })
        const result = await getUnifiedProxyCatalog()
        expect(result.proxies).toHaveLength(1)
        expect(result.proxies[0].location?.country).toBe('JP')
        expect(forwarded).toBeGreaterThan(0)
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()))
      }
    }, 20000)
  }
)
