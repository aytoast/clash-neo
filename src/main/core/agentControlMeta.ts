import { chmod, readFile, rm } from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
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

export interface HttpError extends Error {
  statusCode?: number
}

export function httpError(statusCode: number, message: string): HttpError {
  const err = new Error(message) as HttpError
  err.statusCode = statusCode
  return err
}

export function asObject(
  value: unknown,
  message = 'Expected JSON object'
): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw httpError(400, message)
  }
  return value as Record<string, unknown>
}

export function sendJson(response: http.ServerResponse, status: number, body: unknown): void {
  if (response.headersSent || response.destroyed) return
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  })
  response.end(JSON.stringify(body ?? null))
}

export async function readJsonBody(request: http.IncomingMessage): Promise<unknown> {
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

export const CHANNEL_UI_EVENTS: Record<string, readonly string[]> = {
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

export const CAPABILITY_ENDPOINTS = [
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

export const MCP_TOOLS = [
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
