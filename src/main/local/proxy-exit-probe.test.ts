import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { describe, expect, it } from 'vitest'
import { probeProxyExit, verifyProbePort } from './proxy-exit-probe'

describe('isolated proxy port ownership', () => {
  const challenge = { url: 'http://probe.invalid/check', expected: 'probe-response' }
  it('rejects an unrelated listener before sending a location request', async () => {
    const server = createServer((_request, response) => response.writeHead(200).end('unrelated'))
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    try {
      const port = (server.address() as AddressInfo).port
      await expect(
        verifyProbePort(port, new AbortController().signal, 'Basic dGVzdDp0ZXN0', challenge)
      ).rejects.toThrow('proxy listener')
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  })
  it('rejects another authenticated proxy that does not accept the probe credentials', async () => {
    const server = createServer((_request, response) => response.writeHead(407).end())
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    try {
      const port = (server.address() as AddressInfo).port
      await expect(
        verifyProbePort(port, new AbortController().signal, 'Basic dGVzdDp0ZXN0', challenge)
      ).rejects.toThrow('proxy listener')
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  })
  it('checks ownership using a dedicated local challenge rather than the proxy target', async () => {
    const requests: string[] = []
    const server = createServer((request, response) => {
      requests.push(request.url || '')
      if (!request.headers['proxy-authorization']) response.writeHead(407).end()
      else if (request.url === challenge.url) response.writeHead(200).end(challenge.expected)
      else response.writeHead(502).end()
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    try {
      const port = (server.address() as AddressInfo).port
      await verifyProbePort(port, AbortSignal.timeout(1000), 'Basic dGVzdDp0ZXN0', challenge)
      expect(requests).toEqual([challenge.url, challenge.url])
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  })
  it('rejects an authenticated listener that returns the wrong challenge', async () => {
    const server = createServer((request, response) => {
      if (!request.headers['proxy-authorization']) response.writeHead(407).end()
      else response.writeHead(200).end('wrong response')
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    try {
      const port = (server.address() as AddressInfo).port
      await expect(
        verifyProbePort(port, AbortSignal.timeout(1000), 'Basic dGVzdDp0ZXN0', challenge)
      ).rejects.toThrow('proxy listener')
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  })
  it('retries a transient local routing failure without contacting the tested proxy', async () => {
    let attempts = 0
    const server = createServer((request, response) => {
      if (!request.headers['proxy-authorization']) response.writeHead(407).end()
      else if (++attempts < 3) response.writeHead(502).end()
      else response.writeHead(200).end(challenge.expected)
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    try {
      const port = (server.address() as AddressInfo).port
      await verifyProbePort(port, AbortSignal.timeout(2000), 'Basic dGVzdDp0ZXN0', challenge)
      expect(attempts).toBe(3)
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  })
})

describe('chained proxy validation', () => {
  it('rejects missing or cyclic dependencies before starting the engine', async () => {
    const proxy = {
      name: 'exit',
      type: 'http',
      server: '127.0.0.1',
      port: 8080,
      'dialer-proxy': 'hop'
    }
    const base = { executable: 'unused', proxy, endpoint: 'http://127.0.0.1:1/location' }
    await expect(probeProxyExit(base)).rejects.toThrow('dependencies')
    await expect(
      probeProxyExit({
        ...base,
        dependencies: [
          { name: 'hop', type: 'http', server: '127.0.0.1', port: 8081, 'dialer-proxy': 'exit' }
        ]
      })
    ).rejects.toThrow('dependencies')
  })
})

const executable = process.env.MIHOMO_EXECUTABLE
const suite = executable ? describe : describe.skip
function requireExecutable(): string {
  if (!executable) throw new Error('Mihomo executable is missing')
  return executable
}
suite('exit probe failures', () => {
  it('does not start a check after cancellation', async () => {
    const controller = new AbortController()
    controller.abort()
    await expect(
      probeProxyExit({
        executable: requireExecutable(),
        proxy: { name: 'cancelled', type: 'http', server: '127.0.0.1', port: 1 },
        endpoint: 'http://127.0.0.1:1/location',
        signal: controller.signal
      })
    ).rejects.toThrow()
  })
})
suite('isolated proxy exit probe', () => {
  it('measures the exit through every node in a proxy chain', async () => {
    const net = await import('node:net')
    let hops = 0
    let exits = 0
    const exit = createServer((_request, response) => {
      exits++
      response.writeHead(200, { 'Content-Type': 'application/json' })
      response.end(JSON.stringify({ ip: '203.0.113.8', country_code: 'SG' }))
    })
    exit.on('connect', (_request, socket) => {
      exits++
      socket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
      socket.once('data', () => {
        const body = JSON.stringify({ ip: '203.0.113.8', country_code: 'SG' })
        socket.end(
          `HTTP/1.1 200 OK\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`
        )
      })
    })
    await new Promise<void>((resolve) => exit.listen(0, '127.0.0.1', resolve))
    const exitPort = (exit.address() as AddressInfo).port
    const hop = createServer()
    hop.on('connect', (request, socket, head) => {
      hops++
      if (request.url !== `127.0.0.1:${exitPort}`) {
        socket.destroy()
        return
      }
      const upstream = net.connect(exitPort, '127.0.0.1', () => {
        socket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
        if (head.length) upstream.write(head)
        upstream.pipe(socket)
        socket.pipe(upstream)
      })
      upstream.on('error', () => socket.destroy())
      socket.on('error', () => upstream.destroy())
    })
    await new Promise<void>((resolve) => hop.listen(0, '127.0.0.1', resolve))
    try {
      const hopPort = (hop.address() as AddressInfo).port
      const result = await probeProxyExit({
        executable: requireExecutable(),
        proxy: {
          name: 'exit',
          type: 'http',
          server: '127.0.0.1',
          port: exitPort,
          'dialer-proxy': 'hop'
        },
        dependencies: [{ name: 'hop', type: 'http', server: '127.0.0.1', port: hopPort }],
        endpoint: 'http://127.0.0.1:1/location',
        timeoutMs: 10000
      })
      expect(result.country).toBe('SG')
      expect(hops).toBeGreaterThan(0)
      expect(exits).toBeGreaterThan(0)
    } finally {
      await Promise.all([
        new Promise<void>((resolve) => hop.close(() => resolve())),
        new Promise<void>((resolve) => exit.close(() => resolve()))
      ])
    }
  }, 20000)
  it('starts when TCP is available but the same UDP port is unavailable', async (context) => {
    const dgram = await import('node:dgram')
    const net = await import('node:net')
    const { execFileSync } = await import('node:child_process')
    const candidates: number[] = []
    if (process.platform === 'win32') {
      const output = execFileSync(
        'netsh',
        ['interface', 'ipv4', 'show', 'excludedportrange', 'protocol=udp'],
        { encoding: 'utf8' }
      )
      for (const match of output.matchAll(/^\s*(\d+)\s+(\d+)/gm)) {
        const start = Number(match[1]),
          end = Number(match[2])
        candidates.push(start, Math.floor((start + end) / 2), end)
      }
    }
    let mixedPort = 0
    for (const candidate of [...candidates, ...Array.from({ length: 100 }, () => 0)]) {
      const tcp = net.createServer()
      const tcpAvailable = await new Promise<boolean>((resolve) => {
        tcp.once('error', () => resolve(false))
        tcp.listen(candidate, '127.0.0.1', () => resolve(true))
      })
      if (!tcpAvailable) continue
      const port = (tcp.address() as AddressInfo).port
      await new Promise<void>((resolve) => tcp.close(() => resolve()))
      const udp = dgram.createSocket('udp4')
      const available = await new Promise<boolean>((resolve) => {
        udp.once('error', () => resolve(false))
        udp.bind(port, '127.0.0.1', () => resolve(true))
      })
      try {
        udp.close()
      } catch {
        /* Failed binds have no open handle. */
      }
      if (!available) {
        mixedPort = port
        break
      }
    }
    if (!mixedPort) context.skip()
    const proxy = createServer((_req, res) =>
      res.writeHead(200).end(JSON.stringify({ ip: '203.0.113.7', country_code: 'JP' }))
    )
    proxy.on('connect', (_req, socket) => {
      socket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
      socket.once('data', () => {
        const body = JSON.stringify({ ip: '203.0.113.7', country_code: 'JP' })
        socket.end(
          `HTTP/1.1 200 OK\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`
        )
      })
    })
    await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve))
    try {
      const proxyPort = (proxy.address() as AddressInfo).port
      const location = await probeProxyExit({
        executable: requireExecutable(),
        proxy: { name: 'test', type: 'http', server: '127.0.0.1', port: proxyPort },
        endpoint: `http://127.0.0.1:${proxyPort}/location`,
        timeoutMs: 5000,
        testPort: mixedPort
      })
      expect(location.country).toBe('JP')
    } finally {
      await new Promise<void>((resolve) => proxy.close(() => resolve()))
    }
  }, 12000)
  it('measures through the requested proxy using a separate loopback-only engine', async () => {
    let forwarded = 0
    const leakedCredentials: string[] = []
    const fakeProxy = createServer((req, res) => {
      forwarded++
      if (req.headers['proxy-authorization'])
        leakedCredentials.push(req.headers['proxy-authorization'])
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ ip: '203.0.113.7', country_code: 'JP' }))
    })
    fakeProxy.on('connect', (request, socket) => {
      forwarded++
      if (request.headers['proxy-authorization'])
        leakedCredentials.push(request.headers['proxy-authorization'])
      socket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
      socket.once('data', () => {
        const body = JSON.stringify({ ip: '203.0.113.7', country_code: 'JP' })
        socket.end(
          `HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`
        )
      })
    })
    await new Promise<void>((resolve) => fakeProxy.listen(0, '127.0.0.1', resolve))
    try {
      const port = (fakeProxy.address() as AddressInfo).port
      const result = await probeProxyExit({
        executable: requireExecutable(),
        proxy: { name: 'test', type: 'http', server: '127.0.0.1', port },
        endpoint: `http://127.0.0.1:${port}/location`,
        timeoutMs: 10000
      })
      expect(result.country).toBe('JP')
      expect(result.checkedAt).toBeGreaterThan(0)
      expect(forwarded).toBe(1)
      expect(leakedCredentials).toEqual([])
    } finally {
      await new Promise<void>((resolve) => fakeProxy.close(() => resolve()))
    }
  }, 20000)
})

suite('isolated HTTPS exit probe', () => {
  it('validates TLS and forwards the lookup through the selected proxy', async () => {
    const fs = await import('node:fs/promises')
    const https = await import('node:https')
    const net = await import('node:net')
    const path = await import('node:path')
    const cert = await fs.readFile(
      path.resolve('src/main/local/fixtures/review-test-cert.pem'),
      'utf8'
    )
    const key = await fs.readFile(
      path.resolve('src/main/local/fixtures/review-test-key.pem'),
      'utf8'
    )
    const geo = https.createServer({ cert, key }, (_req, res) =>
      res.end(JSON.stringify({ ip: '203.0.113.9', country_code: 'SG' }))
    )
    await new Promise<void>((resolve) => geo.listen(0, '127.0.0.1', resolve))
    const geoPort = (geo.address() as AddressInfo).port
    let tunnels = 0
    const proxy = createServer()
    proxy.on('connect', (_request, socket, head) => {
      tunnels++
      const upstream = net.connect(geoPort, '127.0.0.1', () => {
        socket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
        if (head.length) upstream.write(head)
        upstream.pipe(socket)
        socket.pipe(upstream)
      })
      upstream.on('error', () => socket.destroy())
      socket.on('error', () => upstream.destroy())
    })
    await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve))
    try {
      const port = (proxy.address() as AddressInfo).port
      const result = await probeProxyExit({
        executable: requireExecutable(),
        proxy: { name: 'test', type: 'http', server: '127.0.0.1', port },
        endpoint: `https://localhost:${geoPort}/location`,
        timeoutMs: 10000,
        trustedCa: cert
      })
      expect(result.country).toBe('SG')
      expect(tunnels).toBeGreaterThan(0)
    } finally {
      await Promise.all([
        new Promise<void>((resolve) => proxy.close(() => resolve())),
        new Promise<void>((resolve) => geo.close(() => resolve()))
      ])
    }
  }, 20000)
})
