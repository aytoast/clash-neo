import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TrafficUsageWriteBatch } from '../../shared/trafficUsage'

const database = vi.hoisted(() => ({
  writeTrafficUsage: vi.fn<(batch: TrafficUsageWriteBatch) => Promise<void>>(),
  clearTrafficUsage: vi.fn(async () => {}),
  closeTrafficUsageDatabase: vi.fn(async () => {})
}))

vi.mock('./database', () => database)
vi.mock('../utils/logger', () => ({ createLogger: () => ({ warn: vi.fn() }) }))

function snapshot(id: string, upload: number): IMihomoConnectionsInfo {
  return {
    uploadTotal: upload,
    downloadTotal: 0,
    memory: 0,
    connections: [
      {
        id,
        upload,
        download: 0,
        start: new Date().toISOString(),
        metadata: { host: id }
      } as IMihomoConnectionDetail
    ]
  }
}

describe('traffic recorder', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    vi.stubGlobal('__LEGACY_BUILD__', false)
    database.writeTrafficUsage.mockResolvedValue(undefined)
  })
  afterEach(async () => {
    const recorder = await import('./recorder')
    recorder.setTrafficUsageEnabled(false)
    vi.unstubAllGlobals()
  })

  it('keeps buffered samples when the core resets its traffic counters', async () => {
    const recorder = await import('./recorder')
    recorder.setTrafficUsageEnabled(true)
    recorder.recordTrafficUsage(snapshot('before', 100))
    recorder.recordTrafficUsage(snapshot('after', 10))
    await recorder.flushTrafficUsage()
    expect(database.writeTrafficUsage.mock.calls[0][0].samples.map((s) => s.upload)).toEqual([
      100, 10
    ])
  })

  it('clears buffered history without recounting the current connection', async () => {
    const recorder = await import('./recorder')
    recorder.setTrafficUsageEnabled(true)
    recorder.recordTrafficUsage(snapshot('app', 100))
    await recorder.clearTrafficUsage()
    expect(database.writeTrafficUsage).toHaveBeenCalledBefore(database.clearTrafficUsage)
    recorder.recordTrafficUsage(snapshot('app', 125))
    await recorder.flushTrafficUsage()
    expect(database.writeTrafficUsage.mock.calls[1][0].samples[0].upload).toBe(25)
  })

  it('drains both a retried batch and later samples before closing', async () => {
    const recorder = await import('./recorder')
    recorder.setTrafficUsageEnabled(true)
    database.writeTrafficUsage.mockRejectedValueOnce(new Error('busy'))
    recorder.recordTrafficUsage(snapshot('app', 100))
    await recorder.flushTrafficUsage()
    recorder.recordTrafficUsage(snapshot('app', 150))
    await recorder.closeTrafficUsage()
    const batches = database.writeTrafficUsage.mock.calls.map(([batch]) => batch)
    expect(batches.map((b) => b.samples[0].upload)).toEqual([100, 100, 50])
    expect(batches[0].id).toBe(batches[1].id)
    expect(database.closeTrafficUsageDatabase).toHaveBeenCalledOnce()
  })
})
