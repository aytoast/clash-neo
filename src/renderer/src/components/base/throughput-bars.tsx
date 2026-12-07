import React, { useEffect, useRef, useState } from 'react'

export interface ThroughputBarBucket {
  ts: number
  downBytes: number
  upBytes: number
}

export interface ThroughputHistogramSummary {
  buckets: ThroughputBarBucket[]
  maxBytes: number
  peakBytes: number
  totalDown: number
  totalUp: number
}

export function buildThroughputHistogram(params: {
  trendData: readonly { timestamp: number; upload: number; download: number }[]
  startMs: number
  endMs: number
  bucketCount?: number
  sourceBucketMs?: number
  fallbackSpans?: readonly { startMs: number; endMs: number; total: number }[]
}): ThroughputHistogramSummary {
  const { trendData, startMs, endMs, bucketCount = 24, sourceBucketMs, fallbackSpans } = params
  const spanMs = Math.max(1, endMs - startMs)
  const stepMs = spanMs / bucketCount

  const buckets: ThroughputBarBucket[] = Array.from({ length: bucketCount }, (_, idx) => ({
    ts: Math.round(startMs + idx * stepMs),
    downBytes: 0,
    upBytes: 0
  }))

  let hasTrendTraffic = false
  for (const pt of trendData) {
    const down = Math.max(0, pt.download || 0)
    const up = Math.max(0, pt.upload || 0)
    if (down === 0 && up === 0) continue

    if (sourceBucketMs && sourceBucketMs > stepMs) {
      const ptStart = pt.timestamp
      const ptEnd = pt.timestamp + sourceBucketMs
      if (ptEnd < startMs || ptStart > endMs) continue
      const clampedStart = Math.max(startMs, ptStart)
      const clampedEnd = Math.min(endMs - 1, Math.max(clampedStart, ptEnd - 1))
      const firstIdx = Math.min(
        bucketCount - 1,
        Math.max(0, Math.floor(((clampedStart - startMs) / spanMs) * bucketCount))
      )
      const lastIdx = Math.min(
        bucketCount - 1,
        Math.max(firstIdx, Math.floor(((clampedEnd - startMs) / spanMs) * bucketCount))
      )
      const sliceCount = lastIdx - firstIdx + 1
      hasTrendTraffic = true
      for (let i = firstIdx; i <= lastIdx; i++) {
        buckets[i].downBytes += down / sliceCount
        buckets[i].upBytes += up / sliceCount
      }
      continue
    }

    if (pt.timestamp < startMs || pt.timestamp > endMs) continue
    const idx = Math.min(
      bucketCount - 1,
      Math.max(0, Math.floor(((pt.timestamp - startMs) / spanMs) * bucketCount))
    )
    hasTrendTraffic = true
    buckets[idx].downBytes += down
    buckets[idx].upBytes += up
  }

  if (!hasTrendTraffic && fallbackSpans && fallbackSpans.length > 0) {
    for (const sp of fallbackSpans) {
      if (sp.endMs < startMs || sp.startMs > endMs || sp.total <= 0) continue
      const clampedStart = Math.max(startMs, sp.startMs)
      const clampedEnd = Math.min(endMs, Math.max(clampedStart, sp.endMs))
      const firstIdx = Math.min(
        bucketCount - 1,
        Math.max(0, Math.floor(((clampedStart - startMs) / spanMs) * bucketCount))
      )
      const lastIdx = Math.min(
        bucketCount - 1,
        Math.max(firstIdx, Math.floor(((clampedEnd - startMs) / spanMs) * bucketCount))
      )
      const sliceCount = lastIdx - firstIdx + 1
      const perBucket = sp.total / sliceCount
      for (let i = firstIdx; i <= lastIdx; i++) {
        buckets[i].downBytes += perBucket
      }
    }
  }

  let peakBytes = 0
  let maxSideBytes = 0
  let totalDown = 0
  let totalUp = 0
  for (const b of buckets) {
    totalDown += b.downBytes
    totalUp += b.upBytes
    const combined = b.downBytes + b.upBytes
    if (combined > peakBytes) peakBytes = combined
    if (b.downBytes > maxSideBytes) maxSideBytes = b.downBytes
    if (b.upBytes > maxSideBytes) maxSideBytes = b.upBytes
  }

  return {
    buckets,
    maxBytes: Math.max(1, maxSideBytes),
    peakBytes,
    totalDown,
    totalUp
  }
}

export function niceScaleCeiling(peak: number, floor: number = 1024): number {
  if (peak <= floor) return floor
  const safe = peak
  const exp = Math.pow(10, Math.floor(Math.log10(safe)))
  const norm = safe / exp
  const steps = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
  const step = steps.find((s) => s >= norm) ?? 10
  return step * exp
}

export function computeSplitBarHeights(
  downBytes: number,
  upBytes: number,
  maxBytes: number
): { downPct: number; upPct: number; touchesMiddle: boolean } {
  const safeMax = Math.max(1, maxBytes)
  const rawDownPct = downBytes > 0 ? Math.max((downBytes / safeMax) * 100, 9) : 0
  const rawUpPct = upBytes > 0 ? Math.max((upBytes / safeMax) * 100, 9) : 0
  const overflowScale =
    rawDownPct > 0 && rawUpPct > 0 && rawDownPct + rawUpPct > 100
      ? 100 / (rawDownPct + rawUpPct)
      : 1
  const downPct = rawDownPct * overflowScale
  const upPct = rawUpPct * overflowScale
  const touchesMiddle = downPct > 0 && upPct > 0 && downPct + upPct >= 99.5
  return { downPct, upPct, touchesMiddle }
}

interface ThroughputBarStripProps {
  buckets: readonly ThroughputBarBucket[]
  maxBytes: number
  hoveredIndex: number | null
  variant?: 'card' | 'underlay'
  className?: string
  ariaLabel?: string
  onHoverIndex?: (index: number | null) => void
  onActivateBucket?: () => void
  getBucketAriaLabel?: (bucket: ThroughputBarBucket) => string
}

/** Shared emerald-download / sky-upload split bar histogram used in Home card and Activity underlay. */
export const ThroughputBarStrip: React.FC<ThroughputBarStripProps> = ({
  buckets,
  maxBytes,
  hoveredIndex,
  variant = 'card',
  className = 'flex h-24 w-full items-stretch gap-0.5',
  ariaLabel = 'Throughput histogram',
  onHoverIndex,
  onActivateBucket,
  getBucketAriaLabel
}) => {
  const isUnderlay = variant === 'underlay'
  const containerRef = useRef<HTMLDivElement>(null)
  const [containerWidth, setContainerWidth] = useState(0)

  useEffect(() => {
    if (isUnderlay || typeof ResizeObserver === 'undefined') return
    const el = containerRef.current
    if (!el) return
    const update = (): void => setContainerWidth(el.clientWidth)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [isUnderlay])

  const TARGET_BAR_PITCH_PX = 8
  const visibleCount =
    !isUnderlay && containerWidth > 0
      ? Math.max(
          12,
          Math.min(buckets.length, Math.floor((containerWidth + 2) / TARGET_BAR_PITCH_PX))
        )
      : buckets.length
  const sliceOffset = buckets.length - visibleCount
  const visibleBuckets = sliceOffset > 0 ? buckets.slice(sliceOffset) : buckets

  return (
    <div
      ref={containerRef}
      className={className}
      aria-label={ariaLabel}
      onMouseLeave={onHoverIndex ? () => onHoverIndex(null) : undefined}
    >
      {visibleBuckets.map((bucket, localIdx) => {
        const idx = sliceOffset + localIdx
        const { downPct, upPct, touchesMiddle } = computeSplitBarHeights(
          bucket.downBytes,
          bucket.upBytes,
          maxBytes
        )
        const isHovered = hoveredIndex === idx
        const isDimmed = !isUnderlay && hoveredIndex !== null && !isHovered

        const slotClass = isUnderlay
          ? `flex h-full flex-1 flex-col justify-between overflow-hidden rounded-[3px] transition-colors duration-150 ${
              isHovered ? 'bg-content3/30' : 'bg-transparent'
            }`
          : `flex h-full flex-1 cursor-pointer flex-col justify-between overflow-hidden rounded-[4px] transition-[opacity,background-color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary ${
              isHovered
                ? 'bg-content3/80 ring-1 ring-inset ring-foreground/25 opacity-100'
                : isDimmed
                  ? 'bg-content2/55 opacity-40'
                  : 'bg-content2/55 hover:bg-content2'
            }`

        const downBarClass = isUnderlay
          ? isHovered
            ? 'bg-emerald-500/35'
            : 'bg-emerald-500/20'
          : isHovered
            ? 'bg-emerald-500'
            : 'bg-emerald-500/85'

        const upBarClass = isUnderlay
          ? isHovered
            ? 'bg-sky-500/35'
            : 'bg-sky-500/20'
          : isHovered
            ? 'bg-sky-500'
            : 'bg-sky-500/85'

        const interactiveProps =
          !isUnderlay && onHoverIndex
            ? {
                role: 'button' as const,
                tabIndex: 0,
                'aria-label': getBucketAriaLabel ? getBucketAriaLabel(bucket) : undefined,
                'data-hovered': isHovered ? 'true' : undefined,
                onMouseEnter: () => onHoverIndex(idx),
                onFocus: () => onHoverIndex(idx),
                onBlur: () => onHoverIndex(hoveredIndex === idx ? null : hoveredIndex),
                onClick: onActivateBucket,
                onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => {
                  if (onActivateBucket && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault()
                    onActivateBucket()
                  }
                }
              }
            : {}

        return (
          <div key={bucket.ts} className={slotClass} {...interactiveProps}>
            {downPct > 0 ? (
              <div
                className={`w-full shrink-0 transition-[height,background-color] duration-200 ease-out ${downBarClass} ${
                  touchesMiddle ? 'rounded-t-[3px] rounded-b-none' : 'rounded-[3px]'
                }`}
                style={{ height: `${downPct}%` }}
              />
            ) : (
              <span aria-hidden="true" />
            )}
            {upPct > 0 ? (
              <div
                className={`w-full shrink-0 transition-[height,background-color] duration-200 ease-out ${upBarClass} ${
                  touchesMiddle ? 'rounded-b-[3px] rounded-t-none' : 'rounded-[3px]'
                }`}
                style={{ height: `${upPct}%` }}
              />
            ) : downPct > 0 || isUnderlay ? (
              <span aria-hidden="true" />
            ) : (
              <div className="h-[2px] w-full rounded-full bg-divider/50" />
            )}
          </div>
        )
      })}
    </div>
  )
}
