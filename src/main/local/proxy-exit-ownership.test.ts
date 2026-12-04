import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import { createServer, get } from 'node:http'
import type { AddressInfo } from 'node:net'
import { describe, expect, it, vi } from 'vitest'
import { parse } from '../utils/yaml'
import { probeProxyExit } from './proxy-exit-probe'

const captured = vi.hoisted(() => ({ configuration: '' }))
vi.mock('node:child_process', () => ({
  spawn: (_executable: string, args: string[]) => {
    captured.configuration = readFileSync(args[3], 'utf8')
    const child = new EventEmitter() as EventEmitter & {
      exitCode: number | null
      signalCode: string | null
      kill: () => void
    }
    child.exitCode = null
    child.signalCode = null
    child.kill = () => {
      child.exitCode = 0
      queueMicrotask(() => child.emit('close'))
    }
    return child
  }
}))
describe('exit probe listener verification', () => {
  it('accepts a listener that forwards the challenge to its local server', async () => {
    const listener = createServer((request, response) => {
      if (!request.headers['proxy-authorization']) return void response.writeHead(407).end()
      const url = new URL(request.url || '')
      if (url.hostname.endsWith('.invalid')) {
        const forwarded = get(
          { hostname: '127.0.0.1', port: url.port, path: url.pathname },
          (upstream) => upstream.pipe(response)
        )
        forwarded.on('error', () => response.writeHead(502).end())
        return
      }
      response.writeHead(200).end(JSON.stringify({ ip: '203.0.113.10', country_code: 'JP' }))
    })
    await new Promise<void>((resolve) => listener.listen(0, '127.0.0.1', resolve))
    try {
      const testPort = (listener.address() as AddressInfo).port
      await expect(
        probeProxyExit({
          executable: 'unused',
          proxy: {
            name: 'test',
            type: 'http',
            server: '127.0.0.1',
            port: 1,
            'dialer-proxy': 'DIRECT'
          },
          endpoint: 'http://127.0.0.1:1/location',
          testPort,
          timeoutMs: 3000
        })
      ).resolves.toMatchObject({ country: 'JP' })
      const config = parse(captured.configuration) as { proxies: Array<Record<string, unknown>> }
      expect(config.proxies[0]['dialer-proxy']).toBe('DIRECT')
    } finally {
      await new Promise<void>((resolve) => listener.close(() => resolve()))
    }
  })
  it('rejects an unrelated listener that echoes the public challenge path', async () => {
    const impostor = createServer((request, response) => {
      if (!request.headers['proxy-authorization']) return void response.writeHead(407).end()
      const url = new URL(request.url || '')
      if (url.hostname.endsWith('.invalid'))
        return void response.writeHead(200).end(url.pathname.slice(1))
      response.writeHead(200).end(JSON.stringify({ ip: '203.0.113.10', country_code: 'US' }))
    })
    await new Promise<void>((resolve) => impostor.listen(0, '127.0.0.1', resolve))
    try {
      const testPort = (impostor.address() as AddressInfo).port
      await expect(
        probeProxyExit({
          executable: 'unused',
          proxy: { name: 'test', type: 'http', server: '127.0.0.1', port: 1 },
          endpoint: 'http://127.0.0.1:1/location',
          testPort,
          timeoutMs: 3000
        })
      ).rejects.toThrow('proxy listener')
    } finally {
      await new Promise<void>((resolve) => impostor.close(() => resolve()))
    }
  })
})
