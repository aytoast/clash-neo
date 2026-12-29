import { describe, expect, it } from 'vitest'
import { createServiceMatcher } from '../../utils/service-attribution'
import { ConnectionLogBuffer } from './connection-logs'
import { updateConnections, mergeConnectionsIntoTimelineItems } from './live-connections'

function connection(id: string, upload = 0, start = 1000): IMihomoConnectionDetail {
  return {
    id,
    upload,
    download: 0,
    start: new Date(start).toISOString(),
    chains: ['Proxy'],
    metadata: {
      sourceIP: '127.0.0.1',
      sourcePort: '5000',
      host: 'example.com',
      process: 'test.exe'
    }
  } as IMihomoConnectionDetail
}

const empty = { active: [], closed: [] }

describe('live connection snapshots', () => {
  it('keeps a sniffed-only host viewable and excludes it from batch routing in either merge order', () => {
    const match = createServiceMatcher([])
    const direct = connection('direct')
    direct.metadata.host = 'chatgpt.com'
    const sniffed = connection('sniffed')
    sniffed.metadata.host = ''
    sniffed.metadata.sniffHost = 'chatgpt.com'
    for (const entries of [[sniffed], [sniffed, direct], [direct, sniffed]]) {
      const { active } = updateConnections(empty, entries, 2000)
      const items = mergeConnectionsIntoTimelineItems(active, 2000, 3600000, undefined, match)
      expect(items).toHaveLength(1)
      expect(items[0]).toMatchObject({
        title: 'chatgpt.com',
        service: { id: 'chatgpt', routable: false }
      })
    }
  })

  it('keeps current counters, clamps counter resets and freezes the closure time', () => {
    const a = updateConnections(empty, [connection('a', 10)], 2000)
    const b = updateConnections(a, [connection('a', 20)], 3000)
    expect(b.active[0]).toMatchObject({ uploadSpeed: 10, lastActivityMs: 3000 })
    const reset = updateConnections(b, [connection('a', 2)], 4000)
    expect(reset.active[0]).toMatchObject({ uploadSpeed: 0, lastActivityMs: 3000 })
    const closed = updateConnections(reset, [], 5000)
    const next = updateConnections(closed, [], 6000)
    expect(next.closed[0]).toBe(closed.closed[0])
    expect(next.closed[0]).toMatchObject({ isActive: false, upload: 2, lastActivityMs: 5000 })
    expect(mergeConnectionsIntoTimelineItems(next.closed, 7000)[0].endMs).toBe(5000)
    expect(mergeConnectionsIntoTimelineItems(next.closed, 7000, 1000)).toEqual([])
  })

  it('bounds history without evicting active connections and handles reopened IDs', () => {
    const many = Array.from({ length: 251 }, (_, i) => connection(String(i)))
    const first = updateConnections(empty, many, 2000)
    const next = updateConnections(first, [many[0]], 3000)
    expect(next.active[0].id).toBe('0')
    expect(next.closed).toHaveLength(200)
    expect(next.closed[0].id).toBe('51')
    const reopened = updateConnections(next, [connection('51', 25, 4000)], 5000)
    expect(reopened.closed.some((item) => item.id === '51')).toBe(false)
    expect(reopened.active[0]).toMatchObject({ lastActivityMs: 4000, uploadSpeed: 0 })
  })

  it('merges overlapping spans and keeps separate sessions apart', () => {
    const first = updateConnections(empty, [connection('a', 5), connection('b', 10, 1500)], 2000)
    const next = updateConnections(first, [], 3000)
    const last = updateConnections(next, [connection('c', 8, 4000)], 5000)
    const items = mergeConnectionsIntoTimelineItems([...last.active, ...last.closed], 5000)
    expect(items).toHaveLength(1)
    expect(items[0].spans).toMatchObject([
      { startMs: 1000, endMs: 3000, total: 15 },
      { startMs: 4000, endMs: 5000, total: 8 }
    ])
  })
})

describe('connection log matching', () => {
  it('matches by source, host and destination in arrival order without duplicates', () => {
    const logs = new ConnectionLogBuffer()
    const conn = connection('a')
    conn.metadata.destinationIP = '1.1.1.1'
    logs.append({
      type: 'info',
      payload: '[TCP] 127.0.0.1:5000(app) --> EXAMPLE.COM:443 match DIRECT'
    })
    logs.append({ type: 'warning', payload: '[TCP] dial Proxy --> 1.1.1.1:443 error: failed' })
    logs.append({ type: 'error', payload: '[UDP] 127.0.0.1:5000 --> elsewhere:123 match DIRECT' })
    logs.append({ type: 'error', payload: '[TCP] dial Proxy --> other:443 error: failed' })
    const index = logs.snapshot()
    expect(index.hasIssues(conn)).toBe(true)
    expect(index.getLogs(conn).map((log) => log.type)).toEqual(['info', 'warning', 'error'])
  })

  it('expires DNS mappings together with the answers and preserves earlier snapshots', () => {
    const logs = new ConnectionLogBuffer(2)
    const conn = connection('a')
    conn.metadata.host = ''
    conn.metadata.destinationIP = '2001:db8::1'
    logs.append({ type: 'debug', payload: '[DNS] example.com --> [1.1.1.1 2001:DB8::1]' })
    logs.append({ type: 'error', payload: '[TCP] dial Proxy --> example.com:443 error: failed' })
    const old = logs.snapshot()
    logs.append({ type: 'info', payload: 'unrelated' })
    expect(old.hasIssues(conn)).toBe(true)
    expect(old.getLogs(conn)).toHaveLength(2)
    expect(logs.snapshot().hasIssues(conn)).toBe(false)
    expect(logs.snapshot().getLogs(conn)).toEqual([])
  })

  it('matches bracketed IPv6 sources independently of host', () => {
    const logs = new ConnectionLogBuffer()
    const conn = connection('a')
    conn.metadata.sourceIP = '::1'
    logs.append({ type: 'warning', payload: '[TCP] [::1]:5000 --> another.test:443 match DIRECT' })
    expect(logs.snapshot().hasIssues(conn)).toBe(true)
  })
})
