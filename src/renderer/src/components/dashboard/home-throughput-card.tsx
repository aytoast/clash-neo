import React from 'react'
import {
  ThroughputBarStrip,
  type ThroughputBarBucket
} from '@renderer/components/base/throughput-bars'
import { formatThroughput, formatTraffic } from '@renderer/utils/format'
import { LuChevronRight } from 'react-icons/lu'

interface HomeThroughputCardProps {
  buckets: readonly ThroughputBarBucket[]
  maxMinuteBytes: number
  peakMinuteBytes: number
  hoveredBucketIndex: number | null
  hoveredBucket: { minuteTs: number; downBytes: number; upBytes: number } | null
  latestRate: { down: number; up: number }
  sessionTraffic: { download: number; upload: number }
  formatMinuteLabel: (ts: number) => string
  onHoverIndex: (index: number | null) => void
  onOpenConnections: () => void
}

export const HomeThroughputCard: React.FC<HomeThroughputCardProps> = ({
  buckets,
  maxMinuteBytes,
  peakMinuteBytes,
  hoveredBucketIndex,
  hoveredBucket,
  latestRate,
  sessionTraffic,
  formatMinuteLabel,
  onHoverIndex,
  onOpenConnections
}) => (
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
              onClick={onOpenConnections}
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
        buckets={buckets}
        maxBytes={maxMinuteBytes}
        hoveredIndex={hoveredBucketIndex}
        onHoverIndex={onHoverIndex}
        onActivateBucket={onOpenConnections}
        getBucketAriaLabel={(b) =>
          `${formatMinuteLabel(b.ts)}: download ${formatTraffic(b.downBytes)}, upload ${formatTraffic(b.upBytes)}`
        }
      />
      <button
        type="button"
        onClick={onOpenConnections}
        className="flex w-full shrink-0 items-center justify-between gap-2 font-mono text-2xs tabular-nums text-default-500 transition-colors hover:text-foreground"
      >
        <span className="truncate whitespace-nowrap">
          ↓ {formatTraffic(sessionTraffic.download)} · ↑ {formatTraffic(sessionTraffic.upload)}
        </span>
        <span className="shrink-0 whitespace-nowrap">Peak {formatTraffic(peakMinuteBytes)}/m</span>
      </button>
    </div>
  </section>
)
