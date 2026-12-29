import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import http from 'node:http'
import http2 from 'node:http2'
import https from 'node:https'
import net, { type AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import type { TLSSocket } from 'node:tls'
import { describe, expect, it } from 'vitest'
import { stringify } from '../utils/yaml'
import { exportSingBoxNodes, importSingBoxNodes } from './sing-box-format'

const executable = process.env.MIHOMO_EXECUTABLE
const suite = executable ? describe : describe.skip
type Observation = {
  path: string
  host: string
  token?: string
  servername?: string | false | null
  alpn?: string | false | null
}

async function listen(server: net.Server): Promise<number> {
  await new Promise<void>((resolve, reject) =>
    server.once('error', reject).listen(0, '127.0.0.1', resolve)
  )
  return (server.address() as AddressInfo).port
}

suite('converted transports with an isolated Mihomo core', () => {
  it.each(['ws', 'wss', 'ws-default', 'grpc'] as const)(
    'sends a %s request with the converted settings',
    async (kind) => {
      if (!executable) throw new Error('Mihomo executable is missing')
      let received!: (value: Observation) => void
      const requestSeen = new Promise<Observation>((resolve) => {
        received = resolve
      })
      const upstream =
        kind === 'ws' || kind === 'ws-default'
          ? http.createServer()
          : kind === 'wss'
            ? https.createServer({
                key: await readFile(
                  path.join(process.cwd(), 'src/main/local/fixtures/review-test-key.pem')
                ),
                cert: await readFile(
                  path.join(process.cwd(), 'src/main/local/fixtures/review-test-cert.pem')
                ),
                ALPNProtocols: ['http/1.1']
              })
            : http2.createServer()
      const sockets = new Set<net.Socket>()
      upstream.on('connection', (socket) => {
        sockets.add(socket)
        socket.on('close', () => sockets.delete(socket))
      })
      if (kind !== 'grpc') {
        ;(upstream as http.Server).on('upgrade', (request, socket) => {
          received({
            path: request.url || '',
            host: request.headers.host || '',
            token: request.headers['x-token'] as string,
            ...(kind === 'wss'
              ? {
                  servername: (request.socket as TLSSocket).servername,
                  alpn: (request.socket as TLSSocket).alpnProtocol
                }
              : {})
          })
          socket.destroy()
        })
      } else {
        ;(upstream as http2.Http2Server).on('stream', (stream, headers) => {
          received({ path: String(headers[':path']), host: String(headers[':authority']) })
          ;(stream as http2.ServerHttp2Stream).respond({
            ':status': 200,
            'content-type': 'application/grpc'
          })
          stream.end()
        })
      }
      const upstreamPort = await listen(upstream)
      const available = net.createServer()
      const proxyPort = await listen(available)
      const controller = net.createServer()
      const controllerPort = await listen(controller)
      await new Promise<void>((resolve) => available.close(() => resolve()))
      await new Promise<void>((resolve) => controller.close(() => resolve()))
      const proxy = {
        name: 'example',
        type: 'vless',
        server: '127.0.0.1',
        port: upstreamPort,
        uuid: '00000000-0000-4000-8000-000000000000',
        udp: true,
        network: kind === 'wss' || kind === 'ws-default' ? 'ws' : kind,
        ...(kind === 'wss'
          ? { tls: true, servername: 'origin.example.invalid', 'skip-cert-verify': true }
          : {}),
        ...(kind !== 'grpc'
          ? {
              'ws-opts': {
                path: '/proxy',
                headers: { Host: 'edge.example.invalid', 'X-Token': 'test' }
              }
            }
          : { 'grpc-opts': { 'grpc-service-name': 'example-service' } })
      }
      const converted =
        kind === 'ws-default'
          ? importSingBoxNodes({
              outbounds: [
                {
                  type: 'vless',
                  tag: 'example',
                  server: '127.0.0.1',
                  server_port: upstreamPort,
                  uuid: proxy.uuid,
                  transport: { type: 'ws', path: '/proxy' }
                }
              ]
            })
          : importSingBoxNodes(exportSingBoxNodes([proxy]))
      const dir = await mkdtemp(path.join(os.tmpdir(), 'clash-transport-test-'))
      const username = 'probe',
        password = randomBytes(24).toString('hex')
      const secret = randomBytes(24).toString('hex')
      const authorization = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`
      const file = path.join(dir, 'config.yaml')
      await writeFile(
        file,
        stringify({
          port: proxyPort,
          'allow-lan': false,
          'bind-address': '127.0.0.1',
          'external-controller': `127.0.0.1:${controllerPort}`,
          secret,
          'skip-auth-prefixes': [],
          authentication: [`${username}:${password}`],
          mode: 'rule',
          'log-level': 'silent',
          tun: { enable: false },
          proxies: converted,
          rules: ['MATCH,example']
        })
      )
      const child = spawn(executable, ['-d', dir, '-f', file], {
        windowsHide: true,
        stdio: 'ignore'
      })
      try {
        let ready = false
        for (let i = 0; i < 100 && child.exitCode === null; i++) {
          try {
            const response = await fetch(`http://127.0.0.1:${controllerPort}/proxies/example`, {
              headers: { Authorization: `Bearer ${secret}` },
              signal: AbortSignal.timeout(500)
            })
            if (response.ok) {
              ready = true
              break
            }
          } catch {
            // Wait for the isolated controller to start.
          }
          await new Promise((resolve) => setTimeout(resolve, 50))
        }
        expect(ready).toBe(true)
        let proxyReady = false
        for (let i = 0; i < 100 && child.exitCode === null; i++) {
          try {
            const status = await new Promise<number | undefined>((resolve, reject) => {
              const check = http.request(
                {
                  host: '127.0.0.1',
                  port: proxyPort,
                  path: 'http://target.invalid/',
                  // The 407 readiness probe must not supply a socket to the real request.
                  agent: false,
                  signal: AbortSignal.timeout(500)
                },
                (response) => {
                  response.resume()
                  resolve(response.statusCode)
                }
              )
              check.once('error', reject)
              check.end()
            })
            if (status === 407) {
              proxyReady = true
              break
            }
          } catch {
            // Wait for the authenticated loopback listener.
          }
          await new Promise((resolve) => setTimeout(resolve, 50))
        }
        expect(proxyReady).toBe(true)
        const request = http.request({
          host: '127.0.0.1',
          port: proxyPort,
          agent: false,
          method: 'GET',
          path: 'http://target.invalid/',
          headers: { Host: 'target.invalid', 'Proxy-Authorization': authorization }
        })
        let timer: ReturnType<typeof setTimeout> | undefined
        const failure = new Promise<never>((_, reject) => {
          request.once('error', reject)
          timer = setTimeout(() => reject(new Error('Transport request not received')), 10000)
        })
        request.end()
        const observation = await Promise.race([requestSeen, failure]).finally(() => {
          clearTimeout(timer)
          request.destroy()
        })
        if (kind === 'ws-default')
          expect(observation).toMatchObject({ path: '/proxy', host: `127.0.0.1:${upstreamPort}` })
        else if (kind !== 'grpc')
          expect(observation).toMatchObject({
            path: '/proxy',
            host: 'edge.example.invalid',
            token: 'test',
            ...(kind === 'wss' ? { servername: 'origin.example.invalid', alpn: 'http/1.1' } : {})
          })
        else expect(observation.path).toBe('/example-service/Tun')
      } finally {
        if (child.exitCode === null && child.signalCode === null) {
          child.kill()
          await new Promise<void>((resolve) => child.once('close', () => resolve()))
        }
        for (const socket of sockets) socket.destroy()
        await new Promise<void>((resolve) => upstream.close(() => resolve()))
        await rm(dir, { recursive: true, force: true })
      }
    },
    30000
  )
})
