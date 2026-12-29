import { spawn, type ChildProcess } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtemp, rmdir, unlink, writeFile } from 'node:fs/promises'
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import tls from 'node:tls'
import { setTimeout as delay } from 'node:timers/promises'
import { stringify } from '../utils/yaml'
import type { ProxyLocation } from './proxy-catalog'
import { resolveProxyDependencies } from './proxy-catalog'

type ProbeOptions = {
  executable: string
  proxy: Record<string, unknown>
  dependencies?: Record<string, unknown>[]
  endpoint?: string
  timeoutMs?: number
  trustedCa?: string
  signal?: AbortSignal
  testPort?: number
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

function getResponse(
  port: number,
  target: URL,
  signal: AbortSignal,
  authorization: string,
  trustedCa?: string
): Promise<string> {
  return new Promise((resolve, reject) => {
    const receive = (response: http.IncomingMessage): void => {
      if (response.statusCode !== 200) {
        response.resume()
        reject(new Error('Location service failed'))
        return
      }
      let body = ''
      response.setEncoding('utf8')
      response.on('data', (chunk: string) => {
        body += chunk
        if (body.length > 65536) response.destroy(new Error('Location response too large'))
      })
      response.once('end', () => resolve(body))
      response.once('error', reject)
    }
    if (target.protocol === 'http:') {
      const request = http.request(
        {
          hostname: '127.0.0.1',
          port,
          path: target.href,
          method: 'GET',
          headers: { Host: target.host, 'Proxy-Authorization': authorization },
          signal
        },
        receive
      )
      request.once('error', reject)
      request.end()
      return
    }
    const tunnel = http.request({
      hostname: '127.0.0.1',
      port,
      path: `${target.hostname}:${target.port || 443}`,
      method: 'CONNECT',
      headers: { 'Proxy-Authorization': authorization },
      signal
    })
    tunnel.once('connect', (response, socket) => {
      if (response.statusCode !== 200) {
        socket.destroy()
        reject(new Error('Proxy tunnel failed'))
        return
      }
      const secure = tls.connect({
        socket,
        servername: target.hostname,
        ...(trustedCa ? { ca: trustedCa } : {})
      })
      const agent = new https.Agent()
      agent.createConnection = () => secure
      const request = https.request(target, { agent, signal }, receive)
      request.once('error', reject)
      secure.once('error', reject)
      request.end()
    })
    tunnel.once('error', reject)
    tunnel.end()
  })
}

/** Verify that the loopback listener requires proxy authentication before using it. */
export async function verifyProbePort(
  port: number,
  signal: AbortSignal,
  authorization: string,
  target: { url: string; expected: string }
): Promise<void> {
  const challenge = (auth?: string): Promise<{ status: number | undefined; body: string }> =>
    new Promise((resolve, reject) => {
      const request = http.request(
        {
          hostname: '127.0.0.1',
          port,
          path: target.url,
          agent: false,
          method: 'GET',
          signal,
          headers: {
            Host: new URL(target.url).host,
            ...(auth ? { 'Proxy-Authorization': auth } : {})
          }
        },
        (response) => {
          let body = ''
          response.setEncoding('utf8')
          response.on('data', (chunk: string) => {
            body += chunk
            if (body.length > 4096) response.destroy(new Error('Unexpected proxy listener'))
          })
          response.once('end', () => resolve({ status: response.statusCode, body }))
          response.once('error', reject)
        }
      )
      request.once('error', reject)
      request.end()
    })
  const anonymous = await challenge()
  if (anonymous.status !== 407) throw new Error('Unexpected proxy listener')
  for (let attempt = 0; attempt < 3; attempt++) {
    const authenticated = await challenge(authorization)
    if (authenticated.status === 200 && authenticated.body === target.expected) return
    if (![502, 503, 504].includes(authenticated.status || 0) || attempt === 2)
      throw new Error('Unexpected proxy listener')
    await delay(100, undefined, { signal })
  }
}

async function waitForListener(
  port: number,
  child: ChildProcess,
  signal: AbortSignal
): Promise<void> {
  while (!signal.aborted) {
    if (child.exitCode !== null || child.signalCode !== null)
      throw new Error('Isolated proxy engine stopped')
    const ready = await new Promise<boolean>((resolve) => {
      const socket = net.connect(port, '127.0.0.1')
      socket.once('connect', () => {
        socket.destroy()
        resolve(true)
      })
      socket.once('error', () => resolve(false))
    })
    if (ready) return
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('Location check timed out')
}

export async function probeProxyJson(options: ProbeOptions): Promise<Record<string, unknown>> {
  const target = new URL(options.endpoint || 'https://api.ip.sb/geoip')
  if (
    target.protocol !== 'https:' &&
    !(target.protocol === 'http:' && target.hostname === '127.0.0.1')
  )
    throw new Error('Location endpoint must use HTTPS')
  if (options.trustedCa && !['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname))
    throw new Error('Custom test certificates are limited to loopback')
  if (
    options.testPort !== undefined &&
    (!['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname) ||
      !Number.isInteger(options.testPort) ||
      options.testPort < 1 ||
      options.testPort > 65535)
  )
    throw new Error('Test ports are limited to loopback')
  const nodes = [options.proxy, ...(options.dependencies || [])]
  const dependencies = resolveProxyDependencies(nodes, 0)
  if (!dependencies || dependencies.length !== nodes.length - 1)
    throw new Error('Chained proxies need their dependencies to be checked')
  const names = new Map<string, string>()
  for (const [index, node] of nodes.entries()) {
    if (nodes.length === 1) break
    if (typeof node.name !== 'string' || !node.name || names.has(node.name))
      throw new Error('Chained proxies need unique node names')
    names.set(node.name, index === 0 ? 'probe-target' : `probe-hop-${index}`)
  }
  const isolatedNodes = nodes.map((node, index) => {
    const clone = structuredClone(node)
    clone.name = index === 0 ? 'probe-target' : `probe-hop-${index}`
    if (typeof clone['dialer-proxy'] === 'string' && clone['dialer-proxy'] !== 'DIRECT')
      clone['dialer-proxy'] = names.get(clone['dialer-proxy'])
    return clone
  })
  const controller = new AbortController()
  const timeout = setTimeout(
    () => controller.abort(),
    Math.max(1000, Math.min(30000, options.timeoutMs || 15000))
  )
  const onAbort = (): void => controller.abort()
  options.signal?.addEventListener('abort', onAbort, { once: true })
  if (options.signal?.aborted) controller.abort()
  const dir = await mkdtemp(path.join(os.tmpdir(), 'clash-neo-probe-'))
  const file = path.join(dir, 'config.yaml')
  let child: ChildProcess | undefined
  let challengeServer: http.Server | undefined
  try {
    const port = options.testPort ?? (await freePort())
    const password = randomBytes(24).toString('hex')
    const authorization = `Basic ${Buffer.from(`probe:${password}`).toString('base64')}`
    const challengeToken = randomBytes(24).toString('hex')
    const challengeResponse = randomBytes(24).toString('hex')
    const challengeHost = `probe-${challengeToken}.invalid`
    const server = http.createServer((request, response) => {
      if (request.method === 'GET' && request.url === `/${challengeToken}`)
        response.writeHead(200, { 'Content-Type': 'text/plain' }).end(challengeResponse)
      else response.writeHead(404).end()
    })
    challengeServer = server
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(0, '127.0.0.1', resolve)
    })
    const challengePort = (server.address() as net.AddressInfo).port
    const config = {
      port,
      'allow-lan': false,
      'bind-address': '127.0.0.1',
      mode: 'rule',
      'log-level': 'silent',
      'find-process-mode': 'off',
      authentication: [`probe:${password}`],
      'skip-auth-prefixes': [],
      hosts: { [challengeHost]: '127.0.0.1' },
      tun: { enable: false },
      proxies: isolatedNodes,
      rules: [`DOMAIN,${challengeHost},DIRECT`, 'MATCH,probe-target']
    }
    await writeFile(file, stringify(config), { mode: 0o600 })
    if (controller.signal.aborted) throw new Error('Location check cancelled')
    child = spawn(options.executable, ['-d', dir, '-f', file], {
      windowsHide: true,
      stdio: 'ignore'
    })
    child.once('error', () => controller.abort())
    await waitForListener(port, child, controller.signal)
    await verifyProbePort(port, controller.signal, authorization, {
      url: `http://${challengeHost}:${challengePort}/${challengeToken}`,
      expected: challengeResponse
    })
    return JSON.parse(
      await getResponse(port, target, controller.signal, authorization, options.trustedCa)
    ) as Record<string, unknown>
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
    const server = challengeServer
    if (server?.listening) await new Promise<void>((resolve) => server.close(() => resolve()))
    await unlink(file).catch(() => {})
    for (const name of ['cache.db', 'cache.db-wal', 'cache.db-shm']) {
      await unlink(path.join(dir, name)).catch(() => {})
    }
    await rmdir(dir).catch(() => {})
  }
}

export async function probeProxyExit(options: ProbeOptions): Promise<ProxyLocation> {
  const body = await probeProxyJson(options)
  if (
    typeof body.ip !== 'string' ||
    !net.isIP(body.ip) ||
    typeof body.country_code !== 'string' ||
    !/^[A-Z]{2}$/.test(body.country_code)
  )
    throw new Error('Location service returned invalid data')
  return { country: body.country_code, checkedAt: Date.now() }
}
