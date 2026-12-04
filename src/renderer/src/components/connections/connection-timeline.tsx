import React, { useEffect, useMemo, useRef, useState } from 'react'
import { calcTraffic } from '@renderer/utils/calc'
import dayjs from '@renderer/utils/dayjs'
import { LuChevronDown, LuChevronRight, LuRotateCcw } from 'react-icons/lu'
import { cleanNodeName } from '../../utils/clean-nodes'
import { buildThroughputHistogram, ThroughputBarStrip } from '../base/throughput-bars'
import { formatDurationShort, matchConnectionForFeedItem } from './activity-helpers'

export type TimelineTimeWindow = '1h' | '24h' | '7d' | '30d'

export interface TimelineSpan {
  id: string
  startMs: number
  endMs: number
  isActive?: boolean
  total?: number
  badge?: string
  isDirect?: boolean
}

export interface TimelineItem {
  id: string
  title: string
  subtitle?: string
  total: number
  startMs: number
  endMs: number
  isActive?: boolean
  isHistorical?: boolean
  badge?: string
  isDirect?: boolean
  spans?: TimelineSpan[]
}

export interface TimelineGroup {
  key: string
  label: string
  items: TimelineItem[]
}

interface ConnectionTimelineProps {
  connections?: IMihomoConnectionDetail[]
  items?: TimelineItem[]
  groups?: TimelineGroup[]
  trendData: { timestamp: number; upload: number; download: number }[]
  windowMs: number
  timeWindow?: TimelineTimeWindow
  onChangeTimeWindow?: (window: TimelineTimeWindow) => void
  anchorEnd?: number
  followNow?: boolean
  onChangeAnchor?: (nextAnchor: number, nextFollowNow: boolean) => void
  getConnectionEndMs?: (conn: IMihomoConnectionDetail) => number | undefined
  onSelectConnection?: (conn: IMihomoConnectionDetail, view?: 'details' | 'logs') => void
  onSelectItem?: (
    item: TimelineItem,
    view?: 'details' | 'logs',
    matchedConn?: IMihomoConnectionDetail
  ) => void
}

const ROW_HEIGHT = 28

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

function getTimelineRouteMeta(
  badge?: string,
  isDirect?: boolean
): {
  label: string
  textClass: string
  barClass: string
  overviewClass: string
} {
  const raw = (badge || 'DIRECT').trim()
  const upper = raw.toUpperCase()
  if (isDirect || upper === 'DIRECT') {
    return {
      label: 'Direct',
      textClass: 'text-emerald-600 dark:text-emerald-400',
      barClass: 'bg-emerald-500/80 border-emerald-400/70',
      overviewClass: 'bg-emerald-500/85'
    }
  }
  if (upper === 'REJECT' || upper === 'REJECT-DROP') {
    return {
      label: 'Blocked',
      textClass: 'text-rose-600 dark:text-rose-400',
      barClass: 'bg-rose-500/80 border-rose-400/70',
      overviewClass: 'bg-rose-500/85'
    }
  }
  return {
    label: cleanNodeName(raw) || raw,
    textClass: 'text-sky-600 dark:text-sky-400',
    barClass: 'bg-sky-500/80 border-sky-400/70',
    overviewClass: 'bg-sky-500/85'
  }
}

function formatAxisTick(ts: number, spanMs: number): string {
  if (spanMs <= 3.5 * 60 * 1000) return dayjs(ts).format('HH:mm:ss')
  if (spanMs <= 24 * 60 * 60 * 1000) return dayjs(ts).format('HH:mm')
  return dayjs(ts).format('MMM D')
}

const OVERVIEW_BAND_PITCH = 6

const ConnectionTimeline: React.FC<ConnectionTimelineProps> = ({
  connections,
  items,
  groups,
  trendData = [],
  windowMs,
  anchorEnd: controlledAnchorEnd,
  followNow: controlledFollowNow,
  onChangeAnchor,
  getConnectionEndMs,
  onSelectConnection,
  onSelectItem
}) => {
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => new Set())
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null)
  const [brushRange, setBrushRange] = useState<[number, number]>([0, 1])
  const [hoverPct, setHoverPct] = useState<number | null>(null)
  const [internalAnchorEnd, setInternalAnchorEnd] = useState(() => Date.now())
  const [internalFollowNow, setInternalFollowNow] = useState(true)
  const anchorEnd = controlledAnchorEnd ?? internalAnchorEnd
  const followNow = controlledFollowNow ?? internalFollowNow

  const overviewRef = useRef<HTMLDivElement>(null)
  const dragStateRef = useRef<{
    mode: 'create' | 'move' | 'left' | 'right'
    startX: number
    originRange: [number, number]
    width: number
  } | null>(null)

  useEffect(() => {
    setInternalAnchorEnd(Date.now())
    setInternalFollowNow(true)
    setBrushRange([0, 1])
  }, [windowMs])

  useEffect(() => {
    if (!followNow) return
    const timer = setInterval(() => {
      const now = Date.now()
      setInternalAnchorEnd(now)
      onChangeAnchor?.(now, true)
    }, 5000)
    return () => clearInterval(timer)
  }, [followNow, onChangeAnchor])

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
  const nominalStartMs = effectiveEndMs - windowMs
  const { startMs, endMs, spanMs } = useMemo(
    () =>
      computeDevToolsTimeBounds({
        items: allFlatItems,
        windowStartMs: nominalStartMs,
        windowEndMs: effectiveEndMs,
        autoFit: followNow && windowMs <= 60 * 60 * 1000
      }),
    [allFlatItems, nominalStartMs, effectiveEndMs, followNow, windowMs]
  )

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

  const packedOverviewSpans = useMemo(() => {
    const flatSpans = allFlatItems.slice(0, 96).flatMap((item) =>
      item.spans && item.spans.length > 0
        ? item.spans.map((sp) => ({
            id: sp.id,
            startMs: sp.startMs,
            endMs: sp.endMs,
            badge: sp.badge ?? item.badge,
            isDirect: sp.isDirect ?? item.isDirect
          }))
        : [
            {
              id: item.id,
              startMs: item.startMs,
              endMs: item.endMs,
              badge: item.badge,
              isDirect: item.isDirect
            }
          ]
    )
    return packDevToolsOverviewBands(flatSpans, spanMs, 34)
  }, [allFlatItems, spanMs])

  const throughputSummary = useMemo(
    () =>
      buildThroughputHistogram({
        trendData,
        startMs,
        endMs,
        bucketCount: 24,
        fallbackSpans: allFlatItems
      }),
    [trendData, startMs, endMs, allFlatItems]
  )

  const hoveredBucketIdx =
    hoverPct === null
      ? null
      : Math.min(
          throughputSummary.buckets.length - 1,
          Math.max(0, Math.floor((hoverPct / 100) * throughputSummary.buckets.length))
        )
  const hoveredBucket =
    hoveredBucketIdx !== null ? (throughputSummary.buckets[hoveredBucketIdx] ?? null) : null

  type TimelineRow =
    | {
        type: 'group'
        key: string
        label: string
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
        title="Drag to zoom a time range; double-click to reset"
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
            maxBytes={throughputSummary.maxBytes}
            hoveredIndex={hoveredBucketIdx}
          />
        </div>

        {/* DevTools Greedy-Packed Band Spans */}
        <div
          className="pointer-events-none absolute inset-x-0 top-[22px] bottom-[22px]"
          aria-hidden="true"
        >
          {packedOverviewSpans.map((sp) => {
            const routeMeta = getTimelineRouteMeta(sp.badge, sp.isDirect)
            const pos = computePercentSpan({
              itemStartMs: sp.startMs,
              itemEndMs: sp.endMs,
              viewStartMs: startMs,
              viewEndMs: endMs,
              minWidthPct: 1
            })
            if (!pos.visible) return null
            return (
              <span
                key={`ov-${sp.id}`}
                style={{
                  left: `${pos.leftPct}%`,
                  width: `${pos.widthPct}%`,
                  top: sp.band * OVERVIEW_BAND_PITCH + 3
                }}
                className={`absolute h-[4px] rounded-[1px] ${routeMeta.overviewClass}`}
              />
            )
          })}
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
              ? 'cursor-grab active:cursor-grabbing border-x border-sky-500/80 bg-sky-500/[0.06]'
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
              <span className="h-3.5 w-2 rounded-[2px] border border-sky-500 bg-sky-500/90 flex items-center justify-center gap-px">
                <span className="h-2 w-px bg-white" />
                <span className="h-2 w-px bg-white" />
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
              <span className="h-3.5 w-2 rounded-[2px] border border-sky-500 bg-sky-500/90 flex items-center justify-center gap-px">
                <span className="h-2 w-px bg-white" />
                <span className="h-2 w-px bg-white" />
              </span>
            )}
          </span>
        </div>

        {/* Throughput Legend / Hover Readout Strip (mirrors Home bar diagram footer) */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex h-[22px] items-center justify-between gap-2 border-t border-divider/35 bg-content1/45 px-2 font-mono text-2xs tabular-nums">
          {hoveredBucket ? (
            <>
              <div className="flex min-w-0 items-center gap-2 truncate">
                <span className="rounded bg-content2 px-1 py-px font-semibold text-foreground">
                  {formatAxisTick(hoveredBucket.ts, spanMs)}
                </span>
                <span className="text-emerald-700 dark:text-emerald-400">
                  ↓ {calcTraffic(hoveredBucket.downBytes)}
                </span>
                <span className="text-sky-700 dark:text-sky-400">
                  ↑ {calcTraffic(hoveredBucket.upBytes)}
                </span>
              </div>
              <span className="shrink-0 text-default-500">
                Σ {calcTraffic(hoveredBucket.downBytes + hoveredBucket.upBytes)}
              </span>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2.5">
                <span className="text-emerald-700 dark:text-emerald-400">
                  ↓ {calcTraffic(throughputSummary.totalDown)}
                </span>
                <span className="text-sky-700 dark:text-sky-400">
                  ↑ {calcTraffic(throughputSummary.totalUp)}
                </span>
              </div>
              <span className="shrink-0 text-default-500">
                Peak {calcTraffic(throughputSummary.peakBytes)}
              </span>
            </>
          )}
        </div>
      </div>

      {/* 3. DevTools Structured Network Table */}
      <div className="flex flex-1 min-h-0 flex-col overflow-hidden">
        {/* Table Header */}
        <div
          style={{ height: ROW_HEIGHT }}
          className="shrink-0 flex items-center border-b border-divider bg-content1/55 text-2xs font-medium text-default-500 divide-x divide-divider/45"
        >
          <div className="flex-1 min-w-[120px] px-2 truncate">Name</div>
          <div className="w-[84px] sm:w-[108px] shrink-0 px-2 truncate">Route</div>
          <div className="hidden md:flex w-[96px] shrink-0 px-2 truncate">App</div>
          <div className="w-[78px] sm:w-[86px] shrink-0 px-2 text-right whitespace-nowrap">
            Size
          </div>
          <div className="hidden sm:flex w-[56px] shrink-0 px-2 justify-end whitespace-nowrap">
            Time
          </div>
        </div>

        {/* Table Body */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar divide-y divide-divider/35">
          {visibleRows.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-1.5">
              <div className="empty-state-title">No matching activity</div>
              <div className="empty-state-copy mx-auto max-w-[260px]">
                Try clearing filters or widening the time window.
              </div>
            </div>
          ) : (
            visibleRows.map((row) => {
              if (row.type === 'group') {
                return (
                  <button
                    key={`grp-${row.key}`}
                    type="button"
                    onClick={() => toggleGroup(row.key)}
                    style={{ height: ROW_HEIGHT }}
                    title={`${row.label} (${row.count}) · ${calcTraffic(row.total)}`}
                    className="w-full flex items-center text-left bg-content1/70 hover:bg-content2/60 transition-colors divide-x divide-divider/35"
                  >
                    <div className="flex-1 min-w-[120px] px-2 flex items-center gap-1 overflow-hidden">
                      {row.collapsed ? (
                        <LuChevronRight className="size-3 text-default-400 shrink-0" />
                      ) : (
                        <LuChevronDown className="size-3 text-default-400 shrink-0" />
                      )}
                      <span className="text-primary overflow-hidden whitespace-nowrap truncate font-semibold text-xs">
                        {row.label}
                      </span>
                      <span className="text-2xs font-mono text-default-400 shrink-0">
                        {row.count}
                      </span>
                    </div>
                    <div className="w-[84px] sm:w-[108px] shrink-0 px-2 text-default-400 truncate">
                      —
                    </div>
                    <div className="hidden md:flex w-[96px] shrink-0 px-2 text-default-400 truncate">
                      —
                    </div>
                    <div className="w-[78px] sm:w-[86px] shrink-0 px-2 text-right font-mono text-2xs whitespace-nowrap text-default-600 tabular-nums">
                      {calcTraffic(row.total)}
                    </div>
                    <div className="hidden sm:flex w-[56px] shrink-0 px-2 justify-end font-mono text-2xs whitespace-nowrap text-default-400">
                      —
                    </div>
                  </button>
                )
              }

              const { item } = row
              const routeMeta = getTimelineRouteMeta(item.badge, item.isDirect)
              const duration = formatDurationShort(
                Math.max(0, (item.isActive ? nowMs : item.endMs) - item.startMs)
              )
              const isSelected = selectedRowId === item.id

              return (
                <div
                  key={`row-${row.groupKey ?? 'root'}-${item.id}`}
                  role="button"
                  tabIndex={0}
                  style={{ height: ROW_HEIGHT }}
                  onClick={() => handleRowClick(item, undefined, 'details')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      handleRowClick(item, undefined, 'details')
                    }
                  }}
                  className={`w-full flex items-center text-left cursor-pointer transition-colors divide-x divide-divider/35 ${
                    isSelected
                      ? 'bg-primary/[0.12]'
                      : 'odd:bg-background even:bg-content1/35 hover:bg-content2/60'
                  }`}
                >
                  {/* Name Column */}
                  <div
                    title={`${item.title}${item.subtitle ? ` · ${item.subtitle}` : ''}`}
                    className={`flex-1 min-w-[120px] px-2 flex items-center overflow-hidden ${
                      row.grouped ? 'pl-4' : ''
                    }`}
                  >
                    <span
                      className={`truncate text-xs ${
                        item.isActive === false ? 'text-default-500' : 'font-medium text-foreground'
                      }`}
                    >
                      {item.title}
                    </span>
                  </div>

                  {/* Route Column */}
                  <div
                    title={item.badge || 'DIRECT'}
                    className={`w-[84px] sm:w-[108px] shrink-0 px-2 truncate font-mono text-2xs ${routeMeta.textClass}`}
                  >
                    {routeMeta.label}
                  </div>

                  {/* App Column (md+) */}
                  <div
                    title={item.subtitle || 'System'}
                    className="hidden md:flex w-[96px] shrink-0 px-2 truncate text-2xs text-default-500"
                  >
                    {item.subtitle || 'System'}
                  </div>

                  {/* Size Column */}
                  <div className="w-[78px] sm:w-[86px] shrink-0 px-2 text-right font-mono text-2xs whitespace-nowrap tabular-nums text-foreground/85">
                    {calcTraffic(item.total)}
                  </div>

                  {/* Time / Duration Column (sm+) */}
                  <div className="hidden sm:flex w-[56px] shrink-0 px-2 justify-end font-mono text-2xs whitespace-nowrap tabular-nums text-default-500">
                    {duration}
                  </div>
                </div>
              )
            })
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
