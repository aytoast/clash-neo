import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Switch } from '@heroui/react'
import BasePage from '@renderer/components/base/base-page'
import { ThroughputBarStrip } from '@renderer/components/base/throughput-bars'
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
import { useProfileConfig } from '@renderer/hooks/use-profile-config'
import { useGroups } from '@renderer/hooks/use-groups'
import { cleanNodeName, isInfoNodeName } from '@renderer/utils/clean-nodes'
import {
  IP_ENDPOINTS,
  formatGroupSelectionLabel,
  formatRouteLabel,
  parseIpProvider,
  resolveExitTarget,
  type IPProvider
} from '@renderer/utils/egress'
import {
  formatLatency,
  formatThroughput,
  formatTraffic,
  latencyBadgeClass,
  latencyTextClass
} from '@renderer/utils/format'
import { getTrafficOverview } from '@renderer/utils/dataUsage'
import {
  fetchIPInfo,
  getFilePath,
  mihomoChangeProxy,
  mihomoCloseAllConnections,
  readTextFile,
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

const MINUTE_BUCKET_MS = 60_000
const CHART_MINUTE_COUNT = 24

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
  const { controledMihomoConfig, patchControledMihomoConfig } = useControledMihomoConfig()
  const { profileConfig, addProfileItem } = useProfileConfig()
  const { groups = [], mutate: mutateGroups } = useGroups()
  const tunEnabled = controledMihomoConfig?.tun?.enable ?? false
  const autoCloseConnection = appConfig?.autoCloseConnection ?? true
  const ipProvider = ((appConfig?.networkIPProvider as IPProvider) || 'ip.sb') as IPProvider
  const items = profileConfig?.items ?? []
  const [togglingProxy, setTogglingProxy] = useState(false)
  const [importUrl, setImportUrl] = useState('')
  const [importError, setImportError] = useState<string | null>(null)
  const [connectionError, setConnectionError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)

  const [egressInfo, setEgressInfo] = useState<EgressWhoisDetail | null>(null)
  const egressFetchIdRef = useRef(0)

  const [swapGroupName, setSwapGroupName] = useState<string | null>(null)
  const [swappingNode, setSwappingNode] = useState<string | null>(null)

  const [sessionTraffic, setSessionTraffic] = useState({ download: 0, upload: 0 })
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
    try {
      const data = (await fetchIPInfo(IP_ENDPOINTS[ipProvider])) as Record<string, unknown>
      if (fetchId !== egressFetchIdRef.current) return
      setEgressInfo(parseIpProvider(ipProvider, data))
    } catch {
      // Map still falls back to node geo heuristics when egress lookup fails.
    }
  }, [ipProvider])

  const lastFocusRefreshRef = useRef(0)

  useEffect(() => {
    if (items.length > 0) {
      void refreshExitGeo()
    }
  }, [refreshExitGeo, leafName, items.length, tunEnabled])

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
            setConnectionError('VPN needs system permission to connect.')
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
      } catch (e) {
        updateTrayIconImmediate(prevTun)
        setConnectionError(String(e))
      } finally {
        setTogglingProxy(false)
      }
    },
    [togglingProxy, tunEnabled, ensureTunPermissions, patchControledMihomoConfig]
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

  // Build route lanes from configured proxy groups (excluding GLOBAL) + synthetic DIRECT lane
  const routeLanes = useMemo(() => {
    const nonGlobal = groups.filter((g) => g.name !== 'GLOBAL')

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
      activeNodeName: 'Direct Local',
      delay: -1,
      degraded: false,
      isDirect: true
    })

    return mapped
  }, [groups, resolveTarget])

  const activeGeo = useMemo(
    () =>
      resolveGeoCoordinates({
        latitude: egressInfo?.latitude,
        longitude: egressInfo?.longitude,
        countryCode: egressInfo?.countryCode,
        city: egressInfo?.city,
        country: egressInfo?.country,
        nodeName: leafName,
        isDirect: leafName.toUpperCase() === 'DIRECT'
      }),
    [egressInfo, leafName]
  )

  const mapHubPoints = useMemo<MapHubPoint[]>(() => {
    const seenCoords = new Set<string>()
    const hubs: MapHubPoint[] = []
    seenCoords.add(`${activeGeo.latitude.toFixed(1)},${activeGeo.longitude.toFixed(1)}`)

    for (const lane of routeLanes) {
      if (lane.isDirect || lane.name === 'Proxy' || lane.name === 'Auto') continue
      const resolved = resolveGeoCoordinates({
        nodeName: `${lane.activeNodeName} ${lane.name}`
      })
      const coordKey = `${resolved.latitude.toFixed(1)},${resolved.longitude.toFixed(1)}`
      if (seenCoords.has(coordKey)) continue
      seenCoords.add(coordKey)
      hubs.push({
        id: lane.name,
        label: lane.name,
        latitude: resolved.latitude,
        longitude: resolved.longitude,
        active: false,
        degraded: lane.degraded
      })
    }
    return hubs
  }, [routeLanes, activeGeo.latitude, activeGeo.longitude])

  const isActiveDegraded =
    resolvedExit.delay === 0 || (resolvedExit.delay < 0 && !resolvedExit.alive)

  const pickerGroup = useMemo(
    () =>
      [primaryGroup, resolvedExit.viaGroup].find(
        (group) =>
          group?.type === 'Selector' && group.all.some((node) => !isInfoNodeName(node.name))
      ),
    [primaryGroup, resolvedExit.viaGroup]
  )
  const swapGroup = swapGroupName ? groupMap.get(swapGroupName) : undefined
  const swapCandidates = useMemo(() => {
    if (!swapGroup) return []
    return (swapGroup.all || []).filter((item) => !isInfoNodeName(item.name))
  }, [swapGroup])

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
  const maxMinuteBytes = Math.max(1024, peakMinuteBytes)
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
                        {formatRouteLabel(node.name)}
                      </span>
                      {isCurrent && <LuCheck className="size-3.5 shrink-0 text-primary" />}
                    </div>
                    {autoSelectionLabel && (
                      <div className="flag-emoji row-secondary truncate mt-0.5">
                        {autoSelectionLabel}
                      </div>
                    )}
                  </div>
                  <span className={`shrink-0 font-mono text-2xs tabular-nums ${delayClass}`}>
                    {delayLabel}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </BottomSheet>
      {items.length === 0 ? (
        /* First-Run Setup View (disappears completely once profile is imported) */
        <div className="mobile-page space-y-3">
          <section className="mobile-inset-card space-y-3 p-4">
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
        /* Configured Steady-State Home: Full-Height Map (with Switch, Exit IP & Region) + Throughput Card */
        <div className="mobile-page flex h-full min-h-0 flex-col gap-2.5 pb-3">
          {/* 1. Map + Docked Region Selector Footer in Unified Card */}
          <section className="flex min-h-[168px] flex-1 flex-col overflow-hidden rounded-2xl border border-divider/45 bg-content1">
            <WorldMapHero
              connected={tunEnabled}
              degraded={isActiveDegraded}
              latitude={activeGeo.latitude}
              longitude={activeGeo.longitude}
              locationLabel={activeGeo.label}
              hubPoints={mapHubPoints}
              showCallout={false}
              heightClassName="flex-1 min-h-0"
              onPinClick={() => navigate('/proxies')}
              topRightControls={
                <Switch
                  size="sm"
                  color="success"
                  aria-label="VPN connection"
                  title={tunEnabled ? 'Connected' : 'Off'}
                  data-tour="tun"
                  isSelected={tunEnabled}
                  isDisabled={togglingProxy}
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
              className="flex min-h-[52px] w-full shrink-0 items-center gap-2 border-t border-divider/45 bg-content1 px-3.5 py-2.5 text-left text-sm font-medium text-foreground transition-colors hover:bg-content2/55"
            >
              {activeGeo.countryCode && countryCodeToFlag(activeGeo.countryCode) ? (
                <span
                  className={`fi fi-${activeGeo.countryCode.toLowerCase()} shrink-0 rounded-xs text-sm`}
                  aria-hidden="true"
                />
              ) : (
                <LuGlobe className="size-3.5 shrink-0 text-default-500" aria-hidden="true" />
              )}
              <span className="flag-emoji min-w-0 flex-1 truncate">{proxyDisplayLabel}</span>
              <span
                className={`metric-badge shrink-0 font-mono tabular-nums ${
                  resolvedExit.isBuiltin
                    ? 'bg-content2 text-default-600'
                    : latencyBadgeClass(resolvedExit.delay)
                }`}
              >
                {activeLatencyLabel}
              </span>
              <LuChevronDown className="size-3.5 shrink-0 text-default-500" aria-hidden="true" />
            </button>
          </section>

          {connectionError && (
            <p role="alert" className="shrink-0 px-1 text-xs text-danger">
              {connectionError}
            </p>
          )}

          {/* 2. Subordinate Throughput Card */}
          <section className="shrink-0 rounded-2xl border border-divider/35 bg-content1/65 overflow-hidden">
            <div className="w-full space-y-1.5 px-3 py-2 text-left">
              <div className="flex h-5 items-center justify-between gap-2 font-mono text-2xs tabular-nums">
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
                      <span>1m</span>
                      <LuChevronRight className="size-3" />
                    </button>
                  </>
                )}
              </div>
              <ThroughputBarStrip
                variant="card"
                ariaLabel="Live throughput per minute"
                buckets={throughputBuckets}
                maxBytes={maxMinuteBytes}
                hoveredIndex={hoveredBucketIndex}
                onHoverIndex={(idx) =>
                  setHoveredMinuteTs(idx !== null ? (trafficMinutes[idx]?.minuteTs ?? null) : null)
                }
                onActivateBucket={() => navigate('/connections')}
                getBucketAriaLabel={(b) =>
                  `${formatMinuteLabel(b.ts)}: download ${formatTraffic(b.downBytes)}, upload ${formatTraffic(b.upBytes)}`
                }
              />
              <button
                type="button"
                onClick={() => navigate('/connections')}
                className="flex w-full items-center justify-between font-mono text-2xs tabular-nums text-default-500 transition-colors hover:text-foreground"
              >
                <span>
                  ↓ {formatTraffic(sessionTraffic.download)} · ↑{' '}
                  {formatTraffic(sessionTraffic.upload)}
                </span>
                <span>Peak {formatTraffic(peakMinuteBytes)}/m</span>
              </button>
            </div>
          </section>
        </div>
      )}
    </BasePage>
  )
}

export default DashboardPage
