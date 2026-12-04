import { timingSafeEqual } from 'node:crypto'
import http from 'node:http'

type PreviewHandler = (...args: unknown[]) => unknown | Promise<unknown>
const maxRequestBytes = 1024 * 1024

/** Serve only explicitly supplied handlers over an authenticated local socket. */
export function createPreviewBridge(
  token: string,
  handlers: Record<string, PreviewHandler>
): http.Server {
  if (!/^[a-f0-9]{64}$/i.test(token)) throw new Error('Invalid preview connection token')
  const expected = Buffer.from(`Bearer ${token}`)
  const send = (response: http.ServerResponse, status: number, body: unknown): void => {
    if (response.headersSent || response.destroyed) return
    const json = JSON.stringify(body ?? null)
    response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    response.end(json)
  }

  return http.createServer((request, response) => {
    const authorization = Buffer.from(request.headers.authorization || '')
    if (authorization.length !== expected.length || !timingSafeEqual(authorization, expected)) {
      send(response, 401, { error: 'Unauthorized' })
      request.resume()
      return
    }
    if (request.method !== 'POST' || request.url !== '/invoke') {
      send(response, 404, { error: 'Unknown operation' })
      request.resume()
      return
    }
    const chunks: Buffer[] = []
    let size = 0
    let tooLarge = false
    request.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > maxRequestBytes) {
        tooLarge = true
        send(response, 413, { error: 'Request too large' })
        request.resume()
      } else chunks.push(chunk)
    })
    request.on('end', () => {
      if (tooLarge) return
      let payload: unknown
      try {
        payload = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      } catch {
        send(response, 400, { error: 'Invalid request' })
        return
      }
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        send(response, 400, { error: 'Invalid request' })
        return
      }
      const { channel, args } = payload as { channel?: unknown; args?: unknown }
      if (typeof channel !== 'string' || !Array.isArray(args) || args.length > 10) {
        send(response, 400, { error: 'Invalid request' })
        return
      }
      if (!Object.hasOwn(handlers, channel) || typeof handlers[channel] !== 'function') {
        send(response, 404, { error: 'Unknown operation' })
        return
      }
      Promise.resolve()
        .then(() => handlers[channel](...args))
        .then((result) => send(response, 200, result))
        .catch((error: unknown) =>
          send(response, 422, {
            error: error instanceof Error ? error.message : 'Operation failed'
          })
        )
    })
  })
}
