import { randomBytes, timingSafeEqual } from 'node:crypto'
import { chmod, readFile, rm } from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import { URL } from 'node:url'
import type { LocalSubscriptionOptions } from '../../shared/local-config'
import { atomicWriteFile } from '../utils/safeFile'

export const AGENT_CONTROL_FILENAME = 'agent-control.json'
const MAX_REQUEST_BYTES = 2 * 1024 * 1024

export type AgentControlHandler = (...args: unknown[]) => unknown | Promise<unknown>

export interface AgentControlInfo {
  pid: number
  app: 'clash-neo'
  version: string
  port: number
  baseUrl: string
  token: string
  dataDir: string
  startedAt: string
  endpoints: string[]
}

export interface AgentControlDeps {
  token: string
  version: string
  dataDir: string
  handlers: Record<string, AgentControlHandler>
  broadcastUiSync: (events: readonly string[]) => void
  readFileText?: (filePath: string) => Promise<string>
}

interface HttpError extends Error {
  statusCode?: number
}

function httpError(statusCode: number, message: string): HttpError {
  const err = new Error(message) as HttpError
  err.statusCode = statusCode
  return err
}

function asObject(value: unknown, message = 'Expected JSON object'): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw httpError(400, message)
  }
  return value as Record<string, unknown>
}

function sendJson(response: http.ServerResponse, status: number, body: unknown): void {
  if (response.headersSent || response.destroyed) return
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  })
  response.end(JSON.stringify(body ?? null))
}

async function readJsonBody(request: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    let done = false
    request.on('data', (chunk: Buffer) => {
      if (done) return
      size += chunk.length
      if (size > MAX_REQUEST_BYTES) {
        done = true
        request.resume()
        reject(httpError(413, 'Request body too large'))
        return
      }
      chunks.push(chunk)
    })
    request.on('error', (error) => {
      if (done) return
      done = true
      reject(error)
    })
    request.on('end', () => {
      if (done) return
      done = true
      const raw = Buffer.concat(chunks).toString('utf8').trim()
      if (!raw) {
        resolve({})
        return
      }
      try {
        resolve(JSON.parse(raw))
      } catch {
        reject(httpError(400, 'Invalid JSON body'))
      }
    })
  })
}

const CHANNEL_UI_EVENTS: Record<string, readonly string[]> = {
  patchAppConfig: ['appConfigUpdated', 'controledMihomoConfigUpdated'],
  resetAppConfig: ['appConfigUpdated'],
  patchControledMihomoConfig: ['controledMihomoConfigUpdated', 'groupsUpdated', 'rulesUpdated'],
  setControlDns: ['appConfigUpdated', 'controledMihomoConfigUpdated'],
  setRoutingRulesDisabled: [
    'appConfigUpdated',
    'controledMihomoConfigUpdated',
    'rulesUpdated',
    'groupsUpdated'
  ],
  setProfileConfig: [
    'profileConfigUpdated',
    'localConfigUpdated',
    'groupsUpdated',
    'rulesUpdated',
    'proxyCatalogUpdated'
  ],
  addProfileItem: [
    'profileConfigUpdated',
    'localConfigUpdated',
    'groupsUpdated',
    'rulesUpdated',
    'proxyCatalogUpdated'
  ],
  updateProfileItem: [
    'profileConfigUpdated',
    'localConfigUpdated',
    'groupsUpdated',
    'rulesUpdated',
    'proxyCatalogUpdated'
  ],
  removeProfileItem: [
    'profileConfigUpdated',
    'localConfigUpdated',
    'groupsUpdated',
    'rulesUpdated',
    'proxyCatalogUpdated'
  ],
  changeCurrentProfile: [
    'profileConfigUpdated',
    'controledMihomoConfigUpdated',
    'localConfigUpdated',
    'groupsUpdated',
    'rulesUpdated',
    'proxyCatalogUpdated'
  ],
  setProfileStr: [
    'profileConfigUpdated',
    'localConfigUpdated',
    'groupsUpdated',
    'rulesUpdated',
    'proxyCatalogUpdated'
  ],
  addOverrideItem: ['overrideConfigUpdated', 'groupsUpdated', 'rulesUpdated'],
  updateOverrideItem: ['overrideConfigUpdated', 'groupsUpdated', 'rulesUpdated'],
  removeOverrideItem: ['overrideConfigUpdated', 'groupsUpdated', 'rulesUpdated'],
  setOverrideConfig: ['overrideConfigUpdated', 'groupsUpdated', 'rulesUpdated'],
  setOverride: ['overrideConfigUpdated', 'groupsUpdated', 'rulesUpdated'],
  createLocalNodes: ['localConfigUpdated', 'groupsUpdated', 'proxyCatalogUpdated'],
  saveLocalNode: ['localConfigUpdated', 'groupsUpdated', 'proxyCatalogUpdated'],
  removeLocalNode: ['localConfigUpdated', 'groupsUpdated', 'proxyCatalogUpdated'],
  createLocalProxyGroup: ['localConfigUpdated', 'groupsUpdated'],
  saveLocalProxyGroup: ['localConfigUpdated', 'groupsUpdated'],
  removeLocalProxyGroup: ['localConfigUpdated', 'groupsUpdated'],
  reorderLocalProxyGroups: ['localConfigUpdated', 'groupsUpdated'],
  saveLocalRules: ['localConfigUpdated', 'rulesUpdated'],
  saveLocalRuleProvider: ['localConfigUpdated', 'rulesUpdated'],
  saveLocalDraft: ['localConfigUpdated'],
  publishLocalConfig: [
    'localConfigUpdated',
    'profileConfigUpdated',
    'controledMihomoConfigUpdated',
    'groupsUpdated',
    'rulesUpdated',
    'proxyCatalogUpdated'
  ],
  refreshLocalSource: [
    'localConfigUpdated',
    'profileConfigUpdated',
    'groupsUpdated',
    'rulesUpdated',
    'proxyCatalogUpdated'
  ],
  removeLocalSource: [
    'localConfigUpdated',
    'profileConfigUpdated',
    'groupsUpdated',
    'rulesUpdated',
    'proxyCatalogUpdated'
  ],
  mihomoChangeProxy: ['groupsUpdated'],
  mihomoUnfixedProxy: ['groupsUpdated'],
  mihomoHotReloadConfig: ['groupsUpdated', 'rulesUpdated', 'controledMihomoConfigUpdated'],
  restartCore: [
    'groupsUpdated',
    'rulesUpdated',
    'controledMihomoConfigUpdated',
    'profileConfigUpdated'
  ],
  installPlugin: ['pluginConfigUpdated', 'profileConfigUpdated'],
  removePlugin: ['pluginConfigUpdated', 'profileConfigUpdated'],
  patchPluginItem: ['pluginConfigUpdated', 'profileConfigUpdated'],
  updatePluginProfile: ['pluginConfigUpdated', 'profileConfigUpdated']
}

const CAPABILITY_ENDPOINTS = [
  'GET /capabilities',
  'GET /state',
  'GET /config/app',
  'PATCH /config/app',
  'GET /config/mihomo',
  'PATCH /config/mihomo',
  'PUT /config/dns',
  'PUT /config/routing-rules',
  'GET /sources',
  'POST /sources',
  'PATCH /sources/:id',
  'DELETE /sources/:id',
  'POST /sources/:id/refresh',
  'POST /sources/:id/activate',
  'GET /sources/:id/content',
  'PUT /sources/:id/content',
  'GET /local',
  'PUT /local/draft',
  'POST /local/nodes',
  'PUT /local/rules',
  'POST /local/publish',
  'GET /overrides',
  'POST /overrides',
  'PATCH /overrides/:id',
  'DELETE /overrides/:id',
  'GET /overrides/:id/content',
  'PUT /overrides/:id/content',
  'GET /proxies',
  'PUT /proxies/select',
  'GET /runtime-config',
  'POST /core/reload',
  'POST /core/restart',
  'POST /invoke',
  'POST /mcp'
] as const

const MCP_TOOLS = [
  {
    name: 'get_state',
    description:
      'Read Clash Neo live state (appConfig, mihomoConfig, profileConfig, overrideConfig, localConfig, groups).',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'patch_app_config',
    description: 'Hot-patch Clash Neo appConfig (config.yaml) and sync live UI.',
    inputSchema: {
      type: 'object',
      properties: { patch: { type: 'object' } },
      required: ['patch']
    }
  },
  {
    name: 'patch_mihomo_config',
    description: 'Hot-patch mihomo runtime settings (ports, mode, dns, tun, etc.) and reload core.',
    inputSchema: {
      type: 'object',
      properties: { patch: { type: 'object' } },
      required: ['patch']
    }
  },
  {
    name: 'add_proxy_source',
    description:
      'Add a remote URL subscription, inline YAML/node links, or local file path as a proxy source; optionally activate.',
    inputSchema: {
      type: 'object',
      properties: {
        type: { type: 'string', enum: ['remote', 'local'] },
        name: { type: 'string' },
        url: { type: 'string' },
        content: { type: 'string' },
        sourcePath: { type: 'string' },
        interval: { type: 'number' },
        autoUpdate: { type: 'boolean' },
        useProxy: { type: 'boolean' },
        activate: { type: 'boolean' },
        sourceOptions: { type: 'object' }
      }
    }
  },
  {
    name: 'update_proxy_source',
    description: 'Update metadata or content of an existing proxy source/profile.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        patch: { type: 'object' },
        content: { type: 'string' },
        sourceOptions: { type: 'object' }
      },
      required: ['id']
    }
  },
  {
    name: 'remove_proxy_source',
    description: 'Remove a proxy source/profile by id and sync UI/core.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id']
    }
  },
  {
    name: 'add_local_nodes',
    description: 'Add outbound proxy nodes into the built-in local configuration and reload.',
    inputSchema: {
      type: 'object',
      properties: { nodes: { type: 'array', items: { type: 'object' } } },
      required: ['nodes']
    }
  },
  {
    name: 'save_local_rules',
    description: 'Replace local routing rules (prepend/append/rules) and hot-reload core.',
    inputSchema: {
      type: 'object',
      properties: {
        change: { type: 'object' },
        expected: { type: 'array', items: { type: 'string' } }
      },
      required: ['change']
    }
  },
  {
    name: 'add_override',
    description: 'Add a JS or YAML override and hot-reload mihomo.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        type: { type: 'string', enum: ['remote', 'local'] },
        ext: { type: 'string', enum: ['js', 'yaml'] },
        url: { type: 'string' },
        file: { type: 'string' },
        global: { type: 'boolean' }
      }
    }
  },
  {
    name: 'select_proxy',
    description: 'Switch the active node inside a proxy group immediately.',
    inputSchema: {
      type: 'object',
      properties: { group: { type: 'string' }, proxy: { type: 'string' } },
      required: ['group', 'proxy']
    }
  },
  {
    name: 'reload_core',
    description: 'Hot-reload or restart the mihomo core immediately.',
    inputSchema: {
      type: 'object',
      properties: { restart: { type: 'boolean' } }
    }
  },
  {
    name: 'invoke_action',
    description: 'Invoke any Clash Neo main handler by channel name with args array.',
    inputSchema: {
      type: 'object',
      properties: {
        channel: { type: 'string' },
        args: { type: 'array' }
      },
      required: ['channel']
    }
  }
] as const

export function agentControlInfoPath(dir: string): string {
  return path.join(dir, AGENT_CONTROL_FILENAME)
}

export async function writeAgentControlInfo(dir: string, info: AgentControlInfo): Promise<void> {
  const filePath = agentControlInfoPath(dir)
  await atomicWriteFile(filePath, `${JSON.stringify(info, null, 2)}\n`, { encoding: 'utf8' })
  if (process.platform !== 'win32') {
    await chmod(filePath, 0o600).catch(() => {})
  }
}

export async function removeAgentControlInfoIfOwned(dir: string, pid: number): Promise<void> {
  const filePath = agentControlInfoPath(dir)
  try {
    const raw = await readFile(filePath, 'utf8')
    const parsed = JSON.parse(raw) as { pid?: unknown }
    if (parsed.pid === pid) {
      await rm(filePath, { force: true })
    }
  } catch {
    // Missing or already replaced discovery file does not need cleanup.
  }
}

export function createAgentControlServer(deps: AgentControlDeps): http.Server {
  if (!/^[a-f0-9]{64}$/i.test(deps.token)) {
    throw new Error('Invalid agent control token')
  }
  const expectedAuth = Buffer.from(`Bearer ${deps.token}`)
  const readFileText = deps.readFileText ?? ((filePath: string) => readFile(filePath, 'utf8'))

  const callHandler = async (channel: string, ...args: unknown[]): Promise<unknown> => {
    if (!Object.hasOwn(deps.handlers, channel) || typeof deps.handlers[channel] !== 'function') {
      throw httpError(404, `Unknown operation: ${channel}`)
    }
    const result = await deps.handlers[channel](...args)
    const events = CHANNEL_UI_EVENTS[channel]
    if (events && events.length > 0) {
      deps.broadcastUiSync(events)
    }
    return result
  }

  const optionalHandler = async (channel: string, ...args: unknown[]): Promise<unknown> => {
    if (!Object.hasOwn(deps.handlers, channel) || typeof deps.handlers[channel] !== 'function') {
      return null
    }
    try {
      return await deps.handlers[channel](...args)
    } catch {
      return null
    }
  }

  const getStateSnapshot = async () => {
    const [
      appConfig,
      mihomoConfig,
      profileConfig,
      overrideConfig,
      pluginConfig,
      localConfig,
      groups
    ] = await Promise.all([
      optionalHandler('getAppConfig'),
      optionalHandler('getControledMihomoConfig'),
      optionalHandler('getProfileConfig'),
      optionalHandler('getOverrideConfig'),
      optionalHandler('getPluginConfig'),
      optionalHandler('getLocalConfig'),
      optionalHandler('mihomoGroups')
    ])
    return {
      app: 'clash-neo',
      version: deps.version,
      dataDir: deps.dataDir,
      appConfig,
      mihomoConfig,
      profileConfig,
      overrideConfig,
      pluginConfig,
      localConfig,
      groups
    }
  }

  const addSource = async (body: Record<string, unknown>): Promise<unknown> => {
    const activate = body.activate === true
    const sourceOptions = body.sourceOptions as LocalSubscriptionOptions | undefined
    const rawContent =
      typeof body.content === 'string'
        ? body.content
        : typeof body.file === 'string'
          ? body.file
          : undefined
    const sourcePath = typeof body.sourcePath === 'string' ? body.sourcePath : undefined
    const explicitType =
      body.type === 'remote' || body.type === 'local'
        ? body.type
        : typeof body.url === 'string' && body.url.trim() !== ''
          ? 'remote'
          : 'local'

    let item: Partial<IProfileItem>
    if (explicitType === 'remote') {
      if (typeof body.url !== 'string' || !body.url.trim()) {
        throw httpError(400, 'Remote source requires a non-empty url')
      }
      item = {
        name: typeof body.name === 'string' ? body.name : undefined,
        type: 'remote',
        url: body.url.trim(),
        useProxy: typeof body.useProxy === 'boolean' ? body.useProxy : true,
        autoUpdate: typeof body.autoUpdate === 'boolean' ? body.autoUpdate : undefined,
        interval: typeof body.interval === 'number' ? body.interval : undefined,
        override: Array.isArray(body.override) ? (body.override as string[]) : undefined
      }
    } else {
      let fileContent = rawContent
      if (fileContent === undefined && sourcePath) {
        fileContent = await readFileText(path.resolve(sourcePath))
      }
      if (typeof fileContent !== 'string' || !fileContent.trim()) {
        throw httpError(400, 'Local source requires non-empty content, file, or sourcePath')
      }
      item = {
        name:
          typeof body.name === 'string' && body.name.trim()
            ? body.name
            : sourcePath
              ? path.basename(sourcePath)
              : 'AI Source',
        type: 'local',
        file: fileContent,
        ...(sourcePath ? { sourcePath: path.resolve(sourcePath) } : {}),
        override: Array.isArray(body.override) ? (body.override as string[]) : undefined
      }
    }

    const created = (await callHandler('addProfileItem', item, sourceOptions)) as
      IProfileItem | undefined
    if (activate && created && typeof created.id === 'string') {
      await callHandler('changeCurrentProfile', created.id)
    }
    return created
  }

  const updateSource = async (id: string, body: Record<string, unknown>): Promise<unknown> => {
    const patch =
      body.patch && typeof body.patch === 'object' && !Array.isArray(body.patch)
        ? (body.patch as Record<string, unknown>)
        : body
    const current = (await callHandler('getProfileItem', id)) as IProfileItem | undefined
    if (!current) throw httpError(404, `Source not found: ${id}`)
    const nextItem: IProfileItem = { ...current, ...patch, id } as IProfileItem
    const sourceOptions = body.sourceOptions as LocalSubscriptionOptions | undefined
    await callHandler('updateProfileItem', nextItem, sourceOptions)
    if (typeof body.content === 'string') {
      await callHandler('setProfileStr', id, body.content)
    }
    return await callHandler('getProfileItem', id)
  }

  const updateOverride = async (id: string, body: Record<string, unknown>): Promise<unknown> => {
    const patch =
      body.patch && typeof body.patch === 'object' && !Array.isArray(body.patch)
        ? (body.patch as Record<string, unknown>)
        : body
    const current = (await callHandler('getOverrideItem', id)) as IOverrideItem | undefined
    if (!current) throw httpError(404, `Override not found: ${id}`)
    const nextItem: IOverrideItem = { ...current, ...patch, id } as IOverrideItem
    await callHandler('updateOverrideItem', nextItem)
    if (typeof body.content === 'string') {
      await callHandler('setOverride', id, nextItem.ext, body.content)
    }
    if (Object.hasOwn(deps.handlers, 'mihomoHotReloadConfig')) {
      await callHandler('mihomoHotReloadConfig')
    }
    return await callHandler('getOverrideItem', id)
  }

  const executeMcpTool = async (name: string, args: Record<string, unknown>): Promise<unknown> => {
    switch (name) {
      case 'get_state':
        return await getStateSnapshot()
      case 'patch_app_config': {
        const patch = asObject(args.patch, 'patch_app_config requires patch object')
        await callHandler('patchAppConfig', patch)
        return await callHandler('getAppConfig')
      }
      case 'patch_mihomo_config': {
        const patch = asObject(args.patch, 'patch_mihomo_config requires patch object')
        await callHandler('patchControledMihomoConfig', patch)
        return await callHandler('getControledMihomoConfig')
      }
      case 'add_proxy_source':
        return await addSource(args)
      case 'update_proxy_source': {
        if (typeof args.id !== 'string' || !args.id) throw httpError(400, 'id is required')
        return await updateSource(args.id, args)
      }
      case 'remove_proxy_source': {
        if (typeof args.id !== 'string' || !args.id) throw httpError(400, 'id is required')
        await callHandler('removeProfileItem', args.id)
        return { ok: true, id: args.id }
      }
      case 'add_local_nodes': {
        if (!Array.isArray(args.nodes)) throw httpError(400, 'nodes array is required')
        await callHandler('createLocalNodes', args.nodes)
        return await callHandler('getLocalConfig')
      }
      case 'save_local_rules': {
        const change = asObject(args.change, 'save_local_rules requires change object')
        let expected = Array.isArray(args.expected) ? args.expected : undefined
        if (!expected) {
          const currentRules = (await optionalHandler('getLocalRulesEditor')) as {
            raw?: string[]
          } | null
          expected = Array.isArray(currentRules?.raw) ? currentRules.raw : []
        }
        await callHandler('saveLocalRules', change, expected)
        return await callHandler('getLocalRulesEditor')
      }
      case 'add_override':
        await callHandler('addOverrideItem', args)
        if (Object.hasOwn(deps.handlers, 'mihomoHotReloadConfig')) {
          await callHandler('mihomoHotReloadConfig')
        }
        return await callHandler('getOverrideConfig')
      case 'select_proxy': {
        if (typeof args.group !== 'string' || typeof args.proxy !== 'string') {
          throw httpError(400, 'select_proxy requires group and proxy strings')
        }
        await callHandler('mihomoChangeProxy', args.group, args.proxy)
        return { ok: true, group: args.group, proxy: args.proxy }
      }
      case 'reload_core':
        if (args.restart === true) {
          await callHandler('restartCore')
        } else {
          await callHandler('mihomoHotReloadConfig')
        }
        return { ok: true }
      case 'invoke_action': {
        if (typeof args.channel !== 'string' || !args.channel) {
          throw httpError(400, 'invoke_action requires channel string')
        }
        const invokeArgs = Array.isArray(args.args) ? args.args : []
        return await callHandler(args.channel, ...invokeArgs)
      }
      default:
        throw httpError(404, `Unknown MCP tool: ${name}`)
    }
  }

  const handleMcpRequest = async (payload: unknown): Promise<{ status: number; body: unknown }> => {
    const rpc = asObject(payload, 'Invalid JSON-RPC payload')
    const id = Object.prototype.hasOwnProperty.call(rpc, 'id') ? rpc.id : null
    const method = typeof rpc.method === 'string' ? rpc.method : ''
    const params =
      rpc.params && typeof rpc.params === 'object' && !Array.isArray(rpc.params)
        ? (rpc.params as Record<string, unknown>)
        : {}

    if (method === 'notifications/initialized') {
      return { status: 202, body: null }
    }
    if (method === 'initialize') {
      return {
        status: 200,
        body: {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: '2025-03-26',
            capabilities: { tools: {} },
            serverInfo: { name: 'clash-neo-agent-control', version: deps.version }
          }
        }
      }
    }
    if (method === 'tools/list') {
      return {
        status: 200,
        body: { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } }
      }
    }
    if (method === 'tools/call') {
      const toolName = typeof params.name === 'string' ? params.name : ''
      const toolArgs =
        params.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments)
          ? (params.arguments as Record<string, unknown>)
          : {}
      try {
        const result = await executeMcpTool(toolName, toolArgs)
        return {
          status: 200,
          body: {
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: JSON.stringify(result ?? { ok: true }, null, 2) }]
            }
          }
        }
      } catch (error) {
        return {
          status: 200,
          body: {
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [
                {
                  type: 'text',
                  text: error instanceof Error ? error.message : 'Tool execution failed'
                }
              ]
            }
          }
        }
      }
    }
    return {
      status: 200,
      body: {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${method}` }
      }
    }
  }

  return http.createServer(async (request, response) => {
    const authHeader = Buffer.from(request.headers.authorization || '', 'utf8')
    if (authHeader.length !== expectedAuth.length || !timingSafeEqual(authHeader, expectedAuth)) {
      sendJson(response, 401, { error: 'Unauthorized' })
      request.resume()
      return
    }

    const method = (request.method || 'GET').toUpperCase()
    const parsedUrl = new URL(request.url || '/', 'http://127.0.0.1')
    const pathname = parsedUrl.pathname

    try {
      if (method === 'GET' && pathname === '/capabilities') {
        sendJson(response, 200, {
          app: 'clash-neo',
          version: deps.version,
          dataDir: deps.dataDir,
          endpoints: CAPABILITY_ENDPOINTS,
          mcpTools: MCP_TOOLS.map((tool) => tool.name),
          invokeChannels: Object.keys(deps.handlers).sort()
        })
        return
      }

      if (method === 'GET' && pathname === '/state') {
        sendJson(response, 200, await getStateSnapshot())
        return
      }

      if (method === 'GET' && pathname === '/config/app') {
        sendJson(response, 200, await callHandler('getAppConfig'))
        return
      }
      if (method === 'PATCH' && pathname === '/config/app') {
        const body = asObject(await readJsonBody(request))
        await callHandler('patchAppConfig', body)
        sendJson(response, 200, await callHandler('getAppConfig'))
        return
      }

      if (method === 'GET' && pathname === '/config/mihomo') {
        sendJson(response, 200, await callHandler('getControledMihomoConfig'))
        return
      }
      if (method === 'PATCH' && pathname === '/config/mihomo') {
        const body = asObject(await readJsonBody(request))
        await callHandler('patchControledMihomoConfig', body)
        sendJson(response, 200, await callHandler('getControledMihomoConfig'))
        return
      }

      if (method === 'PUT' && pathname === '/config/dns') {
        const body = asObject(await readJsonBody(request))
        if (typeof body.enabled !== 'boolean') {
          throw httpError(400, 'Expected { enabled: boolean }')
        }
        await callHandler('setControlDns', body.enabled)
        sendJson(response, 200, await callHandler('getAppConfig'))
        return
      }

      if (method === 'PUT' && pathname === '/config/routing-rules') {
        const body = asObject(await readJsonBody(request))
        if (typeof body.disabled !== 'boolean') {
          throw httpError(400, 'Expected { disabled: boolean }')
        }
        await callHandler('setRoutingRulesDisabled', body.disabled)
        sendJson(response, 200, await callHandler('getAppConfig'))
        return
      }

      if (method === 'GET' && pathname === '/sources') {
        const profileConfig = asObject(await callHandler('getProfileConfig'))
        const catalog = await optionalHandler('getUnifiedProxyCatalog')
        sendJson(response, 200, { ...profileConfig, catalog })
        return
      }
      if (method === 'POST' && pathname === '/sources') {
        const body = asObject(await readJsonBody(request))
        const created = await addSource(body)
        sendJson(response, 201, created)
        return
      }

      const sourceMatch = pathname.match(/^\/sources\/([^/]+)(?:\/(refresh|activate|content))?$/)
      if (sourceMatch) {
        const sourceId = decodeURIComponent(sourceMatch[1])
        const action = sourceMatch[2]
        if (!action && method === 'PATCH') {
          const body = asObject(await readJsonBody(request))
          sendJson(response, 200, await updateSource(sourceId, body))
          return
        }
        if (!action && method === 'DELETE') {
          await callHandler('removeProfileItem', sourceId)
          sendJson(response, 200, { ok: true, id: sourceId })
          return
        }
        if (action === 'refresh' && method === 'POST') {
          const current = await callHandler('getProfileItem', sourceId)
          if (!current) throw httpError(404, `Source not found: ${sourceId}`)
          const refreshed = await callHandler('addProfileItem', current)
          sendJson(response, 200, refreshed)
          return
        }
        if (action === 'activate' && method === 'POST') {
          await callHandler('changeCurrentProfile', sourceId)
          sendJson(response, 200, { ok: true, current: sourceId })
          return
        }
        if (action === 'content' && method === 'GET') {
          const content = await callHandler('getProfileStr', sourceId)
          sendJson(response, 200, { id: sourceId, content })
          return
        }
        if (action === 'content' && method === 'PUT') {
          const body = asObject(await readJsonBody(request))
          if (typeof body.content !== 'string') {
            throw httpError(400, 'Expected { content: string }')
          }
          await callHandler('setProfileStr', sourceId, body.content)
          sendJson(response, 200, { ok: true, id: sourceId })
          return
        }
      }

      if (method === 'GET' && pathname === '/local') {
        const [config, preview, rules] = await Promise.all([
          callHandler('getLocalConfig'),
          optionalHandler('previewLocalConfig'),
          optionalHandler('getLocalRulesEditor')
        ])
        sendJson(response, 200, { config, preview, rules })
        return
      }
      if (method === 'PUT' && pathname === '/local/draft') {
        const body = asObject(await readJsonBody(request))
        sendJson(response, 200, await callHandler('saveLocalDraft', body))
        return
      }
      if (method === 'POST' && pathname === '/local/nodes') {
        const body = asObject(await readJsonBody(request))
        if (!Array.isArray(body.nodes)) {
          throw httpError(400, 'Expected { nodes: object[] }')
        }
        await callHandler('createLocalNodes', body.nodes)
        sendJson(response, 200, await callHandler('getLocalConfig'))
        return
      }
      if (method === 'PUT' && pathname === '/local/rules') {
        const body = asObject(await readJsonBody(request))
        const change =
          body.change && typeof body.change === 'object' && !Array.isArray(body.change)
            ? body.change
            : body
        let expected = Array.isArray(body.expected) ? body.expected : undefined
        if (!expected) {
          const editor = (await optionalHandler('getLocalRulesEditor')) as { raw?: string[] } | null
          expected = Array.isArray(editor?.raw) ? editor.raw : []
        }
        await callHandler('saveLocalRules', change, expected)
        sendJson(response, 200, await callHandler('getLocalRulesEditor'))
        return
      }
      if (method === 'POST' && pathname === '/local/publish') {
        const body = await readJsonBody(request)
        const hasDraft =
          body &&
          typeof body === 'object' &&
          !Array.isArray(body) &&
          Object.keys(body as Record<string, unknown>).length > 0
        sendJson(
          response,
          200,
          await callHandler('publishLocalConfig', hasDraft ? body : undefined)
        )
        return
      }

      if (method === 'GET' && pathname === '/overrides') {
        sendJson(response, 200, await callHandler('getOverrideConfig'))
        return
      }
      if (method === 'POST' && pathname === '/overrides') {
        const body = asObject(await readJsonBody(request))
        await callHandler('addOverrideItem', body)
        if (Object.hasOwn(deps.handlers, 'mihomoHotReloadConfig')) {
          await callHandler('mihomoHotReloadConfig')
        }
        sendJson(response, 201, await callHandler('getOverrideConfig'))
        return
      }
      const overrideMatch = pathname.match(/^\/overrides\/([^/]+)(?:\/(content))?$/)
      if (overrideMatch) {
        const overrideId = decodeURIComponent(overrideMatch[1])
        const action = overrideMatch[2]
        if (!action && method === 'PATCH') {
          const body = asObject(await readJsonBody(request))
          sendJson(response, 200, await updateOverride(overrideId, body))
          return
        }
        if (!action && method === 'DELETE') {
          await callHandler('removeOverrideItem', overrideId)
          if (Object.hasOwn(deps.handlers, 'mihomoHotReloadConfig')) {
            await callHandler('mihomoHotReloadConfig')
          }
          sendJson(response, 200, { ok: true, id: overrideId })
          return
        }
        if (action === 'content' && method === 'GET') {
          const current = (await callHandler('getOverrideItem', overrideId)) as
            IOverrideItem | undefined
          if (!current) throw httpError(404, `Override not found: ${overrideId}`)
          const content = await callHandler('getOverride', overrideId, current.ext)
          sendJson(response, 200, { id: overrideId, ext: current.ext, content })
          return
        }
        if (action === 'content' && method === 'PUT') {
          const current = (await callHandler('getOverrideItem', overrideId)) as
            IOverrideItem | undefined
          if (!current) throw httpError(404, `Override not found: ${overrideId}`)
          const body = asObject(await readJsonBody(request))
          if (typeof body.content !== 'string') {
            throw httpError(400, 'Expected { content: string }')
          }
          await callHandler('setOverride', overrideId, current.ext, body.content)
          if (Object.hasOwn(deps.handlers, 'mihomoHotReloadConfig')) {
            await callHandler('mihomoHotReloadConfig')
          }
          sendJson(response, 200, { ok: true, id: overrideId })
          return
        }
      }

      if (method === 'GET' && pathname === '/proxies') {
        sendJson(response, 200, await callHandler('mihomoGroups'))
        return
      }
      if (method === 'PUT' && pathname === '/proxies/select') {
        const body = asObject(await readJsonBody(request))
        if (typeof body.group !== 'string' || typeof body.proxy !== 'string') {
          throw httpError(400, 'Expected { group: string, proxy: string }')
        }
        await callHandler('mihomoChangeProxy', body.group, body.proxy)
        sendJson(response, 200, { ok: true, group: body.group, proxy: body.proxy })
        return
      }

      if (method === 'GET' && pathname === '/runtime-config') {
        const yaml = await callHandler('getRuntimeConfigStr')
        sendJson(response, 200, { yaml })
        return
      }
      if (method === 'POST' && pathname === '/core/reload') {
        await callHandler('mihomoHotReloadConfig')
        sendJson(response, 200, { ok: true })
        return
      }
      if (method === 'POST' && pathname === '/core/restart') {
        await callHandler('restartCore')
        sendJson(response, 200, { ok: true })
        return
      }

      if (method === 'POST' && pathname === '/invoke') {
        const body = asObject(await readJsonBody(request))
        const { channel, args = [] } = body as { channel?: unknown; args?: unknown }
        if (typeof channel !== 'string' || !Array.isArray(args) || args.length > 10) {
          throw httpError(400, 'Expected { channel: string, args?: unknown[] }')
        }
        const result = await callHandler(channel, ...args)
        sendJson(response, 200, { result: result ?? null })
        return
      }

      if (method === 'POST' && pathname === '/mcp') {
        const body = await readJsonBody(request)
        const { status, body: rpcBody } = await handleMcpRequest(body)
        if (status === 202) {
          response.writeHead(202, { 'Cache-Control': 'no-store' })
          response.end()
          return
        }
        sendJson(response, status, rpcBody)
        return
      }

      sendJson(response, 404, { error: 'Not found' })
    } catch (error) {
      const status = (error as HttpError)?.statusCode ?? 422
      sendJson(response, status, {
        error: error instanceof Error ? error.message : 'Operation failed'
      })
    }
  })
}

export async function startAgentControlServer(
  deps: Omit<AgentControlDeps, 'token'> & { token?: string; onError?: (error: Error) => void }
): Promise<{ info: AgentControlInfo; close: () => Promise<void> }> {
  const token = deps.token ?? randomBytes(32).toString('hex')
  const server = createAgentControlServer({ ...deps, token })
  if (deps.onError) server.on('error', deps.onError)

  const address = await new Promise<{ port: number }>((resolve, reject) => {
    const onListenError = (err: Error): void => reject(err)
    server.once('error', onListenError)
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', onListenError)
      const addr = server.address()
      if (!addr || typeof addr === 'string') {
        reject(new Error('Failed to resolve agent control port'))
        return
      }
      resolve({ port: addr.port })
    })
  })

  const info: AgentControlInfo = {
    pid: process.pid,
    app: 'clash-neo',
    version: deps.version,
    port: address.port,
    baseUrl: `http://127.0.0.1:${address.port}`,
    token,
    dataDir: deps.dataDir,
    startedAt: new Date().toISOString(),
    endpoints: [...CAPABILITY_ENDPOINTS]
  }
  await writeAgentControlInfo(deps.dataDir, info)

  let closed = false
  return {
    info,
    close: async () => {
      if (closed) return
      closed = true
      await removeAgentControlInfoIfOwned(deps.dataDir, process.pid)
      await new Promise<void>((resolve) => {
        server.close(() => resolve())
      })
    }
  }
}
