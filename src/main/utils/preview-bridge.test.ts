import { randomBytes } from 'node:crypto'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { createPreviewBridge } from './preview-bridge'

describe('native preview connection', () => {
  const token = 'a'.repeat(64)
  let server: ReturnType<typeof createPreviewBridge>
  let socketPath: string
  let handler: Mock<(value: unknown) => Promise<{ value: unknown }>>

  beforeEach(async () => {
    const id = randomBytes(16).toString('hex')
    socketPath =
      process.platform === 'win32'
        ? `\\\\.\\pipe\\clash-neo-test-${id}`
        : path.join(os.tmpdir(), `clash-neo-test-${id}.sock`)
    handler = vi.fn(async (value: unknown) => ({ value }))
    server = createPreviewBridge(token, { addSource: handler })
    await new Promise<void>((resolve, reject) =>
      server.once('error', reject).listen(socketPath, resolve)
    )
  })

  afterEach(async () => {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve()))
    )
  })

  const invoke = (socket: string, authorization: string, data: string, requestPath = '/invoke') =>
    new Promise<{ status: number; body: string }>((resolve, reject) => {
      const request = http.request(
        {
          socketPath: socket,
          path: requestPath,
          method: 'POST',
          headers: { Authorization: authorization, 'Content-Type': 'application/json' }
        },
        (response) => {
          let body = ''
          response.on('data', (chunk) => {
            body += chunk
          })
          response.on('end', () => resolve({ status: response.statusCode || 0, body }))
        }
      )
      request.on('error', reject)
      request.end(data)
    })

  it('calls an allowed existing handler after authentication', async () => {
    const result = await invoke(
      socketPath,
      `Bearer ${token}`,
      JSON.stringify({ channel: 'addSource', args: ['example'] })
    )
    expect(result.status).toBe(200)
    expect(JSON.parse(result.body)).toEqual({ value: 'example' })
    expect(handler).toHaveBeenCalledWith('example')
  })

  it('rejects missing and incorrect credentials without invoking a handler', async () => {
    for (const auth of ['', `Bearer ${'b'.repeat(64)}`]) {
      expect(
        (await invoke(socketPath, auth, JSON.stringify({ channel: 'addSource', args: [] }))).status
      ).toBe(401)
    }
    expect(handler).not.toHaveBeenCalled()
  })

  it('rejects unknown operations and malformed payloads', async () => {
    expect(
      (
        await invoke(
          socketPath,
          `Bearer ${token}`,
          JSON.stringify({ channel: '__proto__', args: [] })
        )
      ).status
    ).toBe(404)
    expect((await invoke(socketPath, `Bearer ${token}`, '{')).status).toBe(400)
    expect(
      (
        await invoke(
          socketPath,
          `Bearer ${token}`,
          JSON.stringify({ channel: 'addSource', args: {} })
        )
      ).status
    ).toBe(400)
    expect(handler).not.toHaveBeenCalled()
  })

  it('rejects oversized requests and keeps the connection usable', async () => {
    const body = JSON.stringify({ channel: 'addSource', args: ['x'.repeat(1024 * 1024)] })
    expect((await invoke(socketPath, `Bearer ${token}`, body)).status).toBe(413)
    expect(handler).not.toHaveBeenCalled()
    expect(
      (
        await invoke(
          socketPath,
          `Bearer ${token}`,
          JSON.stringify({ channel: 'addSource', args: [] })
        )
      ).status
    ).toBe(200)
  })

  it('returns handler errors and keeps the server available', async () => {
    handler.mockRejectedValueOnce(new Error('source unavailable'))
    const failure = await invoke(
      socketPath,
      `Bearer ${token}`,
      JSON.stringify({ channel: 'addSource', args: [] })
    )
    expect(failure.status).toBe(422)
    expect(JSON.parse(failure.body)).toEqual({ error: 'source unavailable' })
    expect(
      (
        await invoke(
          socketPath,
          `Bearer ${token}`,
          JSON.stringify({ channel: 'addSource', args: [] })
        )
      ).status
    ).toBe(200)
  })
})
