import type { ActivityTimelineItem as TimelineItem } from './activity-helpers'

const CLOSED_LIMIT = 200

export interface LiveConnection extends IMihomoConnectionDetail {
  startMs: number
  lastActivityMs: number
}

export interface ConnectionSnapshot {
  active: LiveConnection[]
  closed: LiveConnection[]
}

export function updateConnections(
  previous: ConnectionSnapshot,
  connections: IMihomoConnectionDetail[],
  now: number
): ConnectionSnapshot {
  const previousById = new Map(previous.active.map((conn) => [conn.id, conn]))
  const activeIds = new Set<string>()
  const active = connections.map((conn) => {
    activeIds.add(conn.id)
    const prior = previousById.get(conn.id)
    const same = prior && prior.start === conn.start ? prior : undefined
    const startMs = same?.startMs ?? Date.parse(conn.start)
    const downloadSpeed = same ? Math.max(0, conn.download - same.download) : 0
    const uploadSpeed = same ? Math.max(0, conn.upload - same.upload) : 0
    const lastActivityMs = downloadSpeed || uploadSpeed ? now : (same?.lastActivityMs ?? startMs)
    return { ...conn, isActive: true, startMs, lastActivityMs, downloadSpeed, uploadSpeed }
  })

  const closed = previous.closed.filter((conn) => !activeIds.has(conn.id))
  for (const conn of previous.active) {
    if (activeIds.has(conn.id)) continue
    closed.push({ ...conn, isActive: false, lastActivityMs: now, downloadSpeed: 0, uploadSpeed: 0 })
  }
  return { active, closed: closed.length > CLOSED_LIMIT ? closed.slice(-CLOSED_LIMIT) : closed }
}

export function getConnectionTimelineEndMs(
  conn: IMihomoConnectionDetail & Partial<Pick<LiveConnection, 'startMs' | 'lastActivityMs'>>,
  now: number
): number {
  if (conn.isActive !== false) return now
  const start = conn.startMs ?? Date.parse(conn.start)
  const fallback = Number.isFinite(start) ? start + 1000 : now
  return Math.max(fallback, conn.lastActivityMs ?? fallback)
}

export function mergeConnectionsIntoTimelineItems(
  conns: LiveConnection[],
  nowMs: number,
  windowMs?: number,
  windowEndMs?: number,
  serviceFor?: (host: string, process?: string, sniffHost?: string) => TimelineItem['service']
): TimelineItem[] {
  const byKey = new Map<string, TimelineItem>()
  const effectiveEnd = windowEndMs ?? nowMs
  const windowStart = windowMs ? effectiveEnd - windowMs : 0

  for (const conn of conns) {
    const title =
      conn.metadata.host || conn.metadata.sniffHost || conn.metadata.destinationIP || 'Unknown'
    const subtitle = conn.metadata.process?.replace(/\.exe$/, '') || conn.metadata.sourceIP || ''
    // A sniffed name may be displayed as the title, but is not an authoritative destination.
    const { host, process, sniffHost } = conn.metadata
    const service = serviceFor?.(host || '', process, sniffHost)
    const key = `${title.toLowerCase()}::${subtitle.toLowerCase()}::${service?.id ?? ''}`
    const connStart = conn.startMs
    if (windowEndMs !== undefined && (!Number.isFinite(connStart) || connStart > windowEndMs)) {
      continue
    }
    const connEnd = getConnectionTimelineEndMs(conn, nowMs)
    if (windowMs && (!Number.isFinite(connEnd) || connEnd < windowStart)) {
      continue
    }
    const chain = conn.chains[0] || 'DIRECT'
    const total = conn.upload + conn.download
    const isDirect = chain.toUpperCase() === 'DIRECT'
    const span = {
      id: conn.id,
      startMs: connStart,
      endMs: connEnd,
      isActive: conn.isActive,
      total,
      badge: chain,
      isDirect
    }

    const existing = byKey.get(key)
    if (existing) {
      if (service && !service.routable) existing.service = service
      existing.sniffHost ||= conn.metadata.sniffHost
      existing.total += total
      existing.startMs = Math.min(existing.startMs, connStart)
      existing.endMs = Math.max(existing.endMs, connEnd)
      existing.isActive = Boolean(existing.isActive || conn.isActive)
      existing.spans?.push(span)
    } else {
      byKey.set(key, {
        id: conn.id,
        title,
        service,
        sniffHost: conn.metadata.sniffHost,
        subtitle,
        processPath: conn.metadata.processPath || undefined,
        total,
        startMs: connStart,
        endMs: connEnd,
        isActive: conn.isActive,
        badge: chain,
        isDirect,
        spans: [span]
      })
    }
  }

  for (const item of byKey.values()) {
    const raw = item.spans
    if (!raw || raw.length <= 1) continue
    const sorted = raw.sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs)
    const merged = [sorted[0]]
    for (let i = 1; i < sorted.length; i++) {
      const next = sorted[i]
      const curr = merged[merged.length - 1]
      if (next.startMs <= curr.endMs) {
        if (next.endMs >= curr.endMs) {
          curr.id = next.id
          curr.badge = next.badge
          curr.isDirect = next.isDirect
        }
        curr.endMs = Math.max(curr.endMs, next.endMs)
        curr.total = (curr.total ?? 0) + (next.total ?? 0)
        curr.isActive = Boolean(curr.isActive || next.isActive)
      } else {
        merged.push(next)
      }
    }
    item.spans = merged
  }

  const items = Array.from(byKey.values())
  items.sort((a, b) => {
    if (Boolean(a.isActive) !== Boolean(b.isActive)) {
      return a.isActive ? -1 : 1
    }
    if (b.endMs !== a.endMs) return b.endMs - a.endMs
    return b.startMs - a.startMs
  })
  return items
}
