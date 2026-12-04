import { execFile, spawn } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import http from 'node:http'
import net, { type AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { describe, expect, it, vi } from 'vitest'
import { parse } from '../utils/yaml'
import { normalizeSubscriptionInput } from './subscription-format'
import { exportSingBoxNodes } from './sing-box-format'

const executable = process.env.MIHOMO_EXECUTABLE
const suite = executable ? describe : describe.skip
suite('sing-box import with an isolated Mihomo core', () => {
  it('generates a valid VLESS REALITY configuration with explicit XUDP', async () => {
    if (!executable) throw new Error('Mihomo executable is missing')
    const input = JSON.stringify({
      outbounds: [
        {
          type: 'vless',
          tag: 'example',
          server: 'example.invalid',
          server_port: 443,
          uuid: '00000000-0000-4000-8000-000000000000',
          tls: {
            enabled: true,
            server_name: 'tls.example.invalid',
            utls: { enabled: true, fingerprint: 'chrome' },
            reality: {
              enabled: true,
              public_key: Buffer.alloc(32, 1).toString('base64url'),
              short_id: '0123'
            }
          }
        }
      ]
    })
    const result = await normalizeSubscriptionInput(input, 100, async () => {
      throw new Error('Unexpected external conversion')
    })
    expect(
      (parse(result.data) as { proxies: Array<Record<string, unknown>> }).proxies[0]
    ).toMatchObject({
      udp: true,
      'packet-encoding': 'xudp',
      'reality-opts': { 'short-id': '0123' }
    })
    const dir = await mkdtemp(path.join(os.tmpdir(), 'clash-sing-box-test-'))
    try {
      const file = path.join(dir, 'config.yaml')
      await writeFile(file, result.data)
      const check = await promisify(execFile)(executable, ['-d', dir, '-f', file, '-t'], {
        windowsHide: true,
        timeout: 10000
      })
      expect(check.stdout).toMatch(/successful/i)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  }, 20000)
})

const singBoxExecutable = process.env.SING_BOX_EXECUTABLE
const singBoxSuite = singBoxExecutable ? describe : describe.skip
singBoxSuite('HTTP export with an isolated sing-box core', () => {
  it.each([false, true])(
    'connects through the exported HTTP proxy with authentication=%s',
    async (auth) => {
      if (!singBoxExecutable) throw new Error('sing-box executable is missing')
      const upstream = http.createServer()
      const requests: Array<{ target?: string; authorization?: string }> = []
      upstream.on('connect', (request, socket) => {
        socket.on('error', () => {})
        requests.push({
          target: request.url,
          authorization: request.headers['proxy-authorization']
        })
        socket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
        socket.once('data', () => {
          socket.end('HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok')
        })
      })
      await new Promise<void>((resolve) => upstream.listen(0, '127.0.0.1', resolve))
      const socket = net.createServer()
      await new Promise<void>((resolve) => socket.listen(0, '127.0.0.1', resolve))
      const port = (socket.address() as AddressInfo).port
      await new Promise<void>((resolve) => socket.close(() => resolve()))
      const dir = await mkdtemp(path.join(os.tmpdir(), 'clash-sing-box-http-'))
      const file = path.join(dir, 'config.json')
      const exported = exportSingBoxNodes([
        {
          name: 'exported',
          type: 'http',
          server: '127.0.0.1',
          port: (upstream.address() as AddressInfo).port,
          ...(auth ? { username: 'test', password: 'secret' } : {})
        }
      ])
      await writeFile(
        file,
        JSON.stringify({
          log: { level: 'error' },
          inbounds: [{ type: 'http', listen: '127.0.0.1', listen_port: port }],
          outbounds: exported.outbounds,
          route: { final: 'exported' }
        })
      )
      const child = spawn(singBoxExecutable, ['run', '-c', file], {
        cwd: dir,
        windowsHide: true,
        stdio: 'ignore'
      })
      try {
        await vi.waitFor(
          async () => {
            if (child.exitCode !== null) throw new Error('sing-box stopped')
            const connected = await new Promise<boolean>((resolve) => {
              const client = net.connect(port, '127.0.0.1')
              client.once('connect', () => {
                client.destroy()
                resolve(true)
              })
              client.once('error', () => resolve(false))
            })
            expect(connected).toBe(true)
          },
          { timeout: 10000 }
        )
        const body = await new Promise<string>((resolve, reject) => {
          const request = http.get(
            { host: '127.0.0.1', port, path: 'http://example.invalid/test' },
            (response) => {
              let result = ''
              response.setEncoding('utf8')
              response.on('data', (chunk: string) => {
                result += chunk
              })
              response.once('end', () => resolve(result))
              response.once('error', reject)
            }
          )
          request.setTimeout(5000, () => request.destroy(new Error('Request timed out')))
          request.once('error', reject)
        })
        expect(body).toBe('ok')
        expect(requests).toEqual([
          {
            target: 'example.invalid:80',
            authorization: auth
              ? `Basic ${Buffer.from('test:secret').toString('base64')}`
              : undefined
          }
        ])
      } finally {
        if (child.exitCode === null && child.signalCode === null) {
          child.kill()
          await new Promise<void>((resolve) => child.once('close', () => resolve()))
        }
        await new Promise<void>((resolve) => upstream.close(() => resolve()))
        await rm(dir, { recursive: true, force: true })
      }
    },
    20000
  )
})
