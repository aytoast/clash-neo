import { useProfileProxies } from '@renderer/hooks/use-profile-proxies'
import { useAppInfoRegistry } from '@renderer/hooks/use-app-info'
import { useRules } from '@renderer/hooks/use-rules'
import BasePage from '@renderer/components/base/base-page'
import BaseConfirmModal from '@renderer/components/base/base-confirm-modal'
import { InlineSearchButton } from '@renderer/components/base/inline-search-button'
import {
  NotionFilterBar,
  NotionFilterTriggerButtons,
  useNotionFilterBarState,
  type NotionFilterPropertyDef,
  type NotionSortPropertyDef
} from '@renderer/components/base/notion-filter-bar'
import {
  isNotionRuleActive,
  matchesAllNotionRules,
  type NotionFilterRule,
  type NotionPropertyKind,
  type NotionSortRule
} from '@renderer/components/base/notion-filter-helpers'
import { DetailRow, DetailSection } from '@renderer/components/base/detail-sheet-rows'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@renderer/components/ui/dialog'
import RuleEditorModal from '@renderer/components/rules/rule-editor-modal'
import {
  buildBulkCloseModalCopy,
  buildHistoryFilterStats,
  createBulkCloseSnapshot,
  executeBulkClose,
  filterAndSortHistorySessions,
  formatBulkCloseError,
  getBaseDomainFromHost,
  getOutboundProviders,
  isHistorySupportedSortKey,
  reconcileBulkCloseSnapshot,
  resolveBulkClosePlan,
  resolveEffectiveSortKey,
  type ActivitySortKey,
  type BulkCloseSnapshot
} from '@renderer/components/connections/activity-helpers'
import { toast } from '@renderer/components/base/toast'
import { formatTraffic } from '@renderer/utils/format'
import { mihomoCloseAllConnections, mihomoCloseConnection } from '@renderer/utils/ipc'
import { cleanNodeName } from '@renderer/utils/clean-nodes'
import { getRouteColors } from '@renderer/utils/route-colors'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Popover, PopoverContent, PopoverTrigger } from '@heroui/react'
import { Badge } from '@renderer/components/ui/badge'
import dayjs from '@renderer/utils/dayjs'
import ConnectionInspectorPanel from '@renderer/components/connections/connection-detail-modal'
import QuickRouteModal from '@renderer/components/connections/quick-route-modal'
import ConnectionTimeline, {
  type TimelineGroup,
  type TimelineItem,
  type TimelineTimeWindow
} from '@renderer/components/connections/connection-timeline'
import { CgClose, CgTrash } from 'react-icons/cg'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import { HiOutlineAdjustmentsHorizontal } from 'react-icons/hi2'
import {
  LuActivity,
  LuAppWindow,
  LuChevronLeft,
  LuChevronRight,
  LuGlobe,
  LuLayers,
  LuRoute,
  LuScale,
  LuShieldAlert,
  LuTerminal,
  LuType
} from 'react-icons/lu'
import { includesIgnoreCase } from '@renderer/utils/includes'
import { useTranslation } from 'react-i18next'
import { IoMdPause, IoMdPlay } from 'react-icons/io'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  clearTrafficUsageData,
  getTrafficOverview,
  type TrafficUsageTimelineSession
} from '@renderer/utils/dataUsage'
import type { LocalRuleEditor } from '../../../shared/local-config'

let cachedConnections: IMihomoConnectionDetail[] = []
const CONNECTIONS_FILTER_KEY = 'connections-filter'
const MAX_INDEXED_LOGS = 800

interface IndexedLog {
  entry: IMihomoLogInfo
  timestamp: number
  srcAddr?: string
  host?: string
}

const indexedLogs: IndexedLog[] = []
const ipToHostMap = new Map<string, string>()
const lastActivityByConnId = new Map<string, number>()
const closedAtByConnId = new Map<string, number>()
let notifyLogsChanged: (() => void) | null = null

function stripPortLower(hostPort: string): string {
  const trimmed = hostPort.trim().toLowerCase()
  if (trimmed.startsWith('[')) {
    const closeIdx = trimmed.indexOf(']')
    return closeIdx > 0 ? trimmed.slice(1, closeIdx) : trimmed
  }
  const lastColon = trimmed.lastIndexOf(':')
  if (lastColon > 0 && /^\d+$/.test(trimmed.slice(lastColon + 1))) {
    return trimmed.slice(0, lastColon)
  }
  return trimmed
}

function parseAndIndexLog(raw: IMihomoLogInfo): void {
  const now = Date.now()
  const entry: IMihomoLogInfo = {
    ...raw,
    time: raw.time || new Date(now).toLocaleTimeString()
  }
  const p = (entry.payload || '').trim()
  let srcAddr: string | undefined
  let host: string | undefined

  const connMatch = /^\[(TCP|UDP)\]\s+([^\s]+)\s+-->\s+([^\s]+)\s+match\s+/.exec(p)
  if (connMatch) {
    const rawSrc = connMatch[2]
    const procIdx = rawSrc.indexOf('(')
    srcAddr = procIdx > 0 ? rawSrc.slice(0, procIdx) : rawSrc
    host = stripPortLower(connMatch[3])
  } else {
    const dialMatch = /^\[(TCP|UDP)\]\s+dial\s+.*?-->\s+([^\s]+)\s+error:/.exec(p)
    if (dialMatch) {
      host = stripPortLower(dialMatch[2])
    } else {
      const dnsResolve = /^\[DNS\]\s+(?:resolve|cache hit)\s+([^\s]+)\s+/.exec(p)
      if (dnsResolve) {
        host = stripPortLower(dnsResolve[1])
      } else {
        const dnsAns = /^\[DNS\]\s+([^\s]+)\s+-->\s+(.+)$/.exec(p)
        if (dnsAns) {
          host = stripPortLower(dnsAns[1])
          const rhs = dnsAns[2]
          const bracketMatch = /\[([^\]]+)\]/.exec(rhs)
          const ips = bracketMatch ? bracketMatch[1].split(/\s+/) : [rhs.trim().split(/\s+/)[0]]
          for (const ip of ips) {
            if (ip && host) ipToHostMap.set(ip.toLowerCase(), host)
          }
        } else {
          const procErr = /^\[Process\].*?for\s+([^\s:]+):/.exec(p)
          if (procErr) {
            host = stripPortLower(procErr[1])
          } else {
            const authMatch = /^Auth success from\s+([^\s]+)\s+->/.exec(p)
            if (authMatch) {
              srcAddr = authMatch[1]
            }
          }
        }
      }
    }
  }

  indexedLogs.push({ entry, timestamp: now, srcAddr, host })
  if (indexedLogs.length > MAX_INDEXED_LOGS) {
    indexedLogs.splice(0, indexedLogs.length - MAX_INDEXED_LOGS)
  }
  notifyLogsChanged?.()
}

const unsubConnLogs = window.electron.ipcRenderer.on(
  'mihomoLogs',
  (_e: unknown, ...args: unknown[]) => {
    const log = args[0] as IMihomoLogInfo | undefined
    if (log) parseAndIndexLog(log)
  }
)

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    unsubConnLogs()
  })
}

function getLogsForConnection(conn: IMihomoConnectionDetail): IMihomoLogInfo[] {
  const srcKey = `${conn.metadata.sourceIP}:${conn.metadata.sourcePort}`
  const rawHost = (conn.metadata.host || conn.metadata.sniffHost || '').toLowerCase()
  const dstIp = (conn.metadata.destinationIP || '').toLowerCase()
  const mappedHost = rawHost || (dstIp ? ipToHostMap.get(dstIp) || dstIp : '')

  const matched: IMihomoLogInfo[] = []
  for (const item of indexedLogs) {
    if (item.srcAddr && item.srcAddr === srcKey) {
      matched.push(item.entry)
    } else if (mappedHost && item.host && (item.host === mappedHost || item.host === dstIp)) {
      matched.push(item.entry)
    }
  }
  return matched
}

function getLastActivityTimestamp(conn: IMihomoConnectionDetail): number {
  const startMs = dayjs(conn.start).valueOf()
  if (conn.isActive === false) {
    return closedAtByConnId.get(conn.id) ?? lastActivityByConnId.get(conn.id) ?? startMs
  }
  return lastActivityByConnId.get(conn.id) ?? startMs
}

function getBaseDomain(conn: IMihomoConnectionDetail): string {
  const raw =
    conn.metadata.host ||
    conn.metadata.sniffHost ||
    conn.metadata.destinationIP ||
    conn.metadata.remoteDestination ||
    ''
  return getBaseDomainFromHost(raw)
}

function getConnectionTimelineEndMs(conn: IMihomoConnectionDetail, nowMs: number): number {
  const connStart = dayjs(conn.start).valueOf()
  if (conn.isActive !== false) return nowMs
  const fallbackEnd = Number.isFinite(connStart) ? connStart + 1000 : nowMs
  return Math.max(
    fallbackEnd,
    closedAtByConnId.get(conn.id) ?? lastActivityByConnId.get(conn.id) ?? fallbackEnd
  )
}

function formatInspectTimestamp(ts: number): string {
  return dayjs(ts).isSame(dayjs(), 'day')
    ? dayjs(ts).format('HH:mm:ss')
    : dayjs(ts).format('MMM D, HH:mm:ss')
}

function mergeConnectionsIntoTimelineItems(
  conns: IMihomoConnectionDetail[],
  nowMs: number,
  windowMs?: number,
  windowEndMs?: number
): TimelineItem[] {
  const byKey = new Map<string, TimelineItem>()
  const effectiveEnd = windowEndMs ?? nowMs
  const windowStart = windowMs ? effectiveEnd - windowMs : 0

  for (const conn of conns) {
    const title =
      conn.metadata.host || conn.metadata.sniffHost || conn.metadata.destinationIP || 'Unknown'
    const subtitle = conn.metadata.process?.replace(/\.exe$/, '') || conn.metadata.sourceIP || ''
    const key = `${title.toLowerCase()}::${subtitle.toLowerCase()}`
    const connStart = dayjs(conn.start).valueOf()
    if (windowEndMs !== undefined && (!Number.isFinite(connStart) || connStart > windowEndMs)) {
      continue
    }
    const fallbackEnd = Number.isFinite(connStart) ? connStart + 1000 : nowMs
    const connEnd = conn.isActive
      ? nowMs
      : Math.max(
          fallbackEnd,
          closedAtByConnId.get(conn.id) ?? lastActivityByConnId.get(conn.id) ?? fallbackEnd
        )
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
      existing.total += total
      existing.startMs = Math.min(existing.startMs, connStart)
      existing.endMs = Math.max(existing.endMs, connEnd)
      existing.isActive = Boolean(existing.isActive || conn.isActive)
      existing.spans?.push(span)
    } else {
      byKey.set(key, {
        id: conn.id,
        title,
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
    const sorted = [...raw].sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs)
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

type TimelineWindow = TimelineTimeWindow

const WINDOW_MS_MAP: Record<TimelineWindow, number> = {
  '1h': 60 * 60 * 1000,
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000
}

const BUCKET_MS_MAP: Record<TimelineWindow, number> = {
  '1h': 60 * 1000,
  '24h': 60 * 60 * 1000,
  '7d': 6 * 60 * 60 * 1000,
  '30d': 24 * 60 * 60 * 1000
}

interface ConnectionsProps {
  embedded?: boolean
  defaultWindow?: TimelineWindow
}

const Connections: React.FC<ConnectionsProps> = ({
  embedded = false,
  defaultWindow = '1h'
}: ConnectionsProps) => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const qWindow = searchParams.get('window') as TimelineWindow | null
  const [timeWindow, setTimeWindow] = useState<TimelineWindow>(
    qWindow && ['1h', '24h', '7d', '30d'].includes(qWindow) ? qWindow : defaultWindow
  )
  const [timelineAnchor, setTimelineAnchor] = useState(() => Date.now())
  const [followNow, setFollowNow] = useState(true)
  const [liveNowMs, setLiveNowMs] = useState(() => Date.now())
  const [historyResetKey, setHistoryResetKey] = useState(0)
  const [trendData, setTrendData] = useState<
    { timestamp: number; upload: number; download: number }[]
  >([])
  const [historySessions, setHistorySessions] = useState<TrafficUsageTimelineSession[]>([])
  const [loadingOverview, setLoadingOverview] = useState(true)
  const [groupBy, setGroupBy] = useState<'none' | 'app' | 'domain' | 'provider' | 'node'>('none')
  const isHistoryMode = timeWindow !== '1h'
  const pinnedOverviewEnd = followNow ? null : timelineAnchor

  useEffect(() => {
    if (!followNow) return
    setLiveNowMs(Date.now())
    const timer = setInterval(() => {
      setLiveNowMs(Date.now())
    }, 5000)
    return () => clearInterval(timer)
  }, [followNow, timeWindow])

  useEffect(() => {
    let cancelled = false
    const loadOverview = async (isInitial: boolean): Promise<void> => {
      if (isInitial) setLoadingOverview(true)
      try {
        const end = pinnedOverviewEnd ?? Date.now()
        const start = end - WINDOW_MS_MAP[timeWindow]
        const overview = await getTrafficOverview('process', start, end, BUCKET_MS_MAP[timeWindow])
        if (cancelled) return
        setTrendData(overview.trend)
        setHistorySessions(overview.sessions ?? [])
      } finally {
        if (!cancelled && isInitial) setLoadingOverview(false)
      }
    }
    void loadOverview(true)
    if (pinnedOverviewEnd !== null) {
      return () => {
        cancelled = true
      }
    }
    const timer = setInterval(() => void loadOverview(false), 5000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [timeWindow, historyResetKey, pinnedOverviewEnd])

  useEffect(() => {
    if (qWindow && ['1h', '24h', '7d', '30d'].includes(qWindow)) {
      setTimeWindow(qWindow)
    } else {
      setTimeWindow(defaultWindow)
    }
  }, [qWindow, defaultWindow])
  const [filter, setFilter] = useState(() => localStorage.getItem(CONNECTIONS_FILTER_KEY) || '')
  const { appConfig, patchAppConfig } = useAppConfig()
  const { mutate: mutateRules } = useRules()
  const { nameProviders: proxyProvidersMap } = useProfileProxies()
  const appConfigValues: Partial<IAppConfig> = appConfig ?? {}
  const { connectionDirection = 'desc', connectionOrderBy = 'time' } = appConfigValues
  const [allConnections, setAllConnections] = useState<IMihomoConnectionDetail[]>(cachedConnections)
  const { resolveAppVisual } = useAppInfoRegistry(allConnections)
  const [activeConnections, setActiveConnections] = useState<IMihomoConnectionDetail[]>([])
  const [closedConnections, setClosedConnections] = useState<IMihomoConnectionDetail[]>([])
  const [statusFilter, setStatusFilter] = useState<'active' | 'closed' | 'all'>('all')
  const [isPaused, setIsPaused] = useState(false)
  const [routeFilter, setRouteFilter] = useState<'all' | 'proxied' | 'direct'>('all')
  const [selectedProvider, setSelectedProvider] = useState<string>('all')
  const [selectedDomain, setSelectedDomain] = useState<string>('all')
  const [selectedApp, setSelectedApp] = useState<string>('all')
  const [healthFilter, setHealthFilter] = useState<'all' | 'issues'>('all')
  const [localSortBy, setLocalSortBy] = useState<'host' | 'app' | 'rule' | null>(null)
  const [quickRouteConn, setQuickRouteConn] = useState<IMihomoConnectionDetail | null>(null)
  const [ruleEditorDraft, setRuleEditorDraft] = useState<{
    ruleValue: string
    data: LocalRuleEditor
  } | null>(null)
  const [logTick, setLogTick] = useState(0)
  const [notionFilters, setNotionFilters] = useState<NotionFilterRule[]>([])
  const {
    isBarOpen: isFilterBarOpen,
    setIsBarOpen: setIsFilterBarOpen,
    pendingOpen: pendingFilterBarOpen,
    requestOpenRule: requestOpenFilterRule,
    requestOpenSortPopover: requestOpenSortRulePopover,
    consumePendingOpen: consumePendingFilterBarOpen
  } = useNotionFilterBarState()
  const [showSortPill, setShowSortPill] = useState(false)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(() => filter !== '')
  const [sheetInspect, setSheetInspect] = useState<{
    item: TimelineItem
    conn?: IMihomoConnectionDetail
    tab: 'details' | 'logs'
  } | null>(null)
  const [confirmBulkAction, setConfirmBulkAction] = useState<
    | { type: 'close-live'; snapshot: BulkCloseSnapshot }
    | { type: 'clear-history'; lastError?: string }
    | null
  >(null)
  const [confirmLoading, setConfirmLoading] = useState(false)

  useEffect(() => {
    if (confirmBulkAction?.type === 'close-live' && timeWindow !== '1h') {
      setConfirmBulkAction(null)
    } else if (confirmBulkAction?.type === 'clear-history' && timeWindow === '1h') {
      setConfirmBulkAction(null)
    }
  }, [confirmBulkAction, timeWindow])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    notifyLogsChanged = () => {
      if (timer !== null) return
      timer = setTimeout(() => {
        timer = null
        setLogTick((v) => v + 1)
      }, 250)
    }
    return () => {
      notifyLogsChanged = null
      if (timer !== null) clearTimeout(timer)
    }
  }, [])

  const getConnectionProviders = useCallback(
    (conn: IMihomoConnectionDetail): string[] =>
      getOutboundProviders(conn.chains[0], proxyProvidersMap),
    [proxyProvidersMap]
  )

  const historyFilterStats = useMemo(
    () => (isHistoryMode ? buildHistoryFilterStats(historySessions, proxyProvidersMap) : null),
    [isHistoryMode, historySessions, proxyProvidersMap]
  )

  const statusFilteredList = useMemo(() => {
    if (statusFilter === 'active') return activeConnections
    if (statusFilter === 'closed') return closedConnections
    return [...activeConnections, ...closedConnections]
  }, [statusFilter, activeConnections, closedConnections])

  const providerOptions = useMemo(() => {
    const counts = new Map<string, number>()
    statusFilteredList.forEach((c) => {
      for (const p of getConnectionProviders(c)) {
        counts.set(p, (counts.get(p) || 0) + 1)
      }
    })
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count }))
  }, [statusFilteredList, getConnectionProviders])

  const domainOptions = useMemo(() => {
    const counts = new Map<string, number>()
    statusFilteredList.forEach((c) => {
      const d = getBaseDomain(c)
      if (d) counts.set(d, (counts.get(d) || 0) + 1)
    })
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 40)
      .map(([name, count]) => ({ name, count }))
  }, [statusFilteredList])

  const appOptions = useMemo(() => {
    const counts = new Map<string, number>()
    statusFilteredList.forEach((c) => {
      const name = c.metadata.process?.replace(/\.exe$/, '') || c.metadata.sourceIP
      if (name) counts.set(name, (counts.get(name) || 0) + 1)
    })
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count }))
  }, [statusFilteredList])

  const activeConnectionsRef = useRef(activeConnections)
  const closedConnectionsRef = useRef(closedConnections)
  const allConnectionsRef = useRef(allConnections)

  useEffect(() => {
    activeConnectionsRef.current = activeConnections
    closedConnectionsRef.current = closedConnections
    allConnectionsRef.current = allConnections
  }, [activeConnections, closedConnections, allConnections])

  useEffect(() => {
    localStorage.setItem(CONNECTIONS_FILTER_KEY, filter)
  }, [filter])

  const inspectedConnection = useMemo(() => {
    const conn = sheetInspect?.conn
    if (!conn) return undefined
    return (
      activeConnections.find((c) => c.id === conn.id) ||
      closedConnections.find((c) => c.id === conn.id) ||
      conn
    )
  }, [sheetInspect, activeConnections, closedConnections])

  const filteredConnections = useMemo(() => {
    let filtered =
      filter === ''
        ? statusFilteredList
        : statusFilteredList.filter((connection) => {
            const providers = getConnectionProviders(connection).join(' ')
            const raw = `${JSON.stringify(connection)} ${providers}`
            return includesIgnoreCase(raw, filter)
          })

    if (routeFilter === 'proxied') {
      filtered = filtered.filter((c) => c.chains[0]?.toUpperCase() !== 'DIRECT')
    } else if (routeFilter === 'direct') {
      filtered = filtered.filter((c) => c.chains[0]?.toUpperCase() === 'DIRECT')
    }

    if (selectedProvider !== 'all') {
      filtered = filtered.filter((c) => getConnectionProviders(c).includes(selectedProvider))
    }

    if (selectedDomain !== 'all') {
      filtered = filtered.filter((c) => getBaseDomain(c) === selectedDomain)
    }

    if (selectedApp !== 'all') {
      filtered = filtered.filter((c) => {
        const name = c.metadata.process?.replace(/\.exe$/, '') || c.metadata.sourceIP
        return name === selectedApp
      })
    }

    if (healthFilter === 'issues') {
      void logTick
      filtered = filtered.filter((c) =>
        getLogsForConnection(c).some((l) => l.type === 'error' || l.type === 'warning')
      )
    }

    if (notionFilters.some(isNotionRuleActive)) {
      const kindMap = new Map<string, NotionPropertyKind>([
        ['host', 'text'],
        ['rule', 'text'],
        ['route', 'select'],
        ['status', 'select'],
        ['health', 'select'],
        ['provider', 'select'],
        ['domain', 'select'],
        ['app', 'select']
      ])
      filtered = filtered.filter((c) =>
        matchesAllNotionRules(c, notionFilters, kindMap, (conn, propId) => {
          switch (propId) {
            case 'host':
              return (
                conn.metadata.host || conn.metadata.sniffHost || conn.metadata.destinationIP || ''
              )
            case 'rule':
              return `${conn.rule || ''}${conn.rulePayload ? ` ${conn.rulePayload}` : ''}`
            case 'route':
              return conn.chains[0]?.toUpperCase() === 'DIRECT' ? 'direct' : 'proxied'
            case 'status':
              return conn.isActive !== false ? 'active' : 'closed'
            case 'health': {
              void logTick
              const hasIssues = getLogsForConnection(conn).some(
                (l) => l.type === 'error' || l.type === 'warning'
              )
              return hasIssues ? 'issues' : 'healthy'
            }
            case 'provider':
              return getConnectionProviders(conn)
            case 'domain':
              return getBaseDomain(conn)
            case 'app':
              return conn.metadata.process?.replace(/\.exe$/, '') || conn.metadata.sourceIP || ''
            default:
              return ''
          }
        })
      )
    }

    if (localSortBy) {
      return [...filtered].sort((a, b) => {
        let comparison = 0
        if (localSortBy === 'host') {
          const ha = a.metadata.host || a.metadata.sniffHost || a.metadata.destinationIP || ''
          const hb = b.metadata.host || b.metadata.sniffHost || b.metadata.destinationIP || ''
          comparison = ha.localeCompare(hb)
        } else if (localSortBy === 'app') {
          const aa = a.metadata.process?.replace(/\.exe$/, '') || a.metadata.sourceIP || ''
          const ab = b.metadata.process?.replace(/\.exe$/, '') || b.metadata.sourceIP || ''
          comparison = aa.localeCompare(ab)
        } else if (localSortBy === 'rule') {
          comparison = (a.rule || '').localeCompare(b.rule || '')
        }
        return connectionDirection === 'asc' ? comparison : -comparison
      })
    }

    if (connectionOrderBy) {
      return [...filtered].sort((a, b) => {
        let comparison = 0
        switch (connectionOrderBy) {
          case 'time':
            comparison =
              (a.isActive !== false ? 1 : 0) - (b.isActive !== false ? 1 : 0) ||
              getLastActivityTimestamp(a) - getLastActivityTimestamp(b) ||
              dayjs(a.start).valueOf() - dayjs(b.start).valueOf()
            break
          case 'upload':
            comparison = a.upload - b.upload
            break
          case 'download':
            comparison = a.download - b.download
            break
          case 'uploadSpeed':
            comparison = (a.uploadSpeed || 0) - (b.uploadSpeed || 0)
            break
          case 'downloadSpeed':
            comparison = (a.downloadSpeed || 0) - (b.downloadSpeed || 0)
            break
        }
        return connectionDirection === 'asc' ? comparison : -comparison
      })
    }

    return filtered
  }, [
    statusFilteredList,
    filter,
    routeFilter,
    selectedProvider,
    selectedDomain,
    selectedApp,
    healthFilter,
    notionFilters,
    logTick,
    localSortBy,
    connectionDirection,
    connectionOrderBy,
    getConnectionProviders
  ])

  const trashClosedConnections = useCallback((trashIds: Set<string>): void => {
    if (trashIds.size === 0) return
    setAllConnections((allConns) => {
      const filtered = allConns.filter((conn) => !trashIds.has(conn.id))
      cachedConnections = filtered
      return filtered
    })
    setClosedConnections((closedConns) => closedConns.filter((conn) => !trashIds.has(conn.id)))
  }, [])

  const closeConnection = useCallback(
    (id: string): void => {
      const isClosed = closedConnections.some((c) => c.id === id)
      if (isClosed) {
        trashClosedConnections(new Set([id]))
      } else {
        void mihomoCloseConnection(id)
      }
    },
    [closedConnections, trashClosedConnections]
  )

  const buildLiveBulkClosePlan = useCallback(
    (nowMs: number = Date.now()) => {
      const windowEndMs = followNow ? nowMs : timelineAnchor
      return resolveBulkClosePlan({
        filteredConnections,
        filters: {
          statusFilter,
          routeFilter,
          selectedProvider,
          selectedDomain,
          selectedApp,
          healthFilter,
          filter
        },
        hasActiveNotionFilters: notionFilters.some(isNotionRuleActive),
        isPaused,
        followNow,
        windowStartMs: windowEndMs - WINDOW_MS_MAP[timeWindow],
        windowEndMs,
        getConnectionStartMs: (conn) => dayjs(conn.start).valueOf(),
        getConnectionEndMs: (conn) => getConnectionTimelineEndMs(conn, nowMs)
      })
    },
    [
      filteredConnections,
      statusFilter,
      routeFilter,
      selectedProvider,
      selectedDomain,
      selectedApp,
      healthFilter,
      filter,
      notionFilters,
      isPaused,
      followNow,
      timelineAnchor,
      timeWindow
    ]
  )

  const liveBulkClosePlan = useMemo(
    () => buildLiveBulkClosePlan(liveNowMs),
    [buildLiveBulkClosePlan, liveNowMs]
  )

  useEffect(() => {
    let pendingInfo: IMihomoConnectionsInfo | undefined
    let frameId: number | undefined

    const updateConnections = (info: IMihomoConnectionsInfo): void => {
      if (!info.connections) return
      // O(n+m) merge using Map instead of O(n²) unionWith
      const allConnsMap = new Map(allConnectionsRef.current.map((c) => [c.id, c]))
      activeConnectionsRef.current.forEach((c) => allConnsMap.set(c.id, c))
      const allConns = Array.from(allConnsMap.values())

      const now = Date.now()
      const prevConnMap = new Map(activeConnectionsRef.current.map((c) => [c.id, c]))
      const activeConns = info.connections.map((conn) => {
        const preConn = prevConnMap.get(conn.id)
        const downloadSpeed = preConn ? conn.download - preConn.download : 0
        const uploadSpeed = preConn ? conn.upload - preConn.upload : 0
        if (!lastActivityByConnId.has(conn.id)) {
          lastActivityByConnId.set(conn.id, dayjs(conn.start).valueOf())
        } else if (downloadSpeed > 0 || uploadSpeed > 0) {
          lastActivityByConnId.set(conn.id, now)
        }
        return {
          ...conn,
          isActive: true,
          downloadSpeed,
          uploadSpeed
        }
      })
      // O(n+m) difference using Set instead of O(n²) differenceWith
      const activeIdSet = new Set(activeConns.map((c) => c.id))
      const closedConns = allConns
        .filter((c) => !activeIdSet.has(c.id))
        .map((conn) => {
          if (!closedAtByConnId.has(conn.id)) {
            closedAtByConnId.set(conn.id, now)
          }
          return {
            ...conn,
            isActive: false,
            downloadSpeed: 0,
            uploadSpeed: 0
          }
        })

      const sliced = allConns.slice(-(activeConns.length + 200))
      setActiveConnections(activeConns)
      setClosedConnections(closedConns)
      setAllConnections(sliced)
      cachedConnections = sliced
    }

    const handler = (_e: unknown, ...args: unknown[]): void => {
      const info = args[0] as IMihomoConnectionsInfo | undefined
      if (!info || document.hidden) return

      pendingInfo = info
      if (frameId !== undefined) return
      frameId = window.requestAnimationFrame(() => {
        frameId = undefined
        const latestInfo = pendingInfo
        pendingInfo = undefined
        if (latestInfo && !document.hidden) updateConnections(latestInfo)
      })
    }

    let unsubscribe: (() => void) | null = null
    if (!isPaused) {
      unsubscribe = window.electron.ipcRenderer.on('mihomoConnections', handler)
    }

    return (): void => {
      unsubscribe?.()
      if (frameId !== undefined) window.cancelAnimationFrame(frameId)
      pendingInfo = undefined
    }
  }, [isPaused])

  const togglePause = useCallback(() => {
    setIsPaused((prev) => !prev)
  }, [])

  const proxiedCount = useMemo(
    () => statusFilteredList.filter((c) => c.chains[0]?.toUpperCase() !== 'DIRECT').length,
    [statusFilteredList]
  )
  const directCount = useMemo(
    () => statusFilteredList.filter((c) => c.chains[0]?.toUpperCase() === 'DIRECT').length,
    [statusFilteredList]
  )
  const issueCount = useMemo(() => {
    void logTick
    return statusFilteredList.filter((c) =>
      getLogsForConnection(c).some((l) => l.type === 'error' || l.type === 'warning')
    ).length
  }, [statusFilteredList, logTick])

  const activeNotionFilterCount = useMemo(
    () => notionFilters.filter(isNotionRuleActive).length,
    [notionFilters]
  )
  const legacyFilterCount = isHistoryMode
    ? (routeFilter !== 'all' ? 1 : 0) +
      (selectedProvider !== 'all' ? 1 : 0) +
      (selectedDomain !== 'all' ? 1 : 0) +
      (selectedApp !== 'all' ? 1 : 0)
    : (statusFilter !== 'all' ? 1 : 0) +
      (routeFilter !== 'all' ? 1 : 0) +
      (selectedProvider !== 'all' ? 1 : 0) +
      (selectedDomain !== 'all' ? 1 : 0) +
      (selectedApp !== 'all' ? 1 : 0) +
      (healthFilter !== 'all' ? 1 : 0)
  const activeFilterCount = activeNotionFilterCount + legacyFilterCount

  const resetAllFilters = useCallback(() => {
    setNotionFilters([])
    setStatusFilter('all')
    setRouteFilter('all')
    setSelectedProvider('all')
    setSelectedDomain('all')
    setSelectedApp('all')
    setHealthFilter('all')
    setFilter('')
    setShowSortPill(false)
    setIsFilterBarOpen(false)
    setLocalSortBy(null)
    void patchAppConfig({ connectionOrderBy: 'time', connectionDirection: 'desc' })
  }, [patchAppConfig, setIsFilterBarOpen])

  const merged1hItems = useMemo((): TimelineItem[] | undefined => {
    if (timeWindow !== '1h') return undefined
    const effectiveEnd = followNow ? liveNowMs : timelineAnchor
    const liveItems = mergeConnectionsIntoTimelineItems(
      filteredConnections,
      effectiveEnd,
      WINDOW_MS_MAP[timeWindow],
      followNow ? undefined : timelineAnchor
    )
    if (statusFilter === 'active' || historySessions.length === 0) {
      return liveItems
    }
    const rawHistItems = filterAndSortHistorySessions({
      sessions: historySessions,
      proxyProvidersMap,
      routeFilter,
      selectedProvider,
      selectedDomain,
      selectedApp,
      query: filter,
      sortBy: (localSortBy ?? connectionOrderBy) as ActivitySortKey,
      direction: connectionDirection
    })
    const histItems = notionFilters.some(isNotionRuleActive)
      ? (() => {
          const kindMap = new Map<string, NotionPropertyKind>([
            ['host', 'text'],
            ['route', 'select'],
            ['status', 'select'],
            ['provider', 'select'],
            ['domain', 'select'],
            ['app', 'select']
          ])
          return rawHistItems.filter((item) =>
            matchesAllNotionRules(item, notionFilters, kindMap, (entry, propId) => {
              switch (propId) {
                case 'host':
                  return entry.title
                case 'route':
                  return entry.isDirect ? 'direct' : 'proxied'
                case 'status':
                  return entry.isActive ? 'active' : 'closed'
                case 'provider':
                  return getOutboundProviders(entry.badge, proxyProvidersMap)
                case 'domain':
                  return getBaseDomainFromHost(entry.title)
                case 'app':
                  return entry.subtitle || 'System'
                default:
                  return ''
              }
            })
          )
        })()
      : rawHistItems
    const liveByKey = new Map<string, TimelineItem>()
    for (const item of liveItems) {
      liveByKey.set(`${item.title.toLowerCase()}::${(item.subtitle ?? '').toLowerCase()}`, item)
    }
    const extraHist: TimelineItem[] = []
    for (const h of histItems) {
      const key = `${h.title.toLowerCase()}::${(h.subtitle ?? '').toLowerCase()}`
      const existing = liveByKey.get(key)
      if (!existing) {
        extraHist.push(h)
        continue
      }
      const earlierSpans = (h.spans ?? []).filter((sp) => sp.endMs <= existing.startMs)
      if (earlierSpans.length > 0) {
        existing.spans = [...earlierSpans, ...(existing.spans ?? [])]
        existing.startMs = Math.min(existing.startMs, ...earlierSpans.map((sp) => sp.startMs))
      }
    }
    const combined = extraHist.length > 0 ? [...liveItems, ...extraHist] : liveItems
    return combined.map((item) => {
      const visual = resolveAppVisual(item.subtitle, item.processPath)
      return {
        ...item,
        appIcon: visual.icon,
        appLabel: visual.label,
        appKind: visual.kind
      }
    })
  }, [
    timeWindow,
    filteredConnections,
    liveNowMs,
    followNow,
    timelineAnchor,
    statusFilter,
    historySessions,
    proxyProvidersMap,
    routeFilter,
    selectedProvider,
    selectedDomain,
    selectedApp,
    filter,
    notionFilters,
    localSortBy,
    connectionOrderBy,
    connectionDirection,
    resolveAppVisual
  ])

  const historyItems = useMemo((): TimelineItem[] | undefined => {
    if (!isHistoryMode) return undefined
    const baseItems = filterAndSortHistorySessions({
      sessions: historySessions,
      proxyProvidersMap,
      routeFilter,
      selectedProvider,
      selectedDomain,
      selectedApp,
      query: filter,
      sortBy: (localSortBy ?? connectionOrderBy) as ActivitySortKey,
      direction: connectionDirection
    })
    const kindMap = new Map<string, NotionPropertyKind>([
      ['host', 'text'],
      ['route', 'select'],
      ['provider', 'select'],
      ['domain', 'select'],
      ['app', 'select']
    ])
    const filtered = !notionFilters.some(isNotionRuleActive)
      ? baseItems
      : baseItems.filter((item) =>
          matchesAllNotionRules(item, notionFilters, kindMap, (entry, propId) => {
            switch (propId) {
              case 'host':
                return entry.title
              case 'route':
                return entry.isDirect ? 'direct' : 'proxied'
              case 'provider':
                return getOutboundProviders(entry.badge, proxyProvidersMap)
              case 'domain':
                return getBaseDomainFromHost(entry.title)
              case 'app':
                return entry.subtitle || 'System'
              default:
                return ''
            }
          })
        )
    return filtered.map((item) => {
      const visual = resolveAppVisual(item.subtitle, item.processPath)
      return {
        ...item,
        appIcon: visual.icon,
        appLabel: visual.label,
        appKind: visual.kind
      }
    })
  }, [
    isHistoryMode,
    historySessions,
    proxyProvidersMap,
    filter,
    routeFilter,
    selectedProvider,
    selectedDomain,
    selectedApp,
    notionFilters,
    localSortBy,
    connectionOrderBy,
    connectionDirection,
    resolveAppVisual
  ])

  const timelineGroups = useMemo((): TimelineGroup[] | undefined => {
    if (groupBy === 'none') return undefined
    const sourceItems = isHistoryMode ? historyItems : merged1hItems
    if (!sourceItems) return undefined
    const map = new Map<string, TimelineItem[]>()
    for (const item of sourceItems) {
      let keys: string[]
      if (groupBy === 'app') {
        keys = [item.appLabel || item.subtitle || 'System']
      } else if (groupBy === 'domain') {
        keys = [getBaseDomainFromHost(item.title) || 'Unknown']
      } else if (groupBy === 'provider') {
        keys = getOutboundProviders(item.badge, proxyProvidersMap)
      } else {
        keys = [item.badge ? cleanNodeName(item.badge) : 'DIRECT']
      }
      for (const key of keys) {
        const list = map.get(key)
        if (list) list.push(item)
        else map.set(key, [item])
      }
    }
    return Array.from(map.entries()).map(([label, groupItems]) => {
      const first = groupItems[0]
      return {
        key: label,
        label,
        icon: groupBy === 'app' ? first?.appIcon : undefined,
        iconKind: groupBy === 'app' ? first?.appKind || 'app' : undefined,
        items: groupItems
      }
    })
  }, [isHistoryMode, groupBy, historyItems, merged1hItems, proxyProvidersMap])

  const notionFilterProperties = useMemo<NotionFilterPropertyDef[]>(() => {
    const scopedProviderOptions = historyFilterStats
      ? historyFilterStats.providerOptions
      : providerOptions
    const scopedDomainOptions = historyFilterStats
      ? historyFilterStats.domainOptions
      : domainOptions
    const scopedAppOptions = historyFilterStats ? historyFilterStats.appOptions : appOptions

    const allProps: NotionFilterPropertyDef[] = [
      {
        id: 'host',
        label: 'Name',
        kind: 'text',
        icon: <LuType className="size-3.5" />,
        placeholder: 'Type a host or IP...'
      },
      {
        id: 'route',
        label: 'Route',
        kind: 'select',
        icon: <LuRoute className="size-3.5" />,
        options: [
          {
            value: 'proxied',
            label: 'Proxy',
            count: historyFilterStats ? historyFilterStats.proxiedCount : proxiedCount
          },
          {
            value: 'direct',
            label: 'Direct',
            count: historyFilterStats ? historyFilterStats.directCount : directCount
          }
        ]
      },
      {
        id: 'status',
        label: 'Status',
        kind: 'select',
        icon: <LuActivity className="size-3.5" />,
        options: [
          { value: 'active', label: 'Live', count: activeConnections.length },
          { value: 'closed', label: t('connections.closed'), count: closedConnections.length }
        ]
      },
      {
        id: 'health',
        label: 'Health',
        kind: 'select',
        icon: <LuShieldAlert className="size-3.5" />,
        options: [
          { value: 'issues', label: 'Errors / Warnings', count: issueCount },
          {
            value: 'healthy',
            label: 'Healthy',
            count: Math.max(0, statusFilteredList.length - issueCount)
          }
        ]
      },
      {
        id: 'provider',
        label: 'Provider',
        kind: 'select',
        icon: <LuLayers className="size-3.5" />,
        options: scopedProviderOptions.map((o) => ({
          value: o.name,
          label: o.name,
          count: o.count
        }))
      },
      {
        id: 'domain',
        label: 'Domain',
        kind: 'select',
        icon: <LuGlobe className="size-3.5" />,
        options: scopedDomainOptions.map((o) => ({ value: o.name, label: o.name, count: o.count }))
      },
      {
        id: 'app',
        label: 'App',
        kind: 'select',
        icon: <LuAppWindow className="size-3.5" />,
        options: scopedAppOptions.map((o) => ({ value: o.name, label: o.name, count: o.count }))
      },
      {
        id: 'rule',
        label: 'Rule',
        kind: 'text',
        icon: <LuScale className="size-3.5" />,
        placeholder: 'DOMAIN-SUFFIX, DIRECT...'
      }
    ]

    return isHistoryMode
      ? allProps.filter((p) => p.id !== 'status' && p.id !== 'health' && p.id !== 'rule')
      : allProps
  }, [
    isHistoryMode,
    historyFilterStats,
    issueCount,
    activeConnections.length,
    closedConnections.length,
    statusFilteredList.length,
    proxiedCount,
    directCount,
    providerOptions,
    domainOptions,
    appOptions,
    t
  ])

  const allSortProperties = useMemo(
    () =>
      [
        { key: 'time', label: t('connections.time'), isLocal: false },
        { key: 'upload', label: t('connections.uploadAmount'), isLocal: false },
        { key: 'download', label: t('connections.downloadAmount'), isLocal: false },
        { key: 'uploadSpeed', label: t('connections.uploadSpeed'), isLocal: false },
        { key: 'downloadSpeed', label: t('connections.downloadSpeed'), isLocal: false },
        { key: 'host', label: 'Host', isLocal: true },
        { key: 'app', label: 'App', isLocal: true },
        { key: 'rule', label: 'Rule', isLocal: true }
      ] as const,
    [t]
  )

  const sortProperties = useMemo(
    () =>
      isHistoryMode
        ? allSortProperties.filter((p) => isHistorySupportedSortKey(p.key))
        : allSortProperties,
    [isHistoryMode, allSortProperties]
  )

  const activeSortKey = resolveEffectiveSortKey(
    (localSortBy ?? connectionOrderBy) as ActivitySortKey,
    isHistoryMode
  )

  const groupProperties = useMemo(
    () =>
      [
        { key: 'none', label: 'None' },
        { key: 'app', label: 'App' },
        { key: 'domain', label: 'Domain' },
        { key: 'provider', label: 'Provider' },
        { key: 'node', label: 'Node' }
      ] as const,
    []
  )

  const notionSortProperties = useMemo<NotionSortPropertyDef[]>(
    () =>
      sortProperties.map((prop) => ({
        id: prop.key,
        label: prop.label,
        defaultDirection: prop.isLocal ? ('asc' as const) : ('desc' as const),
        ascLabel: prop.isLocal ? 'Sort A → Z' : 'Lowest / Oldest',
        descLabel: prop.isLocal ? 'Sort Z → A' : 'Highest / Newest'
      })),
    [sortProperties]
  )

  const hasCustomSort =
    showSortPill ||
    Boolean(localSortBy) ||
    connectionOrderBy !== 'time' ||
    connectionDirection !== 'desc'
  const activeNotionSorts = useMemo<NotionSortRule[]>(
    () => (hasCustomSort ? [{ propertyId: activeSortKey, direction: connectionDirection }] : []),
    [hasCustomSort, activeSortKey, connectionDirection]
  )

  const handleNotionSortsChange = useCallback(
    (next: NotionSortRule[]) => {
      if (next.length === 0) {
        setShowSortPill(false)
        setLocalSortBy(null)
        void patchAppConfig({ connectionOrderBy: 'time', connectionDirection: 'desc' })
        return
      }
      const rule = next[0]
      setShowSortPill(true)
      const matched = allSortProperties.find((p) => p.key === rule.propertyId)
      if (matched?.isLocal) {
        setLocalSortBy(matched.key)
      } else if (matched) {
        setLocalSortBy(null)
        void patchAppConfig({ connectionOrderBy: matched.key })
      }
      void patchAppConfig({ connectionDirection: rule.direction })
    },
    [allSortProperties, patchAppConfig]
  )

  const headerControls = (
    <div className="page-toolbar app-nodrag">
      {timeWindow === '1h' && isPaused && (
        <button
          type="button"
          onClick={togglePause}
          title={t('connections.resume')}
          aria-label={t('connections.resume')}
          className="h-7 px-2 rounded-full border border-amber-500/35 bg-amber-500/12 text-[11px] font-medium text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 transition-colors inline-flex items-center gap-1 shrink-0"
        >
          <IoMdPause className="size-3" />
          <span>Paused</span>
        </button>
      )}
      <button
        type="button"
        onClick={() => setIsSettingsOpen(true)}
        title="Time Frame"
        aria-label={`Time Frame: ${timeWindow}`}
        className="h-7 px-2 rounded-full border border-divider/60 bg-content1/80 text-[11px] font-medium text-default-600 hover:text-foreground hover:bg-default-100/70 transition-colors shrink-0"
      >
        {timeWindow}
      </button>
      <InlineSearchButton
        open={searchOpen}
        onOpenChange={setSearchOpen}
        value={filter}
        onChange={setFilter}
        placeholder={
          isHistoryMode ? 'Search host, app, or outbound...' : 'Search host, app, or rule...'
        }
        ariaLabel="Search"
      />

      <NotionFilterTriggerButtons
        hasActiveFilters={activeFilterCount > 0}
        isFilterBarOpen={isFilterBarOpen}
        onFilterBarOpenChange={setIsFilterBarOpen}
        properties={notionFilterProperties}
        rules={notionFilters}
        onRulesChange={setNotionFilters}
        onRequestOpenRule={requestOpenFilterRule}
        hasActiveSort={activeNotionSorts.length > 0}
        sortProperties={notionSortProperties}
        onSortsChange={handleNotionSortsChange}
        onRequestOpenSortPopover={requestOpenSortRulePopover}
      />

      <Popover
        placement="bottom-end"
        isOpen={isSettingsOpen}
        onOpenChange={(open) => {
          if (open && followNow) {
            setLiveNowMs(Date.now())
          }
          setIsSettingsOpen(open)
        }}
      >
        <PopoverTrigger>
          <button
            type="button"
            title="Activity settings"
            aria-label="Activity settings"
            className="page-icon-button"
          >
            <HiOutlineAdjustmentsHorizontal className="size-4" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-72 max-w-[calc(100vw-32px)] p-0 overflow-hidden items-stretch justify-start">
          <div className="w-full max-h-[min(460px,calc(100dvh-110px))] overflow-y-auto custom-scrollbar p-2.5 flex flex-col gap-2.5 text-xs">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-2xs font-medium text-default-500">Time Frame</span>
                <div className="inline-flex items-center gap-0.5 text-2xs">
                  <button
                    type="button"
                    aria-label="Previous period"
                    onClick={() => {
                      setFollowNow(false)
                      setTimelineAnchor((v) => v - WINDOW_MS_MAP[timeWindow] / 2)
                    }}
                    className="p-1 rounded hover:bg-default-100 text-default-500 hover:text-foreground"
                  >
                    <LuChevronLeft className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-pressed={followNow}
                    onClick={() => {
                      setFollowNow(true)
                      setTimelineAnchor(Date.now())
                    }}
                    className={`px-2 py-0.5 rounded font-medium transition-colors ${
                      followNow
                        ? 'bg-primary/14 text-primary font-semibold'
                        : 'text-default-500 hover:bg-default-100 hover:text-foreground'
                    }`}
                  >
                    Now
                  </button>
                  <button
                    type="button"
                    aria-label="Next period"
                    onClick={() => {
                      const next = Math.min(
                        Date.now(),
                        timelineAnchor + WINDOW_MS_MAP[timeWindow] / 2
                      )
                      setTimelineAnchor(next)
                      if (next >= Date.now() - 1000) setFollowNow(true)
                    }}
                    className="p-1 rounded hover:bg-default-100 text-default-500 hover:text-foreground"
                  >
                    <LuChevronRight className="size-3.5" />
                  </button>
                </div>
              </div>
              <div className="segmented-control grid grid-cols-4">
                {(['1h', '24h', '7d', '30d'] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    aria-pressed={timeWindow === w}
                    onClick={() => {
                      setTimeWindow(w)
                      setFollowNow(true)
                      setTimelineAnchor(Date.now())
                    }}
                    className="segmented-option"
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="px-1 text-2xs font-medium text-default-500">Group by</div>
              <div className="flex flex-wrap gap-1">
                {groupProperties.map((prop) => {
                  const selectedGroup = groupBy === prop.key
                  return (
                    <button
                      key={prop.key}
                      type="button"
                      onClick={() => setGroupBy(prop.key)}
                      className={`min-h-7 px-2.5 rounded-lg text-xs transition-colors ${
                        selectedGroup
                          ? 'bg-primary/14 text-primary font-medium'
                          : 'bg-content2/60 text-default-600 hover:bg-default-100 hover:text-foreground'
                      }`}
                    >
                      {prop.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="space-y-0.5 pt-2 border-t border-divider/60">
              <div className="px-1 pb-0.5 text-2xs font-medium text-default-500">Actions</div>
              <button
                type="button"
                onClick={() => {
                  setIsSettingsOpen(false)
                  navigate('/logs')
                }}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-default-100 text-foreground transition-colors"
              >
                <LuTerminal className="size-3.5 text-default-500" />
                <span>Kernel logs</span>
              </button>
              {timeWindow === '1h' ? (
                <>
                  <button
                    type="button"
                    onClick={togglePause}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-default-100 text-foreground transition-colors"
                  >
                    {isPaused ? (
                      <IoMdPlay className="size-3.5 text-primary" />
                    ) : (
                      <IoMdPause className="size-3.5 text-default-500" />
                    )}
                    <span>{isPaused ? t('connections.resume') : t('connections.pause')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={liveBulkClosePlan.targetConnections.length === 0}
                    onClick={() => {
                      const plan = buildLiveBulkClosePlan(Date.now())
                      setIsSettingsOpen(false)
                      if (plan.targetConnections.length === 0) return
                      setConfirmBulkAction({
                        type: 'close-live',
                        snapshot: createBulkCloseSnapshot({
                          plan,
                          statusFilter,
                          isPaused,
                          followNow
                        })
                      })
                    }}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-danger/10 text-rose-700 dark:text-rose-400 transition-colors disabled:opacity-45 disabled:pointer-events-none"
                  >
                    {liveBulkClosePlan.activeIds.length === 0 &&
                    liveBulkClosePlan.closedIds.length > 0 ? (
                      <>
                        <CgTrash className="size-3.5" />
                        <span>Clear Closed Connections</span>
                      </>
                    ) : (
                      <>
                        <CgClose className="size-3.5" />
                        <span>{t('connections.closeAll')}</span>
                      </>
                    )}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setIsSettingsOpen(false)
                    setConfirmBulkAction({ type: 'clear-history' })
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-danger/10 text-rose-700 dark:text-rose-400 transition-colors"
                >
                  <CgTrash className="size-3.5" />
                  <span>{t('traffic.clearAll')}</span>
                </button>
              )}
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )

  const subheaderContent = isFilterBarOpen ? (
    <NotionFilterBar
      open={isFilterBarOpen}
      properties={notionFilterProperties}
      rules={notionFilters}
      onRulesChange={setNotionFilters}
      sortProperties={notionSortProperties}
      sorts={activeNotionSorts}
      onSortsChange={handleNotionSortsChange}
      onReset={resetAllFilters}
      pendingOpen={pendingFilterBarOpen}
      onConsumePendingOpen={consumePendingFilterBarOpen}
    />
  ) : null

  const inspectedLaneConnections = useMemo(() => {
    if (!inspectedConnection) return undefined
    const targetHost = (
      inspectedConnection.metadata.host ||
      inspectedConnection.metadata.sniffHost ||
      inspectedConnection.metadata.destinationIP ||
      'Unknown'
    ).toLowerCase()
    const targetProc = (
      inspectedConnection.metadata.process?.replace(/\.exe$/, '') ||
      inspectedConnection.metadata.sourceIP ||
      ''
    ).toLowerCase()
    return filteredConnections.filter((c) => {
      const h = (
        c.metadata.host ||
        c.metadata.sniffHost ||
        c.metadata.destinationIP ||
        'Unknown'
      ).toLowerCase()
      const p = (
        c.metadata.process?.replace(/\.exe$/, '') ||
        c.metadata.sourceIP ||
        ''
      ).toLowerCase()
      return h === targetHost && p === targetProc
    })
  }, [inspectedConnection, filteredConnections])

  const reconciledBulkClose = useMemo(() => {
    if (confirmBulkAction?.type !== 'close-live') return null
    return reconcileBulkCloseSnapshot({
      snapshot: confirmBulkAction.snapshot,
      activeConnections,
      closedConnections
    })
  }, [confirmBulkAction, activeConnections, closedConnections])

  const confirmModalCopy = useMemo(() => {
    if (!confirmBulkAction) return null
    if (confirmBulkAction.type === 'clear-history') {
      const errorPrefix = confirmBulkAction.lastError ? `${confirmBulkAction.lastError} ` : ''
      return {
        title: t('traffic.clearAll'),
        content: `${errorPrefix}Clear all recorded traffic history across all time windows? This cannot be undone.`,
        confirmDisabled: false,
        confirmText: confirmBulkAction.lastError ? 'Retry' : undefined
      }
    }
    if (!reconciledBulkClose) return null
    return buildBulkCloseModalCopy({
      snapshot: confirmBulkAction.snapshot,
      reconciled: reconciledBulkClose,
      closeAllTitle: t('connections.closeAll')
    })
  }, [confirmBulkAction, reconciledBulkClose, t])

  const bodyContent = (
    <div className="flex flex-1 min-h-0 flex-col w-full">
      {confirmBulkAction && confirmModalCopy && (
        <BaseConfirmModal
          isOpen
          isLoading={confirmLoading}
          confirmDisabled={confirmModalCopy.confirmDisabled}
          confirmText={confirmModalCopy.confirmText}
          title={confirmModalCopy.title}
          content={confirmModalCopy.content}
          onCancel={() => {
            if (!confirmLoading) setConfirmBulkAction(null)
          }}
          onConfirm={async () => {
            setConfirmLoading(true)
            try {
              if (confirmBulkAction.type === 'clear-history') {
                try {
                  await clearTrafficUsageData()
                  setHistoryResetKey((k) => k + 1)
                  setConfirmBulkAction(null)
                } catch (err) {
                  const msg = `Failed to clear traffic history: ${formatBulkCloseError(err)}.`
                  toast.error(msg)
                  setConfirmBulkAction((prev) =>
                    prev?.type === 'clear-history' ? { ...prev, lastError: msg } : prev
                  )
                }
                return
              }

              const reconciled = reconcileBulkCloseSnapshot({
                snapshot: confirmBulkAction.snapshot,
                activeConnections: activeConnectionsRef.current,
                closedConnections: closedConnectionsRef.current
              })
              const result = await executeBulkClose({
                reconciled,
                closeAllConnections: () => mihomoCloseAllConnections(),
                closeConnection: (id) => mihomoCloseConnection(id),
                trashClosedConnections
              })
              if (result.closedAllSucceeded) {
                setConfirmBulkAction(null)
              } else {
                if (result.errorMessage) {
                  toast.error(result.errorMessage)
                }
                setConfirmBulkAction((prev) =>
                  prev?.type === 'close-live'
                    ? {
                        ...prev,
                        snapshot: {
                          ...prev.snapshot,
                          activeIds: result.failedActiveIds,
                          useFastCloseAll: false,
                          lastError: result.errorMessage
                        }
                      }
                    : prev
                )
              }
            } finally {
              setConfirmLoading(false)
            }
          }}
        />
      )}
      {quickRouteConn && (
        <QuickRouteModal
          connection={quickRouteConn}
          isOpen={true}
          onClose={() => setQuickRouteConn(null)}
        />
      )}
      {ruleEditorDraft && (
        <RuleEditorModal
          index={null}
          insertAt={0}
          initialValue={ruleEditorDraft.ruleValue}
          data={ruleEditorDraft.data}
          onClose={() => setRuleEditorDraft(null)}
          onSaved={() => {
            toast.success('Rule saved')
            mutateRules()
          }}
        />
      )}

      {/* Activity Row Info Dialog (matching ProxyDetailDialog style & spacing) */}
      <Dialog open={Boolean(sheetInspect)} onOpenChange={(open) => !open && setSheetInspect(null)}>
        <DialogContent
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            ;(e.currentTarget as HTMLElement | null)?.focus()
          }}
          className="max-w-md gap-3"
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 min-w-0 pr-6 flag-emoji">
              <span className="truncate">{sheetInspect?.item.title || ''}</span>
            </DialogTitle>
          </DialogHeader>

          {sheetInspect && inspectedConnection ? (
            <ConnectionInspectorPanel
              connection={inspectedConnection}
              laneConnections={inspectedLaneConnections}
              getLogs={getLogsForConnection}
              tab={sheetInspect.tab}
              onTabChange={(tab) => setSheetInspect((prev) => (prev ? { ...prev, tab } : null))}
              onReroute={(target) => {
                setSheetInspect(null)
                setQuickRouteConn(target)
              }}
              onCloseConnection={(target) => {
                setSheetInspect(null)
                closeConnection(target.id)
              }}
              onOpenRuleEditor={(ruleValue, data) => {
                setSheetInspect(null)
                setRuleEditorDraft({ ruleValue, data })
              }}
            />
          ) : (
            sheetInspect && (
              <>
                <DetailSection
                  title="Connection Details"
                  action={
                    <Badge
                      size="sm"
                      variant={
                        getRouteColors(sheetInspect.item.badge, sheetInspect.item.isDirect)
                          .badgeVariant
                      }
                      className="max-w-[160px] font-mono"
                    >
                      <span className="truncate">
                        {sheetInspect.item.isDirect
                          ? 'Direct'
                          : sheetInspect.item.badge
                            ? cleanNodeName(sheetInspect.item.badge)
                            : 'DIRECT'}
                      </span>
                    </Badge>
                  }
                >
                  <DetailRow
                    label="Active Window"
                    value={`${formatInspectTimestamp(sheetInspect.item.startMs)} → ${
                      sheetInspect.item.isActive
                        ? 'Now'
                        : formatInspectTimestamp(sheetInspect.item.endMs)
                    }`}
                  />
                  <DetailRow label="Total Traffic" value={formatTraffic(sheetInspect.item.total)} />
                </DetailSection>
                <p className="text-2xs text-muted-foreground">
                  {timeWindow === '1h'
                    ? 'Aggregated closed session from recent 1h traffic log.'
                    : `Aggregated historical session from ${timeWindow} traffic log. Switch to 1h live window to inspect or close active sockets.`}
                </p>
              </>
            )
          )}
        </DialogContent>
      </Dialog>

      {embedded && (
        <div className="border-b border-divider/45 bg-background/50">
          <div className="page-frame page-gutter py-2 flex items-center justify-end">
            {headerControls}
          </div>
          {subheaderContent && (
            <div className="page-frame page-gutter pb-2">{subheaderContent}</div>
          )}
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-hidden">
        <ConnectionTimeline
          connections={timeWindow === '1h' ? filteredConnections : undefined}
          items={timeWindow === '1h' ? merged1hItems : historyItems}
          groups={timelineGroups}
          trendData={trendData}
          isLoading={loadingOverview}
          windowMs={WINDOW_MS_MAP[timeWindow]}
          timeWindow={timeWindow}
          onChangeTimeWindow={setTimeWindow}
          anchorEnd={timelineAnchor}
          followNow={followNow}
          onChangeAnchor={(nextAnchor, nextFollow) => {
            setTimelineAnchor(nextAnchor)
            setFollowNow(nextFollow)
          }}
          getConnectionEndMs={(conn) =>
            closedAtByConnId.get(conn.id) ?? lastActivityByConnId.get(conn.id)
          }
          onSelectItem={(item, view, matchedConn) => {
            setSheetInspect({
              item,
              conn: !isHistoryMode && !item.isHistorical ? matchedConn : undefined,
              tab: view === 'logs' ? 'logs' : 'details'
            })
          }}
        />
      </div>
    </div>
  )

  if (embedded) {
    return bodyContent
  }

  return (
    <BasePage
      scrollable={false}
      title="Activity"
      header={headerControls}
      subheader={subheaderContent}
    >
      {bodyContent}
    </BasePage>
  )
}

export default Connections
