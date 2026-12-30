import { platform } from '@renderer/utils/init'
import { useProfileProxies } from '@renderer/hooks/use-profile-proxies'
import { useAppInfoRegistry } from '@renderer/hooks/use-app-info'
import { reviewInRouting, observedHost } from '@renderer/components/connections/recent-routes'
import { RecentRoutes } from '@renderer/components/connections/recent-route-details'
import type { ServiceMatch } from '@renderer/utils/service-attribution'
import {
  useServiceMatcher,
  useServiceHealth,
  supportsRepair,
  clearServiceLearning
} from '@renderer/hooks/use-service-health'
import {
  ServiceActivityBar,
  ServiceIssues,
  type LastServiceChange
} from '@renderer/components/connections/service-activity'
import { useGeoSite, useGeoSitePatterns } from '@renderer/hooks/use-geosite'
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
  groupActivityByGeoSite,
  isHistorySupportedSortKey,
  reconcileBulkCloseSnapshot,
  resolveBulkClosePlan,
  resolveEffectiveSortKey,
  UNMATCHED_GEOSITE,
  type ActivitySortKey,
  type BulkCloseSnapshot
} from '@renderer/components/connections/activity-helpers'
import { toast } from '@renderer/components/base/toast'
import { formatTraffic } from '@renderer/utils/format'
import { mihomoCloseAllConnections, mihomoCloseConnection } from '@renderer/utils/ipc'
import { cleanNodeName } from '@renderer/utils/clean-nodes'
import { getRouteColors } from '@renderer/utils/route-colors'
import { useCallback, useEffect, useMemo, useState } from 'react'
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
import {
  getConnectionTimelineEndMs,
  mergeConnectionsIntoTimelineItems
} from '@renderer/components/connections/live-connections'
import {
  useConnectionLogs,
  useLiveConnections
} from '@renderer/components/connections/use-live-connections'
import type { RouteSample } from '../../../shared/trafficUsage'
import type { LocalRuleEditor } from '../../../shared/local-config'

const CONNECTIONS_FILTER_KEY = 'connections-filter'

const groupProperties = [
  { key: 'none', label: 'None' },
  { key: 'geosite', label: 'GeoSite' },
  { key: 'app', label: 'App' },
  { key: 'domain', label: 'Domain' },
  { key: 'provider', label: 'Provider' },
  { key: 'node', label: 'Node' }
] as const
type ActivityGrouping = (typeof groupProperties)[number]['key']

function getBaseDomain(conn: IMihomoConnectionDetail): string {
  const raw =
    conn.metadata.host ||
    conn.metadata.sniffHost ||
    conn.metadata.destinationIP ||
    conn.metadata.remoteDestination ||
    ''
  return getBaseDomainFromHost(raw)
}

function formatInspectTimestamp(ts: number): string {
  return dayjs(ts).isSame(dayjs(), 'day')
    ? dayjs(ts).format('HH:mm:ss')
    : dayjs(ts).format('MMM D, HH:mm:ss')
}

const serviceSearchName = (match?: ServiceMatch) => match && [match.name, match.id].join(' ')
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
  const { appConfig, patchAppConfig } = useAppConfig()
  const [routeSamples, setRouteSamples] = useState<RouteSample[]>()
  const editInRouting = String(platform) === 'android' || routeSamples !== undefined
  const [sampleTime, setSampleTime] = useState(0)
  const [historyResetKey, setHistoryResetKey] = useState(0)
  const [trendData, setTrendData] = useState<
    { timestamp: number; upload: number; download: number }[]
  >([])
  const [historySessions, setHistorySessions] = useState<TrafficUsageTimelineSession[]>([])
  const [loadingOverview, setLoadingOverview] = useState(true)
  const [groupBy, setGroupBy] = useState<ActivityGrouping>('none')
  const [service, setService] = useState<ServiceMatch>()
  const [routeChanges, setRouteChanges] = useState<LastServiceChange[]>([])
  const lastChange = routeChanges.at(-1)
  const isHistoryMode = timeWindow !== '1h'
  const pinnedOverviewEnd = followNow ? null : timelineAnchor
  const requestSamples =
    timeWindow === '1h' && followNow && appConfig?.enableTrafficLogger !== false

  useEffect(() => {
    if (!followNow) return
    setTimelineAnchor(Date.now())
    const timer = setInterval(() => {
      setTimelineAnchor(Date.now())
    }, 5000)
    return () => clearInterval(timer)
  }, [followNow, timeWindow])

  useEffect(() => {
    let cancelled = false
    let loading = false
    const loadOverview = async (isInitial: boolean): Promise<void> => {
      if (loading) return
      loading = true
      if (isInitial) setLoadingOverview(true)
      try {
        const end = pinnedOverviewEnd ?? Date.now()
        const start = end - WINDOW_MS_MAP[timeWindow]
        const overview = await getTrafficOverview(
          'process',
          start,
          end,
          BUCKET_MS_MAP[timeWindow],
          requestSamples
        )
        if (cancelled) return
        setTrendData(overview.trend)
        setHistorySessions(overview.sessions ?? [])
        setRouteSamples(requestSamples ? overview.routeSamples : undefined)
        if (overview.routeSamples) setSampleTime(Date.now())
      } catch (err) {
        if (cancelled) return
        setRouteSamples(undefined)
        if (isInitial) {
          setTrendData([])
          setHistorySessions([])
          toast.error(formatBulkCloseError(err))
        }
        console.error('Failed to load traffic history', err)
      } finally {
        loading = false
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
  }, [timeWindow, historyResetKey, pinnedOverviewEnd, requestSamples])

  useEffect(() => {
    if (qWindow && ['1h', '24h', '7d', '30d'].includes(qWindow)) {
      setTimeWindow(qWindow)
    } else {
      setTimeWindow(defaultWindow)
    }
  }, [qWindow, defaultWindow])
  const [filter, setFilter] = useState(() => localStorage.getItem(CONNECTIONS_FILTER_KEY) || '')
  const {
    categories,
    match: matchHost,
    patterns,
    loading: loadingGeoSite,
    error: geoSiteError,
    retry: retryGeoSite
  } = useGeoSite()
  const serviceFor = useServiceMatcher(categories)
  const { recent, repair } = useServiceHealth()
  const [cleared, setCleared] = useState(false)
  const { rules, mutate: mutateRules } = useRules()
  const nextRoutes = useMemo(() => {
    const next = new Map<string, string>()
    const touched = new Set(routeChanges.flatMap((c) => c.hosts))
    for (const rule of rules?.rules ?? []) {
      if (!touched.size) break
      const host = rule.payload?.toLowerCase()
      if (
        !rule.extra?.disabled &&
        rule.type.toLowerCase() === 'domain' &&
        host &&
        touched.delete(host)
      )
        next.set(host, rule.proxy)
    }
    return next
  }, [rules, routeChanges])
  const { nameProviders: proxyProvidersMap } = useProfileProxies()
  const appConfigValues: Partial<IAppConfig> = appConfig ?? {}
  const { connectionDirection = 'desc', connectionOrderBy = 'time' } = appConfigValues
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
  const {
    active: activeConnections,
    closed: closedConnections,
    latest,
    trashClosedConnections
  } = useLiveConnections(isPaused)
  const allConnections = useMemo(
    () => [...activeConnections, ...closedConnections],
    [activeConnections, closedConnections]
  )
  const { resolveAppVisual } = useAppInfoRegistry(allConnections)
  const hosts = useMemo(() => {
    if (!patterns?.size) return []
    const names = historySessions.map((item) => item.host)
    if (!isHistoryMode) {
      for (const { metadata } of allConnections) {
        if (metadata.host) names.push(metadata.host)
        if (metadata.sniffHost) names.push(metadata.sniffHost)
      }
    }
    return names
  }, [patterns, allConnections, historySessions, isHistoryMode])
  const match = useGeoSitePatterns(patterns, matchHost, hosts)
  const geoSiteLabel = useMemo(() => {
    if (loadingGeoSite || geoSiteError || !categories.length) return undefined
    return (host: string, sniffHost?: string): string =>
      match(host || '') ??
      (sniffHost && sniffHost !== host ? match(sniffHost) : undefined) ??
      UNMATCHED_GEOSITE
  }, [categories.length, geoSiteError, loadingGeoSite, match])
  const { hasIssues, getLogs } = useConnectionLogs()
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

  const getConnectionProviders = useCallback(
    (conn: IMihomoConnectionDetail): string[] =>
      getOutboundProviders(conn.chains[0], proxyProvidersMap),
    [proxyProvidersMap]
  )

  const historyFilterStats = useMemo(
    () => (isHistoryMode ? buildHistoryFilterStats(historySessions, proxyProvidersMap) : null),
    [isHistoryMode, historySessions, proxyProvidersMap]
  )

  const statusFilteredList =
    statusFilter === 'active'
      ? activeConnections
      : statusFilter === 'closed'
        ? closedConnections
        : allConnections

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

  const checkIssues =
    healthFilter === 'issues' ||
    notionFilters.some((rule) => rule.propertyId === 'health' && isNotionRuleActive(rule))
      ? hasIssues
      : undefined

  const filteredConnections = useMemo(() => {
    const scoped = service
      ? statusFilteredList.filter(
          ({ metadata: m }) => serviceFor(m.host || '', m.process, m.sniffHost)?.id === service.id
        )
      : statusFilteredList
    let filtered =
      filter === ''
        ? scoped
        : scoped.filter((connection) => {
            const providers = getConnectionProviders(connection).join(' ')
            const raw = `${JSON.stringify(connection)} ${providers}`
            const { host, sniffHost } = connection.metadata
            return (
              includesIgnoreCase(raw, filter) ||
              includesIgnoreCase(
                serviceSearchName(serviceFor(host || '', connection.metadata.process, sniffHost)),
                filter
              ) ||
              includesIgnoreCase(geoSiteLabel?.(host, sniffHost), filter)
            )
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

    if (healthFilter === 'issues' && checkIssues) filtered = filtered.filter(checkIssues)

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
            case 'health':
              return checkIssues?.(conn) ? 'issues' : 'healthy'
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
              a.lastActivityMs - b.lastActivityMs ||
              a.startMs - b.startMs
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
    service,
    serviceFor,
    filter,
    routeFilter,
    selectedProvider,
    selectedDomain,
    selectedApp,
    healthFilter,
    notionFilters,
    checkIssues,
    localSortBy,
    connectionDirection,
    connectionOrderBy,
    geoSiteLabel,
    getConnectionProviders
  ])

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
        hasActiveNotionFilters: Boolean(service) || notionFilters.some(isNotionRuleActive),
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
      service,
      notionFilters,
      isPaused,
      followNow,
      timelineAnchor,
      timeWindow
    ]
  )

  const liveBulkClosePlan = useMemo(
    () => buildLiveBulkClosePlan(timelineAnchor),
    [buildLiveBulkClosePlan, timelineAnchor]
  )

  const togglePause = useCallback(() => {
    setIsPaused((prev) => !prev)
  }, [])

  const directCount = useMemo(
    () =>
      statusFilteredList.reduce(
        (count, conn) => count + Number(conn.chains[0]?.toUpperCase() === 'DIRECT'),
        0
      ),
    [statusFilteredList]
  )
  const proxiedCount = statusFilteredList.length - directCount
  const issueCount = useMemo(() => {
    if (isHistoryMode) return 0
    let count = 0
    for (const conn of statusFilteredList) if (hasIssues(conn)) count++
    return count
  }, [statusFilteredList, hasIssues, isHistoryMode])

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

  const clearActivityFilters = useCallback(() => {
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
  }, [setIsFilterBarOpen])
  function selectService(match: ServiceMatch) {
    clearActivityFilters()
    setSearchOpen(false)
    setGroupBy('none')
    setService(match)
  }
  const observed = useMemo(() => {
    if (!service || !requestSamples || isPaused || filter || activeFilterCount || !routeSamples)
      return
    return routeSamples.flatMap((sample) => {
      const match = serviceFor(sample.host)
      if (match?.id !== service.id) return []
      return [{ domain: sample.host, match, route: sample.node || sample.group }]
    })
  }, [service, requestSamples, isPaused, filter, activeFilterCount, routeSamples, serviceFor])
  const issues = Array.from(recent.values())
    .reverse()
    .map((event) => ({ ...event, service: serviceFor(event.host) }))
    .filter((e) => e.service && (!service || e.service.id === service.id))
  const activeRepair =
    repair && (!service || serviceFor(repair.host)?.id === service.id) ? repair : undefined
  const resetAllFilters = useCallback(() => {
    clearActivityFilters()
    setService(undefined)
    setLocalSortBy(null)
    void patchAppConfig({ connectionOrderBy: 'time', connectionDirection: 'desc' })
  }, [patchAppConfig, clearActivityFilters])

  const historyItems = useMemo((): TimelineItem[] => {
    const baseItems = filterAndSortHistorySessions({
      sessions: service
        ? historySessions.filter((s) => serviceFor(s.host, s.process)?.id === service.id)
        : historySessions,
      serviceName: (host, process) => serviceSearchName(serviceFor(host, process)),
      proxyProvidersMap,
      routeFilter,
      selectedProvider,
      selectedDomain,
      selectedApp,
      query: filter,
      geoSiteLabel,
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
    if (!isHistoryMode) kindMap.set('status', 'select')
    const filtered = !notionFilters.some(isNotionRuleActive)
      ? baseItems
      : baseItems.filter((item) =>
          matchesAllNotionRules(item, notionFilters, kindMap, (entry, propId) => {
            switch (propId) {
              case 'host':
                return entry.title
              case 'route':
                return entry.isDirect ? 'direct' : 'proxied'
              case 'status':
                return isHistoryMode ? '' : 'closed'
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
    service,
    serviceFor,
    proxyProvidersMap,
    filter,
    geoSiteLabel,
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

  const merged1hItems = useMemo((): TimelineItem[] | undefined => {
    if (timeWindow !== '1h') return undefined
    const liveItems = mergeConnectionsIntoTimelineItems(
      filteredConnections,
      timelineAnchor,
      WINDOW_MS_MAP[timeWindow],
      followNow ? undefined : timelineAnchor,
      serviceFor
    )
    if (statusFilter === 'active' || historyItems.length === 0) {
      return liveItems
    }
    const liveByKey = new Map<string, TimelineItem>()
    for (const item of liveItems) {
      liveByKey.set(`${item.title.toLowerCase()}::${(item.subtitle ?? '').toLowerCase()}`, item)
    }
    const extraHist: TimelineItem[] = []
    for (const h of historyItems) {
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
    followNow,
    timelineAnchor,
    statusFilter,
    historyItems,
    serviceFor,
    resolveAppVisual
  ])

  const activityItems = useMemo(
    () =>
      (isHistoryMode ? historyItems : (merged1hItems ?? [])).map((item) =>
        item.isHistorical ? { ...item, service: serviceFor(item.title, item.subtitle) } : item
      ),
    [isHistoryMode, historyItems, merged1hItems, serviceFor]
  )
  const timelineGroups = useMemo((): TimelineGroup[] | undefined => {
    if (groupBy === 'none') return undefined
    const sourceItems = activityItems
    if (groupBy === 'geosite') {
      return geoSiteLabel ? groupActivityByGeoSite(sourceItems, geoSiteLabel) : undefined
    }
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
  }, [groupBy, activityItems, proxyProvidersMap, geoSiteLabel])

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
          isHistoryMode
            ? 'Search service, host, app or outbound...'
            : 'Search service, host, app or rule...'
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
            setTimelineAnchor(Date.now())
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
              <div className="grid grid-cols-3 gap-1" role="group" aria-label="Group by">
                {groupProperties.map((prop) => {
                  const selectedGroup = groupBy === prop.key
                  return (
                    <button
                      key={prop.key}
                      type="button"
                      data-activity-group-by={prop.key}
                      aria-pressed={selectedGroup}
                      onClick={() => setGroupBy(prop.key)}
                      className={`min-h-9 sm:min-h-7 px-1 rounded-lg text-xs transition-colors ${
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
              <div className="px-1 pb-0.5 text-2xs font-medium text-default-500">Services</div>
              <div className="flex items-center justify-between px-1 py-1">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    className="accent-primary"
                    disabled={appConfig?.enableTrafficLogger === false}
                    checked={
                      appConfig?.serviceLearning !== false &&
                      appConfig?.enableTrafficLogger !== false
                    }
                    onChange={(e) => {
                      setCleared(false)
                      void patchAppConfig({ serviceLearning: e.target.checked })
                    }}
                  />
                  Learn on this device
                </label>
                <button
                  type="button"
                  title="Clear learned service associations"
                  className="px-1 text-default-500 hover:text-foreground"
                  onClick={() => {
                    clearServiceLearning()
                    setCleared(true)
                  }}
                >
                  {cleared ? 'Cleared' : 'Clear'}
                </button>
              </div>
              {supportsRepair() && (
                <label className="flex items-start cursor-pointer gap-1.5 px-1 py-1">
                  <input
                    type="checkbox"
                    className="mt-0.5 accent-primary"
                    checked={!!appConfig?.serviceAutoRepair}
                    onChange={(e) => void patchAppConfig({ serviceAutoRepair: e.target.checked })}
                  />
                  <span>
                    Auto-repair routes
                    <span className="block mt-0.5 text-[11px] leading-4 text-default-500">
                      Test the affected host and temporarily retry within its automatic proxy group.
                    </span>
                  </span>
                </label>
              )}
              <div className="px-1 pt-2 pb-0.5 text-2xs font-medium text-default-500">Actions</div>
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
                        <span>
                          {service ? 'Close filtered connections' : t('connections.closeAll')}
                        </span>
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
                  setRouteSamples(undefined)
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
                activeConnections: latest.current.active,
                closedConnections: latest.current.closed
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
              getLogs={getLogs}
              tab={sheetInspect.tab}
              onTabChange={(tab) => setSheetInspect((prev) => (prev ? { ...prev, tab } : null))}
              onInspectRule={
                editInRouting
                  ? (target) => {
                      setSheetInspect(null)
                      navigate(
                        '/routing',
                        reviewInRouting({
                          kind: 'inspect',
                          match: {
                            host: observedHost(target),
                            rule: target.rule,
                            payload: target.rulePayload || '',
                            group: target.chains.at(-1) || ''
                          }
                        })
                      )
                    }
                  : undefined
              }
              onReroute={(target) => {
                setSheetInspect(null)
                if (editInRouting)
                  navigate(
                    '/routing',
                    reviewInRouting({ kind: 'override', host: observedHost(target) })
                  )
                else setQuickRouteConn(target)
              }}
              onCloseConnection={(target) => {
                setSheetInspect(null)
                closeConnection(target.id)
              }}
              onOpenRuleEditor={(ruleValue, data) => {
                setSheetInspect(null)
                if (editInRouting)
                  navigate('/routing', reviewInRouting({ kind: 'editor', ruleValue, data }))
                else setRuleEditorDraft({ ruleValue, data })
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

      {groupBy === 'geosite' && !loadingGeoSite && !geoSiteLabel && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 px-3 py-1 text-xs text-default-500"
        >
          <span>GeoSite unavailable. Showing ungrouped activity.</span>
          <button
            type="button"
            onClick={retryGeoSite}
            className="min-h-8 px-2 rounded-lg text-primary hover:bg-default-100"
          >
            Retry
          </button>
        </div>
      )}
      {requestSamples && !isPaused && !activeFilterCount && routeSamples && (
        <RecentRoutes
          samples={routeSamples}
          now={sampleTime}
          resolve={serviceFor}
          selected={service}
          query={filter}
          onSelect={selectService}
        />
      )}
      {timeWindow === '1h' && !isPaused && routeSamples === undefined && (
        <ServiceIssues
          issues={issues}
          repair={activeRepair}
          selected={!!service}
          onSelect={selectService}
          resolve={serviceFor}
        />
      )}
      <div className="flex-1 min-h-0 overflow-hidden">
        <ConnectionTimeline
          connections={timeWindow === '1h' ? filteredConnections : undefined}
          key={service?.id ?? 'all-activity'}
          items={activityItems}
          onServiceClick={selectService}
          nextRoutes={nextRoutes}
          serviceBar={
            service &&
            ((visibleItems) => (
              <ServiceActivityBar
                key={service.id}
                service={service}
                observed={observed}
                onReview={
                  editInRouting
                    ? (review) => navigate('/routing', reviewInRouting({ kind: 'service', review }))
                    : undefined
                }
                items={visibleItems}
                failures={
                  timeWindow === '1h' && !isPaused && !filter && !activeFilterCount && !routeSamples
                    ? issues
                    : []
                }
                change={lastChange?.service.id === service.id ? lastChange : undefined}
                onChange={(value) =>
                  setRouteChanges((prev) => (value ? [...prev, value] : prev.slice(0, -1)))
                }
                onBack={() => {
                  clearActivityFilters()
                  setService(undefined)
                }}
              />
            ))
          }
          groups={timelineGroups}
          trendData={service ? [] : trendData}
          isLoading={loadingOverview || (groupBy === 'geosite' && loadingGeoSite)}
          windowMs={WINDOW_MS_MAP[timeWindow]}
          timeWindow={timeWindow}
          onChangeTimeWindow={setTimeWindow}
          anchorEnd={timelineAnchor}
          followNow={followNow}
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
