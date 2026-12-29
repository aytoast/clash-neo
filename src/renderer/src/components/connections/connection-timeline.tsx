import React, { useEffect, useMemo, useRef, useState } from 'react'
import { calcTraffic } from '@renderer/utils/calc'
import dayjs from '@renderer/utils/dayjs'
import { LuChevronDown, LuLayers, LuRotateCcw } from 'react-icons/lu'
import { resolveFlagCode, stripLeadingFlagEmoji } from '../../utils/clean-nodes'
import { ROUTE_COLORS } from '../../utils/route-colors'
import {
  buildThroughputHistogram,
  niceScaleCeiling,
  ThroughputBarStrip
} from '../base/throughput-bars'
import RoutePill from '../base/route-pill'
import type { ServiceMatch } from '../../utils/service-attribution'
import {
  formatDurationShort,
  matchConnectionForFeedItem,
  type ActivityTimelineItem as TimelineItem,
  type ActivityTimelineSpan as TimelineSpan
} from './activity-helpers'
import { ServiceName } from './service-badge'
import AppIconBadge from './app-icon-badge'

export type TimelineTimeWindow = '1h' | '24h' | '7d' | '30d'

export type { TimelineItem, TimelineSpan }

export interface TimelineGroup {
  key: string
  label: string
  geoSite?: string
  icon?: string
  iconKind?: 'app' | 'system' | 'network'
  items: TimelineItem[]
}

interface ConnectionTimelineProps {
  connections?: IMihomoConnectionDetail[]
  items?: TimelineItem[]
  onServiceClick?: (service: ServiceMatch) => void
  serviceBar?: (visible: TimelineItem[]) => React.ReactNode
  nextRoutes?: ReadonlyMap<string, string>
  groups?: TimelineGroup[]
  trendData: { timestamp: number; upload: number; download: number }[]
  isLoading?: boolean
  windowMs: number
  timeWindow?: TimelineTimeWindow
  onChangeTimeWindow?: (window: TimelineTimeWindow) => void
  anchorEnd?: number
  followNow?: boolean
  getConnectionEndMs?: (conn: IMihomoConnectionDetail) => number | undefined
  onSelectConnection?: (conn: IMihomoConnectionDetail, view?: 'details' | 'logs') => void
  onSelectItem?: (
    item: TimelineItem,
    view?: 'details' | 'logs',
    matchedConn?: IMihomoConnectionDetail
  ) => void
}

const ROW_HEIGHT = 30

export function timelineXOf(
  ts: number,
  startMs: number,
  windowMs: number,
  trackWidth: number
): number {
  return ((ts - startMs) / Math.max(1, windowMs)) * trackWidth
}

export function computeTimelinePanAnchor(params: {
  startAnchor: number
  dx: number
  trackWidth: number
  windowMs: number
  nowMs?: number
}): number {
  const { startAnchor, dx, trackWidth, windowMs, nowMs = Date.now() } = params
  const deltaMs = (dx / Math.max(1, trackWidth)) * windowMs
  return Math.min(nowMs, startAnchor - deltaMs)
}

export function computeTimelineBarBounds(params: {
  itemStartMs: number
  itemEndMs: number
  startMs: number
  endMs: number
  windowMs: number
  trackWidth: number
  minWidth: number
}): { left: number; width: number } {
  const { itemStartMs, itemEndMs, startMs, endMs, windowMs, trackWidth, minWidth } = params
  const clampedStart = Math.max(startMs, Math.min(endMs, itemStartMs))
  const clampedEnd = Math.max(clampedStart, Math.min(endMs, itemEndMs))
  const rawLeft = Math.max(0, timelineXOf(clampedStart, startMs, windowMs, trackWidth))
  const right = Math.min(trackWidth, timelineXOf(clampedEnd, startMs, windowMs, trackWidth))
  const width = Math.max(minWidth, right - rawLeft)
  const left = Math.min(rawLeft, Math.max(0, trackWidth - width))
  return { left, width }
}

export function computePercentSpan(params: {
  itemStartMs: number
  itemEndMs: number
  viewStartMs: number
  viewEndMs: number
  minWidthPct?: number
}): { leftPct: number; widthPct: number; visible: boolean } {
  const { itemStartMs, itemEndMs, viewStartMs, viewEndMs, minWidthPct = 1.5 } = params
  if (itemEndMs < viewStartMs || itemStartMs > viewEndMs) {
    return { leftPct: 0, widthPct: 0, visible: false }
  }
  const spanMs = Math.max(1, viewEndMs - viewStartMs)
  const clampedStart = Math.max(viewStartMs, Math.min(viewEndMs, itemStartMs))
  const clampedEnd = Math.max(clampedStart, Math.min(viewEndMs, itemEndMs))
  const rawLeft = ((clampedStart - viewStartMs) / spanMs) * 100
  const rawWidth = ((clampedEnd - clampedStart) / spanMs) * 100
  const widthPct = Math.max(minWidthPct, Math.min(100 - rawLeft, rawWidth))
  const leftPct = Math.min(rawLeft, Math.max(0, 100 - widthPct))
  return { leftPct, widthPct, visible: true }
}

export interface OverviewPackedSpan {
  id: string
  startMs: number
  endMs: number
  band: number
  badge?: string
  isDirect?: boolean
}

export function computeDevToolsTimeBounds(params: {
  items: readonly TimelineItem[]
  windowStartMs: number
  windowEndMs: number
  autoFit?: boolean
  minSpanMs?: number
}): { startMs: number; endMs: number; spanMs: number } {
  const { items, windowStartMs, windowEndMs, autoFit = true, minSpanMs = 4 * 60_000 } = params
  const fallbackSpan = Math.max(1, windowEndMs - windowStartMs)
  if (!autoFit || items.length === 0) {
    return { startMs: windowStartMs, endMs: windowEndMs, spanMs: fallbackSpan }
  }

  let minStart = Infinity
  let maxEnd = -Infinity
  for (const item of items) {
    const spans = item.spans && item.spans.length > 0 ? item.spans : [item]
    for (const sp of spans) {
      if (sp.endMs < windowStartMs || sp.startMs > windowEndMs) continue
      const s = Math.max(windowStartMs, Math.min(windowEndMs, sp.startMs))
      const e = Math.max(s, Math.min(windowEndMs, sp.endMs))
      if (s < minStart) minStart = s
      if (e > maxEnd) maxEnd = e
    }
  }

  if (!Number.isFinite(minStart) || !Number.isFinite(maxEnd)) {
    return { startMs: windowStartMs, endMs: windowEndMs, spanMs: fallbackSpan }
  }

  const rawSpan = Math.max(minSpanMs, maxEnd - minStart)
  const pad = Math.round(rawSpan * 0.04)
  let endMs = Math.min(windowEndMs, maxEnd + pad)
  let startMs = Math.max(windowStartMs, endMs - rawSpan - pad * 2)
  if (endMs - startMs < minSpanMs) {
    endMs = Math.min(windowEndMs, Math.max(startMs + minSpanMs, maxEnd))
    startMs = Math.max(windowStartMs, endMs - minSpanMs)
  }
  return { startMs, endMs, spanMs: Math.max(1, endMs - startMs) }
}

export function packDevToolsOverviewBands<
  T extends { id: string; startMs: number; endMs: number; badge?: string; isDirect?: boolean }
>(spans: readonly T[], totalSpanMs: number, maxBands: number = 32): OverviewPackedSpan[] {
  if (spans.length === 0 || maxBands <= 0) return []
  const sorted = [...spans].sort((a, b) => a.startMs - b.startMs || b.endMs - a.endMs)
  const bandLastEndMs: number[] = []
  const minGapMs = Math.max(200, totalSpanMs * 0.008)
  const packed: OverviewPackedSpan[] = []

  for (const sp of sorted) {
    let bandIdx = -1
    for (let i = 0; i < bandLastEndMs.length; i++) {
      if (bandLastEndMs[i] + minGapMs <= sp.startMs) {
        bandIdx = i
        break
      }
    }
    if (bandIdx === -1) {
      if (bandLastEndMs.length < maxBands) {
        bandIdx = bandLastEndMs.length
        bandLastEndMs.push(sp.endMs)
      } else {
        // Overflow falls back onto earliest-ending band
        bandIdx = 0
        for (let i = 1; i < bandLastEndMs.length; i++) {
          if (bandLastEndMs[i] < bandLastEndMs[bandIdx]) bandIdx = i
        }
        bandLastEndMs[bandIdx] = Math.max(bandLastEndMs[bandIdx], sp.endMs)
      }
    } else {
      bandLastEndMs[bandIdx] = sp.endMs
    }
    packed.push({
      id: sp.id,
      startMs: sp.startMs,
      endMs: sp.endMs,
      band: bandIdx,
      badge: sp.badge,
      isDirect: sp.isDirect
    })
  }
  return packed
}

export interface OverviewConcurrencyBucket {
  ts: number
  endMs: number
  proxyActive: number
  directActive: number
  blockedActive: number
  totalActive: number
  startedCount: number
}

export interface OverviewConcurrencySummary {
  buckets: OverviewConcurrencyBucket[]
  peakActive: number
  peakStarted: number
  totalSpans: number
}

type OverviewRouteKind = 'proxy' | 'direct' | 'blocked'

function classifyOverviewRoute(badge?: string, isDirect?: boolean): OverviewRouteKind {
  const upper = (badge || 'DIRECT').trim().toUpperCase()
  if (upper === 'REJECT' || upper === 'REJECT-DROP') return 'blocked'
  if (isDirect || upper === 'DIRECT') return 'direct'
  return 'proxy'
}

/**
 * Aggregate arbitrary numbers of concurrent connection spans into fixed-width time buckets
 * in O(N + B) using sweep-line difference arrays so high concurrency never overflows the plot.
 */
export function buildOverviewConcurrencySeries(params: {
  items: readonly TimelineItem[]
  startMs: number
  endMs: number
  bucketCount?: number
}): OverviewConcurrencySummary {
  const { items, startMs, endMs, bucketCount = 48 } = params
  const spanMs = Math.max(1, endMs - startMs)
  const stepMs = spanMs / bucketCount
  const proxyDiff = new Int32Array(bucketCount + 1)
  const directDiff = new Int32Array(bucketCount + 1)
  const blockedDiff = new Int32Array(bucketCount + 1)
  const startedCounts = new Int32Array(bucketCount)
  let totalSpans = 0

  const addSpan = (spStart: number, spEnd: number, badge?: string, isDirect?: boolean): void => {
    if (spEnd < startMs || spStart > endMs) return
    const clampedStart = Math.max(startMs, spStart)
    const clampedEnd = Math.min(endMs, Math.max(clampedStart, spEnd))
    const firstIdx = Math.min(
      bucketCount - 1,
      Math.max(0, Math.floor(((clampedStart - startMs) / spanMs) * bucketCount))
    )
    const lastIdx = Math.min(
      bucketCount - 1,
      Math.max(firstIdx, Math.floor(((clampedEnd - startMs) / spanMs) * bucketCount))
    )
    const kind = classifyOverviewRoute(badge, isDirect)
    if (kind === 'blocked') {
      blockedDiff[firstIdx] += 1
      blockedDiff[lastIdx + 1] -= 1
    } else if (kind === 'direct') {
      directDiff[firstIdx] += 1
      directDiff[lastIdx + 1] -= 1
    } else {
      proxyDiff[firstIdx] += 1
      proxyDiff[lastIdx + 1] -= 1
    }
    if (spStart >= startMs && spStart <= endMs) {
      startedCounts[firstIdx] += 1
    }
    totalSpans += 1
  }

  for (const item of items) {
    if (item.spans && item.spans.length > 0) {
      for (const sp of item.spans) {
        addSpan(sp.startMs, sp.endMs, sp.badge ?? item.badge, sp.isDirect ?? item.isDirect)
      }
    } else {
      addSpan(item.startMs, item.endMs, item.badge, item.isDirect)
    }
  }

  const buckets: OverviewConcurrencyBucket[] = []
  let proxyRunning = 0
  let directRunning = 0
  let blockedRunning = 0
  let peakActive = 0
  let peakStarted = 0

  for (let i = 0; i < bucketCount; i++) {
    proxyRunning += proxyDiff[i]
    directRunning += directDiff[i]
    blockedRunning += blockedDiff[i]
    const totalActive = proxyRunning + directRunning + blockedRunning
    const startedCount = startedCounts[i]
    if (totalActive > peakActive) peakActive = totalActive
    if (startedCount > peakStarted) peakStarted = startedCount
    buckets.push({
      ts: Math.round(startMs + i * stepMs),
      endMs: Math.round(startMs + (i + 1) * stepMs),
      proxyActive: proxyRunning,
      directActive: directRunning,
      blockedActive: blockedRunning,
      totalActive,
      startedCount
    })
  }

  return { buckets, peakActive, peakStarted, totalSpans }
}

const OVERVIEW_CHART_WIDTH = 480
const OVERVIEW_CHART_HEIGHT = 120

function resolveOverviewBucketConfig(windowMs: number): {
  bucketCount: number
  bucketMs: number
} {
  if (windowMs <= 60 * 60 * 1000) {
    const bucketMs = 60 * 1000
    return { bucketMs, bucketCount: Math.max(12, Math.round(windowMs / bucketMs)) }
  }
  if (windowMs <= 24 * 60 * 60 * 1000) {
    const bucketMs = 60 * 60 * 1000
    return { bucketMs, bucketCount: Math.max(12, Math.round(windowMs / bucketMs)) }
  }
  if (windowMs <= 7 * 24 * 60 * 60 * 1000) {
    const bucketMs = 6 * 60 * 60 * 1000
    return { bucketMs, bucketCount: Math.max(14, Math.round(windowMs / bucketMs)) }
  }
  const bucketMs = 24 * 60 * 60 * 1000
  return { bucketMs, bucketCount: Math.max(15, Math.round(windowMs / bucketMs)) }
}

function buildOverviewBandPaths(
  buckets: readonly OverviewConcurrencyBucket[],
  maxScale: number
): {
  proxyArea: string
  proxyLine: string
  directArea: string
  directLine: string
  blockedArea: string
  blockedLine: string
  hasDirect: boolean
  hasBlocked: boolean
} {
  const n = buckets.length
  if (n === 0 || maxScale <= 0) {
    return {
      proxyArea: '',
      proxyLine: '',
      directArea: '',
      directLine: '',
      blockedArea: '',
      blockedLine: '',
      hasDirect: false,
      hasBlocked: false
    }
  }
  const xAt = (i: number): number => ((i + 0.5) / n) * OVERVIEW_CHART_WIDTH
  const yAt = (value: number): number =>
    Number(
      (
        OVERVIEW_CHART_HEIGHT -
        Math.min(1, value / maxScale) * (OVERVIEW_CHART_HEIGHT - 12)
      ).toFixed(2)
    )

  const buildLayer = (
    topValues: readonly number[],
    baseValues: readonly number[]
  ): { area: string; line: string } => {
    const topPts = topValues.map((v, i) => `${xAt(i).toFixed(2)},${yAt(v)}`)
    const firstY = yAt(topValues[0])
    const lastY = yAt(topValues[n - 1])
    const firstBaseY = yAt(baseValues[0])
    const lastBaseY = yAt(baseValues[n - 1])
    const line = `M 0,${firstY} L ${topPts.join(' L ')} L ${OVERVIEW_CHART_WIDTH},${lastY}`
    const baseRev = baseValues
      .map((v, i) => `${xAt(i).toFixed(2)},${yAt(v)}`)
      .reverse()
      .join(' L ')
    const area = `${line} L ${OVERVIEW_CHART_WIDTH},${lastBaseY} L ${baseRev} L 0,${firstBaseY} Z`
    return { area, line }
  }

  const zeros = buckets.map(() => 0)
  const proxyTop = buckets.map((b) => b.proxyActive)
  const directTop = buckets.map((b) => b.proxyActive + b.directActive)
  const blockedTop = buckets.map((b) => b.totalActive)
  const hasDirect = buckets.some((b) => b.directActive > 0)
  const hasBlocked = buckets.some((b) => b.blockedActive > 0)

  const proxy = buildLayer(proxyTop, zeros)
  const direct = buildLayer(directTop, proxyTop)
  const blocked = buildLayer(blockedTop, directTop)

  return {
    proxyArea: proxy.area,
    proxyLine: proxy.line,
    directArea: direct.area,
    directLine: direct.line,
    blockedArea: blocked.area,
    blockedLine: blocked.line,
    hasDirect,
    hasBlocked
  }
}

export function resolveTimelineRowAction(params: {
  item: TimelineItem
  spanId?: string
  view?: 'details' | 'logs'
  connections?: IMihomoConnectionDetail[]
  connById: ReadonlyMap<string, IMihomoConnectionDetail>
  onSelectConnection?: (conn: IMihomoConnectionDetail, view?: 'details' | 'logs') => void
  onSelectItem?: (
    item: TimelineItem,
    view?: 'details' | 'logs',
    matchedConn?: IMihomoConnectionDetail
  ) => void
}): boolean {
  const {
    item,
    spanId,
    view = 'details',
    connections,
    connById,
    onSelectConnection,
    onSelectItem
  } = params
  const conn = item.isHistorical
    ? undefined
    : (connById.get(spanId ?? item.id) ?? matchConnectionForFeedItem(item, connections))
  if (conn && onSelectConnection) {
    onSelectConnection(conn, view)
    return true
  }
  if (onSelectItem) {
    if (conn) onSelectItem(item, view, conn)
    else onSelectItem(item, view)
    return true
  }
  return false
}

function formatAxisTick(ts: number, spanMs: number): string {
  if (spanMs <= 3.5 * 60 * 1000) return dayjs(ts).format('HH:mm:ss')
  if (spanMs <= 24 * 60 * 60 * 1000) return dayjs(ts).format('HH:mm')
  return dayjs(ts).format('MMM D')
}

const ConnectionTimeline: React.FC<ConnectionTimelineProps> = ({
  connections,
  items,
  groups,
  onServiceClick,
  serviceBar,
  nextRoutes,
  trendData = [],
  isLoading = false,
  windowMs,
  anchorEnd: controlledAnchorEnd,
  followNow: controlledFollowNow,
  getConnectionEndMs,
  onSelectConnection,
  onSelectItem
}) => {
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => new Set())
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null)
  const [brushRange, setBrushRange] = useState<[number, number]>([0, 1])
  const [hoverPct, setHoverPct] = useState<number | null>(null)
  const [internalAnchorEnd, setInternalAnchorEnd] = useState(() => Date.now())
  const anchorEnd = controlledAnchorEnd ?? internalAnchorEnd
  const followNow = controlledFollowNow ?? true

  const overviewRef = useRef<HTMLDivElement>(null)
  const [overviewWidth, setOverviewWidth] = useState(0)

  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return
    const el = overviewRef.current
    if (!el) return
    const update = (): void => setOverviewWidth(el.clientWidth)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const dragStateRef = useRef<{
    mode: 'create' | 'move' | 'left' | 'right'
    startX: number
    originRange: [number, number]
    width: number
  } | null>(null)

  useEffect(() => {
    setInternalAnchorEnd(Date.now())
    setBrushRange([0, 1])
  }, [windowMs])

  useEffect(() => {
    if (!followNow || controlledAnchorEnd !== undefined) return
    const timer = setInterval(() => {
      setInternalAnchorEnd(Date.now())
    }, 5000)
    return () => clearInterval(timer)
  }, [followNow, controlledAnchorEnd])

  const nowMs = Date.now()
  const resolvedItems = useMemo((): TimelineItem[] => {
    if (items) return items
    if (!connections) return []
    return connections.map((conn) => {
      const connStart = dayjs(conn.start).valueOf()
      const connEnd = conn.isActive
        ? nowMs
        : Math.max(connStart + 1000, getConnectionEndMs?.(conn) ?? connStart + 1000)
      const chain = conn.chains[0] || 'DIRECT'
      return {
        id: conn.id,
        title:
          conn.metadata.host || conn.metadata.sniffHost || conn.metadata.destinationIP || 'Unknown',
        subtitle: conn.metadata.process?.replace(/\.exe$/, '') || conn.metadata.sourceIP,
        total: conn.upload + conn.download,
        startMs: connStart,
        endMs: connEnd,
        isActive: conn.isActive,
        badge: chain,
        isDirect: chain.toUpperCase() === 'DIRECT'
      }
    })
  }, [items, connections, nowMs, getConnectionEndMs])

  const showServices = !!onServiceClick && !serviceBar
  const showNext =
    !!serviceBar &&
    (items?.some((item) => nextRoutes?.has(item.title.toLowerCase().replace(/\.$/, ''))) ?? false)
  const connById = useMemo(() => {
    const map = new Map<string, IMihomoConnectionDetail>()
    connections?.forEach((c) => map.set(c.id, c))
    return map
  }, [connections])

  const allFlatItems = useMemo(() => {
    if (groups && groups.length > 0) {
      return groups.flatMap((g) => g.items)
    }
    return resolvedItems
  }, [groups, resolvedItems])

  const effectiveEndMs = followNow ? Math.max(anchorEnd, nowMs) : anchorEnd
  const { bucketMs: overviewBucketMs, bucketCount: overviewBucketCount } = useMemo(
    () => resolveOverviewBucketConfig(windowMs),
    [windowMs]
  )
  const { startMs, endMs, spanMs } = useMemo(() => {
    const alignedEnd =
      Math.floor(effectiveEndMs / overviewBucketMs) * overviewBucketMs + overviewBucketMs
    const alignedSpan = overviewBucketCount * overviewBucketMs
    return {
      startMs: alignedEnd - alignedSpan,
      endMs: alignedEnd,
      spanMs: alignedSpan
    }
  }, [effectiveEndMs, overviewBucketMs, overviewBucketCount])

  const [selStart, selEnd] = brushRange
  const isZoomed = selStart > 0.005 || selEnd < 0.995
  const viewStartMs = startMs + selStart * spanMs
  const viewEndMs = Math.max(viewStartMs + 1000, startMs + selEnd * spanMs)
  const viewSpanMs = Math.max(1, viewEndMs - viewStartMs)

  const overviewTickCount = 5
  const overviewTicks = useMemo(
    () =>
      Array.from({ length: overviewTickCount }, (_, idx) => {
        const ratio = idx / (overviewTickCount - 1)
        return {
          ts: startMs + ratio * spanMs,
          pct: ratio * 100
        }
      }),
    [startMs, spanMs]
  )

  const concurrencySummary = useMemo(
    () =>
      buildOverviewConcurrencySeries({
        items: allFlatItems,
        startMs,
        endMs,
        bucketCount: overviewBucketCount
      }),
    [allFlatItems, startMs, endMs, overviewBucketCount]
  )

  const overviewScaleMax = Math.max(1, niceScaleCeiling(concurrencySummary.peakActive, 1))
  const overviewPaths = useMemo(
    () => buildOverviewBandPaths(concurrencySummary.buckets, overviewScaleMax),
    [concurrencySummary.buckets, overviewScaleMax]
  )

  const timelineBarCount =
    overviewWidth > 0 ? Math.max(24, Math.floor((overviewWidth + 2) / 8)) : overviewBucketCount

  const throughputSummary = useMemo(
    () =>
      buildThroughputHistogram({
        trendData,
        startMs,
        endMs,
        bucketCount: timelineBarCount,
        sourceBucketMs: overviewBucketMs,
        fallbackSpans: allFlatItems
      }),
    [trendData, startMs, endMs, timelineBarCount, overviewBucketMs, allFlatItems]
  )
  const scaledThroughputMax = niceScaleCeiling(throughputSummary.maxBytes, 1024)

  const hoveredBucketIdx =
    hoverPct === null
      ? null
      : Math.min(
          throughputSummary.buckets.length - 1,
          Math.max(0, Math.floor((hoverPct / 100) * throughputSummary.buckets.length))
        )
  const hoveredBucket =
    hoveredBucketIdx !== null ? (throughputSummary.buckets[hoveredBucketIdx] ?? null) : null
  const hoveredConcurrencyIdx =
    hoverPct === null
      ? null
      : Math.min(
          concurrencySummary.buckets.length - 1,
          Math.max(0, Math.floor((hoverPct / 100) * concurrencySummary.buckets.length))
        )
  const hoveredConcurrency =
    hoveredConcurrencyIdx !== null
      ? (concurrencySummary.buckets[hoveredConcurrencyIdx] ?? null)
      : null

  type TimelineRow =
    | {
        type: 'group'
        key: string
        label: string
        geoSite?: string
        icon?: string
        iconKind?: 'app' | 'system' | 'network'
        count: number
        total: number
        startMs: number
        endMs: number
        collapsed: boolean
      }
    | { type: 'item'; item: TimelineItem; grouped: boolean; groupKey?: string }

  const visibleRows = useMemo((): TimelineRow[] => {
    const isItemInView = (item: TimelineItem): boolean => {
      const spans = item.spans && item.spans.length > 0 ? item.spans : [item]
      return spans.some(
        (sp) =>
          (sp.isActive && !isZoomed) || (sp.endMs >= viewStartMs && sp.startMs <= viewEndMs + 1000)
      )
    }

    if (groups && groups.length > 0) {
      const rows: TimelineRow[] = []
      for (const group of groups) {
        const filteredMembers = group.items.filter(isItemInView)
        if (filteredMembers.length === 0) continue
        const collapsed = collapsedGroups.has(group.key)
        let minStart = Infinity
        let maxEnd = -Infinity
        let total = 0
        for (const it of filteredMembers) {
          if (it.startMs < minStart) minStart = it.startMs
          if (it.endMs > maxEnd) maxEnd = it.endMs
          total += it.total
        }
        rows.push({
          type: 'group',
          key: group.key,
          label: group.label,
          geoSite: group.geoSite,
          icon: group.icon,
          iconKind: group.iconKind,
          count: filteredMembers.length,
          total,
          startMs: minStart,
          endMs: maxEnd,
          collapsed
        })
        if (!collapsed) {
          for (const it of filteredMembers) {
            rows.push({ type: 'item', item: it, grouped: true, groupKey: group.key })
          }
        }
      }
      return rows
    }

    return resolvedItems
      .filter(isItemInView)
      .map((item) => ({ type: 'item', item, grouped: false }))
  }, [groups, collapsedGroups, resolvedItems, viewStartMs, viewEndMs, isZoomed])

  const visibleItemCount = useMemo(
    () => visibleRows.filter((row) => row.type === 'item').length,
    [visibleRows]
  )
  const visibleTransferBytes = useMemo(
    () => visibleRows.reduce((sum, row) => (row.type === 'item' ? sum + row.item.total : sum), 0),
    [visibleRows]
  )
  const totalTransferBytes = useMemo(
    () => allFlatItems.reduce((sum, item) => sum + item.total, 0),
    [allFlatItems]
  )

  const toggleGroup = (key: string): void => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const handleRowClick = (
    item: TimelineItem,
    spanId?: string,
    view: 'details' | 'logs' = 'details'
  ): void => {
    setSelectedRowId(item.id)
    resolveTimelineRowAction({
      item,
      spanId,
      view,
      connections,
      connById,
      onSelectConnection,
      onSelectItem
    })
  }

  const beginOverviewDrag = (
    e: React.PointerEvent<HTMLElement>,
    mode: 'create' | 'move' | 'left' | 'right'
  ): void => {
    if (e.button !== 0) return
    e.stopPropagation()
    const rect = overviewRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0) return
    dragStateRef.current = {
      mode,
      startX: e.clientX,
      originRange: brushRange,
      width: rect.width
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // ignore
    }
  }

  const moveOverviewDrag = (e: React.PointerEvent<HTMLElement>): void => {
    const drag = dragStateRef.current
    const rect = overviewRef.current?.getBoundingClientRect()
    if (!drag || !rect) return
    const dxRatio = (e.clientX - drag.startX) / Math.max(1, drag.width)
    const minSpan = 0.04
    const [origStart, origEnd] = drag.originRange

    if (drag.mode === 'move') {
      const span = origEnd - origStart
      const nextStart = Math.max(0, Math.min(1 - span, origStart + dxRatio))
      setBrushRange([nextStart, nextStart + span])
      return
    }
    if (drag.mode === 'left') {
      const nextStart = Math.max(0, Math.min(origEnd - minSpan, origStart + dxRatio))
      setBrushRange([nextStart, origEnd])
      return
    }
    if (drag.mode === 'right') {
      const nextEnd = Math.min(1, Math.max(origStart + minSpan, origEnd + dxRatio))
      setBrushRange([origStart, nextEnd])
      return
    }
    const startRatio = Math.max(0, Math.min(1, (drag.startX - rect.left) / rect.width))
    const currRatio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    const lo = Math.min(startRatio, currRatio)
    const hi = Math.max(startRatio, currRatio)
    if (hi - lo >= 0.02) {
      setBrushRange([lo, hi])
    }
  }

  const endOverviewDrag = (e: React.PointerEvent<HTMLElement>): void => {
    const drag = dragStateRef.current
    if (!drag) return
    if (drag.mode === 'create' && Math.abs(e.clientX - drag.startX) < 4) {
      setBrushRange([0, 1])
    }
    dragStateRef.current = null
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
    } catch {
      // ignore
    }
  }

  return (
    <section className="flex flex-col h-full min-w-0 text-xs select-none bg-background">
      {/* 1. DevTools Overview Waterfall Scrubber (~1/3 screen height) */}
      <div
        ref={overviewRef}
        onPointerDown={(e) => beginOverviewDrag(e, 'create')}
        onPointerMove={(e) => {
          moveOverviewDrag(e)
          const rect = overviewRef.current?.getBoundingClientRect()
          if (rect && rect.width > 0) {
            const pct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100))
            setHoverPct(pct)
          }
        }}
        onPointerLeave={() => setHoverPct(null)}
        onPointerUp={endOverviewDrag}
        onPointerCancel={endOverviewDrag}
        onDoubleClick={() => setBrushRange([0, 1])}
        className="relative shrink-0 h-[33%] min-h-[176px] max-h-[300px] w-full overflow-hidden border-b border-divider bg-content1/25 cursor-crosshair touch-none"
      >
        {isZoomed && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              setBrushRange([0, 1])
            }}
            className="absolute top-6 right-1.5 z-20 inline-flex items-center gap-1 rounded-md border border-divider/70 bg-content1/90 px-1.5 py-0.5 text-2xs font-medium text-primary shadow-sm hover:bg-primary/12"
          >
            <LuRotateCcw className="size-3" />
            <span>Reset zoom</span>
          </button>
        )}
        {/* Top Ruler Ticks */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-5 border-b border-divider/40">
          {overviewTicks.map((tick, idx) => (
            <time
              key={tick.ts}
              style={{ left: `${tick.pct}%` }}
              className={`absolute top-0.5 text-2xs leading-none font-mono tabular-nums text-default-400 whitespace-nowrap ${
                idx === overviewTicks.length - 1
                  ? '-translate-x-full pr-1.5'
                  : idx === 0
                    ? 'pl-1.5'
                    : '-translate-x-1/2'
              }`}
            >
              {formatAxisTick(tick.ts, spanMs)}
            </time>
          ))}
        </div>

        {/* Vertical Axis Hairlines */}
        <div className="pointer-events-none absolute inset-x-0 top-5 bottom-[22px]">
          {overviewTicks.slice(1, -1).map((tick) => (
            <div
              key={tick.ts}
              style={{ left: `${tick.pct}%` }}
              className="absolute inset-y-0 w-px bg-divider/35"
            />
          ))}
        </div>

        {/* Home Throughput Bar Chart Underlay */}
        <div
          data-testid="timeline-throughput-underlay"
          className="pointer-events-none absolute inset-x-0 top-[22px] bottom-[22px] px-0.5"
          aria-hidden="true"
        >
          <ThroughputBarStrip
            variant="underlay"
            className="flex h-full w-full items-stretch gap-0.5"
            buckets={throughputSummary.buckets}
            maxBytes={scaledThroughputMax}
            hoveredIndex={hoveredBucketIdx}
          />
        </div>

        {/* High-Concurrency Stacked Active-Connections Curve + New-Connection Burst Ticks */}
        <div
          data-testid="timeline-concurrency-chart"
          className="pointer-events-none absolute inset-x-0 top-[22px] bottom-[22px]"
          aria-hidden="true"
        >
          {concurrencySummary.peakActive > 0 && (
            <>
              <svg
                viewBox={`0 0 ${OVERVIEW_CHART_WIDTH} ${OVERVIEW_CHART_HEIGHT}`}
                preserveAspectRatio="none"
                className="block h-full w-full"
              >
                {overviewPaths.proxyArea && (
                  <>
                    <path d={overviewPaths.proxyArea} fill={ROUTE_COLORS.proxied.svgFill} />
                    <path
                      d={overviewPaths.proxyLine}
                      fill="none"
                      stroke={ROUTE_COLORS.proxied.svgStroke}
                      strokeWidth={1.5}
                      vectorEffect="non-scaling-stroke"
                    />
                  </>
                )}
                {overviewPaths.hasDirect && (
                  <>
                    <path d={overviewPaths.directArea} fill={ROUTE_COLORS.direct.svgFill} />
                    <path
                      d={overviewPaths.directLine}
                      fill="none"
                      stroke={ROUTE_COLORS.direct.svgStroke}
                      strokeWidth={1.5}
                      vectorEffect="non-scaling-stroke"
                    />
                  </>
                )}
                {overviewPaths.hasBlocked && (
                  <>
                    <path d={overviewPaths.blockedArea} fill={ROUTE_COLORS.blocked.svgFill} />
                    <path
                      d={overviewPaths.blockedLine}
                      fill="none"
                      stroke={ROUTE_COLORS.blocked.svgStroke}
                      strokeWidth={1.5}
                      vectorEffect="non-scaling-stroke"
                    />
                  </>
                )}
              </svg>
              <span className="absolute top-1 left-2 rounded bg-background/75 px-1.5 py-px font-mono text-2xs leading-none tabular-nums text-default-500">
                {concurrencySummary.peakActive} peak
              </span>
            </>
          )}
        </div>

        {hoverPct !== null && (
          <div
            style={{ left: `${hoverPct}%` }}
            className="pointer-events-none absolute top-5 bottom-[22px] w-px bg-foreground/25 z-10"
          >
            <span className="absolute top-0.5 left-1 rounded bg-content1/90 px-1 py-px text-2xs leading-none font-mono tabular-nums text-foreground shadow-sm border border-divider/60 whitespace-nowrap">
              {formatAxisTick(startMs + (hoverPct / 100) * spanMs, spanMs)}
            </span>
          </div>
        )}

        {/* Dimmed Unselected Overview Curtains & Brushed Window */}
        {isZoomed && (
          <>
            <div
              style={{ width: `${selStart * 100}%` }}
              className="pointer-events-none absolute top-0 bottom-[22px] left-0 bg-background/60"
            />
            <div
              style={{ width: `${(1 - selEnd) * 100}%` }}
              className="pointer-events-none absolute top-0 bottom-[22px] right-0 bg-background/60"
            />
          </>
        )}
        <div
          style={{ left: `${selStart * 100}%`, width: `${(selEnd - selStart) * 100}%` }}
          onPointerDown={isZoomed ? (e) => beginOverviewDrag(e, 'move') : undefined}
          onPointerMove={isZoomed ? moveOverviewDrag : undefined}
          onPointerUp={isZoomed ? endOverviewDrag : undefined}
          onPointerCancel={isZoomed ? endOverviewDrag : undefined}
          className={`absolute top-0 bottom-[22px] ${
            isZoomed
              ? 'cursor-grab active:cursor-grabbing border-x border-foreground/45 bg-foreground/[0.06]'
              : 'pointer-events-none'
          }`}
        >
          <span
            onPointerDown={(e) => beginOverviewDrag(e, 'left')}
            onPointerMove={moveOverviewDrag}
            onPointerUp={endOverviewDrag}
            onPointerCancel={endOverviewDrag}
            className="pointer-events-auto absolute inset-y-0 -left-1.5 w-3 cursor-ew-resize flex items-start justify-center pt-5"
          >
            {isZoomed && (
              <span className="h-3.5 w-2 rounded-[2px] border border-foreground/60 bg-foreground/80 flex items-center justify-center gap-px">
                <span className="h-2 w-px bg-background" />
                <span className="h-2 w-px bg-background" />
              </span>
            )}
          </span>
          <span
            onPointerDown={(e) => beginOverviewDrag(e, 'right')}
            onPointerMove={moveOverviewDrag}
            onPointerUp={endOverviewDrag}
            onPointerCancel={endOverviewDrag}
            className="pointer-events-auto absolute inset-y-0 -right-1.5 w-3 cursor-ew-resize flex items-start justify-center pt-5"
          >
            {isZoomed && (
              <span className="h-3.5 w-2 rounded-[2px] border border-foreground/60 bg-foreground/80 flex items-center justify-center gap-px">
                <span className="h-2 w-px bg-background" />
                <span className="h-2 w-px bg-background" />
              </span>
            )}
          </span>
        </div>

        {/* Throughput & Concurrency Legend / Hover Readout Strip */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex h-[22px] items-center justify-between gap-2 border-t border-divider/35 bg-content1/45 px-2.5 font-mono text-2xs tabular-nums">
          {hoveredBucket && hoveredConcurrency ? (
            <>
              <div className="flex min-w-0 items-center gap-2 truncate">
                <span className="rounded bg-content2 px-1 py-px font-semibold text-foreground">
                  {formatAxisTick(hoveredBucket.ts, spanMs)}
                </span>
                <span className="text-foreground/85">
                  {hoveredConcurrency.totalActive} active
                  {hoveredConcurrency.startedCount > 0
                    ? ` (+${hoveredConcurrency.startedCount})`
                    : ''}
                </span>
                {serviceBar ? (
                  <span>≈ {calcTraffic(hoveredBucket.downBytes + hoveredBucket.upBytes)}</span>
                ) : (
                  <>
                    <span className="text-emerald-700 dark:text-emerald-400">
                      ↓ {calcTraffic(hoveredBucket.downBytes)}
                    </span>
                    <span className="text-sky-700 dark:text-sky-400">
                      ↑ {calcTraffic(hoveredBucket.upBytes)}
                    </span>
                  </>
                )}
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 text-default-400">
                <span className={ROUTE_COLORS.proxied.textClass}>
                  {hoveredConcurrency.proxyActive}P
                </span>
                <span>·</span>
                <span className={ROUTE_COLORS.direct.textClass}>
                  {hoveredConcurrency.directActive}D
                </span>
                {hoveredConcurrency.blockedActive > 0 && (
                  <>
                    <span>·</span>
                    <span className={ROUTE_COLORS.blocked.textClass}>
                      {hoveredConcurrency.blockedActive}B
                    </span>
                  </>
                )}
              </span>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2.5">
                {serviceBar ? (
                  <span>Transferred {calcTraffic(totalTransferBytes)}</span>
                ) : (
                  <>
                    <span className="text-emerald-700 dark:text-emerald-400">
                      ↓ {calcTraffic(throughputSummary.totalDown)}
                    </span>
                    <span className="text-sky-700 dark:text-sky-400">
                      ↑ {calcTraffic(throughputSummary.totalUp)}
                    </span>
                  </>
                )}
              </div>
              <span className="shrink-0 text-default-500">
                {concurrencySummary.peakActive > 0
                  ? `${concurrencySummary.peakActive} active · Peak ${calcTraffic(throughputSummary.peakBytes)}`
                  : `Peak ${calcTraffic(throughputSummary.peakBytes)}`}
              </span>
            </>
          )}
        </div>
      </div>

      {/* 3. Unified Network Table */}
      <div
        data-activity-list=""
        className="@container flex flex-1 min-h-0 flex-col overflow-hidden"
      >
        {serviceBar?.(visibleRows.flatMap((row) => (row.type === 'item' ? [row.item] : [])))}
        {/* Table Header */}
        <div className="relative h-7 shrink-0 flex items-center gap-2 px-2.5 border-b border-divider/60 bg-content1/50 text-2xs font-medium text-default-500">
          {showServices && (
            <div className="hidden @[580px]:block w-[132px] @[830px]:w-[154px] shrink-0">
              Service
            </div>
          )}
          <div className="flex-1 min-w-0 truncate">
            {showServices && <span className="@[580px]:hidden">Service · </span>}
            {onServiceClick ? 'Domain' : 'Name'}
          </div>
          <div className="w-[86px] @[520px]:w-[120px] shrink-0 truncate">
            {showNext ? 'Observed' : 'Route'}
          </div>
          {showNext && (
            <div className="w-[74px] @[520px]:w-[104px] shrink-0 truncate">Next route</div>
          )}
          <div className="hidden @[760px]:block w-[116px] shrink-0 truncate">App</div>
          <div className="w-[64px] @[520px]:w-[80px] shrink-0 text-right whitespace-nowrap">
            Size
          </div>
          <div className="hidden @[520px]:block w-[48px] shrink-0 text-right whitespace-nowrap">
            Time
          </div>
          {isLoading && (
            <div
              className="loading-bar-track absolute inset-x-0 bottom-0"
              role="status"
              aria-label="Loading activity"
            >
              <div className="loading-bar-indeterminate" />
            </div>
          )}
        </div>

        {/* Table Body */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
          {isLoading && visibleRows.length === 0 ? (
            <div className="overflow-hidden" role="status" aria-label="Loading activity">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex h-[30px] items-center justify-between gap-3 border-b border-divider/35 px-2.5"
                >
                  <span
                    className="skeleton-shimmer h-3 rounded"
                    style={{ width: `${34 + ((idx * 17) % 30)}%` }}
                  />
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="skeleton-shimmer h-4 w-16 rounded" />
                    <span className="skeleton-shimmer h-3 w-12 rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : visibleRows.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-1.5">
              <div className="empty-state-title">No matching activity</div>
              <div className="empty-state-copy mx-auto max-w-[260px]">
                Try clearing filters or widening the time window.
              </div>
            </div>
          ) : (
            (() => {
              let itemStripeIndex = 0
              return visibleRows.map((row) => {
                if (row.type === 'group') {
                  itemStripeIndex = 0
                  const isExpanded = !row.collapsed && row.count > 0
                  return (
                    <button
                      key={`grp-${row.key}`}
                      type="button"
                      data-activity-geosite={row.geoSite}
                      aria-expanded={!row.collapsed}
                      onClick={() => toggleGroup(row.key)}
                      style={{ height: ROW_HEIGHT }}
                      title={`${row.label} (${row.count}) · ${calcTraffic(row.total)}`}
                      className={`w-full px-2.5 flex items-center justify-between gap-2 text-left border-b bg-content1/70 hover:bg-content2/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${
                        isExpanded ? 'border-divider/55' : 'border-divider/45'
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
                        {row.icon || row.iconKind ? (
                          <>
                            <AppIconBadge
                              icon={row.icon}
                              label={row.label}
                              kind={row.iconKind}
                              size="sm"
                            />
                            <span className="flag-emoji truncate text-xs font-semibold text-foreground">
                              {row.label}
                            </span>
                          </>
                        ) : (
                          (() => {
                            const rowFlagCode = row.geoSite ? null : resolveFlagCode(row.label)
                            return (
                              <>
                                {row.geoSite && (
                                  <LuLayers
                                    aria-hidden="true"
                                    className="size-3.5 shrink-0 text-default-500"
                                  />
                                )}
                                {rowFlagCode && (
                                  <span
                                    className={`fi fi-${rowFlagCode} rounded-xs text-2xs shrink-0`}
                                    aria-hidden="true"
                                  />
                                )}
                                <span className="flag-emoji truncate text-xs font-semibold text-foreground">
                                  {rowFlagCode ? stripLeadingFlagEmoji(row.label) : row.label}
                                </span>
                              </>
                            )
                          })()
                        )}
                        <span className="text-2xs font-mono tabular-nums text-default-400 shrink-0">
                          {row.count}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <span className="metric-badge bg-content2 text-default-700 font-mono tabular-nums">
                          {calcTraffic(row.total)}
                        </span>
                        <span
                          aria-hidden="true"
                          className="inline-flex size-5 items-center justify-center rounded text-default-500"
                        >
                          <LuChevronDown
                            className={`size-3.5 transition-transform duration-150 ease-[var(--ease-out)] ${
                              !row.collapsed ? 'rotate-180' : ''
                            }`}
                          />
                        </span>
                      </div>
                    </button>
                  )
                }

                const stripeOdd = itemStripeIndex % 2 === 1
                itemStripeIndex += 1

                const { item } = row
                const duration = formatDurationShort(
                  Math.max(0, (item.isActive ? nowMs : item.endMs) - item.startMs)
                )
                const isSelected = selectedRowId === item.id
                const service = item.service
                const nextRoute = nextRoutes?.get(item.title.toLowerCase().replace(/\.$/, ''))
                const hostTitle = item.title + ' · ' + (item.appLabel || item.subtitle || 'System')

                return (
                  <div
                    key={`row-${row.groupKey ?? 'root'}-${item.id}`}
                    role="group"
                    data-activity-host={item.title}
                    data-activity-process={item.subtitle}
                    onClick={() => handleRowClick(item, undefined, 'details')}
                    className={`w-full min-h-9 py-1 px-2.5 flex items-center gap-2 text-left cursor-pointer border-b border-divider/35 transition-[color,background-color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.995] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${
                      isSelected
                        ? 'bg-primary/[0.10]'
                        : stripeOdd
                          ? 'bg-content1/35 hover:bg-content2/60'
                          : 'bg-background hover:bg-content2/60'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5 @[580px]:flex-row @[580px]:items-center @[580px]:gap-2">
                      {showServices && (
                        <div className="flex min-w-0 items-center @[580px]:w-[132px] @[830px]:w-[154px] @[580px]:shrink-0">
                          {service ? (
                            <button
                              type="button"
                              data-activity-service={service.id}
                              aria-label={'View all ' + service.name + ' activity'}
                              title={
                                service.name +
                                ' · ' +
                                service.evidence +
                                (service.routable ? '' : ' · Excluded from routing')
                              }
                              onClick={(e) => {
                                e.stopPropagation()
                                onServiceClick?.(service)
                              }}
                              className="group/label inline-flex max-w-full items-center gap-1.5 rounded-md min-h-6 pl-0.5 pr-1.5 text-xs font-medium hover:bg-primary/[0.07] hover:text-primary focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                            >
                              <ServiceName service={service} />
                              <LuChevronDown
                                aria-hidden
                                className="size-3 shrink-0 -rotate-90 text-default-400 group-hover/label:text-primary"
                              />
                            </button>
                          ) : (
                            <span className="text-default-400 pl-1" title="Service unknown">
                              —
                            </span>
                          )}
                        </div>
                      )}
                      <button
                        type="button"
                        title={hostTitle}
                        data-activity-details={item.title}
                        onClick={(e) => {
                          e.stopPropagation()
                          handleRowClick(item, undefined, 'details')
                        }}
                        className={`flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden rounded text-left focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${row.grouped ? 'pl-3' : ''}`}
                      >
                        <span className="inline-flex shrink-0 @[760px]:hidden">
                          <AppIconBadge
                            icon={item.appIcon}
                            label={item.appLabel || item.subtitle || 'System'}
                            kind={item.appKind || (!item.subtitle ? 'system' : 'app')}
                            size="xs"
                          />
                        </span>
                        <span
                          className={`truncate text-xs tracking-tight ${item.isActive === false ? 'text-default-500' : 'text-foreground'}`}
                        >
                          {item.title}
                        </span>
                        {serviceBar && service && !service.routable && (
                          <span
                            title={service.evidence}
                            className="hidden @[540px]:inline shrink-0 text-[10px] text-default-500"
                          >
                            View only
                          </span>
                        )}
                      </button>
                    </div>
                    <div
                      title={item.badge || 'DIRECT'}
                      className="w-[86px] @[520px]:w-[120px] shrink-0 flex items-center overflow-hidden"
                    >
                      <RoutePill route={item.badge} isDirect={item.isDirect} />
                    </div>
                    {showNext && (
                      <div
                        title={nextRoute || 'No change'}
                        className="w-[74px] @[520px]:w-[104px] shrink-0 flex items-center overflow-hidden"
                      >
                        {nextRoute ? (
                          <RoutePill route={nextRoute} />
                        ) : (
                          <span className="text-2xs text-default-500">Unchanged</span>
                        )}
                      </div>
                    )}

                    {/* App Column (@[680px]+) */}
                    <div
                      title={item.processPath || item.subtitle || 'System'}
                      className="hidden @[760px]:flex w-[116px] shrink-0 items-center gap-1.5 overflow-hidden text-2xs text-default-500"
                    >
                      <AppIconBadge
                        icon={item.appIcon}
                        label={item.appLabel || item.subtitle || 'System'}
                        kind={item.appKind || (!item.subtitle ? 'system' : 'app')}
                        size="sm"
                      />
                      <span className="truncate">{item.appLabel || item.subtitle || 'System'}</span>
                    </div>

                    {/* Size Column */}
                    <div className="w-[64px] @[520px]:w-[80px] shrink-0 text-right font-mono text-2xs whitespace-nowrap tabular-nums text-foreground/85">
                      {calcTraffic(item.total)}
                    </div>

                    {/* Time / Duration Column (@[520px]+) */}
                    <div className="hidden @[520px]:block w-[48px] shrink-0 text-right font-mono text-2xs whitespace-nowrap tabular-nums text-default-500">
                      {duration}
                    </div>
                  </div>
                )
              })
            })()
          )}
        </div>
      </div>

      {/* 4. DevTools Summary Footer */}
      <footer className="shrink-0 h-6 px-2.5 border-t border-divider bg-content1/50 flex items-center justify-between gap-2 text-2xs font-mono tabular-nums text-default-500">
        <span className="truncate">
          {visibleItemCount} / {allFlatItems.length} connections ·{' '}
          {calcTraffic(visibleTransferBytes)} / {calcTraffic(totalTransferBytes)}
        </span>
        <span className="shrink-0">
          {formatAxisTick(viewStartMs, viewSpanMs)} – {formatAxisTick(viewEndMs, viewSpanMs)}
        </span>
      </footer>
    </section>
  )
}

export default ConnectionTimeline
