import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Switch } from '@renderer/components/ui/switch'
import BasePage from '@renderer/components/base/base-page'
import InlineSpinner from '@renderer/components/base/inline-spinner'
import { niceScaleCeiling } from '@renderer/components/base/throughput-bars'
import { HomeActivityCard } from '@renderer/components/dashboard/home-activity-card'
import { HomeRegionSheet } from '@renderer/components/dashboard/home-region-sheet'
import { HomeThroughputCard } from '@renderer/components/dashboard/home-throughput-card'
import WorldMapHero, {
  resolveGeoCoordinates,
  type MapHubPoint
} from '@renderer/components/mobile/world-map-hero'
import { toast } from '@renderer/components/base/toast'
import { redactError } from '@renderer/utils/redact-error'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { type EgressWhoisDetail } from '@renderer/components/proxies/proxy-detail-dialog'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import { useControledMihomoConfig } from '@renderer/hooks/use-controled-mihomo-config'
import { useProxyRuntimeStatus } from '@renderer/hooks/use-proxy-runtime-status'
import { useProfileConfig } from '@renderer/hooks/use-profile-config'
import { useGroups } from '@renderer/hooks/use-groups'
import { cleanNodeName, isInfoNodeName, stripLeadingFlagEmoji } from '@renderer/utils/clean-nodes'
import { hasRenderableGroupMembers } from '@renderer/components/proxies/proxy-list-helpers'
import {
  IP_ENDPOINTS,
  formatRouteLabel,
  parseIpProvider,
  resolveExitTarget,
  shouldUseDashboardEgress,
  type IPProvider
} from '@renderer/utils/egress'
import { formatLatency, latencyBadgeClass } from '@renderer/utils/format'
import { classifyRouteKind, type RouteKind } from '@renderer/utils/route-colors'
import { getTrafficOverview } from '@renderer/utils/dataUsage'
import {
  fetchIPInfo,
  getFilePath,
  mihomoChangeProxy,
  mihomoCloseAllConnections,
  mihomoProxyDelay,
  readTextFile,
  restartCore,
  updateTrayIconImmediate
} from '@renderer/utils/ipc'
import { LuArrowRight, LuChevronDown, LuEllipsis, LuFileUp, LuGlobe } from 'react-icons/lu'
import { switchProxyGroup } from '@renderer/utils/switch-proxy-group'
import { countryCodeToFlag, inferCountryFromName } from '../../../shared/proxy-tags'

interface TrafficMinuteBar {
  minuteTs: number
  downBytes: number
  upBytes: number
}

interface LiveActivityEntry {
  key: string
  host: string
  app: string
  count: number
  routeKind: RouteKind
  routeLabel: string
  speed: number
  total: number
}

const MINUTE_BUCKET_MS = 60_000
const CHART_MINUTE_COUNT = 60

function alignToMinute(ts: number): number {
  return Math.floor(ts / MINUTE_BUCKET_MS) * MINUTE_BUCKET_MS
}

function buildEmptyMinuteSeries(endMinuteTs = alignToMinute(Date.now())): TrafficMinuteBar[] {
  return Array.from({ length: CHART_MINUTE_COUNT }, (_, i) => ({
    minuteTs: endMinuteTs - (CHART_MINUTE_COUNT - 1 - i) * MINUTE_BUCKET_MS,
    downBytes: 0,
    upBytes: 0
  }))
}

function formatMinuteLabel(minuteTs: number): string {
  const d = new Date(minuteTs)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

const DashboardPage: React.FC = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { appConfig } = useAppConfig()
  const { patchControledMihomoConfig } = useControledMihomoConfig()
  const {
    isProxyActive: tunEnabled,
    errorCode: runtimeErrorCode,
    errorDetail: runtimeErrorDetail,
    mutate: mutateRuntimeStatus
  } = useProxyRuntimeStatus()
  const { profileConfig, addProfileItem } = useProfileConfig()
  const { groups = [], mutate: mutateGroups } = useGroups()
  const autoCloseConnection = appConfig?.autoCloseConnection ?? true
  const autoCloseConnectionOnlyGroup = appConfig?.autoCloseConnectionOnlyGroup ?? false
  const ipProvider = ((appConfig?.networkIPProvider as IPProvider) || 'ip.sb') as IPProvider
  const items = profileConfig?.items ?? []
  const [togglingProxy, setTogglingProxy] = useState(false)
  const [restartingCore, setRestartingCore] = useState(false)
  const [importUrl, setImportUrl] = useState('')
  const [importError, setImportError] = useState<string | null>(null)
  const [connectionError, setConnectionError] = useState<{ code: string; detail: string } | null>(
    null
  )
  const [importing, setImporting] = useState(false)
  const [dragActive, setDragActive] = useState(false)
  const isEmpty = items.length === 0

  const [egressInfo, setEgressInfo] = useState<EgressWhoisDetail | null>(null)
  const [egressLoading, setEgressLoading] = useState(false)
  const [originGeo, setOriginGeo] = useState<{
    latitude: number
    longitude: number
    label: string
  } | null>(() => {
    try {
      const raw = localStorage.getItem('clash-neo-origin-geo-v2')
      if (raw) return JSON.parse(raw) as { latitude: number; longitude: number; label: string }
    } catch {
      // ignore
    }
    return null
  })
  const egressFetchIdRef = useRef(0)

  const [swapGroupName, setSwapGroupName] = useState<string | null>(null)
  const [swappingNode, setSwappingNode] = useState<string | null>(null)

  const [liveActivity, setLiveActivity] = useState<{
    entries: LiveActivityEntry[]
    totalCount: number
    proxyCount: number
    directCount: number
    blockedCount: number
    received: boolean
  }>({
    entries: [],
    totalCount: 0,
    proxyCount: 0,
    directCount: 0,
    blockedCount: 0,
    received: false
  })
  const prevConnBytesRef = useRef<Map<string, { total: number; ts: number }>>(new Map())
  const [latestRate, setLatestRate] = useState({ down: 0, up: 0 })
  const [hoveredMinuteTs, setHoveredMinuteTs] = useState<number | null>(null)

  const currentProfileId = profileConfig?.current

  const lastTrafficAtRef = useRef<number | null>(null)
  const [trafficMinutes, setTrafficMinutes] = useState<TrafficMinuteBar[]>(() =>
    buildEmptyMinuteSeries()
  )

  useEffect(() => {
    let active = true
    const now = Date.now()
    const endMinute = alignToMinute(now)
    const startMinute = endMinute - (CHART_MINUTE_COUNT - 1) * MINUTE_BUCKET_MS
    if (items.length === 0) {
      setTrafficMinutes(buildEmptyMinuteSeries(endMinute))
      return (): void => {
        active = false
      }
    }
    getTrafficOverview('process', startMinute, now, MINUTE_BUCKET_MS)
      .then((overview) => {
        if (!active) return
        const seededByMinute = new Map(
          overview.trend.map((pt) => [
            alignToMinute(pt.timestamp),
            { down: pt.download || 0, up: pt.upload || 0 }
          ])
        )
        setTrafficMinutes((prev) => {
          const prevByMinute = new Map(prev.map((b) => [b.minuteTs, b]))
          return Array.from({ length: CHART_MINUTE_COUNT }, (_, i) => {
            const minuteTs = startMinute + i * MINUTE_BUCKET_MS
            const seeded = seededByMinute.get(minuteTs)
            const existing = prevByMinute.get(minuteTs)
            return {
              minuteTs,
              downBytes: Math.max(existing?.downBytes ?? 0, seeded?.down ?? 0),
              upBytes: Math.max(existing?.upBytes ?? 0, seeded?.up ?? 0)
            }
          })
        })
      })
      .catch(() => {
        // Keep live accumulated buckets if persistent history is unavailable.
      })
    return (): void => {
      active = false
    }
  }, [items.length, currentProfileId])

  useEffect(() => {
    const onTraffic = (_e: unknown, ...args: unknown[]): void => {
      const info = args[0] as IMihomoTrafficInfo
      if (!info) return
      const now = Date.now()
      const dtSec =
        lastTrafficAtRef.current === null
          ? 1
          : Math.min(Math.max((now - lastTrafficAtRef.current) / 1000, 0.25), 5)
      lastTrafficAtRef.current = now
      const currentMinute = alignToMinute(now)
      const downRate = Math.max(0, info.down || 0)
      const upRate = Math.max(0, info.up || 0)
      const addDownBytes = downRate * dtSec
      const addUpBytes = upRate * dtSec

      setLatestRate({ down: downRate, up: upRate })
      setTrafficMinutes((prev) => {
        const byMinute = new Map(prev.map((b) => [b.minuteTs, b]))
        const current = byMinute.get(currentMinute) ?? {
          minuteTs: currentMinute,
          downBytes: 0,
          upBytes: 0
        }
        byMinute.set(currentMinute, {
          minuteTs: currentMinute,
          downBytes: current.downBytes + addDownBytes,
          upBytes: current.upBytes + addUpBytes
        })
        return Array.from({ length: CHART_MINUTE_COUNT }, (_, i) => {
          const minuteTs = currentMinute - (CHART_MINUTE_COUNT - 1 - i) * MINUTE_BUCKET_MS
          return byMinute.get(minuteTs) ?? { minuteTs, downBytes: 0, upBytes: 0 }
        })
      })
    }
    const onConns = (_e: unknown, ...args: unknown[]): void => {
      const info = args[0] as IMihomoConnectionsInfo
      if (!info) return
      const now = Date.now()
      const prevMap = prevConnBytesRef.current
      const nextMap = new Map<string, { total: number; ts: number }>()
      const grouped = new Map<string, LiveActivityEntry>()
      let proxyCount = 0
      let directCount = 0
      let blockedCount = 0
      const conns = Array.isArray(info.connections) ? info.connections : []

      for (const conn of conns) {
        const total = (conn.upload || 0) + (conn.download || 0)
        const prev = prevMap.get(conn.id)
        const dtSec = prev ? Math.max(0.25, (now - prev.ts) / 1000) : 1
        const speed = prev ? Math.max(0, (total - prev.total) / dtSec) : 0
        nextMap.set(conn.id, { total, ts: now })

        const rawChain = conn.chains?.[0] || 'DIRECT'
        const routeKind = classifyRouteKind(rawChain)
        if (routeKind === 'direct') directCount += 1
        else if (routeKind === 'blocked') blockedCount += 1
        else proxyCount += 1

        const routeLabel =
          routeKind === 'direct'
            ? 'Direct'
            : routeKind === 'blocked'
              ? 'Reject'
              : cleanNodeName(rawChain)
        const host =
          conn.metadata?.host ||
          conn.metadata?.sniffHost ||
          conn.metadata?.destinationIP ||
          'Unknown'
        const app = (conn.metadata?.process || '').replace(/\.exe$/i, '')
        const key = `${host}|${routeLabel}`
        const existing = grouped.get(key)
        if (existing) {
          existing.count += 1
          existing.speed += speed
          existing.total += total
          if (!existing.app && app) existing.app = app
        } else {
          grouped.set(key, {
            key,
            host,
            app,
            count: 1,
            routeKind,
            routeLabel,
            speed,
            total
          })
        }
      }

      prevConnBytesRef.current = nextMap
      const entries = Array.from(grouped.values()).sort(
        (a, b) => b.speed - a.speed || b.total - a.total || b.count - a.count
      )
      setLiveActivity({
        entries,
        totalCount: conns.length,
        proxyCount,
        directCount,
        blockedCount,
        received: true
      })
    }
    const unsubTra = window.electron.ipcRenderer.on('mihomoTraffic', onTraffic)
    const unsubCon = window.electron.ipcRenderer.on('mihomoConnections', onConns)
    return (): void => {
      unsubTra()
      unsubCon()
    }
  }, [])

  const groupMap = useMemo(() => new Map(groups.map((g) => [g.name, g])), [groups])

  const primaryGroup = useMemo(() => {
    if (items.length === 0 || groups.length === 0) return undefined
    return groups.find((g) => g.type === 'Selector' && g.name !== 'GLOBAL') ?? groups[0]
  }, [items.length, groups])

  const resolveTarget = useCallback(
    (targetName?: string) => resolveExitTarget(groups, groupMap, targetName),
    [groupMap, groups]
  )

  const resolvedExit = useMemo(
    () => resolveTarget(primaryGroup?.now),
    [primaryGroup?.now, resolveTarget]
  )

  const leafName = resolvedExit.leafNode?.name || primaryGroup?.now || 'Proxy'

  const refreshExitGeo = useCallback(async (): Promise<void> => {
    const fetchId = ++egressFetchIdRef.current
    if (tunEnabled && !resolvedExit.isBuiltin) {
      setEgressLoading(true)
    }
    try {
      const isDirectLookup = !tunEnabled || resolvedExit.isBuiltin
      const data = (await fetchIPInfo(IP_ENDPOINTS[ipProvider], isDirectLookup)) as Record<
        string,
        unknown
      >
      if (fetchId !== egressFetchIdRef.current) return
      const parsed = parseIpProvider(ipProvider, data)
      if (isDirectLookup) {
        setEgressInfo(null)
        const directGeo = resolveGeoCoordinates({
          latitude: parsed.latitude,
          longitude: parsed.longitude,
          countryCode: parsed.countryCode,
          city: parsed.city,
          country: parsed.country,
          isDirect: true
        })
        const nextOrigin = {
          latitude: directGeo.latitude,
          longitude: directGeo.longitude,
          label: directGeo.label
        }
        setOriginGeo(nextOrigin)
        try {
          localStorage.setItem('clash-neo-origin-geo-v2', JSON.stringify(nextOrigin))
        } catch {
          // ignore
        }
        return
      }
      setEgressInfo(shouldUseDashboardEgress(parsed, leafName, true) ? parsed : null)
    } catch {
      // Map still falls back to node geo heuristics when egress lookup fails.
    } finally {
      if (fetchId === egressFetchIdRef.current) {
        setEgressLoading(false)
      }
    }
  }, [ipProvider, leafName, resolvedExit.isBuiltin, tunEnabled])

  const lastFocusRefreshRef = useRef(0)

  useEffect(() => {
    if (items.length === 0) return
    if (!tunEnabled || resolvedExit.isBuiltin) {
      setEgressInfo(null)
      setEgressLoading(false)
      void refreshExitGeo()
      return
    }
    void refreshExitGeo()
    const onCoreStarted = (): void => {
      void refreshExitGeo()
    }
    return window.electron.ipcRenderer.on('core-started', onCoreStarted)
  }, [refreshExitGeo, leafName, items.length, resolvedExit.isBuiltin, tunEnabled])

  useEffect(() => {
    if (items.length === 0) return
    const triggerFocusRefresh = (): void => {
      const now = Date.now()
      if (now - lastFocusRefreshRef.current < 15_000) return
      lastFocusRefreshRef.current = now
      void refreshExitGeo()
    }
    const onVisibilityChange = (): void => {
      if (document.visibilityState === 'visible') triggerFocusRefresh()
    }
    window.addEventListener('focus', triggerFocusRefresh)
    document.addEventListener('visibilitychange', onVisibilityChange)
    const unsubscribeFocused = window.electron.ipcRenderer.on('windowFocused', triggerFocusRefresh)
    return (): void => {
      window.removeEventListener('focus', triggerFocusRefresh)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      unsubscribeFocused()
    }
  }, [items.length, tunEnabled, refreshExitGeo])

  const ensureTunPermissions = useCallback(async (): Promise<boolean> => {
    try {
      const hasPermissions = await window.electron.ipcRenderer.invoke('checkMihomoCorePermissions')
      if (hasPermissions) return true
      if (window.electron.process.platform === 'win32') {
        const confirmed = await window.electron.ipcRenderer.invoke('showTunPermissionDialog')
        if (!confirmed) return false
        try {
          const notification = new Notification(t('tun.permissions.restarting'))
          await window.electron.ipcRenderer.invoke('restartAsAdmin')
          notification.close()
        } catch (error) {
          await window.electron.ipcRenderer.invoke(
            'showErrorDialog',
            t('tun.permissions.failed'),
            String(error)
          )
        }
        return false
      }
      try {
        await window.electron.ipcRenderer.invoke('requestTunPermissions')
        return true
      } catch (error) {
        await window.electron.ipcRenderer.invoke(
          'showErrorDialog',
          t('tun.permissions.failed'),
          String(error)
        )
        return false
      }
    } catch {
      return true
    }
  }, [t])

  const handleToggleTun = useCallback(
    async (enable: boolean): Promise<void> => {
      if (togglingProxy || enable === tunEnabled) return

      const prevTun = tunEnabled
      setTogglingProxy(true)
      setConnectionError(null)
      try {
        if (enable) {
          const permitted = await ensureTunPermissions()
          if (!permitted) {
            updateTrayIconImmediate(prevTun)
            setConnectionError({
              code: 'TUN_ADMIN_REQUIRED',
              detail: 'Administrator permission required to open TUN'
            })
            return
          }
        }

        updateTrayIconImmediate(enable)

        if (enable) {
          await patchControledMihomoConfig(
            { tun: { enable: true }, dns: { enable: true }, mode: 'rule' },
            { throwOnError: true }
          )
          const autoRunEnabled = await window.electron.ipcRenderer.invoke('checkAutoRun')
          if (autoRunEnabled) {
            await window.electron.ipcRenderer.invoke('enableAutoRun')
          }
        } else {
          await patchControledMihomoConfig({ tun: { enable: false } }, { throwOnError: true })
        }

        window.electron.ipcRenderer.send('updateFloatingWindow')
        window.electron.ipcRenderer.send('updateTrayMenu')
        const nextStatus = await mutateRuntimeStatus()
        if (enable && nextStatus && !nextStatus.tunActive) {
          setConnectionError({
            code: nextStatus.errorCode || 'TUN_BIND_FAILED',
            detail:
              nextStatus.errorDetail ||
              nextStatus.tunError ||
              'TUN did not activate; check logs/tauri-core.log'
          })
        }
      } catch (e) {
        updateTrayIconImmediate(prevTun)
        setConnectionError({ code: 'CORE_IPC_ERROR', detail: String(e) })
      } finally {
        setTogglingProxy(false)
      }
    },
    [
      togglingProxy,
      tunEnabled,
      ensureTunPermissions,
      patchControledMihomoConfig,
      mutateRuntimeStatus
    ]
  )

  const handleImportUrl = async (): Promise<void> => {
    const finalUrl = importUrl.trim()
    if (!finalUrl || importing) return
    if (!/^https?:\/\//i.test(finalUrl) || !URL.canParse(finalUrl)) {
      setImportError('Enter a valid subscription link.')
      return
    }
    setImporting(true)
    setImportError(null)
    try {
      await addProfileItem({ name: '', type: 'remote', url: finalUrl }, { throwOnError: true })
      setImportUrl('')
      toast.success('Profile imported')
    } catch (e) {
      setImportError(redactError(String(e)))
    } finally {
      setImporting(false)
    }
  }

  const handleImportLocalFile = async (): Promise<void> => {
    if (importing) return
    setImportError(null)
    setImporting(true)
    try {
      const files = await getFilePath(['yml', 'yaml'])
      if (files?.length) {
        const content = await readTextFile(files[0])
        const fileName = files[0].split(/[/\\]/).pop() || 'Local Profile'
        await addProfileItem(
          { name: fileName, type: 'local', file: content },
          { throwOnError: true }
        )
        toast.success(`Imported ${fileName}`)
      }
    } catch (e) {
      setImportError(redactError(String(e)))
    } finally {
      setImporting(false)
    }
  }

  const handleImportFileContent = async (fileName: string, content: string): Promise<void> => {
    if (importing) return
    setImportError(null)
    setImporting(true)
    try {
      await addProfileItem({ name: fileName, type: 'local', file: content }, { throwOnError: true })
      toast.success(`Imported ${fileName}`)
    } catch (e) {
      setImportError(redactError(String(e)))
    } finally {
      setImporting(false)
    }
  }

  // Build route lanes from configured proxy groups (excluding GLOBAL & info-only empty groups) + synthetic DIRECT lane
  const routeLanes = useMemo(() => {
    const nonGlobal = groups.filter(
      (g) => g.name !== 'GLOBAL' && hasRenderableGroupMembers(g, groupMap)
    )

    const mapped = nonGlobal.map((grp) => {
      const resolved = resolveTarget(grp.now)
      const activeName = resolved.leafNode?.name || grp.now || grp.name
      const degraded = !resolved.alive || resolved.delay === 0
      return {
        name: grp.name,
        group: grp,
        activeNodeName: cleanNodeName(activeName),
        delay: resolved.delay,
        degraded,
        isDirect: false
      }
    })

    mapped.push({
      name: 'DIRECT',
      group: undefined as unknown as IMihomoMixedGroup,
      activeNodeName: 'Direct',
      delay: -1,
      degraded: false,
      isDirect: true
    })

    return mapped
  }, [groups, groupMap, resolveTarget])

  const effectiveEgress = useMemo(
    () => (shouldUseDashboardEgress(egressInfo, leafName, tunEnabled) ? egressInfo : null),
    [egressInfo, leafName, tunEnabled]
  )

  const activeGeo = useMemo(
    () =>
      resolveGeoCoordinates({
        latitude: effectiveEgress?.latitude,
        longitude: effectiveEgress?.longitude,
        countryCode: effectiveEgress?.countryCode,
        city: effectiveEgress?.city,
        country: effectiveEgress?.country,
        nodeName: leafName,
        isDirect: leafName.toUpperCase() === 'DIRECT'
      }),
    [effectiveEgress, leafName]
  )

  const pickerGroup = useMemo(
    () =>
      [primaryGroup, resolvedExit.viaGroup].find(
        (group) =>
          group?.type === 'Selector' && group.all.some((node) => !isInfoNodeName(node.name))
      ),
    [primaryGroup, resolvedExit.viaGroup]
  )

  const originLocation = useMemo(() => {
    if (originGeo) return originGeo
    const fallback = resolveGeoCoordinates({ isDirect: true })
    return { latitude: fallback.latitude, longitude: fallback.longitude, label: fallback.label }
  }, [originGeo])

  const mapHubPoints = useMemo<MapHubPoint[]>(() => {
    const seenIds = new Set<string>()
    const seenCoords = new Set<string>()
    const hubs: MapHubPoint[] = []
    seenCoords.add(`${activeGeo.latitude.toFixed(1)},${activeGeo.longitude.toFixed(1)}`)

    if (pickerGroup) {
      for (const node of pickerGroup.all || []) {
        if (!node || isInfoNodeName(node.name)) continue
        const upper = node.name.trim().toUpperCase()
        if (upper === 'DIRECT' || upper === 'REJECT' || upper === 'AUTO' || upper === 'FALLBACK') {
          continue
        }
        if (seenIds.has(node.name)) continue
        const resolved = resolveGeoCoordinates({ nodeName: node.name })
        const coordKey = `${resolved.latitude.toFixed(1)},${resolved.longitude.toFixed(1)}`
        if (seenCoords.has(coordKey)) continue
        seenIds.add(node.name)
        seenCoords.add(coordKey)
        const lastDelay = node.history?.length ? node.history[node.history.length - 1].delay : -1
        hubs.push({
          id: node.name,
          label: formatRouteLabel(node.name),
          latitude: resolved.latitude,
          longitude: resolved.longitude,
          active: pickerGroup.now === node.name,
          degraded: lastDelay === 0 || ('alive' in node && node.alive === false),
          canSwitch: true
        })
      }
    }

    for (const lane of routeLanes) {
      if (lane.isDirect || lane.name === 'Proxy' || lane.name === 'Auto') continue
      if (seenIds.has(lane.name)) continue
      const resolved = resolveGeoCoordinates({
        nodeName: `${lane.activeNodeName} ${lane.name}`
      })
      const coordKey = `${resolved.latitude.toFixed(1)},${resolved.longitude.toFixed(1)}`
      if (seenCoords.has(coordKey)) continue
      seenIds.add(lane.name)
      seenCoords.add(coordKey)
      hubs.push({
        id: lane.name,
        label: lane.name,
        latitude: resolved.latitude,
        longitude: resolved.longitude,
        active: false,
        degraded: lane.degraded,
        canSwitch: false
      })
    }
    return hubs
  }, [pickerGroup, routeLanes, activeGeo.latitude, activeGeo.longitude])
  const isActiveDegraded =
    resolvedExit.delay === 0 || (resolvedExit.delay < 0 && !resolvedExit.alive)

  const swapGroup = swapGroupName ? groupMap.get(swapGroupName) : undefined
  const swapCandidates = useMemo(() => {
    if (!swapGroup) return []
    return (swapGroup.all || []).filter((item) => {
      if (!item || isInfoNodeName(item.name)) return false
      const nested = groupMap.get(item.name)
      if (nested && !hasRenderableGroupMembers(nested, groupMap)) return false
      return true
    })
  }, [swapGroup, groupMap])

  const probingExitRef = useRef<Set<string>>(new Set())
  const [exitProbeTick, setExitProbeTick] = useState(0)
  useEffect(() => {
    if (!leafName || resolvedExit.isBuiltin || resolvedExit.delay >= 0) return
    let cancelled = false
    let retryTimer: ReturnType<typeof setTimeout> | null = null
    if (!probingExitRef.current.has(leafName)) {
      probingExitRef.current.add(leafName)
      void mihomoProxyDelay(leafName)
        .then(() => {
          if (!cancelled) mutateGroups()
        })
        .catch(() => {})
        .finally(() => {
          probingExitRef.current.delete(leafName)
          if (!cancelled) {
            retryTimer = setTimeout(() => {
              setExitProbeTick((n) => n + 1)
            }, 4000)
          }
        })
    } else {
      retryTimer = setTimeout(() => {
        setExitProbeTick((n) => n + 1)
      }, 4000)
    }
    return () => {
      cancelled = true
      if (retryTimer) clearTimeout(retryTimer)
    }
  }, [leafName, resolvedExit.isBuiltin, resolvedExit.delay, mutateGroups, exitProbeTick])

  const probingCandidatesRef = useRef<Set<string>>(new Set())
  const [sheetProbeTick, setSheetProbeTick] = useState(0)
  useEffect(() => {
    if (!swapGroup || swapCandidates.length === 0) return
    const targets = new Set<string>()
    for (const node of swapCandidates) {
      const upper = node.name.trim().toUpperCase()
      if (upper === 'DIRECT' || upper === 'REJECT') continue
      const subGroup = groupMap.get(node.name)
      const sub = subGroup ? resolveTarget(node.name) : undefined
      const delay = sub
        ? sub.delay
        : node.history?.length
          ? node.history[node.history.length - 1].delay
          : -1
      if (delay >= 0) continue
      const probeName = sub?.leafNode?.name ?? node.name
      if (probeName && !probingCandidatesRef.current.has(probeName)) {
        targets.add(probeName)
      }
    }
    if (targets.size === 0) return

    let cancelled = false
    let retryTimer: ReturnType<typeof setTimeout> | null = null
    let flushTimer: ReturnType<typeof setTimeout> | null = null
    const scheduleFlush = (): void => {
      if (flushTimer || cancelled) return
      flushTimer = setTimeout(() => {
        flushTimer = null
        if (!cancelled) mutateGroups()
      }, 120)
    }
    const queue = Array.from(targets)
    const run = async (): Promise<void> => {
      const workers = Array.from({ length: Math.min(16, queue.length) }, async () => {
        while (!cancelled && queue.length > 0) {
          const name = queue.shift()
          if (!name) break
          probingCandidatesRef.current.add(name)
          try {
            await mihomoProxyDelay(name)
            scheduleFlush()
          } catch {
            // keep retrying while untested
          } finally {
            probingCandidatesRef.current.delete(name)
          }
        }
      })
      await Promise.all(workers)
      if (!cancelled) {
        if (flushTimer) {
          clearTimeout(flushTimer)
          flushTimer = null
        }
        mutateGroups()
        retryTimer = setTimeout(() => {
          setSheetProbeTick((n) => n + 1)
        }, 4000)
      }
    }
    void run()
    return () => {
      cancelled = true
      if (flushTimer) clearTimeout(flushTimer)
      if (retryTimer) clearTimeout(retryTimer)
    }
  }, [swapGroup, swapCandidates, groupMap, resolveTarget, mutateGroups, sheetProbeTick])

  const openCountryPicker = (): void => {
    if (pickerGroup) setSwapGroupName(pickerGroup.name)
    else navigate('/proxies')
  }

  const handleSelectNodeInSheet = async (groupName: string, nodeName: string): Promise<void> => {
    if (swappingNode) return
    setSwappingNode(nodeName)
    try {
      const selector = groups.find((group) => group.name === groupName)
      if (selector?.type === 'Selector') await switchProxyGroup(groups, selector, nodeName)
      else await mihomoChangeProxy(groupName, nodeName)
      if (
        primaryGroup?.type === 'Selector' &&
        groupName !== primaryGroup.name &&
        primaryGroup.now !== groupName &&
        primaryGroup.all.some((p) => p.name === groupName)
      ) {
        await switchProxyGroup(groups, primaryGroup, groupName)
      }
      if (autoCloseConnection) {
        await mihomoCloseAllConnections(autoCloseConnectionOnlyGroup ? groupName : undefined)
      }
      mutateGroups()
      window.electron.ipcRenderer.send('updateTrayMenu')
      toast.success(`${groupName} -> ${cleanNodeName(nodeName)}`)
      setSwapGroupName(null)
    } catch (e) {
      toast.error(String(e))
    } finally {
      setSwappingNode(null)
    }
  }

  const peakMinuteBytes = Math.max(0, ...trafficMinutes.map((pt) => pt.downBytes + pt.upBytes))
  const maxMinuteBytes = niceScaleCeiling(peakMinuteBytes, 1024)
  const windowTraffic = useMemo(
    () =>
      trafficMinutes.reduce(
        (acc, pt) => ({
          download: acc.download + pt.downBytes,
          upload: acc.upload + pt.upBytes
        }),
        { download: 0, upload: 0 }
      ),
    [trafficMinutes]
  )
  const throughputBuckets = useMemo(
    () =>
      trafficMinutes.map((pt) => ({
        ts: pt.minuteTs,
        downBytes: pt.downBytes,
        upBytes: pt.upBytes
      })),
    [trafficMinutes]
  )
  const hoveredBucketIndex = useMemo(() => {
    if (hoveredMinuteTs === null) return null
    const idx = trafficMinutes.findIndex((pt) => pt.minuteTs === hoveredMinuteTs)
    return idx >= 0 ? idx : null
  }, [trafficMinutes, hoveredMinuteTs])
  const hoveredBucket =
    hoveredBucketIndex !== null ? (trafficMinutes[hoveredBucketIndex] ?? null) : null
  const routeLabel = primaryGroup?.now ? formatRouteLabel(primaryGroup.now) : 'Select'
  const routeHasCountry = Boolean(
    primaryGroup?.now &&
    (countryCodeToFlag(primaryGroup.now) || inferCountryFromName(primaryGroup.now))
  )
  const proxyDisplayLabel =
    !routeHasCountry &&
    activeGeo.label &&
    activeGeo.label !== 'Proxy' &&
    activeGeo.label !== 'Direct' &&
    !routeLabel.toLowerCase().includes(activeGeo.label.toLowerCase())
      ? `${routeLabel} · ${activeGeo.label}`
      : routeLabel
  const activeLatencyLabel = resolvedExit.isBuiltin
    ? formatRouteLabel(leafName)
    : formatLatency(resolvedExit.delay, {
        timeout: 'Timed out',
        untested: 'Untested'
      })

  const activeDiagnostic =
    connectionError ??
    (runtimeErrorCode
      ? { code: runtimeErrorCode, detail: runtimeErrorDetail || runtimeErrorCode }
      : null)

  const renderDiagnosticBanner = (className: string): React.ReactNode => {
    if (!activeDiagnostic) return null
    const canElevate = activeDiagnostic.code === 'TUN_ADMIN_REQUIRED'
    const canRestartCore =
      activeDiagnostic.code === 'CORE_NOT_RUNNING' ||
      activeDiagnostic.code === 'CORE_START_TIMEOUT' ||
      activeDiagnostic.code === 'TUN_ADAPTER_CONFLICT'
    return (
      <div
        role="alert"
        className={`flex items-center justify-between gap-2 rounded-lg border border-danger/30 bg-danger/[0.08] px-2 py-1.5 ${className}`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <span className="shrink-0 rounded bg-danger/15 px-1.5 py-0.5 font-mono text-2xs font-semibold text-rose-700 dark:text-rose-400">
            {activeDiagnostic.code}
          </span>
          <span
            title={redactError(activeDiagnostic.detail)}
            className="min-w-0 truncate text-2xs text-rose-700 dark:text-rose-300"
          >
            {redactError(activeDiagnostic.detail)}
          </span>
        </div>
        {canElevate && (
          <button
            type="button"
            onClick={() => void window.electron.ipcRenderer.invoke('restartAsAdmin')}
            className="shrink-0 rounded border border-danger/35 bg-danger/10 px-1.5 py-0.5 text-2xs font-medium text-rose-700 hover:bg-danger/20 dark:text-rose-300"
          >
            Run as admin
          </button>
        )}
        {canRestartCore && (
          <button
            type="button"
            disabled={restartingCore}
            onClick={() => {
              if (restartingCore) return
              setConnectionError(null)
              setRestartingCore(true)
              void restartCore()
                .then(() => mutateRuntimeStatus())
                .catch((err) =>
                  setConnectionError({ code: 'CORE_RESTART_FAILED', detail: String(err) })
                )
                .finally(() => setRestartingCore(false))
            }}
            className="inline-flex shrink-0 items-center gap-1 rounded border border-danger/35 bg-danger/10 px-1.5 py-0.5 text-2xs font-medium text-rose-700 hover:bg-danger/20 disabled:opacity-65 dark:text-rose-300"
          >
            {restartingCore && <InlineSpinner className="size-2.5" />}
            <span>Restart core</span>
          </button>
        )}
      </div>
    )
  }

  return (
    <BasePage title="Home" scrollable={items.length === 0}>
      <HomeRegionSheet
        swapGroup={swapGroup}
        swapCandidates={swapCandidates}
        groups={groups}
        groupMap={groupMap}
        swappingNode={swappingNode}
        resolveTarget={resolveTarget}
        onClose={() => setSwapGroupName(null)}
        onSelectNode={(groupName, nodeName) => void handleSelectNodeInSheet(groupName, nodeName)}
      />
      {/* Unified Home Dashboard: empty state expands the map footer into the first-profile import prompt and shrinks cleanly into the region selector on import */}
      <div
        onDragOver={(e) => {
          if (!isEmpty) return
          e.preventDefault()
          if (!dragActive) setDragActive(true)
        }}
        onDragLeave={(e) => {
          if (!isEmpty || e.currentTarget.contains(e.relatedTarget as Node)) return
          setDragActive(false)
        }}
        onDrop={async (e) => {
          if (!isEmpty) return
          e.preventDefault()
          setDragActive(false)
          if (importing) return
          const file = e.dataTransfer?.files?.[0]
          if (!file) return
          if (!/\.(ya?ml)$/i.test(file.name)) {
            setImportError('Drop a .yaml or .yml profile file.')
            return
          }
          try {
            const content = await file.text()
            await handleImportFileContent(file.name, content)
          } catch (err) {
            setImportError(redactError(String(err)))
          }
        }}
        className="mobile-page flex h-full min-h-0 flex-col gap-2 pb-2.5 @[540px]:grid @[540px]:grid-cols-12 @[540px]:grid-rows-[minmax(0,1fr)] @[540px]:gap-2.5 @[700px]:pb-3 @[1120px]:max-w-[1080px] @[1120px]:mx-auto"
      >
        {/* 1. Map + Docked Footer (Import Prompt when empty -> shrinks into Region Selector) */}
        <section
          className={`relative flex min-h-[168px] flex-1 flex-col overflow-hidden rounded-xl border bg-content1 transition-colors @[540px]:col-span-6 @[700px]:col-span-7 @[540px]:min-h-[240px] @[700px]:min-h-[260px] ${
            isEmpty && dragActive ? 'border-primary ring-2 ring-primary/25' : 'border-divider/55'
          }`}
        >
          <div className="relative flex min-h-0 flex-1">
            <WorldMapHero
              connected={isEmpty ? false : tunEnabled}
              degraded={isEmpty ? false : isActiveDegraded}
              latitude={isEmpty ? (originLocation?.latitude ?? 31.23) : activeGeo.latitude}
              longitude={isEmpty ? (originLocation?.longitude ?? 121.47) : activeGeo.longitude}
              locationLabel={isEmpty ? (originLocation?.label ?? '') : activeGeo.label}
              originLocation={originLocation}
              hubPoints={isEmpty ? [] : mapHubPoints}
              showCallout={false}
              heightClassName="flex-1 min-h-0"
              onPinClick={isEmpty ? undefined : () => navigate('/proxies')}
              onHubClick={
                isEmpty
                  ? undefined
                  : (hub) => {
                      if (pickerGroup && pickerGroup.all.some((n) => n.name === hub.id)) {
                        void handleSelectNodeInSheet(pickerGroup.name, hub.id)
                      } else {
                        navigate('/proxies')
                      }
                    }
              }
              topRightControls={
                isEmpty ? undefined : (
                  <Switch
                    size="sm"
                    color="success"
                    aria-label="VPN connection"
                    aria-busy={togglingProxy}
                    data-tour="tun"
                    isSelected={tunEnabled}
                    isDisabled={togglingProxy}
                    thumbIcon={
                      togglingProxy ? (
                        <InlineSpinner className="size-2.5 text-zinc-700" />
                      ) : undefined
                    }
                    className="shadow-sm"
                    onValueChange={(enable) => void handleToggleTun(enable)}
                  />
                )
              }
            />
            {isEmpty && dragActive && (
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-primary/10 backdrop-blur-[2px]">
                <div className="rounded-xl border border-dashed border-primary bg-content1/95 px-4 py-2 text-xs font-medium text-primary shadow-sm">
                  Drop .yaml to import
                </div>
              </div>
            )}
          </div>

          <div className="shrink-0 border-t border-divider/50 bg-content1">
            <div
              aria-hidden={!isEmpty}
              className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[var(--ease-out)] ${
                isEmpty
                  ? 'grid-rows-[1fr] opacity-100'
                  : 'pointer-events-none grid-rows-[0fr] opacity-0'
              }`}
            >
              <div className="overflow-hidden">
                <div className="space-y-2.5 px-3.5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs font-medium text-foreground">
                      Import your first profile
                    </h2>
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        tabIndex={isEmpty ? 0 : -1}
                        disabled={importing}
                        aria-label="More options"
                        title="More options"
                        className="h-7 w-7 shrink-0 rounded-lg p-0 text-muted-foreground hover:text-foreground"
                        onClick={() =>
                          navigate('/proxies', {
                            state: { openImport: true, url: importUrl.trim() }
                          })
                        }
                      >
                        <LuEllipsis className="size-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        tabIndex={isEmpty ? 0 : -1}
                        disabled={importing}
                        aria-label="Open file"
                        title="Open file"
                        className="h-7 w-7 shrink-0 rounded-lg p-0 text-muted-foreground hover:text-foreground"
                        onClick={() => void handleImportLocalFile()}
                      >
                        <LuFileUp className="size-3.5" />
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="home-import-url"
                      className="block text-xs text-muted-foreground"
                    >
                      Subscription URL
                    </label>
                    <div className="flex items-center gap-1.5">
                      <Input
                        id="home-import-url"
                        type="url"
                        value={importUrl}
                        tabIndex={isEmpty ? 0 : -1}
                        aria-invalid={Boolean(importError)}
                        aria-describedby={importError ? 'home-import-error' : undefined}
                        onChange={(e) => {
                          setImportUrl(e.target.value)
                          setImportError(null)
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleImportUrl()
                        }}
                        placeholder="https://..."
                        className="h-8 flex-1 rounded-lg border border-divider/70 bg-background px-2.5 text-xs font-mono"
                      />
                      <Button
                        size="sm"
                        tabIndex={isEmpty ? 0 : -1}
                        disabled={importing || !importUrl.trim()}
                        aria-label="Import link"
                        onClick={() => void handleImportUrl()}
                        className="h-8 w-8 shrink-0 rounded-lg p-0"
                      >
                        {importing ? (
                          <InlineSpinner className="size-3.5" />
                        ) : (
                          <LuArrowRight className="size-3.5" />
                        )}
                      </Button>
                    </div>
                  </div>

                  {importError && (
                    <p
                      id="home-import-error"
                      role="alert"
                      className="break-words text-xs text-danger"
                    >
                      {importError}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div
              aria-hidden={isEmpty}
              className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[var(--ease-out)] ${
                isEmpty
                  ? 'pointer-events-none grid-rows-[0fr] opacity-0'
                  : 'grid-rows-[1fr] opacity-100'
              }`}
            >
              <div className="overflow-hidden">
                <button
                  type="button"
                  tabIndex={isEmpty ? -1 : 0}
                  onClick={openCountryPicker}
                  aria-label="Select region"
                  aria-haspopup={pickerGroup ? 'dialog' : undefined}
                  className="flex min-h-[38px] w-full shrink-0 items-center gap-2 bg-content1 px-3 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:bg-content2/55"
                >
                  {activeGeo.countryCode && countryCodeToFlag(activeGeo.countryCode) ? (
                    <span
                      className={`fi fi-${activeGeo.countryCode.toLowerCase()} shrink-0 rounded-xs text-xs`}
                      aria-hidden="true"
                    />
                  ) : (
                    <LuGlobe className="size-3.5 shrink-0 text-default-500" aria-hidden="true" />
                  )}
                  <span className="flag-emoji min-w-0 flex-1 truncate">
                    {activeGeo.countryCode && countryCodeToFlag(activeGeo.countryCode)
                      ? stripLeadingFlagEmoji(proxyDisplayLabel)
                      : proxyDisplayLabel}
                  </span>
                  {swappingNode ? (
                    <span
                      aria-hidden="true"
                      className="skeleton-shimmer hidden @[700px]:inline-block h-4 w-20 shrink-0 rounded"
                    />
                  ) : egressInfo?.ip ? (
                    <span className="disclosure-enter hidden @[700px]:inline-flex shrink-0 items-center gap-1 rounded bg-content2/70 px-1.5 py-0.5 font-mono text-2xs tabular-nums text-default-500">
                      <span>{egressInfo.ip}</span>
                      {egressInfo.org && (
                        <span className="hidden @[960px]:inline truncate max-w-[110px] text-default-400">
                          · {egressInfo.org}
                        </span>
                      )}
                    </span>
                  ) : tunEnabled && egressLoading && !resolvedExit.isBuiltin ? (
                    <span
                      aria-hidden="true"
                      className="skeleton-shimmer hidden @[700px]:inline-block h-4 w-20 shrink-0 rounded"
                    />
                  ) : null}
                  {!resolvedExit.isBuiltin && resolvedExit.delay < 0 ? (
                    <span
                      title="Testing latency"
                      aria-label="Testing latency"
                      className="metric-badge shrink-0 inline-flex items-center justify-center bg-content2 text-default-500"
                    >
                      <InlineSpinner className="size-2.5" />
                    </span>
                  ) : (
                    <span
                      className={`metric-badge shrink-0 font-mono tabular-nums ${
                        resolvedExit.isBuiltin
                          ? 'bg-content2 text-default-600'
                          : latencyBadgeClass(resolvedExit.delay)
                      }`}
                    >
                      {activeLatencyLabel}
                    </span>
                  )}
                  {swappingNode ? (
                    <InlineSpinner className="size-3.5 text-primary" />
                  ) : (
                    <LuChevronDown
                      className="size-3.5 shrink-0 text-default-500"
                      aria-hidden="true"
                    />
                  )}
                </button>
              </div>
            </div>
          </div>
        </section>

        {renderDiagnosticBanner('shrink-0 @[540px]:hidden')}

        {/* 2. Right Rail (>= 540px wraps Live Activity + Throughput cleanly; < 540px transparent via contents) */}
        <div className="contents @[540px]:col-span-6 @[700px]:col-span-5 @[540px]:flex @[540px]:min-h-0 @[540px]:flex-col @[540px]:gap-2.5">
          <HomeActivityCard
            liveActivity={liveActivity}
            tunEnabled={tunEnabled}
            diagnosticBanner={renderDiagnosticBanner('mx-2.5 mt-2')}
            onOpenConnections={() => navigate('/connections')}
          />
          <HomeThroughputCard
            buckets={throughputBuckets}
            maxMinuteBytes={maxMinuteBytes}
            peakMinuteBytes={peakMinuteBytes}
            hoveredBucketIndex={hoveredBucketIndex}
            hoveredBucket={hoveredBucket}
            latestRate={latestRate}
            sessionTraffic={windowTraffic}
            formatMinuteLabel={formatMinuteLabel}
            onHoverIndex={(idx) =>
              setHoveredMinuteTs(idx !== null ? (trafficMinutes[idx]?.minuteTs ?? null) : null)
            }
            onOpenConnections={() => navigate('/connections')}
          />
        </div>
      </div>
    </BasePage>
  )
}

export default DashboardPage
