import dayjs from 'dayjs'
import type { ServiceMatch } from '../../utils/service-attribution'
import type { TrafficUsageTimelineSession } from '../../../../shared/trafficUsage'
import { cleanNodeName } from '../../utils/clean-nodes'
import { includesIgnoreCase } from '../../utils/includes'

export type ActivityStatusFilter = 'active' | 'closed' | 'all'
export type ActivityRouteFilter = 'all' | 'proxied' | 'direct'
export type ActivityHealthFilter = 'all' | 'issues'
export type ActivityFilterKey = 'status' | 'route' | 'provider' | 'domain' | 'app' | 'health'
export type ActivitySortKey =
  'time' | 'upload' | 'download' | 'uploadSpeed' | 'downloadSpeed' | 'host' | 'app' | 'rule'
export type HistorySortKey = 'time' | 'upload' | 'download' | 'host' | 'app'

export interface ActivityTimelineSpan {
  id: string
  startMs: number
  endMs: number
  isActive?: boolean
  total?: number
  badge?: string
  isDirect?: boolean
}

export interface ActivityTimelineItem {
  service?: ServiceMatch
  id: string
  title: string
  sniffHost?: string
  subtitle?: string
  processPath?: string
  appIcon?: string
  appLabel?: string
  appKind?: 'app' | 'system' | 'network'
  total: number
  startMs: number
  endMs: number
  isActive?: boolean
  isHistorical?: boolean
  badge?: string
  isDirect?: boolean
  spans?: ActivityTimelineSpan[]
}

export const UNMATCHED_GEOSITE = 'Unmatched'

export function groupActivityByGeoSite(
  items: ActivityTimelineItem[],
  geoSiteLabel: (host: string, sniffHost?: string) => string
) {
  const matches = new Map<string, ActivityTimelineItem[]>()
  const unmatched: ActivityTimelineItem[] = []
  for (const item of items) {
    const label = geoSiteLabel(item.title, item.sniffHost)
    if (label === UNMATCHED_GEOSITE) {
      unmatched.push(item)
      continue
    }
    const group = matches.get(label)
    if (group) group.push(item)
    else matches.set(label, [item])
  }
  if (unmatched.length) matches.set(UNMATCHED_GEOSITE, unmatched)
  return Array.from(matches, ([label, members]) => {
    const geoSite = label === UNMATCHED_GEOSITE ? 'unmatched' : label
    return { key: `geosite:${geoSite}`, label, geoSite, items: members }
  })
}

export interface FilterOptionCount {
  name: string
  count: number
}

export interface HistoryFilterStats {
  totalCount: number
  proxiedCount: number
  directCount: number
  providerOptions: FilterOptionCount[]
  domainOptions: FilterOptionCount[]
  appOptions: FilterOptionCount[]
}

export interface ActivityFilterState {
  statusFilter: ActivityStatusFilter
  routeFilter: ActivityRouteFilter
  selectedProvider: string
  selectedDomain: string
  selectedApp: string
  healthFilter: ActivityHealthFilter
  filter: string
}

export interface BulkClosePlan {
  useFastCloseAll: boolean
  hasLiveFilters: boolean
  targetConnections: IMihomoConnectionDetail[]
  activeIds: string[]
  closedIds: string[]
}

export interface BulkCloseSnapshot {
  activeIds: string[]
  closedIds: string[]
  useFastCloseAll: boolean
  hasLiveFilters: boolean
  statusFilter: ActivityStatusFilter
  isPaused: boolean
  isPastWindow: boolean
  lastError?: string
}

export interface ReconciledBulkCloseState {
  activeIds: string[]
  closedIds: string[]
  canUseFastCloseAll: boolean
  droppedActiveCount: number
  droppedClosedCount: number
  newActiveCount: number
}

export interface BulkCloseModalCopy {
  title: string
  content: string
  confirmDisabled: boolean
  confirmText?: string
}

export interface BulkCloseExecutionResult {
  closedAllSucceeded: boolean
  failedActiveIds: string[]
  succeededActiveCount: number
  trashedClosedIds: string[]
  errorMessage?: string
}

export const HISTORY_SUPPORTED_FILTER_KEYS: readonly ActivityFilterKey[] = [
  'route',
  'provider',
  'domain',
  'app'
]

export const HISTORY_SUPPORTED_SORT_KEYS: readonly HistorySortKey[] = [
  'time',
  'upload',
  'download',
  'host',
  'app'
]

export function isHistorySupportedSortKey(key: string): key is HistorySortKey {
  return (HISTORY_SUPPORTED_SORT_KEYS as readonly string[]).includes(key)
}

export function resolveEffectiveSortKey(
  sortKey: ActivitySortKey,
  isHistoryMode: boolean
): ActivitySortKey {
  if (!isHistoryMode) return sortKey
  return isHistorySupportedSortKey(sortKey) ? sortKey : 'time'
}

export function cleanProcessName(process?: string, sourceIP?: string): string {
  return process?.replace(/\.exe$/, '') || sourceIP || ''
}

export function getBaseDomainFromHost(rawHost: string): string {
  const raw = rawHost.trim().toLowerCase()
  if (!raw) return ''
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(raw) || raw.includes(':')) return raw
  const parts = raw.split('.').filter(Boolean)
  if (parts.length <= 2) return raw
  return parts.slice(-2).join('.')
}

export function getOutboundProviders(
  outbound: string | undefined,
  proxyProvidersMap: Record<string, string[]>
): string[] {
  const leaf = outbound?.trim()
  if (!leaf) return ['Direct']
  const upper = leaf.toUpperCase()
  if (upper === 'DIRECT') return ['Direct']
  if (upper === 'REJECT' || upper === 'REJECT-DROP') return ['Reject']
  return proxyProvidersMap[leaf] || proxyProvidersMap[cleanNodeName(leaf)] || ['Other']
}

export function buildHistoryFilterStats(
  sessions: TrafficUsageTimelineSession[],
  proxyProvidersMap: Record<string, string[]>
): HistoryFilterStats {
  let proxiedCount = 0
  let directCount = 0
  const providerCounts = new Map<string, number>()
  const domainCounts = new Map<string, number>()
  const appCounts = new Map<string, number>()

  for (const s of sessions) {
    if (s.outbound.toUpperCase() === 'DIRECT') {
      directCount += 1
    } else {
      proxiedCount += 1
    }
    for (const provider of getOutboundProviders(s.outbound, proxyProvidersMap)) {
      providerCounts.set(provider, (providerCounts.get(provider) || 0) + 1)
    }
    const domain = getBaseDomainFromHost(s.host)
    if (domain) {
      domainCounts.set(domain, (domainCounts.get(domain) || 0) + 1)
    }
    const app = cleanProcessName(s.process) || 'Unknown'
    appCounts.set(app, (appCounts.get(app) || 0) + 1)
  }

  const toSortedOptions = (map: Map<string, number>, limit?: number): FilterOptionCount[] => {
    const sorted = Array.from(map.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count }))
    return limit ? sorted.slice(0, limit) : sorted
  }

  return {
    totalCount: sessions.length,
    proxiedCount,
    directCount,
    providerOptions: toSortedOptions(providerCounts),
    domainOptions: toSortedOptions(domainCounts, 40),
    appOptions: toSortedOptions(appCounts)
  }
}

export function filterAndSortHistorySessions(params: {
  sessions: TrafficUsageTimelineSession[]
  proxyProvidersMap: Record<string, string[]>
  routeFilter: ActivityRouteFilter
  selectedProvider: string
  selectedDomain: string
  selectedApp: string
  query: string
  geoSiteLabel?: (host: string) => string
  serviceName?: (host: string, process?: string) => string | undefined
  sortBy: ActivitySortKey
  direction: 'asc' | 'desc'
}): ActivityTimelineItem[] {
  const {
    sessions,
    proxyProvidersMap,
    routeFilter,
    selectedProvider,
    selectedDomain,
    selectedApp,
    query,
    sortBy,
    direction
  } = params

  const q = query.trim().toLowerCase()
  const filtered = sessions.filter((s) => {
    if (routeFilter === 'direct' && s.outbound.toUpperCase() !== 'DIRECT') return false
    if (routeFilter === 'proxied' && s.outbound.toUpperCase() === 'DIRECT') return false
    const providers = getOutboundProviders(s.outbound, proxyProvidersMap)
    if (selectedProvider !== 'all' && !providers.includes(selectedProvider)) return false
    if (selectedDomain !== 'all' && getBaseDomainFromHost(s.host) !== selectedDomain) return false
    const cleanProc = cleanProcessName(s.process) || 'Unknown'
    if (selectedApp !== 'all' && cleanProc !== selectedApp) return false
    if (q) {
      const providerText = providers.join(' ')
      if (
        !includesIgnoreCase(s.host, q) &&
        !includesIgnoreCase(s.process, q) &&
        !includesIgnoreCase(cleanProc, q) &&
        !includesIgnoreCase(s.outbound, q) &&
        !includesIgnoreCase(providerText, q) &&
        !includesIgnoreCase(params.geoSiteLabel?.(s.host), q) &&
        !includesIgnoreCase(params.serviceName?.(s.host, s.process), q)
      ) {
        return false
      }
    }
    return true
  })

  const effectiveSort = resolveEffectiveSortKey(sortBy, true)
  const sorted = [...filtered].sort((a, b) => {
    let comparison = 0
    if (effectiveSort === 'host') {
      comparison = a.host.localeCompare(b.host)
    } else if (effectiveSort === 'app') {
      comparison = (cleanProcessName(a.process) || 'Unknown').localeCompare(
        cleanProcessName(b.process) || 'Unknown'
      )
    } else if (effectiveSort === 'upload') {
      comparison = a.upload - b.upload
    } else if (effectiveSort === 'download') {
      comparison = a.download - b.download
    } else {
      comparison = a.lastSeen - b.lastSeen || a.total - b.total
    }
    return direction === 'asc' ? comparison : -comparison
  })

  const seenIds = new Map<string, number>()

  return sorted.map((s) => {
    const cleanProc = cleanProcessName(s.process)
    const isDirect = s.outbound.toUpperCase() === 'DIRECT'
    const firstSpan = s.spans[0]
    const baseId = `${s.host}::${s.process}::${s.outbound}`
    const occurrence = seenIds.get(baseId) ?? 0
    seenIds.set(baseId, occurrence + 1)
    const itemId = occurrence === 0 ? baseId : `${baseId}::${occurrence}`
    return {
      id: itemId,
      title: s.host,
      subtitle: cleanProc,
      total: s.total,
      startMs: firstSpan ? firstSpan.startMs : s.lastSeen,
      endMs: s.lastSeen,
      isHistorical: true,
      badge: s.outbound,
      isDirect,
      spans: s.spans.map((sp, idx) => ({
        id: `${itemId}::${idx}`,
        startMs: sp.startMs,
        endMs: sp.endMs,
        total: sp.upload + sp.download,
        badge: s.outbound,
        isDirect
      }))
    }
  })
}

export function formatBulkCloseError(err: unknown): string {
  if (err instanceof Error && err.message.trim()) return err.message.trim()
  const str = String(err ?? '').trim()
  return str || 'Unknown error'
}

function pluralizeConnection(count: number): string {
  return count === 1 ? 'connection' : 'connections'
}

export function resolveBulkClosePlan(params: {
  filteredConnections: IMihomoConnectionDetail[]
  filters: ActivityFilterState
  hasActiveNotionFilters?: boolean
  isPaused: boolean
  followNow?: boolean
  windowStartMs: number
  windowEndMs?: number
  getConnectionStartMs?: (conn: IMihomoConnectionDetail) => number
  getConnectionEndMs: (conn: IMihomoConnectionDetail) => number
}): BulkClosePlan {
  const {
    filteredConnections,
    filters,
    hasActiveNotionFilters = false,
    isPaused,
    followNow = true,
    windowStartMs,
    windowEndMs,
    getConnectionStartMs,
    getConnectionEndMs
  } = params

  const hasLiveFilters =
    hasActiveNotionFilters ||
    filters.statusFilter !== 'all' ||
    filters.routeFilter !== 'all' ||
    filters.selectedProvider !== 'all' ||
    filters.selectedDomain !== 'all' ||
    filters.selectedApp !== 'all' ||
    filters.healthFilter !== 'all' ||
    filters.filter !== ''

  const resolveStartMs =
    getConnectionStartMs ?? ((conn: IMihomoConnectionDetail) => dayjs(conn.start).valueOf())

  const targetConnections = filteredConnections.filter((conn) => {
    const endMs = getConnectionEndMs(conn)
    if (!followNow && windowEndMs !== undefined) {
      const startMs = resolveStartMs(conn)
      if (!Number.isFinite(startMs) || startMs > windowEndMs) {
        return false
      }
    }
    if (conn.isActive !== false) {
      if (!followNow && Number.isFinite(endMs) && endMs < windowStartMs) {
        return false
      }
      return true
    }
    return Number.isFinite(endMs) && endMs >= windowStartMs
  })
  const activeIds: string[] = []
  const closedIds: string[] = []
  for (const conn of targetConnections) {
    if (conn.isActive === false) closedIds.push(conn.id)
    else activeIds.push(conn.id)
  }

  return {
    useFastCloseAll: !hasLiveFilters && !isPaused && followNow && activeIds.length > 0,
    hasLiveFilters,
    targetConnections,
    activeIds,
    closedIds
  }
}

export function createBulkCloseSnapshot(params: {
  plan: BulkClosePlan
  statusFilter: ActivityStatusFilter
  isPaused: boolean
  followNow: boolean
}): BulkCloseSnapshot {
  const { plan, statusFilter, isPaused, followNow } = params
  return {
    activeIds: [...plan.activeIds],
    closedIds: [...plan.closedIds],
    useFastCloseAll: plan.useFastCloseAll,
    hasLiveFilters: plan.hasLiveFilters,
    statusFilter,
    isPaused,
    isPastWindow: !followNow
  }
}

export function reconcileBulkCloseSnapshot(params: {
  snapshot: BulkCloseSnapshot
  activeConnections: IMihomoConnectionDetail[]
  closedConnections: IMihomoConnectionDetail[]
}): ReconciledBulkCloseState {
  const { snapshot, activeConnections, closedConnections } = params
  const activeIdSet = new Set(activeConnections.map((c) => c.id))
  const closedIdSet = new Set(closedConnections.map((c) => c.id))
  const snapshotActiveSet = new Set(snapshot.activeIds)

  const activeIds = snapshot.activeIds.filter((id) => activeIdSet.has(id))
  const closedIds = snapshot.closedIds.filter((id) => closedIdSet.has(id))
  const newActiveCount = activeConnections.reduce(
    (count, conn) => (snapshotActiveSet.has(conn.id) ? count : count + 1),
    0
  )

  return {
    activeIds,
    closedIds,
    canUseFastCloseAll: snapshot.useFastCloseAll && newActiveCount === 0 && activeIds.length > 0,
    droppedActiveCount: snapshot.activeIds.length - activeIds.length,
    droppedClosedCount: snapshot.closedIds.length - closedIds.length,
    newActiveCount
  }
}

export function buildBulkCloseModalCopy(params: {
  snapshot: BulkCloseSnapshot
  reconciled: ReconciledBulkCloseState
  closeAllTitle: string
}): BulkCloseModalCopy {
  const { snapshot, reconciled, closeAllTitle } = params
  const { activeIds, closedIds, canUseFastCloseAll, newActiveCount } = reconciled
  const errorPrefix = snapshot.lastError ? `${snapshot.lastError} ` : ''
  const retryText = snapshot.lastError ? 'Retry' : undefined

  if (activeIds.length === 0 && closedIds.length === 0) {
    return {
      title:
        snapshot.statusFilter === 'closed'
          ? 'No closed connections to clear'
          : 'No connections to close',
      content: `${errorPrefix}All targeted connections have already closed or been removed.`,
      confirmDisabled: true
    }
  }

  if (activeIds.length === 0) {
    const qualifierParts: string[] = []
    if (snapshot.hasLiveFilters) qualifierParts.push('matching current filters')
    if (snapshot.isPastWindow) qualifierParts.push('in this time window')
    const baseContent =
      qualifierParts.length > 0
        ? `Remove ${closedIds.length} closed ${pluralizeConnection(closedIds.length)} ${qualifierParts.join(' ')} from the activity list?`
        : `Remove ${closedIds.length} visible closed ${pluralizeConnection(closedIds.length)} from the activity list?`
    return {
      title: 'Clear closed connections',
      content: `${errorPrefix}${baseContent}`,
      confirmDisabled: false,
      confirmText: retryText
    }
  }

  if (canUseFastCloseAll) {
    const closedSuffix =
      closedIds.length > 0
        ? ` and clear ${closedIds.length} visible closed ${pluralizeConnection(closedIds.length)}`
        : ''
    return {
      title: closeAllTitle,
      content: `${errorPrefix}Close all ${activeIds.length} active ${pluralizeConnection(activeIds.length)}${closedSuffix}?`,
      confirmDisabled: false,
      confirmText: retryText
    }
  }

  const parts = [`close ${activeIds.length} active ${pluralizeConnection(activeIds.length)}`]
  if (closedIds.length > 0) {
    parts.push(`clear ${closedIds.length} closed ${pluralizeConnection(closedIds.length)}`)
  }

  const title = snapshot.hasLiveFilters
    ? 'Close matching connections'
    : snapshot.isPastWindow
      ? 'Close connections in window'
      : closeAllTitle

  let scopeClause = 'captured when this confirmation opened'
  if (snapshot.hasLiveFilters && snapshot.isPastWindow) {
    scopeClause = 'matching current filters in this time window'
  } else if (snapshot.hasLiveFilters) {
    scopeClause = 'matching current filters'
  } else if (snapshot.isPastWindow) {
    scopeClause = 'in this time window'
  } else if (snapshot.isPaused) {
    scopeClause = 'while activity updates are paused'
  }

  const newActiveNotice =
    newActiveCount > 0
      ? ` ${newActiveCount} newer active ${pluralizeConnection(newActiveCount)} will stay open.`
      : ''

  return {
    title,
    content: `${errorPrefix}This will ${parts.join(' and ')} ${scopeClause}.${newActiveNotice}`,
    confirmDisabled: false,
    confirmText: retryText
  }
}

export async function executeBulkClose(params: {
  reconciled: ReconciledBulkCloseState
  closeAllConnections: () => Promise<void>
  closeConnection: (id: string) => Promise<void>
  trashClosedConnections: (ids: Set<string>) => void
}): Promise<BulkCloseExecutionResult> {
  const { reconciled, closeAllConnections, closeConnection, trashClosedConnections } = params
  const { activeIds, closedIds, canUseFastCloseAll } = reconciled

  if (activeIds.length === 0 && closedIds.length === 0) {
    return {
      closedAllSucceeded: true,
      failedActiveIds: [],
      succeededActiveCount: 0,
      trashedClosedIds: []
    }
  }

  if (canUseFastCloseAll) {
    try {
      await closeAllConnections()
    } catch (err) {
      return {
        closedAllSucceeded: false,
        failedActiveIds: [...activeIds],
        succeededActiveCount: 0,
        trashedClosedIds: [],
        errorMessage: `Failed to close active connections: ${formatBulkCloseError(err)}.`
      }
    }
    if (closedIds.length > 0) {
      trashClosedConnections(new Set(closedIds))
    }
    return {
      closedAllSucceeded: true,
      failedActiveIds: [],
      succeededActiveCount: activeIds.length,
      trashedClosedIds: [...closedIds]
    }
  }

  if (activeIds.length > 0) {
    const results = await Promise.allSettled(activeIds.map((id) => closeConnection(id)))
    const failedActiveIds: string[] = []
    let firstReason: unknown = null
    results.forEach((res, idx) => {
      if (res.status === 'rejected') {
        failedActiveIds.push(activeIds[idx])
        if (firstReason === null) firstReason = res.reason
      }
    })
    const succeededActiveCount = activeIds.length - failedActiveIds.length
    if (failedActiveIds.length > 0) {
      const detail = formatBulkCloseError(firstReason)
      const errorMessage =
        succeededActiveCount > 0
          ? `Closed ${succeededActiveCount} of ${activeIds.length} active ${pluralizeConnection(activeIds.length)}, but ${failedActiveIds.length} failed (${detail}).`
          : `Failed to close ${failedActiveIds.length} active ${pluralizeConnection(failedActiveIds.length)} (${detail}).`
      return {
        closedAllSucceeded: false,
        failedActiveIds,
        succeededActiveCount,
        trashedClosedIds: [],
        errorMessage
      }
    }
    if (closedIds.length > 0) {
      trashClosedConnections(new Set(closedIds))
    }
    return {
      closedAllSucceeded: true,
      failedActiveIds: [],
      succeededActiveCount,
      trashedClosedIds: [...closedIds]
    }
  }

  trashClosedConnections(new Set(closedIds))
  return {
    closedAllSucceeded: true,
    failedActiveIds: [],
    succeededActiveCount: 0,
    trashedClosedIds: [...closedIds]
  }
}

export function formatWindowSpanLabel(windowMs: number): string {
  const hours = windowMs / (60 * 60 * 1000)
  if (hours <= 1) return '-1h'
  if (hours <= 24) return '-24h'
  const days = Math.round(hours / 24)
  return `-${days}d`
}

export function formatWindowBoundaryLabel(
  ts: number,
  windowMs: number,
  nowMs: number = Date.now()
): string {
  if (windowMs <= 60 * 60 * 1000 && dayjs(ts).isSame(dayjs(nowMs), 'day')) {
    return dayjs(ts).format('HH:mm')
  }
  return dayjs(ts).format('MMM D, HH:mm')
}

export function formatDurationShort(durationMs: number): string {
  const safeMs = Math.max(0, durationMs)
  if (safeMs < 60_000) {
    return `${Math.max(1, Math.round(safeMs / 1000))}s`
  }
  if (safeMs < 3_600_000) {
    return `${Math.round(safeMs / 60_000)}m`
  }
  const hours = Math.floor(safeMs / 3_600_000)
  const mins = Math.round((safeMs % 3_600_000) / 60_000)
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`
}

export function formatActivityTimingLabel(
  item: Pick<ActivityTimelineItem, 'startMs' | 'endMs' | 'isActive'>,
  windowMs: number,
  nowMs: number = Date.now()
): string {
  const effectiveEnd = item.isActive ? nowMs : item.endMs
  const duration = formatDurationShort(effectiveEnd - item.startMs)
  if (item.isActive) {
    return `Live · ${duration}`
  }

  const agoMs = Math.max(0, nowMs - item.endMs)
  if (agoMs < 60_000) {
    return `just now · ${duration}`
  }
  if (agoMs < 3_600_000) {
    return `${Math.round(agoMs / 60_000)}m ago · ${duration}`
  }
  if (agoMs < 6 * 3_600_000 && dayjs(item.endMs).isSame(dayjs(nowMs), 'day')) {
    return `${Math.round(agoMs / 3_600_000)}h ago · ${duration}`
  }
  return `${formatWindowBoundaryLabel(item.endMs, windowMs, nowMs)} · ${duration}`
}

export function getFeedAxisLabels(
  anchorEnd: number,
  windowMs: number,
  followNow?: boolean,
  nowMs: number = Date.now()
): { isLiveNow: boolean; leftLabel: string; rightLabel: string; rowTitle: string } {
  const isLiveNow = followNow ?? nowMs - anchorEnd < 60_000
  if (isLiveNow) {
    const span = formatWindowSpanLabel(windowMs)
    return {
      isLiveNow: true,
      leftLabel: span,
      rightLabel: 'Now →',
      rowTitle: `Session activity in selected ${span.slice(1)} window (Now on right)`
    }
  }
  const windowStart = anchorEnd - windowMs
  const leftLabel = formatWindowBoundaryLabel(windowStart, windowMs, nowMs)
  const rightLabel = formatWindowBoundaryLabel(anchorEnd, windowMs, nowMs)
  return {
    isLiveNow: false,
    leftLabel,
    rightLabel,
    rowTitle: `Session activity from ${leftLabel} to ${rightLabel}`
  }
}

export function matchConnectionForFeedItem(
  item: ActivityTimelineItem,
  connections?: IMihomoConnectionDetail[]
): IMihomoConnectionDetail | undefined {
  if (item.isHistorical || !connections || connections.length === 0) return undefined

  const byId = new Map(connections.map((c) => [c.id, c]))
  const directMatch =
    byId.get(item.id) ??
    item.spans?.map((sp) => byId.get(sp.id)).find((c): c is IMihomoConnectionDetail => Boolean(c))
  if (directMatch) return directMatch

  const targetHost = item.title.toLowerCase()
  const targetSub = (item.subtitle || '').toLowerCase()
  return connections.find((c) => {
    const h = (
      c.metadata.host ||
      c.metadata.sniffHost ||
      c.metadata.destinationIP ||
      'Unknown'
    ).toLowerCase()
    const proc = cleanProcessName(c.metadata.process, c.metadata.sourceIP).toLowerCase()
    return h === targetHost && proc === targetSub
  })
}
