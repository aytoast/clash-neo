import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Switch } from '@heroui/react'
import BasePage from '@renderer/components/base/base-page'
import InlineSpinner from '@renderer/components/base/inline-spinner'
import { niceScaleCeiling, ThroughputBarStrip } from '@renderer/components/base/throughput-bars'
import BottomSheet from '@renderer/components/mobile/bottom-sheet'
import WorldMapHero, {
  resolveGeoCoordinates,
  type MapHubPoint
} from '@renderer/components/mobile/world-map-hero'
import { toast } from '@renderer/components/base/toast'
import { Button } from '@renderer/components/ui/button'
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
  formatGroupSelectionLabel,
  formatRouteLabel,
  parseIpProvider,
  resolveExitTarget,
  shouldUseDashboardEgress,
  type IPProvider
} from '@renderer/utils/egress'
import {
  formatLatency,
  formatThroughput,
  formatTraffic,
  latencyBadgeClass,
  latencyTextClass
} from '@renderer/utils/format'
import { classifyRouteKind, ROUTE_COLORS, type RouteKind } from '@renderer/utils/route-colors'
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
import { LuCheck, LuChevronDown, LuChevronRight, LuFileUp, LuGlobe } from 'react-icons/lu'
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

  const [sessionTraffic, setSessionTraffic] = useState({ download: 0, upload: 0 })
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
      setSessionTraffic({
        download: info.downloadTotal ?? 0,
        upload: info.uploadTotal ?? 0
      })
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
      setImportError(String(e))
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
      setImportError(String(e))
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
    const queue = Array.from(targets)
    const run = async (): Promise<void> => {
      const workers = Array.from({ length: Math.min(4, queue.length) }, async () => {
        while (!cancelled && queue.length > 0) {
          const name = queue.shift()
          if (!name) break
          probingCandidatesRef.current.add(name)
          try {
            await mihomoProxyDelay(name)
          } catch {
            // keep retrying while untested
          } finally {
            probingCandidatesRef.current.delete(name)
          }
        }
      })
      await Promise.all(workers)
      if (!cancelled) {
        mutateGroups()
        retryTimer = setTimeout(() => {
          setSheetProbeTick((n) => n + 1)
        }, 4000)
      }
    }
    void run()
    return () => {
      cancelled = true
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
      if (autoCloseConnection) {
        await mihomoCloseAllConnections(groupName)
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
  const proxyDisplayLabel =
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
            title={activeDiagnostic.detail}
            className="min-w-0 truncate text-2xs text-rose-700 dark:text-rose-300"
          >
            {activeDiagnostic.detail}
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
      <BottomSheet
        open={Boolean(swapGroup)}
        onClose={() => setSwapGroupName(null)}
        title="Select region"
      >
        {swapGroup && (
          <div className="divide-y divide-divider/60">
            {swapCandidates.map((node) => {
              const isCurrent = swapGroup.now === node.name
              const upperName = node.name.trim().toUpperCase()
              const flagCode = countryCodeToFlag(node.name)
                ? node.name.trim().toLowerCase()
                : upperName !== 'AUTO' && upperName !== 'DIRECT' && upperName !== 'REJECT'
                  ? inferCountryFromName(node.name)?.toLowerCase()
                  : undefined
              const subGroup = groupMap.get(node.name)
              const sub = subGroup ? resolveTarget(node.name) : undefined
              const autoSelectionLabel =
                upperName === 'AUTO' && subGroup
                  ? formatGroupSelectionLabel(groups, groupMap, subGroup)
                  : null
              const delay = sub
                ? sub.delay
                : node.history?.length
                  ? node.history[node.history.length - 1].delay
                  : -1
              const delayLabel = formatLatency(delay, {
                timeout: 'Timed out',
                untested: 'Untested'
              })
              const delayClass = latencyTextClass(delay)

              return (
                <button
                  key={node.name}
                  type="button"
                  disabled={swappingNode !== null}
                  onClick={() => void handleSelectNodeInSheet(swapGroup.name, node.name)}
                  className={`flex w-full items-center justify-between gap-3 py-2.5 text-left transition-colors ${
                    isCurrent ? 'text-primary' : 'text-foreground hover:bg-content2/40'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {flagCode && (
                        <span
                          className={`fi fi-${flagCode} shrink-0 rounded-xs text-sm`}
                          aria-hidden="true"
                        />
                      )}
                      <span className="flag-emoji truncate text-sm font-medium">
                        {flagCode
                          ? stripLeadingFlagEmoji(formatRouteLabel(node.name))
                          : formatRouteLabel(node.name)}
                      </span>
                      {swappingNode === node.name ? (
                        <InlineSpinner className="size-3.5 text-primary" />
                      ) : (
                        isCurrent && <LuCheck className="size-3.5 shrink-0 text-primary" />
                      )}
                    </div>
                    {autoSelectionLabel && (
                      <div className="flag-emoji row-secondary truncate mt-0.5">
                        {autoSelectionLabel}
                      </div>
                    )}
                  </div>
                  {!['DIRECT', 'REJECT'].includes(upperName) &&
                    (delay < 0 ? (
                      <span
                        title="Testing latency"
                        aria-label="Testing latency"
                        className="inline-flex shrink-0 items-center justify-center text-default-400"
                      >
                        <InlineSpinner className="size-2.5" />
                      </span>
                    ) : (
                      <span className={`shrink-0 font-mono text-2xs tabular-nums ${delayClass}`}>
                        {delayLabel}
                      </span>
                    ))}
                </button>
              )
            })}
          </div>
        )}
      </BottomSheet>
      {items.length === 0 ? (
        /* First-Run Setup View (disappears completely once profile is imported) */
        <div className="mobile-page space-y-3">
          <section className="mobile-inset-card mx-auto max-w-md space-y-3 p-4 @[700px]:mt-8">
            <h2 className="text-base font-semibold tracking-tight text-foreground">
              Import your first profile
            </h2>
            <div className="space-y-2">
              <input
                type="url"
                value={importUrl}
                aria-label="Subscription link"
                aria-invalid={Boolean(importError)}
                aria-describedby={importError ? 'home-import-error' : undefined}
                onChange={(e) => {
                  setImportUrl(e.target.value)
                  setImportError(null)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleImportUrl()
                }}
                placeholder="Subscription link"
                className="h-9 w-full rounded-xl bg-content2/70 px-3.5 text-xs text-foreground placeholder:text-muted-foreground"
              />
              <div className="grid grid-cols-2 gap-2">
                <Button
                  size="sm"
                  disabled={importing || !importUrl.trim()}
                  onClick={() => void handleImportUrl()}
                >
                  {importing ? 'Importing...' : 'Import link'}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={importing}
                  className="gap-1.5"
                  onClick={() => void handleImportLocalFile()}
                >
                  <LuFileUp className="size-3.5" />
                  <span>Open file</span>
                </Button>
              </div>
            </div>
            {importError && (
              <p id="home-import-error" role="alert" className="break-words text-xs text-danger">
                {importError}
              </p>
            )}
          </section>
        </div>
      ) : (
        /* Configured Steady-State Home: Responsive Dashboard Grid (>= 700px) & Stacked Card (< 700px) */
        <div className="mobile-page flex h-full min-h-0 flex-col gap-2 pb-2.5 @[540px]:grid @[540px]:grid-cols-12 @[540px]:grid-rows-[minmax(0,1fr)] @[540px]:gap-2.5 @[700px]:pb-3 @[1120px]:max-w-[1080px] @[1120px]:mx-auto">
          {/* 1. Map + Docked Region Selector Footer in Unified Card */}
          <section className="flex min-h-[168px] flex-1 flex-col overflow-hidden rounded-xl border border-divider/55 bg-content1 @[540px]:col-span-6 @[700px]:col-span-7 @[540px]:min-h-[240px] @[700px]:min-h-[260px]">
            <WorldMapHero
              connected={tunEnabled}
              degraded={isActiveDegraded}
              latitude={activeGeo.latitude}
              longitude={activeGeo.longitude}
              locationLabel={activeGeo.label}
              originLocation={originLocation}
              hubPoints={mapHubPoints}
              showCallout={false}
              heightClassName="flex-1 min-h-0"
              onPinClick={() => navigate('/proxies')}
              onHubClick={(hub) => {
                if (pickerGroup && pickerGroup.all.some((n) => n.name === hub.id)) {
                  void handleSelectNodeInSheet(pickerGroup.name, hub.id)
                } else {
                  navigate('/proxies')
                }
              }}
              topRightControls={
                <Switch
                  size="sm"
                  color="success"
                  aria-label="VPN connection"
                  aria-busy={togglingProxy}
                  data-tour="tun"
                  isSelected={tunEnabled}
                  isDisabled={togglingProxy}
                  thumbIcon={
                    togglingProxy ? <InlineSpinner className="size-2.5 text-zinc-700" /> : undefined
                  }
                  classNames={{
                    base: 'm-0',
                    wrapper: 'm-0 shadow-sm'
                  }}
                  onValueChange={(enable) => void handleToggleTun(enable)}
                />
              }
            />
            <button
              type="button"
              onClick={openCountryPicker}
              aria-label="Select region"
              aria-haspopup={pickerGroup ? 'dialog' : undefined}
              className="flex min-h-[38px] w-full shrink-0 items-center gap-2 border-t border-divider/50 bg-content1 px-3 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:bg-content2/55"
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
                <LuChevronDown className="size-3.5 shrink-0 text-default-500" aria-hidden="true" />
              )}
            </button>
          </section>

          {renderDiagnosticBanner('shrink-0 @[540px]:hidden')}

          {/* 2. Right Rail (>= 540px wraps Live Activity + Throughput cleanly; < 540px transparent via contents) */}
          <div className="contents @[540px]:col-span-6 @[700px]:col-span-5 @[540px]:flex @[540px]:min-h-0 @[540px]:flex-col @[540px]:gap-2.5">
            {/* Ongoing Connections / Live Activity Card */}
            <section className="disclosure-enter hidden @[540px]:flex flex-1 min-h-0 flex-col overflow-hidden rounded-xl border border-divider/55 bg-content1">
              <div className="relative flex h-8 shrink-0 items-center justify-between gap-2 border-b border-divider/45 bg-content1/55 px-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="text-xs font-medium text-foreground">
                    {liveActivity.totalCount > 0 ? `${liveActivity.totalCount} active` : 'Activity'}
                  </span>
                  {liveActivity.totalCount > 0 && (
                    <span className="inline-flex items-center gap-1 truncate font-mono text-2xs tabular-nums text-default-400">
                      <span className={ROUTE_COLORS.proxied.textClass}>
                        {liveActivity.proxyCount}P
                      </span>
                      <span>·</span>
                      <span className={ROUTE_COLORS.direct.textClass}>
                        {liveActivity.directCount}D
                      </span>
                      {liveActivity.blockedCount > 0 && (
                        <>
                          <span>·</span>
                          <span className={ROUTE_COLORS.blocked.textClass}>
                            {liveActivity.blockedCount}B
                          </span>
                        </>
                      )}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/connections')}
                  className="inline-flex shrink-0 items-center gap-0.5 rounded px-1 py-0.5 text-2xs text-default-500 transition-colors hover:bg-content2/60 hover:text-foreground"
                  aria-label="Open Activity"
                >
                  <span>All</span>
                  <LuChevronRight className="size-3" />
                </button>
                {liveActivity.totalCount > 0 && (
                  <div
                    className="pointer-events-none absolute inset-x-0 bottom-0 flex h-[2px] w-full overflow-hidden bg-divider/25"
                    aria-hidden="true"
                  >
                    {liveActivity.proxyCount > 0 && (
                      <div
                        className={`h-full transition-[flex-grow] duration-300 ease-[var(--ease-out)] ${ROUTE_COLORS.proxied.splitBarClass}`}
                        style={{ flexGrow: liveActivity.proxyCount }}
                      />
                    )}
                    {liveActivity.directCount > 0 && (
                      <div
                        className={`h-full transition-[flex-grow] duration-300 ease-[var(--ease-out)] ${ROUTE_COLORS.direct.splitBarClass}`}
                        style={{ flexGrow: liveActivity.directCount }}
                      />
                    )}
                    {liveActivity.blockedCount > 0 && (
                      <div
                        className={`h-full transition-[flex-grow] duration-300 ease-[var(--ease-out)] ${ROUTE_COLORS.blocked.splitBarClass}`}
                        style={{ flexGrow: liveActivity.blockedCount }}
                      />
                    )}
                  </div>
                )}
              </div>

              {renderDiagnosticBanner('mx-2.5 mt-2')}

              {!liveActivity.received && tunEnabled ? (
                <div
                  className="flex-1 min-h-0 overflow-hidden"
                  role="status"
                  aria-label="Loading active connections"
                >
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="flex h-[30px] items-center justify-between gap-2 border-b border-divider/35 px-2.5"
                    >
                      <span
                        className="skeleton-shimmer h-3 rounded"
                        style={{ width: `${38 + ((idx * 15) % 30)}%` }}
                      />
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="skeleton-shimmer h-4 w-12 rounded" />
                        <span className="skeleton-shimmer h-3 w-10 rounded" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : liveActivity.entries.length > 0 ? (
                <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                  {(() => {
                    const maxSpeed = Math.max(0, ...liveActivity.entries.map((e) => e.speed))
                    const maxTotal = Math.max(1, ...liveActivity.entries.map((e) => e.total))
                    return liveActivity.entries.map((entry) => {
                      const ratio =
                        maxSpeed > 0
                          ? entry.speed > 0
                            ? Math.max(0.06, Math.min(1, entry.speed / maxSpeed))
                            : 0
                          : Math.max(0.04, Math.min(1, entry.total / maxTotal))
                      const routeColors = ROUTE_COLORS[entry.routeKind]
                      const dotClass = routeColors.dotClass
                      const barClass = routeColors.softBarClass
                      const badgeClass = routeColors.badgeClass
                      return (
                        <button
                          key={entry.key}
                          type="button"
                          onClick={() => navigate('/connections')}
                          title={`${entry.host}${entry.app ? ` · ${entry.app}` : ''} → ${entry.routeLabel}`}
                          className="relative flex h-[30px] w-full items-center gap-2 overflow-hidden border-b border-divider/35 px-2.5 text-left transition-colors odd:bg-background even:bg-content1/35 hover:bg-content2/60"
                        >
                          {ratio > 0 && (
                            <span
                              aria-hidden="true"
                              className={`pointer-events-none absolute inset-y-0 left-0 w-full origin-left transition-transform duration-300 ease-[var(--ease-out)] ${barClass}`}
                              style={{ transform: `scaleX(${ratio})` }}
                            />
                          )}
                          <div className="relative flex min-w-0 flex-1 items-center gap-1.5">
                            <span
                              aria-hidden="true"
                              className={`size-1.5 shrink-0 rounded-full ${dotClass} ${
                                entry.speed > 0 ? 'opacity-100' : 'opacity-55'
                              }`}
                            />
                            <span className="truncate text-xs font-medium text-foreground">
                              {entry.host}
                            </span>
                            {entry.count > 1 && (
                              <span className="shrink-0 font-mono text-2xs tabular-nums text-default-400">
                                ×{entry.count}
                              </span>
                            )}
                            {entry.app && (
                              <span className="hidden @[840px]:inline truncate max-w-[76px] text-2xs text-default-400">
                                {entry.app}
                              </span>
                            )}
                          </div>
                          <span
                            className={`metric-badge relative shrink-0 max-w-[84px] truncate ${badgeClass}`}
                          >
                            {entry.routeLabel}
                          </span>
                          <span
                            className={`relative w-[56px] shrink-0 text-right font-mono text-2xs tabular-nums whitespace-nowrap ${
                              entry.speed > 0 ? 'font-medium text-foreground' : 'text-default-500'
                            }`}
                          >
                            {entry.speed > 0
                              ? formatThroughput(entry.speed)
                              : formatTraffic(entry.total)}
                          </span>
                        </button>
                      )
                    })
                  })()}
                </div>
              ) : (
                <div className="flex flex-1 min-h-[112px] flex-col items-center justify-center gap-1 px-4 text-center">
                  <span className="text-xs font-medium text-default-500">
                    No active connections
                  </span>
                  <span className="text-2xs text-default-400">
                    Ongoing app traffic appears here live.
                  </span>
                </div>
              )}
            </section>

            {/* 3. Subordinate Throughput Card */}
            <section className="shrink-0 rounded-xl border border-divider/55 bg-content1/65 overflow-hidden">
              <div className="flex w-full flex-col gap-1.5 px-2.5 py-2 @[700px]:p-2.5 text-left">
                <div className="flex h-5 shrink-0 items-center justify-between gap-2 font-mono text-2xs tabular-nums">
                  {hoveredBucket ? (
                    <>
                      <div className="flex min-w-0 items-center gap-2 truncate">
                        <span className="rounded bg-content2 px-1.5 py-0.5 font-semibold text-foreground">
                          {formatMinuteLabel(hoveredBucket.minuteTs)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                          ↓ {formatTraffic(hoveredBucket.downBytes)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-400">
                          ↑ {formatTraffic(hoveredBucket.upBytes)}
                        </span>
                      </div>
                      <span className="shrink-0 text-default-500">
                        Σ {formatTraffic(hoveredBucket.downBytes + hoveredBucket.upBytes)}
                      </span>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                          ↓ {formatThroughput(latestRate.down)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-400">
                          ↑ {formatThroughput(latestRate.up)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate('/connections')}
                        className="inline-flex items-center gap-1 rounded px-1 py-0.5 text-default-500 transition-colors hover:bg-content2/60 hover:text-foreground"
                        aria-label="Open Activity"
                      >
                        <span>60m</span>
                        <LuChevronRight className="size-3" />
                      </button>
                    </>
                  )}
                </div>
                <ThroughputBarStrip
                  variant="card"
                  className="flex h-20 w-full items-stretch gap-0.5"
                  ariaLabel="Live throughput per minute"
                  buckets={throughputBuckets}
                  maxBytes={maxMinuteBytes}
                  hoveredIndex={hoveredBucketIndex}
                  onHoverIndex={(idx) =>
                    setHoveredMinuteTs(
                      idx !== null ? (trafficMinutes[idx]?.minuteTs ?? null) : null
                    )
                  }
                  onActivateBucket={() => navigate('/connections')}
                  getBucketAriaLabel={(b) =>
                    `${formatMinuteLabel(b.ts)}: download ${formatTraffic(b.downBytes)}, upload ${formatTraffic(b.upBytes)}`
                  }
                />
                <button
                  type="button"
                  onClick={() => navigate('/connections')}
                  className="flex w-full shrink-0 items-center justify-between gap-2 font-mono text-2xs tabular-nums text-default-500 transition-colors hover:text-foreground"
                >
                  <span className="truncate whitespace-nowrap">
                    ↓ {formatTraffic(sessionTraffic.download)} · ↑{' '}
                    {formatTraffic(sessionTraffic.upload)}
                  </span>
                  <span className="shrink-0 whitespace-nowrap">
                    Peak {formatTraffic(peakMinuteBytes)}/m
                  </span>
                </button>
              </div>
            </section>
          </div>
        </div>
      )}
    </BasePage>
  )
}

export default DashboardPage
