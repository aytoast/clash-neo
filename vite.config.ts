import { execFile, spawn } from 'child_process'
import dns from 'dns/promises'
import fs from 'fs'
import http from 'http'
import net from 'net'
import { DatabaseSync } from 'node:sqlite'
import tls from 'tls'
import os from 'os'
import { resolve, join } from 'path'
import { defineConfig, type Plugin, type ViteDevServer, type PreviewServer } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import * as yaml from 'js-yaml'
import WebSocket from 'ws'
import {
  computeIpApiComHealth,
  computeIpapiHealth,
  type ProxyHealthInfo
} from './src/shared/proxy-health'
import {
  TRAFFIC_USAGE_RESULT_LIMIT,
  trafficUsageResolution,
  type TrafficUsageAggregate,
  type TrafficUsageBreakdownQuery,
  type TrafficUsageDimension,
  type TrafficUsageOverview,
  type TrafficUsageTrendPoint
} from './src/shared/trafficUsage'

const TRAFFIC_COLUMNS: Record<TrafficUsageDimension, string> = {
  sourceIP: 'source_ip',
  host: 'host',
  outbound: 'outbound',
  process: 'process'
}

let trafficDb: DatabaseSync | null = null

function getTrafficDb(): DatabaseSync {
  if (trafficDb) return trafficDb
  const dbPath = join(getMihomoPartyDir(), 'traffic-usage.db')
  trafficDb = new DatabaseSync(dbPath, { timeout: 5000 })
  trafficDb.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    CREATE TABLE IF NOT EXISTS traffic_usage (
      resolution INTEGER NOT NULL,
      bucket INTEGER NOT NULL,
      source_ip TEXT NOT NULL,
      host TEXT NOT NULL,
      outbound TEXT NOT NULL,
      process TEXT NOT NULL,
      upload INTEGER NOT NULL,
      download INTEGER NOT NULL,
      samples INTEGER NOT NULL,
      PRIMARY KEY (resolution, bucket, source_ip, host, outbound, process)
    ) WITHOUT ROWID, STRICT;
    CREATE TABLE IF NOT EXISTS traffic_usage_batches (
      id TEXT PRIMARY KEY,
      created_at INTEGER NOT NULL
    ) WITHOUT ROWID, STRICT;
  `)
  return trafficDb
}

function queryTrafficAggregate(
  groupBy: TrafficUsageDimension,
  filters: Partial<Record<TrafficUsageDimension, string>>,
  startTime: number,
  endTime: number
): TrafficUsageAggregate[] {
  const db = getTrafficDb()
  const resolution = trafficUsageResolution(startTime, endTime)
  const values: (string | number)[] = [
    resolution,
    Math.floor(startTime / resolution) * resolution,
    Math.floor(endTime / resolution) * resolution
  ]
  const clauses = ['resolution = ?', 'bucket BETWEEN ? AND ?']
  for (const [dimension, value] of Object.entries(filters) as [TrafficUsageDimension, string][]) {
    if (value !== undefined) {
      clauses.push(`${TRAFFIC_COLUMNS[dimension]} = ?`)
      values.push(value)
    }
  }
  const column = TRAFFIC_COLUMNS[groupBy]
  const sql = `
    SELECT ${column} AS label,
           SUM(upload) AS upload,
           SUM(download) AS download,
           SUM(samples) AS count
    FROM traffic_usage
    WHERE ${clauses.join(' AND ')}
    GROUP BY ${column}
    ORDER BY SUM(upload) + SUM(download) DESC
    LIMIT ${TRAFFIC_USAGE_RESULT_LIMIT}
  `
  return (db.prepare(sql).all(...values) as Record<string, unknown>[]).map((row) => {
    const upload = Number(row.upload ?? 0)
    const download = Number(row.download ?? 0)
    return {
      label: String(row.label ?? ''),
      upload,
      download,
      total: upload + download,
      count: Number(row.count ?? 0)
    }
  })
}

function queryTrafficOverviewSqlite(
  type: TrafficUsageDimension,
  startTime: number,
  endTime: number,
  bucketSizeMs: number
): TrafficUsageOverview {
  const db = getTrafficDb()
  const resolution = trafficUsageResolution(startTime, endTime)
  const start = Math.floor(startTime / resolution) * resolution
  const end = Math.floor(endTime / resolution) * resolution
  const rankings = queryTrafficAggregate(type, {}, startTime, endTime)
  const totalsRow = (db
    .prepare(
      `SELECT SUM(upload) AS upload, SUM(download) AS download, SUM(samples) AS count
       FROM traffic_usage
       WHERE resolution = ? AND bucket BETWEEN ? AND ?`
    )
    .get(resolution, start, end) ?? {}) as Record<string, unknown>
  const trend = (
    db
      .prepare(
        `SELECT CAST(bucket / ? AS INTEGER) * ? AS timestamp,
                SUM(upload) AS upload,
                SUM(download) AS download
         FROM traffic_usage
         WHERE resolution = ? AND bucket BETWEEN ? AND ?
         GROUP BY CAST(bucket / ? AS INTEGER)
         ORDER BY timestamp`
      )
      .all(bucketSizeMs, bucketSizeMs, resolution, start, end, bucketSizeMs) as Record<
      string,
      unknown
    >[]
  ).map((row): TrafficUsageTrendPoint => ({
    timestamp: Number(row.timestamp),
    upload: Number(row.upload ?? 0),
    download: Number(row.download ?? 0)
  }))
  const upload = Number(totalsRow.upload ?? 0)
  const download = Number(totalsRow.download ?? 0)
  return {
    rankings,
    trend,
    totals: {
      upload,
      download,
      total: upload + download,
      count: Number(totalsRow.count ?? 0)
    }
  }
}

function getMihomoPartyDir(): string {
  const isolatedDir = join(process.cwd(), '.dev-isolated')
  if (!fs.existsSync(isolatedDir)) {
    fs.mkdirSync(isolatedDir, { recursive: true })
  }
  return isolatedDir
}

function readYamlFile<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback
    const raw = fs.readFileSync(filePath, 'utf-8')
    const parsed = yaml.load(raw)
    return (parsed ?? fallback) as T
  } catch {
    return fallback
  }
}

function findMihomoPipe(): string | undefined {
  return undefined
}

function getFreePort(): Promise<number> {
  return new Promise((resolvePort, rejectPort) => {
    const srv = net.createServer()
    srv.once('error', rejectPort)
    srv.listen(0, '127.0.0.1', () => {
      const port = (srv.address() as net.AddressInfo).port
      srv.close((err) => (err ? rejectPort(err) : resolvePort(port)))
    })
  })
}

async function waitForPort(port: number, timeoutMs = 5000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const ok = await new Promise<boolean>((res) => {
      const s = net.connect(port, '127.0.0.1')
      s.once('connect', () => {
        s.destroy()
        res(true)
      })
      s.once('error', () => res(false))
    })
    if (ok) return
    await new Promise((r) => setTimeout(r, 80))
  }
  throw new Error('Timed out waiting for temporary mihomo proxy port')
}

function fetchViaHttpProxy(
  targetUrl: string,
  proxyPort: number,
  timeoutMs: number
): Promise<string> {
  return new Promise((resolveBody, rejectBody) => {
    const parsed = new URL(targetUrl)
    const isHttps = parsed.protocol === 'https:'
    const port = parsed.port ? Number(parsed.port) : isHttps ? 443 : 80
    const pathWithQuery = `${parsed.pathname || '/'}${parsed.search || ''}`

    if (!isHttps) {
      const req = http.request(
        {
          host: '127.0.0.1',
          port: proxyPort,
          method: 'GET',
          path: targetUrl,
          headers: {
            Host: parsed.host,
            'User-Agent': 'curl/8.0',
            Accept: 'application/json, text/plain, */*',
            Connection: 'close'
          }
        },
        (res) => {
          const chunks: Buffer[] = []
          res.on('data', (c: Buffer) => chunks.push(c))
          res.on('end', () => resolveBody(Buffer.concat(chunks).toString('utf-8')))
        }
      )
      req.setTimeout(timeoutMs, () => req.destroy(new Error('HTTP proxy timeout')))
      req.on('error', rejectBody)
      req.end()
      return
    }

    const connectReq = http.request({
      host: '127.0.0.1',
      port: proxyPort,
      method: 'CONNECT',
      path: `${parsed.hostname}:${port}`
    })
    connectReq.setTimeout(timeoutMs, () => {
      connectReq.destroy(new Error('Proxy CONNECT timeout'))
    })
    connectReq.on('error', rejectBody)
    connectReq.on('connect', (res, socket) => {
      socket.on('error', rejectBody)
      if (res.statusCode !== 200) {
        socket.destroy()
        rejectBody(new Error(`Proxy CONNECT failed: ${res.statusCode}`))
        return
      }
      const tlsSocket = tls.connect({ socket, servername: parsed.hostname }, () => {
        tlsSocket.write(
          `GET ${pathWithQuery} HTTP/1.1\r\nHost: ${parsed.host}\r\nUser-Agent: curl/8.0\r\nAccept: application/json, text/plain, */*\r\nConnection: close\r\n\r\n`
        )
      })
      tlsSocket.setTimeout(timeoutMs, () => tlsSocket.destroy(new Error('TLS request timeout')))
      tlsSocket.on('error', rejectBody)
      const chunks: Buffer[] = []
      tlsSocket.on('data', (c: Buffer) => chunks.push(c))
      tlsSocket.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf-8')
        const sep = raw.indexOf('\r\n\r\n')
        const headerPart = sep >= 0 ? raw.slice(0, sep) : ''
        let body = sep >= 0 ? raw.slice(sep + 4) : raw
        const statusLine = headerPart.split('\r\n')[0] || ''
        const statusCode = Number(statusLine.split(' ')[1] || 0)
        if (/transfer-encoding:\s*chunked/i.test(headerPart)) {
          let decoded = ''
          let pos = 0
          while (pos < body.length) {
            const lineEnd = body.indexOf('\r\n', pos)
            if (lineEnd === -1) break
            const sizeHex = body.slice(pos, lineEnd).split(';')[0].trim()
            const size = parseInt(sizeHex, 16)
            if (!Number.isFinite(size) || size <= 0) break
            decoded += body.slice(lineEnd + 2, lineEnd + 2 + size)
            pos = lineEnd + 2 + size + 2
          }
          if (decoded) body = decoded
        }
        if (statusCode >= 400) {
          rejectBody(new Error(`HTTP ${statusCode}`))
          return
        }
        resolveBody(body)
      })
    })
    connectReq.end()
  })
}

async function fetchTextSmart(targetUrl: string, timeoutMs: number): Promise<string> {
  const dir = getMihomoPartyDir()
  let sysProxyEnabled = false
  let mixedPort = 0
  try {
    const appCfg = yaml.load(fs.readFileSync(join(dir, 'config.yaml'), 'utf-8')) as
      { sysProxy?: { enable?: boolean } } | undefined
    sysProxyEnabled = Boolean(appCfg?.sysProxy?.enable)
  } catch {
    // ignore
  }
  try {
    const mihomoCfg = yaml.load(fs.readFileSync(join(dir, 'mihomo.yaml'), 'utf-8')) as
      Record<string, unknown> | undefined
    mixedPort = Number(mihomoCfg?.['mixed-port'] ?? 7890)
  } catch {
    mixedPort = 7890
  }

  if (sysProxyEnabled && mixedPort > 0) {
    return fetchViaHttpProxy(targetUrl, mixedPort, timeoutMs)
  }

  const res = await fetch(targetUrl, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      'User-Agent': 'curl/8.0',
      Accept: 'application/json, text/plain, */*'
    }
  })
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`)
  }
  return res.text()
}

function parseJsonBody(raw: string): Record<string, unknown> {
  const jsonStart = raw.indexOf('{')
  const jsonEnd = raw.lastIndexOf('}')
  const text = jsonStart >= 0 && jsonEnd > jsonStart ? raw.slice(jsonStart, jsonEnd + 1) : raw
  return JSON.parse(text) as Record<string, unknown>
}

function fetchIpInfoViaProxy(proxyPort: number): Promise<Record<string, unknown>> {
  return new Promise((resolveJson, rejectJson) => {
    const connectReq = http.request({
      host: '127.0.0.1',
      port: proxyPort,
      method: 'CONNECT',
      path: 'ipinfo.io:443'
    })
    connectReq.setTimeout(10000, () => {
      connectReq.destroy(new Error('Proxy CONNECT timeout'))
    })
    connectReq.on('error', rejectJson)
    connectReq.on('connect', (res, socket) => {
      socket.on('error', rejectJson)
      if (res.statusCode !== 200) {
        socket.destroy()
        rejectJson(new Error(`Proxy CONNECT failed: ${res.statusCode}`))
        return
      }
      const tlsSocket = tls.connect({ socket, servername: 'ipinfo.io' }, () => {
        tlsSocket.write(
          'GET /json HTTP/1.1\r\nHost: ipinfo.io\r\nUser-Agent: curl/8.0\r\nAccept: application/json\r\nConnection: close\r\n\r\n'
        )
      })
      tlsSocket.setTimeout(10000, () => tlsSocket.destroy(new Error('ipinfo.io request timeout')))
      tlsSocket.on('error', rejectJson)
      const chunks: Buffer[] = []
      tlsSocket.on('data', (c: Buffer) => chunks.push(c))
      tlsSocket.on('end', () => {
        try {
          const raw = Buffer.concat(chunks).toString('utf-8')
          const sep = raw.indexOf('\r\n\r\n')
          const body = sep >= 0 ? raw.slice(sep + 4) : raw
          const jsonStart = body.indexOf('{')
          const jsonEnd = body.lastIndexOf('}')
          const jsonText =
            jsonStart >= 0 && jsonEnd > jsonStart ? body.slice(jsonStart, jsonEnd + 1) : body
          resolveJson(JSON.parse(jsonText) as Record<string, unknown>)
        } catch (err) {
          rejectJson(err)
        }
      })
    })
    connectReq.end()
  })
}

async function queryIpReputation(
  ip: string,
  ipInfoRaw?: Record<string, unknown>
): Promise<ProxyHealthInfo> {
  try {
    const res = await fetch(`https://api.ipapi.is/?q=${encodeURIComponent(ip)}`, {
      signal: AbortSignal.timeout(3500)
    })
    if (res.ok) {
      const raw = (await res.json()) as Record<string, unknown>
      if (typeof raw.ip === 'string') return computeIpapiHealth(raw)
    }
  } catch {
    // api.ipapi.is unreachable; fall back to ip-api.com
  }

  const res = await fetch(
    `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,countryCode,isp,org,as,mobile,proxy,hosting,query`,
    { signal: AbortSignal.timeout(5000) }
  )
  const ipApiRaw = res.ok ? ((await res.json()) as Record<string, unknown>) : undefined
  return computeIpApiComHealth(ip, ipApiRaw, ipInfoRaw)
}

async function probeProxyViaIpapi(
  proxyName: string,
  runtimePath: string
): Promise<ProxyHealthInfo> {
  const runtime = readYamlFile<{ proxies?: Array<Record<string, unknown>> }>(runtimePath, {})
  const proxyObj = runtime.proxies?.find((p) => p.name === proxyName)
  const mihomoBin = resolve('extra/sidecar/mihomo.exe')

  if (proxyObj && fs.existsSync(mihomoBin)) {
    const port = await getFreePort()
    const tmpDir = fs.mkdtempSync(join(os.tmpdir(), 'clash-neo-health-'))
    const cfg = {
      'mixed-port': port,
      mode: 'rule',
      'log-level': 'silent',
      proxies: [proxyObj],
      rules: [`MATCH,${proxyName}`]
    }
    fs.writeFileSync(join(tmpDir, 'config.yaml'), yaml.dump(cfg), 'utf-8')
    const child = spawn(mihomoBin, ['-d', tmpDir, '-f', join(tmpDir, 'config.yaml')], {
      stdio: 'ignore',
      windowsHide: true
    })
    try {
      await waitForPort(port, 6000)
      const ipInfoRaw = await fetchIpInfoViaProxy(port)
      const ip = typeof ipInfoRaw.ip === 'string' ? ipInfoRaw.ip : ''
      if (!ip) throw new Error('Unable to determine exit IP from ipinfo.io')
      return await queryIpReputation(ip, ipInfoRaw)
    } finally {
      child.kill()
      setTimeout(() => {
        try {
          fs.rmSync(tmpDir, { recursive: true, force: true })
        } catch {
          // ignore locked temp cache.db on Windows
        }
      }, 300)
    }
  }

  const server = typeof proxyObj?.server === 'string' ? proxyObj.server : ''
  if (!server) throw new Error(`Proxy "${proxyName}" not found in runtime config`)
  const resolved = net.isIP(server) ? server : (await dns.lookup(server)).address
  return await queryIpReputation(resolved)
}

function requestMihomo<T = unknown>(method: string, reqPath: string, body?: unknown): Promise<T> {
  return new Promise((resolvePromise, rejectPromise) => {
    const socketPath = findMihomoPipe()
    if (!socketPath) {
      rejectPromise(new Error('Mihomo pipe not found'))
      return
    }
    const payload = body !== undefined ? JSON.stringify(body) : undefined
    const req = http.request(
      {
        socketPath,
        path: reqPath,
        method,
        headers: payload
          ? {
              'Content-Type': 'application/json',
              'Content-Length': Buffer.byteLength(payload)
            }
          : undefined
      },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', (chunk: Buffer) => chunks.push(chunk))
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf-8')
          if (!text) {
            resolvePromise(undefined as T)
            return
          }
          try {
            resolvePromise(JSON.parse(text) as T)
          } catch {
            resolvePromise(text as T)
          }
        })
      }
    )
    req.on('error', rejectPromise)
    if (payload) req.write(payload)
    req.end()
  })
}

async function handleIpcChannel(
  channel: string,
  args: unknown[]
): Promise<{ handled: boolean; result?: unknown }> {
  const dir = getMihomoPartyDir()
  const runtimePath = join(dir, 'work', 'config.yaml')

  switch (channel) {
    case 'getAppConfig':
      return { handled: true, result: readYamlFile(join(dir, 'config.yaml'), {}) }
    case 'getControledMihomoConfig':
      return { handled: true, result: readYamlFile(join(dir, 'mihomo.yaml'), {}) }
    case 'patchControledMihomoConfig': {
      const patch = (args[0] as Record<string, unknown>) || {}
      const mihomoPath = join(dir, 'mihomo.yaml')
      const current = readYamlFile<Record<string, unknown>>(mihomoPath, {})
      const next = { ...current, ...patch }
      fs.writeFileSync(mihomoPath, yaml.dump(next), 'utf-8')
      await requestMihomo('PATCH', '/configs', patch).catch(() => undefined)
      return { handled: true, result: undefined }
    }
    case 'patchMihomoConfig':
      await requestMihomo('PATCH', '/configs', args[0] || {})
      return { handled: true, result: undefined }
    case 'getProfileConfig':
      return {
        handled: true,
        result: readYamlFile(join(dir, 'profile.yaml'), { current: '', items: [] })
      }
    case 'setProfileConfig': {
      const cfg = (args[0] as Record<string, unknown>) || { current: '', items: [] }
      fs.writeFileSync(join(dir, 'profile.yaml'), yaml.dump(cfg), 'utf-8')
      return { handled: true, result: undefined }
    }
    case 'getCurrentProfileItem': {
      const cfg = readYamlFile<{ current?: string; items?: Array<{ id: string }> }>(
        join(dir, 'profile.yaml'),
        { items: [] }
      )
      const item = cfg.items?.find((i) => i.id === cfg.current) || cfg.items?.[0]
      return { handled: true, result: item || null }
    }
    case 'getProfileItem': {
      const id = args[0] as string | undefined
      const cfg = readYamlFile<{ current?: string; items?: Array<{ id: string }> }>(
        join(dir, 'profile.yaml'),
        { items: [] }
      )
      const item = cfg.items?.find((i) => i.id === (id || cfg.current)) || cfg.items?.[0]
      return { handled: true, result: item || null }
    }
    case 'getProfileStr': {
      const id = String(args[0] || '')
      const p = join(dir, 'profiles', `${id}.yaml`)
      return { handled: true, result: fs.existsSync(p) ? fs.readFileSync(p, 'utf-8') : '' }
    }
    case 'setProfileStr': {
      const id = String(args[0] || '')
      const str = String(args[1] ?? '')
      const profilesDir = join(dir, 'profiles')
      fs.mkdirSync(profilesDir, { recursive: true })
      fs.writeFileSync(join(profilesDir, `${id}.yaml`), str, 'utf-8')
      return { handled: true, result: undefined }
    }
    case 'addProfileItem': {
      const input = (args[0] as Record<string, unknown>) || {}
      const id = typeof input.id === 'string' && input.id ? input.id : Date.now().toString(16)
      const profilesDir = join(dir, 'profiles')
      fs.mkdirSync(profilesDir, { recursive: true })
      let content = typeof input.file === 'string' ? input.file : ''
      let extra: Record<string, number> | undefined
      if (input.type === 'remote' && typeof input.url === 'string' && input.url) {
        const res = await fetch(input.url)
        if (!res.ok) throw new Error(`Failed to fetch profile: ${res.status}`)
        content = await res.text()
        const userInfo = res.headers.get('subscription-userinfo')
        if (userInfo) {
          extra = {}
          for (const part of userInfo.split(';')) {
            const [k, v] = part.trim().split('=')
            if (k && v && !Number.isNaN(Number(v))) extra[k] = Number(v)
          }
        }
      }
      fs.writeFileSync(join(profilesDir, `${id}.yaml`), content, 'utf-8')
      const profilePath = join(dir, 'profile.yaml')
      const cfg = readYamlFile<{ current?: string; items: Array<Record<string, unknown>> }>(
        profilePath,
        { items: [] }
      )
      const savedItem: Record<string, unknown> = {
        ...input,
        id,
        name: input.name || id,
        updated: Date.now()
      }
      delete savedItem.file
      if (extra) savedItem.extra = extra
      const idx = cfg.items.findIndex((i) => i.id === id)
      if (idx >= 0) cfg.items[idx] = savedItem
      else cfg.items.push(savedItem)
      if (!cfg.current) cfg.current = id
      fs.writeFileSync(profilePath, yaml.dump(cfg), 'utf-8')
      return { handled: true, result: savedItem }
    }
    case 'updateProfileItem': {
      const updated = (args[0] as Record<string, unknown>) || {}
      const profilePath = join(dir, 'profile.yaml')
      const cfg = readYamlFile<{ current?: string; items: Array<Record<string, unknown>> }>(
        profilePath,
        { items: [] }
      )
      const idx = cfg.items.findIndex((i) => i.id === updated.id)
      if (idx >= 0) cfg.items[idx] = { ...cfg.items[idx], ...updated, updated: Date.now() }
      fs.writeFileSync(profilePath, yaml.dump(cfg), 'utf-8')
      return { handled: true, result: undefined }
    }
    case 'removeProfileItem': {
      const id = String(args[0] || '')
      const profilePath = join(dir, 'profile.yaml')
      const cfg = readYamlFile<{ current?: string; items: Array<Record<string, unknown>> }>(
        profilePath,
        { items: [] }
      )
      cfg.items = cfg.items.filter((i) => i.id !== id)
      if (cfg.current === id) cfg.current = String(cfg.items[0]?.id || '')
      fs.writeFileSync(profilePath, yaml.dump(cfg), 'utf-8')
      const filePath = join(dir, 'profiles', `${id}.yaml`)
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath)
      return { handled: true, result: undefined }
    }
    case 'changeCurrentProfile': {
      const id = String(args[0] || '')
      const profilePath = join(dir, 'profile.yaml')
      const cfg = readYamlFile<{ current?: string; items: Array<Record<string, unknown>> }>(
        profilePath,
        { items: [] }
      )
      cfg.current = id
      fs.writeFileSync(profilePath, yaml.dump(cfg), 'utf-8')
      return { handled: true, result: undefined }
    }
    case 'getOverrideConfig':
      return { handled: true, result: readYamlFile(join(dir, 'override.yaml'), { items: [] }) }
    case 'getOverride': {
      const id = String(args[0] || '')
      const ext = String(args[1] || 'yaml')
      const p = join(dir, 'override', `${id}.${ext}`)
      return { handled: true, result: fs.existsSync(p) ? fs.readFileSync(p, 'utf-8') : '' }
    }
    case 'getRuntimeConfig':
      return { handled: true, result: readYamlFile(runtimePath, {}) }
    case 'getRuntimeConfigStr':
      return {
        handled: true,
        result: fs.existsSync(runtimePath) ? fs.readFileSync(runtimePath, 'utf-8') : ''
      }
    case 'getLocalRulesEditor': {
      const runtime = readYamlFile<{
        rules?: string[]
        'rule-providers'?: Record<string, unknown>
        'proxy-groups'?: Array<{ name: string }>
        'sub-rules'?: Record<string, unknown>
      }>(runtimePath, {})
      const outbounds = ['DIRECT', 'REJECT', ...(runtime['proxy-groups'] || []).map((g) => g.name)]
      return {
        handled: true,
        result: {
          rules: runtime.rules || [],
          ruleProviders: runtime['rule-providers'] || {},
          outbounds: Array.from(new Set(outbounds)),
          subRules: Object.keys(runtime['sub-rules'] || {})
        }
      }
    }
    case 'mihomoVersion':
      return { handled: true, result: await requestMihomo('GET', '/version') }
    case 'mihomoRules':
      return { handled: true, result: await requestMihomo('GET', '/rules') }
    case 'mihomoRulesDisable':
      await requestMihomo('PATCH', '/rules/disable', args[0] || {})
      return { handled: true, result: undefined }
    case 'mihomoProxies':
      return { handled: true, result: await requestMihomo('GET', '/proxies') }
    case 'mihomoProxyProviders':
      return { handled: true, result: await requestMihomo('GET', '/providers/proxies') }
    case 'mihomoRuleProviders':
      return { handled: true, result: await requestMihomo('GET', '/providers/rules') }
    case 'mihomoGroups': {
      const includeHidden = Boolean(args[0])
      const mihomoCfg = readYamlFile<{ mode?: string }>(join(dir, 'mihomo.yaml'), {})
      if (mihomoCfg.mode === 'direct') return { handled: true, result: [] }
      const [proxiesRes, providersRes] = await Promise.all([
        requestMihomo<{ proxies: Record<string, Record<string, unknown>> }>('GET', '/proxies'),
        requestMihomo<{ providers?: Record<string, { proxies?: Array<Record<string, unknown>> }> }>(
          'GET',
          '/providers/proxies'
        ).catch(() => ({ providers: {} }))
      ])
      const proxiesMap = proxiesRes?.proxies || {}
      const providerProxyMap: Record<string, Record<string, unknown>> = {}
      Object.values(providersRes?.providers || {}).forEach((provider) => {
        provider.proxies?.forEach((p) => {
          if (typeof p.name === 'string') providerProxyMap[p.name] = p
        })
      })
      const runtime = readYamlFile<{
        'proxy-groups'?: Array<{ name: string; url?: string }>
      }>(runtimePath, {})
      const rawGroups: Array<Record<string, unknown>> = []
      const seen = new Set<string>()
      for (const g of runtime['proxy-groups'] || []) {
        const proxy = proxiesMap[g.name]
        if (proxy && Array.isArray(proxy.all) && (includeHidden || !proxy.hidden)) {
          rawGroups.push({ ...proxy, testUrl: g.url })
          seen.add(g.name)
        }
      }
      if (!seen.has('GLOBAL')) {
        const globalGroup = proxiesMap.GLOBAL
        if (
          globalGroup &&
          Array.isArray(globalGroup.all) &&
          (includeHidden || !globalGroup.hidden)
        ) {
          rawGroups.push(globalGroup)
        }
      }
      const groups = rawGroups.map((group) => {
        const names = (group.all as string[]) || []
        const resolved = names
          .map((name) => proxiesMap[name] || providerProxyMap[name])
          .filter(Boolean)
        return { ...group, all: resolved }
      })
      return { handled: true, result: groups }
    }
    case 'mihomoChangeProxy': {
      const group = encodeURIComponent(String(args[0] || ''))
      const name = String(args[1] || '')
      return {
        handled: true,
        result: await requestMihomo('PUT', `/proxies/${group}`, { name })
      }
    }
    case 'mihomoUnfixedProxy': {
      const group = encodeURIComponent(String(args[0] || ''))
      return { handled: true, result: await requestMihomo('DELETE', `/proxies/${group}`) }
    }
    case 'mihomoProxyDelay': {
      const proxy = encodeURIComponent(String(args[0] || ''))
      const url = encodeURIComponent(String(args[1] || 'https://www.gstatic.com/generate_204'))
      return {
        handled: true,
        result: await requestMihomo('GET', `/proxies/${proxy}/delay?url=${url}&timeout=5000`)
      }
    }
    case 'mihomoGroupDelay': {
      const group = encodeURIComponent(String(args[0] || ''))
      const url = encodeURIComponent(String(args[1] || 'https://www.gstatic.com/generate_204'))
      return {
        handled: true,
        result: await requestMihomo('GET', `/group/${group}/delay?url=${url}&timeout=5000`)
      }
    }
    case 'mihomoCloseConnection': {
      const id = encodeURIComponent(String(args[0] || ''))
      await requestMihomo('DELETE', `/connections/${id}`)
      return { handled: true, result: undefined }
    }
    case 'mihomoCloseAllConnections':
      await requestMihomo('DELETE', '/connections')
      return { handled: true, result: undefined }
    case 'subStorePort':
      return { handled: true, result: 38324 }
    case 'subStoreFrontendPort':
      return { handled: true, result: 14122 }
    case 'ensureSubStoreServices':
      return { handled: true, result: { backendPort: 38324, frontendPort: 14122 } }
    case 'subStoreSubs': {
      const res = await fetch('http://127.0.0.1:38324/api/subs')
      const json = (await res.json()) as { data?: unknown[] }
      return { handled: true, result: json.data || [] }
    }
    case 'subStoreCollections': {
      const res = await fetch('http://127.0.0.1:38324/api/collections')
      const json = (await res.json()) as { data?: unknown[] }
      return { handled: true, result: json.data || [] }
    }
    case 'convertSubStoreContent': {
      const content = String(args[0] || '')
      const target = String(args[1] || 'ClashMeta')
      const tempName = `__clash_neo_export_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
      const createRes = await fetch('http://127.0.0.1:38324/api/subs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: tempName, source: 'local', content })
      })
      if (!createRes.ok) {
        throw new Error(`Sub-Store create failed (${createRes.status})`)
      }
      try {
        const dlRes = await fetch(
          `http://127.0.0.1:38324/download/${encodeURIComponent(tempName)}?target=${encodeURIComponent(target)}`
        )
        if (!dlRes.ok) {
          throw new Error(`Sub-Store convert failed (${dlRes.status})`)
        }
        return { handled: true, result: await dlRes.text() }
      } finally {
        await fetch(`http://127.0.0.1:38324/api/sub/${encodeURIComponent(tempName)}`, {
          method: 'DELETE'
        }).catch(() => {})
      }
    }
    case 'getProxyTags': {
      const tagsPath = join(dir, 'proxy-tags.json')
      if (!fs.existsSync(tagsPath)) return { handled: true, result: {} }
      try {
        return { handled: true, result: JSON.parse(fs.readFileSync(tagsPath, 'utf-8')) }
      } catch {
        return { handled: true, result: {} }
      }
    }
    case 'setProxyTags': {
      const tags = (args[0] as Record<string, string[]>) || {}
      fs.writeFileSync(join(dir, 'proxy-tags.json'), JSON.stringify(tags, null, 2), 'utf-8')
      return { handled: true, result: undefined }
    }
    case 'getProxyHealth': {
      const healthPath = join(dir, 'proxy-health-cache.json')
      if (!fs.existsSync(healthPath)) return { handled: true, result: {} }
      try {
        return { handled: true, result: JSON.parse(fs.readFileSync(healthPath, 'utf-8')) }
      } catch {
        return { handled: true, result: {} }
      }
    }
    case 'probeProxyHealth': {
      const proxyName = String(args[0] || '')
      const info = await probeProxyViaIpapi(proxyName, runtimePath)
      const healthPath = join(dir, 'proxy-health-cache.json')
      let cache: Record<string, ProxyHealthInfo> = {}
      if (fs.existsSync(healthPath)) {
        try {
          cache = JSON.parse(fs.readFileSync(healthPath, 'utf-8')) as Record<
            string,
            ProxyHealthInfo
          >
        } catch {
          cache = {}
        }
      }
      cache[proxyName] = info
      fs.writeFileSync(healthPath, JSON.stringify(cache, null, 2), 'utf-8')
      return { handled: true, result: info }
    }
    case 'fetchIPInfo': {
      const targetUrl = String(args[0] || '')
      if (!targetUrl) throw new Error('Missing URL')
      const body = await fetchTextSmart(targetUrl, 10000)
      return { handled: true, result: parseJsonBody(body) }
    }
    case 'measureLatency': {
      const targetUrl = String(args[0] || '')
      if (!targetUrl) return { handled: true, result: null }
      try {
        const t0 = Date.now()
        await fetchTextSmart(targetUrl, 5000)
        return { handled: true, result: Date.now() - t0 }
      } catch {
        return { handled: true, result: null }
      }
    }
    case 'queryTrafficUsageOverview': {
      const type = (args[0] as TrafficUsageDimension) || 'host'
      const startTime = Number(args[1] ?? Date.now() - 86400000)
      const endTime = Number(args[2] ?? Date.now())
      const bucketSizeMs = Number(args[3] ?? 3600000)
      return {
        handled: true,
        result: queryTrafficOverviewSqlite(type, startTime, endTime, bucketSizeMs)
      }
    }
    case 'queryTrafficUsageBreakdown': {
      const q = (args[0] as TrafficUsageBreakdownQuery) || {
        groupBy: 'host',
        filters: {},
        startTime: Date.now() - 86400000,
        endTime: Date.now()
      }
      return {
        handled: true,
        result: queryTrafficAggregate(q.groupBy, q.filters || {}, q.startTime, q.endTime)
      }
    }
    case 'clearTrafficUsage': {
      const db = getTrafficDb()
      db.exec('DELETE FROM traffic_usage; DELETE FROM traffic_usage_batches')
      return { handled: true, result: undefined }
    }
    case 'importTrafficUsage': {
      return { handled: true, result: undefined }
    }
    default:
      return { handled: false }
  }
}

function attachBridgeMiddleware(server: ViteDevServer | PreviewServer): void {
  server.middlewares.use('/api/events', (req, res, next) => {
    if (req.method !== 'GET') {
      next()
      return
    }
    const socketPath = findMihomoPipe()
    res.setHeader('Content-Type', 'text/event-stream')
    res.setHeader('Cache-Control', 'no-cache')
    res.setHeader('Connection', 'keep-alive')
    res.flushHeaders?.()

    if (!socketPath) {
      res.end()
      return
    }

    const streams: Array<[string, string]> = [
      ['mihomoTraffic', '/traffic'],
      ['mihomoMemory', '/memory'],
      ['mihomoLogs', '/logs?level=debug'],
      ['mihomoConnections', '/connections']
    ]
    const sockets: WebSocket[] = []
    for (const [eventName, wsPath] of streams) {
      const ws = new WebSocket(`ws://localhost${wsPath}`, {
        createConnection: () => net.connect(socketPath)
      })
      ws.on('message', (data) => {
        if (!res.writableEnded) {
          res.write(`event: ${eventName}\ndata: ${data.toString()}\n\n`)
        }
      })
      ws.on('error', () => undefined)
      sockets.push(ws)
    }

    req.on('close', () => {
      for (const ws of sockets) ws.close()
    })
  })

  server.middlewares.use('/api/ipc/', (req, res, next) => {
    if (req.method !== 'POST') {
      next()
      return
    }
    const channel = decodeURIComponent((req.url || '').replace(/^\//, '').split('?')[0])
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', async () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf-8')
        const args = raw ? (JSON.parse(raw) as unknown[]) : []
        const { handled, result } = await handleIpcChannel(channel, args)
        if (!handled) {
          res.statusCode = 404
          res.end(JSON.stringify({ error: 'Unhandled channel' }))
          return
        }
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ result }))
      } catch (err) {
        res.statusCode = 500
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }))
      }
    })
  })
}

function clashNeoWebappBridge(): Plugin {
  return {
    name: 'clash-neo-webapp-bridge',
    configureServer(server) {
      attachBridgeMiddleware(server)
    },
    configurePreviewServer(server) {
      attachBridgeMiddleware(server)
    }
  }
}

const DEV_WIN_APP_ICON_SCRIPT = `
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Drawing
$procPath = $env:CLASH_DEV_PROC_PATH
$procName = $env:CLASH_DEV_PROC_NAME
$clean = if ($procName) { $procName -replace '\\.exe$', '' } else { '' }
$exe = ''

if ($procPath -and ($procPath -match '\\.(exe|dll)$') -and (Test-Path -LiteralPath $procPath -PathType Leaf)) {
  $exe = $procPath
}

if (-not $exe -and $clean) {
  $running = Get-Process -Name $clean -ErrorAction SilentlyContinue | Where-Object { $_.Path } | Select-Object -First 1 -ExpandProperty Path
  if ($running -and (Test-Path -LiteralPath $running -PathType Leaf)) {
    $exe = $running
  }
}

if (-not $exe -and $clean) {
  foreach ($reg in @(
    "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\$clean.exe",
    "HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\$clean.exe"
  )) {
    $val = (Get-ItemProperty -Path $reg -ErrorAction SilentlyContinue).'(default)'
    if ($val) {
      $val = $val.Trim('"')
      if (Test-Path -LiteralPath $val -PathType Leaf) {
        $exe = $val
        break
      }
    }
  }
}

if (-not $exe -and $clean) {
  $candidates = @(
    (Join-Path $env:ProgramFiles "$clean\\$clean.exe"),
    (Join-Path $env:LOCALAPPDATA "Programs\\$clean\\$clean.exe")
  )
  foreach ($cand in $candidates) {
    if ($cand -and (Test-Path -LiteralPath $cand -PathType Leaf)) {
      $exe = $cand
      break
    }
  }
}

if (-not $exe -and $clean) {
  $uninstallRoots = @(
    'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
    'HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
    'HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'
  )
  foreach ($entry in (Get-ItemProperty $uninstallRoots -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -and ($_.DisplayName -ieq $clean -or $_.DisplayName -like "*$clean*") })) {
    $rawIcon = $entry.DisplayIcon
    if ($rawIcon) {
      $cand = ($rawIcon -replace ',\\s*-?\\d+$', '').Trim().Trim('"')
      if ($cand -and ($cand -match '\\.(exe|ico)$') -and (Test-Path -LiteralPath $cand -PathType Leaf)) {
        $exe = $cand
        break
      }
    }
    if ($entry.InstallLocation) {
      $loc = $entry.InstallLocation.Trim().Trim('"')
      $cand = Join-Path $loc "$clean.exe"
      if (Test-Path -LiteralPath $cand -PathType Leaf) {
        $exe = $cand
        break
      }
    }
  }
}

if (-not $exe -and $clean) {
  $cmd = Get-Command "$clean.exe" -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Source
  if ($cmd -and (Test-Path -LiteralPath $cmd -PathType Leaf)) {
    $exe = $cmd
  }
}

if (-not $exe) {
  [Console]::Write((ConvertTo-Json -Compress @{ name = $clean; icon = '' }))
  exit 0
}

$name = $clean
try {
  $v = [System.Diagnostics.FileVersionInfo]::GetVersionInfo($exe)
  if ($v.FileDescription -and $v.FileDescription.Trim()) { $name = $v.FileDescription.Trim() }
  elseif ($v.ProductName -and $v.ProductName.Trim()) { $name = $v.ProductName.Trim() }
} catch {}

$icon = ''
try {
  $ico = [System.Drawing.Icon]::ExtractAssociatedIcon($exe)
  if ($ico) {
    $bmp = $ico.ToBitmap()
    $ms = New-Object System.IO.MemoryStream
    $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
    $icon = 'data:image/png;base64,' + [Convert]::ToBase64String($ms.ToArray())
    $ms.Dispose()
    $bmp.Dispose()
    $ico.Dispose()
  }
} catch {}

[Console]::Write((ConvertTo-Json -Compress @{ name = $name; icon = $icon }))
`

function devOsAppInfoPlugin(): Plugin {
  const cache = new Map<
    string,
    { expires: number; value: Promise<{ name: string; icon: string }> }
  >()

  const lookup = (procName: string, procPath: string): Promise<{ name: string; icon: string }> => {
    const clean = procName.replace(/\.exe$/i, '').trim()
    if (process.platform !== 'win32' || (!clean && !procPath)) {
      return Promise.resolve({ name: clean, icon: '' })
    }
    const key = `${procPath.toLowerCase()}::${clean.toLowerCase()}`
    const existing = cache.get(key)
    if (existing && existing.expires > Date.now()) return existing.value

    if (cache.size >= 128) {
      const oldest = cache.keys().next().value
      if (oldest !== undefined) cache.delete(oldest)
    }

    const promise = new Promise<{ name: string; icon: string }>((resolveResult) => {
      const psExe = join(
        process.env.SystemRoot || 'C:\\Windows',
        'System32',
        'WindowsPowerShell',
        'v1.0',
        'powershell.exe'
      )
      execFile(
        psExe,
        ['-NoProfile', '-NonInteractive', '-Command', DEV_WIN_APP_ICON_SCRIPT],
        {
          encoding: 'utf8',
          windowsHide: true,
          timeout: 5000,
          maxBuffer: 512 * 1024,
          env: {
            ...process.env,
            CLASH_DEV_PROC_NAME: procName,
            CLASH_DEV_PROC_PATH: procPath
          }
        },
        (error, stdout) => {
          if (error || !stdout) {
            resolveResult({ name: clean, icon: '' })
            return
          }
          try {
            const parsed = JSON.parse(stdout) as { name?: string; icon?: string }
            resolveResult({
              name:
                typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : clean,
              icon: typeof parsed.icon === 'string' ? parsed.icon : ''
            })
          } catch {
            resolveResult({ name: clean, icon: '' })
          }
        }
      )
    })

    const entry = { expires: Infinity, value: promise }
    cache.set(key, entry)
    void promise.then((info) => {
      entry.expires = Date.now() + (info.icon ? 300_000 : 30_000)
    })
    return promise
  }

  return {
    name: 'dev-os-app-info',
    configureServer(server) {
      server.middlewares.use('/__dev/app-info', (req, res) => {
        const url = new URL(req.url || '/', 'http://127.0.0.1')
        const procName = url.searchParams.get('process') || ''
        const procPath = url.searchParams.get('processPath') || ''
        void lookup(procName, procPath)
          .then((info) => {
            res.statusCode = 200
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify(info))
          })
          .catch(() => {
            res.statusCode = 200
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ name: procName.replace(/\.exe$/i, ''), icon: '' }))
          })
      })
    }
  }
}

export default defineConfig({
  root: resolve('src/renderer'),
  define: { __LEGACY_BUILD__: JSON.stringify(process.env.LEGACY_BUILD === 'true') },
  build: {
    outDir: resolve('out/renderer'),
    emptyOutDir: true
  },
  resolve: {
    alias: {
      '@renderer': resolve('src/renderer/src')
    }
  },
  plugins: [react(), tailwindcss(), devOsAppInfoPlugin()]
})
