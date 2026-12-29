import React from 'react'
import { formatThroughput, formatTraffic } from '@renderer/utils/format'
import { ROUTE_COLORS, type RouteKind } from '@renderer/utils/route-colors'
import { LuChevronRight } from 'react-icons/lu'

export interface HomeLiveActivityEntry {
  key: string
  host: string
  app: string
  count: number
  routeLabel: string
  routeKind: RouteKind
  speed: number
  total: number
}

export interface HomeLiveActivityState {
  entries: readonly HomeLiveActivityEntry[]
  totalCount: number
  proxyCount: number
  directCount: number
  blockedCount: number
  received: boolean
}

interface HomeActivityCardProps {
  liveActivity: HomeLiveActivityState
  tunEnabled: boolean
  diagnosticBanner: React.ReactNode
  onOpenConnections: () => void
}

export const HomeActivityCard: React.FC<HomeActivityCardProps> = ({
  liveActivity,
  tunEnabled,
  diagnosticBanner,
  onOpenConnections
}) => (
  <section className="disclosure-enter hidden @[540px]:flex flex-1 min-h-0 flex-col overflow-hidden rounded-xl border border-divider/55 bg-content1">
    <div className="relative flex h-8 shrink-0 items-center justify-between gap-2 border-b border-divider/45 bg-content1/55 px-2.5">
      <div className="flex min-w-0 items-center gap-2">
        <span className="text-xs font-medium text-foreground">
          {liveActivity.totalCount > 0 ? `${liveActivity.totalCount} active` : 'Activity'}
        </span>
      </div>
      <button
        type="button"
        onClick={onOpenConnections}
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

    {diagnosticBanner}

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
            return (
              <button
                key={entry.key}
                type="button"
                onClick={onOpenConnections}
                title={`${entry.host}${entry.app ? ` · ${entry.app}` : ''} → ${entry.routeLabel}`}
                className="relative flex h-[30px] w-full items-center gap-2 overflow-hidden border-b border-divider/35 px-2.5 text-left transition-colors odd:bg-background even:bg-content1/35 hover:bg-content2/60"
              >
                {ratio > 0 && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-y-0 left-0 w-full origin-left transition-transform duration-300 ease-[var(--ease-out)] ${routeColors.softBarClass}`}
                    style={{ transform: `scaleX(${ratio})` }}
                  />
                )}
                <div className="relative flex min-w-0 flex-1 items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className={`size-1.5 shrink-0 rounded-full ${routeColors.dotClass} ${
                      entry.speed > 0 ? 'opacity-100' : 'opacity-55'
                    }`}
                  />
                  <span className="truncate text-xs font-medium text-foreground">{entry.host}</span>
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
                  className={`metric-badge relative shrink-0 max-w-[84px] truncate ${routeColors.badgeClass}`}
                >
                  {entry.routeLabel}
                </span>
                <span
                  className={`relative w-[56px] shrink-0 text-right font-mono text-2xs tabular-nums whitespace-nowrap ${
                    entry.speed > 0 ? 'font-medium text-foreground' : 'text-default-500'
                  }`}
                >
                  {entry.speed > 0 ? formatThroughput(entry.speed) : formatTraffic(entry.total)}
                </span>
              </button>
            )
          })
        })()}
      </div>
    ) : (
      <div className="flex flex-1 min-h-[112px] flex-col items-center justify-center gap-1 px-4 text-center">
        <span className="text-xs font-medium text-default-500">No active connections</span>
        <span className="text-2xs text-default-400">Ongoing app traffic appears here live.</span>
      </div>
    )}
  </section>
)
