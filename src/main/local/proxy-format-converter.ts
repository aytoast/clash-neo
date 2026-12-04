import { spawn, type ChildProcess } from 'node:child_process'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { randomBytes } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { PROXY_EXPORT_FORMATS, type ProxyExportFormat } from '../../shared/proxy-export'
import { parse, stringify } from '../utils/yaml'
import { prepareJsonProxyInput, validateNativeJsonNodes } from './proxy-json-input'
import { canonicalProxyDefinition } from './proxy-catalog'
import { exportSingBoxNodes } from './sing-box-format'
export { PROXY_EXPORT_FORMATS, type ProxyExportFormat } from '../../shared/proxy-export'
type Options = {
  bundle: string
  input: string
  target: ProxyExportFormat
  signal?: AbortSignal
  timeoutMs?: number
}

export function comparableProxy(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value
  return canonicalProxyDefinition(
    Object.fromEntries(
      Object.entries(value).filter(
        ([key, item]) =>
          key !== 'id' && !key.startsWith('_sub') && !(key === 'skip-cert-verify' && item === false)
      )
    )
  )
}

async function freePort(): Promise<number> {
  const server = net.createServer()
  await new Promise<void>((resolve, reject) =>
    server.once('error', reject).listen(0, '127.0.0.1', resolve)
  )
  const port = (server.address() as net.AddressInfo).port
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve()))
  )
  return port
}

export async function convertProxySource(
  options: Options
): Promise<{ text: string; omittedConfig: string[] }> {
  if (!PROXY_EXPORT_FORMATS.includes(options.target)) throw new Error('Unsupported export format')
  if (!options.input.trim() || Buffer.byteLength(options.input, 'utf8') > 8 * 1024 * 1024)
    throw new Error('Invalid source content')
  if (options.target === 'sing-box') {
    let original: unknown
    try {
      original = parse(options.input)
    } catch {
      // Share links are handled by the existing converter.
    }
    if (Array.isArray(original))
      return { text: JSON.stringify(exportSingBoxNodes(original), null, 2), omittedConfig: [] }
    if (
      original &&
      typeof original === 'object' &&
      Array.isArray((original as NodeInput).proxies)
    ) {
      const config = original as NodeInput
      return {
        text: JSON.stringify(exportSingBoxNodes(config.proxies), null, 2),
        omittedConfig: Object.keys(config).filter((key) => key !== 'proxies')
      }
    }
  }
  let nativeProxies: unknown[] | undefined
  let omittedConfig: string[] = []
  try {
    const parsed = parse(options.input)
    if (
      parsed &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed) &&
      Array.isArray((parsed as NodeInput).proxies)
    ) {
      nativeProxies = (parsed as NodeInput).proxies
      omittedConfig = Object.keys(parsed).filter((key) => key !== 'proxies')
    }
  } catch {
    // Share links and other non-YAML formats are handled by the converter.
  }
  let rawInput = options.input
  if (nativeProxies) {
    rawInput = JSON.stringify(nativeProxies)
    if (!isDeepStrictEqual(JSON.parse(rawInput), nativeProxies))
      throw new Error('Source cannot preserve the supplied proxies')
    if (options.target === 'ClashMeta') {
      if (
        !nativeProxies.length ||
        nativeProxies.some((value) => !value || typeof value !== 'object' || Array.isArray(value))
      )
        throw new Error('Source contains no supported proxies')
      return { text: stringify({ proxies: nativeProxies }), omittedConfig }
    }
  }
  const converterInput = prepareJsonProxyInput(rawInput)
  if (options.target === 'ClashMeta' && converterInput) {
    if (!nativeProxies) validateNativeJsonNodes(JSON.parse(rawInput) as unknown[])
    return { text: stringify({ proxies: JSON.parse(rawInput) }), omittedConfig }
  }
  const controller = new AbortController()
  const timeout = setTimeout(
    () => controller.abort(),
    Math.max(1000, Math.min(30000, options.timeoutMs || 15000))
  )
  const onAbort = (): void => controller.abort()
  options.signal?.addEventListener('abort', onAbort, { once: true })
  if (options.signal?.aborted) controller.abort()
  const tempRoot = await realpath(os.tmpdir())
  const dir = await mkdtemp(path.join(tempRoot, 'clash-neo-convert-'))
  let child: ChildProcess | undefined
  try {
    const port = await freePort()
    const prefix = '/review-' + randomBytes(16).toString('hex')
    const base = `http://127.0.0.1:${port}${prefix}`
    const env = Object.fromEntries(
      Object.entries(process.env).filter(
        ([key]) => !/^SUB_STORE_/i.test(key) && !/^(HTTP|HTTPS|ALL|NO)_PROXY$/i.test(key)
      )
    )
    Object.assign(env, {
      ELECTRON_RUN_AS_NODE: '1',
      SUB_STORE_BACKEND_API_PORT: String(port),
      SUB_STORE_BACKEND_API_HOST: '127.0.0.1',
      SUB_STORE_DATA_BASE_PATH: dir,
      SUB_STORE_BACKEND_PREFIX: '1',
      SUB_STORE_FRONTEND_BACKEND_PATH: prefix,
      SUB_STORE_BACKEND_SYNC_CRON: '',
      SUB_STORE_BACKEND_DOWNLOAD_CRON: '',
      SUB_STORE_BACKEND_UPLOAD_CRON: ''
    })
    if (controller.signal.aborted) throw new Error('Conversion cancelled')
    child = spawn(process.execPath, [options.bundle], { env, windowsHide: true, stdio: 'ignore' })
    child.once('error', () => controller.abort())
    let ready = false
    while (!controller.signal.aborted && child.exitCode === null && child.signalCode === null) {
      try {
        const response = await fetch(base + '/api/subs', { signal: controller.signal })
        if (response.ok) {
          ready = true
          break
        }
      } catch {
        /* Wait for this isolated worker. */
      }
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    if (!ready) throw new Error('Converter unavailable')
    const record = {
      name: 'input',
      displayName: 'input',
      source: 'local',
      content: converterInput?.content ?? options.input,
      process: converterInput?.process ?? []
    }
    const request = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(record),
      signal: controller.signal
    }
    const preview = await fetch(base + '/api/preview/sub?target=JSON', request)
    const parsed = (await preview.json()) as { data?: { processed?: unknown[] } }
    if (!preview.ok || !Array.isArray(parsed.data?.processed) || parsed.data.processed.length === 0)
      throw new Error('Source contains no supported proxies')
    if (converterInput) {
      const original = JSON.parse(rawInput) as unknown[]
      const remaining = parsed.data.processed.map(comparableProxy)
      if (original.length !== remaining.length)
        throw new Error('Source contains unsupported proxies')
      for (const proxy of original.map(comparableProxy)) {
        const match = remaining.findIndex((candidate) => isDeepStrictEqual(candidate, proxy))
        if (match < 0) throw new Error('Source cannot preserve the supplied proxies')
        remaining.splice(match, 1)
      }
    }
    const create = await fetch(base + '/api/subs', request)
    if (!create.ok) throw new Error('Converter could not prepare the source')
    const output = await fetch(
      base + '/download/input?target=' + encodeURIComponent(options.target),
      { signal: controller.signal }
    )
    if (!output.ok) throw new Error('Converter could not export this format')
    const text = await output.text()
    if (!text.trim()) throw new Error('Target cannot preserve the source proxies')
    let exportedCount = -1
    if (options.target === 'JSON') {
      const result: unknown = JSON.parse(text)
      if (Array.isArray(result)) {
        exportedCount = result.length
        const remaining = result.map(comparableProxy)
        for (const proxy of parsed.data.processed.map(comparableProxy)) {
          const match = remaining.findIndex((candidate) => isDeepStrictEqual(candidate, proxy))
          if (match < 0) throw new Error('Target cannot preserve the source proxies')
          remaining.splice(match, 1)
        }
      }
    } else if (options.target === 'sing-box') {
      const result = JSON.parse(text) as { outbounds?: unknown[]; endpoints?: unknown[] }
      if (Array.isArray(result.outbounds) && Array.isArray(result.endpoints))
        exportedCount = result.outbounds.length + result.endpoints.length
    } else if (options.target === 'Egern') {
      const result = parse(text) as { proxies?: unknown[] }
      if (Array.isArray(result.proxies)) exportedCount = result.proxies.length
    } else {
      const reverse = await fetch(base + '/api/preview/sub?target=JSON', {
        ...request,
        body: JSON.stringify({ ...record, content: text, process: [] })
      })
      const result = (await reverse.json()) as { data?: { processed?: unknown[] } }
      if (reverse.ok && Array.isArray(result.data?.processed)) {
        exportedCount = result.data.processed.length
        const remaining = result.data.processed.map(comparableProxy)
        for (const proxy of parsed.data.processed.map(comparableProxy)) {
          const match = remaining.findIndex((candidate) => isDeepStrictEqual(candidate, proxy))
          if (match < 0) throw new Error('Target cannot preserve the source proxies')
          remaining.splice(match, 1)
        }
      }
    }
    if (exportedCount !== parsed.data.processed.length)
      throw new Error('Target cannot preserve the source proxies')
    if (options.target === 'sing-box' || options.target === 'Egern') {
      const allowed = new Set([
        'name',
        'type',
        'server',
        'port',
        'cipher',
        'password',
        'id',
        '_subName',
        '_subDisplayName',
        'udp',
        'skip-cert-verify'
      ])
      const decoded = options.target === 'sing-box' ? JSON.parse(text) : parse(text)
      const outputNodes: unknown[] =
        options.target === 'sing-box' ? decoded.outbounds : decoded.proxies
      const remaining = [...outputNodes]
      for (const value of parsed.data.processed) {
        if (!value || typeof value !== 'object' || Array.isArray(value))
          throw new Error('Target cannot preserve the source proxies')
        const proxy = value as Record<string, unknown>
        if (
          proxy.type !== 'ss' ||
          Object.keys(proxy).some((key) => !allowed.has(key)) ||
          (proxy.udp !== undefined && proxy.udp !== true) ||
          (proxy['skip-cert-verify'] !== undefined && proxy['skip-cert-verify'] !== false)
        )
          throw new Error('Target cannot preserve the source proxies')
        const match = remaining.findIndex((value) => {
          if (!value || typeof value !== 'object' || Array.isArray(value)) return false
          const entry = value as Record<string, unknown>
          const candidate = options.target === 'Egern' ? entry.shadowsocks : entry
          if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return false
          const node = candidate as Record<string, unknown>
          return (
            (options.target === 'Egern' || node.type === 'shadowsocks') &&
            (node.name ?? node.tag) === proxy.name &&
            node.server === proxy.server &&
            (node.port ?? node.server_port) === proxy.port &&
            node.method === proxy.cipher &&
            node.password === proxy.password &&
            (options.target !== 'Egern' || node.udp_relay === true)
          )
        })
        if (match < 0) throw new Error('Target cannot preserve the source proxies')
        remaining.splice(match, 1)
      }
    }
    return { text, omittedConfig }
  } finally {
    clearTimeout(timeout)
    options.signal?.removeEventListener('abort', onAbort)
    if (child && child.exitCode === null && child.signalCode === null) {
      const runningChild = child
      runningChild.kill()
      await Promise.race([
        new Promise((resolve) => runningChild.once('close', resolve)),
        new Promise((resolve) => setTimeout(resolve, 2000))
      ])
    }
    const resolved = await realpath(dir).catch(() => '')
    if (
      resolved &&
      path.dirname(resolved) === tempRoot &&
      path.basename(resolved).startsWith('clash-neo-convert-')
    )
      await rm(resolved, { recursive: true, force: true })
  }
}

type NodeInput = Record<string, unknown> & { proxies: unknown[] }
