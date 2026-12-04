import { mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parse } from '../utils/yaml'
const state = vi.hoisted(() => ({
  dir: '',
  bundle: process.env.SUBSTORE_BUNDLE || '',
  usingSnapshot: false,
  definition: {
    name: 'Original name',
    type: 'ss',
    server: 'example.invalid',
    port: 443,
    cipher: 'aes-128-gcm',
    password: 'example'
  } as Record<string, unknown>
}))
vi.mock('electron', () => ({
  app: { getPath: () => state.dir },
  dialog: {
    showSaveDialog: async () => ({ canceled: false, filePath: path.join(state.dir, 'out') })
  }
}))
vi.mock('../utils/dirs', () => ({ mihomoWorkDir: () => path.dirname(state.bundle) }))
vi.mock('./source-catalog', () => ({
  getUnifiedProxyCatalog: async () => ({
    sources: [
      {
        id: 'source',
        name: 'Source',
        status: state.usingSnapshot ? 'error' : 'ready',
        ...(state.usingSnapshot ? { usingSnapshot: true } : {})
      }
    ],
    proxies: [{ id: 'node', name: 'Clean name' }]
  }),
  getCatalogProbeTargets: async () => [
    {
      id: 'node',
      definition: state.definition
    }
  ]
}))
import { exportUnifiedProxies } from './unified-export'

beforeEach(async () => {
  state.dir = await mkdtemp(path.join(os.tmpdir(), 'clash-export-test-'))
  state.usingSnapshot = false
  state.definition = {
    name: 'Original name',
    type: 'ss',
    server: 'example.invalid',
    port: 443,
    cipher: 'aes-128-gcm',
    password: 'example'
  }
})
afterEach(async () => {
  await rm(state.dir, { recursive: true, force: true })
})

const suite = state.bundle ? describe : describe.skip
suite('unified export with the installed converter', () => {
  it('exports and reimports a TCP-only SOCKS5 node without changing authentication', async () => {
    state.definition = {
      name: 'Original name',
      type: 'socks5',
      server: 'example.invalid',
      port: 1080,
      username: 'user',
      password: 'example',
      udp: false
    }
    await exportUnifiedProxies('sing-box')
    const file = await readFile(path.join(state.dir, 'out'), 'utf8')
    const { normalizeSubscriptionInput } = await import('./subscription-format')
    const restored = await normalizeSubscriptionInput(file, 100, async () => {
      throw new Error('Unexpected external conversion')
    })
    expect((parse(restored.data) as { proxies: unknown[] }).proxies).toEqual([
      { ...state.definition, name: 'Clean name' }
    ])
  }, 20000)
  it('marks exports that contain the last available source snapshot', async () => {
    state.usingSnapshot = true
    const result = await exportUnifiedProxies('JSON')
    expect(result.usedSavedSnapshot).toBe(true)
    expect(await readFile(path.join(state.dir, 'out'), 'utf8')).toContain('Clean name')
  }, 20000)
  it('writes a converted Mihomo node list with the unified name', async () => {
    await exportUnifiedProxies('ClashMeta')
    const result = parse(await readFile(path.join(state.dir, 'out'), 'utf8')) as {
      proxies: Array<{ name: string; server: string }>
    }
    expect(result.proxies).toHaveLength(1)
    expect(result.proxies[0]).toMatchObject({ name: 'Clean name', server: 'example.invalid' })
  }, 20000)

  it('writes a share-link export for the same unified node', async () => {
    await exportUnifiedProxies('URI')
    expect(await readFile(path.join(state.dir, 'out'), 'utf8')).toContain('ss://')
  }, 20000)

  it('exports and imports the unified VLESS REALITY node without changing its settings', async () => {
    state.definition = {
      name: 'Original name',
      type: 'vless',
      server: 'example.invalid',
      port: 443,
      uuid: '00000000-0000-4000-8000-000000000000',
      udp: true,
      tls: true,
      servername: 'tls.example.invalid',
      'client-fingerprint': 'chrome',
      'reality-opts': { 'public-key': 'example', 'short-id': '0123' }
    }
    await exportUnifiedProxies('sing-box')
    const file = await readFile(path.join(state.dir, 'out'), 'utf8')
    const { normalizeSubscriptionInput } = await import('./subscription-format')
    const restored = await normalizeSubscriptionInput(file, 100, async () => {
      throw new Error('Unexpected external conversion')
    })
    expect((parse(restored.data) as { proxies: unknown[] }).proxies[0]).toMatchObject({
      ...state.definition,
      name: 'Clean name',
      'packet-encoding': 'xudp'
    })
  }, 20000)
  it('exports and reimports a unified Shadowsocks obfs node with its host intact', async () => {
    state.definition = {
      name: 'Original name',
      type: 'ss',
      server: 'example.invalid',
      port: 443,
      cipher: 'chacha20-ietf-poly1305',
      password: 'example',
      udp: true,
      plugin: 'obfs',
      'plugin-opts': { mode: 'tls', host: 'front.example' }
    }
    await exportUnifiedProxies('sing-box')
    const file = await readFile(path.join(state.dir, 'out'), 'utf8')
    const { normalizeSubscriptionInput } = await import('./subscription-format')
    const restored = await normalizeSubscriptionInput(file, 100, async () => {
      throw new Error('Unexpected external conversion')
    })
    expect((parse(restored.data) as { proxies: unknown[] }).proxies).toEqual([
      { ...state.definition, name: 'Clean name' }
    ])
  }, 20000)
  it('exports and reimports a Hysteria2 node with its port hopping settings', async () => {
    state.definition = {
      name: 'Original name',
      type: 'hysteria2',
      server: 'example.invalid',
      port: 443,
      ports: '10000-10100',
      up: 300,
      down: 300,
      password: 'example',
      obfs: 'salamander',
      'obfs-password': 'obfs-example',
      sni: 'front.example'
    }
    await exportUnifiedProxies('sing-box')
    const file = await readFile(path.join(state.dir, 'out'), 'utf8')
    const { normalizeSubscriptionInput } = await import('./subscription-format')
    const restored = await normalizeSubscriptionInput(file, 100, async () => {
      throw new Error('Unexpected external conversion')
    })
    const { port: _ignoredPort, ...usedOptions } = state.definition
    expect((parse(restored.data) as { proxies: unknown[] }).proxies).toEqual([
      { ...usedOptions, name: 'Clean name', udp: true, 'hop-interval': 30 }
    ])
  }, 20000)
  it('exports and reimports a VMess node with its UDP settings', async () => {
    state.definition = {
      name: 'Original name',
      type: 'vmess',
      server: 'example.invalid',
      port: 443,
      uuid: '00000000-0000-4000-8000-000000000000',
      cipher: 'auto',
      alterId: 0,
      udp: true
    }
    await exportUnifiedProxies('sing-box')
    const file = await readFile(path.join(state.dir, 'out'), 'utf8')
    const { normalizeSubscriptionInput } = await import('./subscription-format')
    const restored = await normalizeSubscriptionInput(file, 100, async () => {
      throw new Error('Unexpected external conversion')
    })
    expect((parse(restored.data) as { proxies: unknown[] }).proxies).toEqual([
      { ...state.definition, name: 'Clean name', 'packet-encoding': '' }
    ])
  }, 20000)
})
