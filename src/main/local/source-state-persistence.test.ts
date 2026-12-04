import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { defaultLocalDraft } from '../../shared/local-config'
import { parse } from '../utils/yaml'

const ctx = vi.hoisted(() => ({ dir: '', check: vi.fn(), reload: vi.fn() }))
vi.mock('electron', () => ({ BrowserWindow: { getAllWindows: () => [] } }))
vi.mock('../utils/dirs', () => ({
  profilePath: (id: string) => path.join(ctx.dir, `${id}.yaml`),
  localConfigPath: () => path.join(ctx.dir, 'legacy.yaml'),
  localOutputPath: () => path.join(ctx.dir, 'output.yaml'),
  mihomoWorkConfigPath: () => path.join(ctx.dir, 'work.yaml'),
  mihomoWorkDir: () => ctx.dir
}))
vi.mock('../config/profile', () => ({
  getProfileConfig: vi.fn(async () => ({ current: 'local', items: [] })),
  getProfileItem: vi.fn(async () => ({ id: 'local', type: 'local' }))
}))
vi.mock('../config/controledMihomo', () => ({
  getControledMihomoConfig: vi.fn(async () => ({})),
  writeLocalSharedConfig: vi.fn()
}))
vi.mock('../config/app', () => ({ getAppConfig: vi.fn(async () => ({ core: 'mihomo' })) }))
vi.mock('../core/manager', () => ({ checkProfileConfig: ctx.check }))
vi.mock('../core/mihomoApi', () => ({ mihomoHotReloadConfig: ctx.reload }))
vi.mock('./subscriptions', () => ({
  resolveLocalDraft: vi.fn(async (draft) => structuredClone(draft))
}))
import { commitLocalState, getLocalState, importLocalProfileContent, saveLocalState } from './store'

describe('local source state persistence', () => {
  beforeEach(async () => {
    ctx.dir = await mkdtemp(path.join(os.tmpdir(), 'clash-state-test-'))
    ctx.check.mockReset().mockResolvedValue(undefined)
    ctx.reload.mockReset().mockResolvedValue(undefined)
  })
  afterEach(async () => {
    await rm(ctx.dir, { recursive: true, force: true })
  })
  it('retains source metadata and separates draft from published configuration after restart', async () => {
    const draft = defaultLocalDraft()
    draft.sources = [
      {
        id: 'src-1',
        name: 'source',
        profileId: 'remote-1',
        mode: 'extract',
        prefix: '',
        interval: 3600,
        proxies: [
          {
            name: 'Node',
            type: 'ss',
            server: 'test.invalid',
            port: 443,
            password: 'test',
            cipher: 'aes-128-gcm'
          }
        ]
      }
    ]
    const published = structuredClone(draft)
    draft.modules.rules = '- MATCH,DIRECT\n'
    const state = { version: 2 as const, revision: 8, draft, published }
    await saveLocalState(state)
    const restored = await getLocalState()
    expect(restored.revision).toBe(8)
    expect(restored.draft.sources[0].profileId).toBe('remote-1')
    expect(restored.draft.modules.rules).toBe(draft.modules.rules)
    expect(restored.published.modules.rules).toBe(published.modules.rules)
    const active = parse(await readFile(path.join(ctx.dir, 'local.yaml'), 'utf8')) as {
      rules: string[]
    }
    expect(active.rules).toEqual(['MATCH,PROXY'])
  })
  it('honors changes made directly to the profile after saving metadata', async () => {
    const draft = defaultLocalDraft()
    await saveLocalState({ version: 2, revision: 1, draft, published: structuredClone(draft) })
    const external = 'proxies: []\nproxy-groups: []\nrules:\n  - MATCH,DIRECT\n'
    await writeFile(path.join(ctx.dir, 'local.yaml'), external)
    const restored = await getLocalState()
    expect(parse(restored.published.modules.rules) as string[]).toEqual(['MATCH,DIRECT'])
  })
  it('does not silently discard linked sources when the generated profile is edited externally', async () => {
    const draft = defaultLocalDraft()
    draft.sources = [
      {
        id: 'src-1',
        name: 'source',
        profileId: 'remote-1',
        mode: 'extract',
        prefix: '',
        interval: 0,
        proxies: [{ name: 'node', type: 'http', server: 'example.invalid', port: 8080 }]
      }
    ]
    await saveLocalState({ version: 2, revision: 1, draft, published: structuredClone(draft) })
    const external = 'proxies: []\nproxy-groups: []\nrules: [MATCH,DIRECT]\n'
    await writeFile(path.join(ctx.dir, 'local.yaml'), external)
    await expect(getLocalState()).rejects.toThrow('changed outside')
    expect(await readFile(path.join(ctx.dir, 'local.yaml'), 'utf8')).toBe(external)
  })
  it('retains source metadata when an externally modified profile is invalid YAML', async () => {
    const draft = defaultLocalDraft()
    draft.sources = [
      {
        id: 'src-1',
        name: 'source',
        mode: 'extract',
        prefix: '',
        interval: 0,
        proxies: [{ name: 'node', type: 'http', server: 'example.invalid', port: 8080 }]
      }
    ]
    await saveLocalState({ version: 2, revision: 1, draft, published: structuredClone(draft) })
    await writeFile(path.join(ctx.dir, 'local.yaml'), 'proxies: [')
    await expect(getLocalState()).rejects.toThrow('changed outside')
    expect(await readFile(path.join(ctx.dir, 'local.yaml'), 'utf8')).toBe('proxies: [')
  })
  it('retains linked sources if the generated profile is removed externally', async () => {
    const draft = defaultLocalDraft()
    draft.sources = [
      {
        id: 'src-1',
        name: 'source',
        mode: 'extract',
        prefix: '',
        interval: 0,
        proxies: [{ name: 'node', type: 'http', server: 'example.invalid', port: 8080 }]
      }
    ]
    await saveLocalState({ version: 2, revision: 1, draft, published: structuredClone(draft) })
    await rm(path.join(ctx.dir, 'local.yaml'))
    await expect(getLocalState()).rejects.toThrow('changed outside')
  })
  it('keeps linked sources and their group references when the original base file changes', async () => {
    const draft = defaultLocalDraft()
    draft.sources = [
      {
        id: 'src-1',
        name: 'source',
        profileId: 'remote-1',
        mode: 'extract',
        prefix: '[src]',
        interval: 0,
        proxies: [{ name: 'node', type: 'http', server: 'example.invalid', port: 8080 }]
      }
    ]
    draft.modules['proxy-groups'] =
      '- {name: PROXY, type: select, proxies: [DIRECT, "[src]node"]}\n'
    await saveLocalState({ version: 2, revision: 1, draft, published: structuredClone(draft) })
    await importLocalProfileContent(
      'proxies: []\nproxy-groups:\n  - {name: PROXY, type: select, proxies: [DIRECT]}\nrules:\n  - MATCH,PROXY\n',
      { preserveSources: true }
    )
    const next = await getLocalState()
    expect(next.published.sources[0].id).toBe('src-1')
    const groups = parse(next.published.modules['proxy-groups']) as Array<{ proxies: string[] }>
    expect(groups[0].proxies).toContain('[src]node')
  })
  it('keeps linked sources without duplicating them when editing generated configuration', async () => {
    const draft = defaultLocalDraft()
    draft.sources = [
      {
        id: 'src-1',
        name: 'source',
        profileId: 'remote-1',
        mode: 'extract',
        prefix: '[src]',
        interval: 0,
        proxies: [{ name: 'node', type: 'http', server: 'example.invalid', port: 8080 }]
      }
    ]
    await saveLocalState({ version: 2, revision: 1, draft, published: structuredClone(draft) })
    const generated = await readFile(path.join(ctx.dir, 'local.yaml'), 'utf8')
    await importLocalProfileContent(generated, { preserveSources: true })
    const restored = await getLocalState()
    expect(restored.published.sources).toHaveLength(1)
    const config = parse(await readFile(path.join(ctx.dir, 'local.yaml'), 'utf8')) as {
      proxies: Array<{ name: string }>
    }
    expect(config.proxies.filter((node) => node.name === '[src]node')).toHaveLength(1)
  })
  it('does not silently rewrite nodes controlled by a linked source', async () => {
    const draft = defaultLocalDraft()
    draft.sources = [
      {
        id: 'src-1',
        name: 'source',
        mode: 'extract',
        prefix: '[src]',
        interval: 0,
        proxies: [{ name: 'node', type: 'http', server: 'example.invalid', port: 8080 }]
      }
    ]
    await saveLocalState({ version: 2, revision: 1, draft, published: structuredClone(draft) })
    const file = path.join(ctx.dir, 'local.yaml')
    const generated = await readFile(file, 'utf8')
    await expect(
      importLocalProfileContent(generated.replace('port: 8080', 'port: 9090'), {
        preserveSources: true
      })
    ).rejects.toThrow('edited in its source')
    expect(await readFile(file, 'utf8')).toBe(generated)
  })
  it('preserves inline providers and group membership without duplicating the provider', async () => {
    const draft = defaultLocalDraft()
    draft.sources = [
      {
        id: 'src-1',
        name: 'source',
        mode: 'inline',
        prefix: '',
        interval: 0,
        proxies: [{ name: 'node', type: 'http', server: 'example.invalid', port: 8080 }]
      }
    ]
    draft.modules['proxy-groups'] =
      '- {name: PROXY, type: select, proxies: [DIRECT], use: [source]}\n'
    await saveLocalState({ version: 2, revision: 1, draft, published: structuredClone(draft) })
    const generated = await readFile(path.join(ctx.dir, 'local.yaml'), 'utf8')
    await importLocalProfileContent(generated, { preserveSources: true })
    const next = await getLocalState()
    expect(next.published.sources).toHaveLength(1)
    expect(
      (parse(next.published.modules['proxy-groups']) as Array<{ use: string[] }>)[0].use
    ).toContain('source')
  })
  it('retains the original configuration if engine validation rejects an update', async () => {
    const draft = defaultLocalDraft()
    const before = { version: 2 as const, revision: 1, draft, published: structuredClone(draft) }
    await saveLocalState(before)
    const original = await readFile(path.join(ctx.dir, 'local.yaml'), 'utf8')
    const next = structuredClone(before)
    next.revision = 2
    next.published.modules.rules = '- MATCH,DIRECT\n'
    ctx.check.mockRejectedValueOnce(new Error('invalid candidate'))
    const result = await commitLocalState(before, next)
    expect(result.errors.join(' ')).toContain('invalid candidate')
    expect(await readFile(path.join(ctx.dir, 'local.yaml'), 'utf8')).toBe(original)
    expect((await getLocalState()).revision).toBe(1)
    expect(ctx.reload).not.toHaveBeenCalled()
  })
  it('restores both metadata and configuration when applying an update fails', async () => {
    const draft = defaultLocalDraft()
    const before = { version: 2 as const, revision: 1, draft, published: structuredClone(draft) }
    await saveLocalState(before)
    const original = await readFile(path.join(ctx.dir, 'local.yaml'), 'utf8')
    const next = structuredClone(before)
    next.revision = 2
    next.published.modules.rules = '- MATCH,DIRECT\n'
    ctx.reload.mockRejectedValueOnce(new Error('reload failed'))
    const result = await commitLocalState(before, next)
    expect(result.errors.join(' ')).toContain('reload failed')
    expect(await readFile(path.join(ctx.dir, 'local.yaml'), 'utf8')).toBe(original)
    expect((await getLocalState()).revision).toBe(1)
    expect(ctx.reload).toHaveBeenCalledTimes(2)
  })
})
