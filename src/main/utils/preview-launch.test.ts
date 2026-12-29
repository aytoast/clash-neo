import { randomBytes } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { startPreviewBridge } from './preview-launch'

describe('opt-in preview connection', () => {
  it('does not start without explicit connection settings', () => {
    const report = vi.fn()
    expect(startPreviewBridge({}, {}, report)).toBeUndefined()
    expect(report).not.toHaveBeenCalled()
  })

  it('rejects incomplete or unsafe connection settings', () => {
    const report = vi.fn()
    expect(
      startPreviewBridge(
        { CLASH_NEO_PREVIEW_PIPE: 'invalid', CLASH_NEO_PREVIEW_TOKEN: 'short' },
        {},
        report
      )
    ).toBeUndefined()
    expect(report).toHaveBeenCalledOnce()
  })

  it.skipIf(process.platform !== 'win32')('starts only on a private preview pipe', async () => {
    const pipe = `\\\\.\\pipe\\clash-neo-preview-${randomBytes(16).toString('hex')}`
    const report = vi.fn()
    const server = startPreviewBridge(
      { CLASH_NEO_PREVIEW_PIPE: pipe, CLASH_NEO_PREVIEW_TOKEN: 'a'.repeat(64) },
      {},
      report
    )
    expect(server).toBeDefined()
    if (!server) throw new Error('Expected preview bridge server')
    await new Promise<void>((resolve, reject) =>
      server.once('listening', resolve).once('error', reject)
    )
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve()))
    )
    expect(report).not.toHaveBeenCalled()
  })
})
