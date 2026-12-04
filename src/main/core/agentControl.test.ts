import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  agentControlInfoPath,
  removeAgentControlInfoIfOwned,
  startAgentControlServer
} from './agentControl'

describe('agentControlServer', () => {
  const cleanups: Array<() => Promise<void>> = []

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()
      if (fn) await fn()
    }
  })

  async function setupServer() {
    const dir = await mkdtemp(path.join(tmpdir(), 'clash-neo-agent-ctrl-'))
    const state = {
      appConfig: { language: 'en-US', useHotReloadProfile: true } as Record<string, unknown>,
      mihomoConfig: { mode: 'rule', 'mixed-port': 7890 } as Record<string, unknown>,
      profiles: [] as Array<Record<string, unknown>>,
      currentProfile: 'default',
      profileStrs: new Map<string, string>(),
      overrides: [] as Array<Record<string, unknown>>,
      overrideContents: new Map<string, string>(),
      localNodes: [] as Array<Record<string, unknown>>,
      localRules: [] as string[],
      selected: { group: 'Proxy', proxy: 'HK-01' }
    }
    const broadcasts: string[][] = []
    const hotReloadMock = vi.fn(async () => {})
    const restartMock = vi.fn(async () => {})

    const started = await startAgentControlServer({
      version: '1.2.3',
      dataDir: dir,
      token: 'a'.repeat(64),
      broadcastUiSync: (events) => broadcasts.push([...events]),
      handlers: {
        getAppConfig: () => state.appConfig,
        patchAppConfig: (patch: unknown) => {
          Object.assign(state.appConfig, patch as Record<string, unknown>)
        },
        getControledMihomoConfig: () => state.mihomoConfig,
        patchControledMihomoConfig: (patch: unknown) => {
          Object.assign(state.mihomoConfig, patch as Record<string, unknown>)
        },
        getProfileConfig: () => ({ current: state.currentProfile, items: state.profiles }),
        getProfileItem: (id: unknown) => state.profiles.find((p) => p.id === id),
        addProfileItem: (item: unknown) => {
          const candidate = { id: `src-${state.profiles.length + 1}`, ...(item as object) } as {
            id: string
            file?: string
          }
          state.profiles.push(candidate)
          if (typeof candidate.file === 'string') {
            state.profileStrs.set(candidate.id, candidate.file)
          }
          return candidate
        },
        updateProfileItem: (item: unknown) => {
          const next = item as { id: string }
          const idx = state.profiles.findIndex((p) => p.id === next.id)
          if (idx === -1) throw new Error('Profile not found')
          state.profiles[idx] = next
        },
        removeProfileItem: (id: unknown) => {
          state.profiles = state.profiles.filter((p) => p.id !== id)
        },
        changeCurrentProfile: (id: unknown) => {
          state.currentProfile = String(id)
        },
        getProfileStr: (id: unknown) => state.profileStrs.get(String(id)) ?? '',
        setProfileStr: (id: unknown, content: unknown) => {
          state.profileStrs.set(String(id), String(content))
        },
        getUnifiedProxyCatalog: () => ({ nodes: state.localNodes }),
        getLocalConfig: () => ({ nodes: state.localNodes }),
        createLocalNodes: (nodes: unknown) => {
          state.localNodes.push(...(nodes as Array<Record<string, unknown>>))
        },
        getLocalRulesEditor: () => ({ raw: state.localRules }),
        saveLocalRules: (change: unknown) => {
          const rules = (change as { rules?: string[] }).rules ?? []
          state.localRules = [...rules]
        },
        getOverrideConfig: () => ({ items: state.overrides }),
        getOverrideItem: (id: unknown) => state.overrides.find((o) => o.id === id),
        addOverrideItem: (item: unknown) => {
          const entry = {
            id: `ov-${state.overrides.length + 1}`,
            ext: 'yaml',
            ...(item as object)
          } as { id: string; file?: string }
          state.overrides.push(entry)
          if (typeof entry.file === 'string') state.overrideContents.set(entry.id, entry.file)
        },
        updateOverrideItem: (item: unknown) => {
          const next = item as { id: string }
          const idx = state.overrides.findIndex((o) => o.id === next.id)
          if (idx === -1) throw new Error('Override not found')
          state.overrides[idx] = next
        },
        removeOverrideItem: (id: unknown) => {
          state.overrides = state.overrides.filter((o) => o.id !== id)
        },
        getOverride: (id: unknown) => state.overrideContents.get(String(id)) ?? '',
        setOverride: (id: unknown, _ext: unknown, content: unknown) => {
          state.overrideContents.set(String(id), String(content))
        },
        getPluginConfig: () => ({ items: [] }),
        mihomoGroups: () => [{ name: state.selected.group, now: state.selected.proxy }],
        mihomoChangeProxy: (group: unknown, proxy: unknown) => {
          state.selected = { group: String(group), proxy: String(proxy) }
        },
        getRuntimeConfigStr: () => 'mixed-port: 7890\n',
        mihomoHotReloadConfig: hotReloadMock,
        restartCore: restartMock
      }
    })

    cleanups.push(async () => {
      await started.close()
      await rm(dir, { recursive: true, force: true })
    })

    return { dir, state, broadcasts, hotReloadMock, restartMock, ...started }
  }

  it('requires bearer token auth and cleans up owned discovery metadata on close', async () => {
    const ctx = await setupServer()
    const infoRaw = await readFile(agentControlInfoPath(ctx.dir), 'utf8')
    const parsed = JSON.parse(infoRaw) as { pid: number; baseUrl: string; token: string }
    expect(parsed.pid).toBe(process.pid)
    expect(parsed.baseUrl).toBe(ctx.info.baseUrl)

    const unauth = await fetch(`${ctx.info.baseUrl}/capabilities`)
    expect(unauth.status).toBe(401)

    const authed = await fetch(`${ctx.info.baseUrl}/capabilities`, {
      headers: { Authorization: `Bearer ${ctx.info.token}` }
    })
    expect(authed.status).toBe(200)
    const caps = (await authed.json()) as { invokeChannels: string[]; mcpTools: string[] }
    expect(caps.invokeChannels).toContain('patchAppConfig')
    expect(caps.mcpTools).toContain('add_proxy_source')

    await writeFile(agentControlInfoPath(ctx.dir), JSON.stringify({ pid: process.pid + 99999 }))
    await removeAgentControlInfoIfOwned(ctx.dir, process.pid)
    expect(existsSync(agentControlInfoPath(ctx.dir))).toBe(true)

    await writeAgentControlInfoOrOwn(ctx.dir, process.pid)
    await ctx.close()
    expect(existsSync(agentControlInfoPath(ctx.dir))).toBe(false)
  })

  async function writeAgentControlInfoOrOwn(dir: string, pid: number): Promise<void> {
    await writeFile(agentControlInfoPath(dir), JSON.stringify({ pid }))
  }

  it('hot-patches config, adds remote and disk proxy sources, reloads core, and broadcasts UI sync', async () => {
    const ctx = await setupServer()
    const headers = {
      Authorization: `Bearer ${ctx.info.token}`,
      'Content-Type': 'application/json'
    }

    const patchAppRes = await fetch(`${ctx.info.baseUrl}/config/app`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ language: 'zh-CN' })
    })
    expect(patchAppRes.status).toBe(200)
    expect(ctx.state.appConfig.language).toBe('zh-CN')
    expect(ctx.broadcasts).toContainEqual(['appConfigUpdated', 'controledMihomoConfigUpdated'])

    const remoteRes = await fetch(`${ctx.info.baseUrl}/sources`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        type: 'remote',
        name: 'Airport A',
        url: 'https://example.com/sub.yaml',
        activate: true
      })
    })
    expect(remoteRes.status).toBe(201)
    const createdRemote = (await remoteRes.json()) as { id: string; url: string }
    expect(createdRemote.url).toBe('https://example.com/sub.yaml')
    expect(ctx.state.currentProfile).toBe(createdRemote.id)

    const diskSourcePath = path.join(ctx.dir, 'nodes.yaml')
    await writeFile(diskSourcePath, 'proxies:\n  - { name: HK, type: ss }\n', 'utf8')
    const diskRes = await fetch(`${ctx.info.baseUrl}/sources`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ sourcePath: diskSourcePath })
    })
    expect(diskRes.status).toBe(201)
    const createdDisk = (await diskRes.json()) as { id: string; name: string }
    expect(ctx.state.profileStrs.get(createdDisk.id)).toContain('name: HK')

    const overrideRes = await fetch(`${ctx.info.baseUrl}/overrides`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: 'Custom', type: 'local', ext: 'yaml', file: 'rules: []' })
    })
    expect(overrideRes.status).toBe(201)
    expect(ctx.hotReloadMock).toHaveBeenCalled()
  })

  it('serves Streamable MCP tools and generic /invoke calls', async () => {
    const ctx = await setupServer()
    const headers = {
      Authorization: `Bearer ${ctx.info.token}`,
      'Content-Type': 'application/json'
    }

    const initRes = await fetch(`${ctx.info.baseUrl}/mcp`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize' })
    })
    expect(initRes.status).toBe(200)
    const initJson = (await initRes.json()) as { result: { serverInfo: { name: string } } }
    expect(initJson.result.serverInfo.name).toBe('clash-neo-agent-control')

    const callRes = await fetch(`${ctx.info.baseUrl}/mcp`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: {
          name: 'select_proxy',
          arguments: { group: 'Proxy', proxy: 'JP-02' }
        }
      })
    })
    expect(callRes.status).toBe(200)
    expect(ctx.state.selected).toEqual({ group: 'Proxy', proxy: 'JP-02' })

    const invokeRes = await fetch(`${ctx.info.baseUrl}/invoke`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        channel: 'patchControledMihomoConfig',
        args: [{ 'mixed-port': 8899 }]
      })
    })
    expect(invokeRes.status).toBe(200)
    expect(ctx.state.mihomoConfig['mixed-port']).toBe(8899)
  })
})
