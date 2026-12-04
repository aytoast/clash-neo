import BasePage from '@renderer/components/base/base-page'
import ConnectionTimeline, {
  type TimelineItem
} from '@renderer/components/connections/connection-timeline'
import {
  getTrafficOverview,
  getTrafficBreakdown,
  clearTrafficUsageData,
  type AggregatedData,
  type DataUsageType
} from '@renderer/utils/dataUsage'
import { Button, Input, Popover, PopoverContent, PopoverTrigger, Tab, Tabs } from '@heroui/react'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { calcTraffic } from '@renderer/utils/calc'
import { CgTrash } from 'react-icons/cg'
import { LuCheck, LuChevronLeft, LuChevronRight, LuListFilter, LuSearch, LuX } from 'react-icons/lu'

export type TrafficTimeRange = '1h' | '24h' | '7d' | '30d'
type TimeRange = TrafficTimeRange

const TIME_RANGES: TimeRange[] = ['1h', '24h', '7d', '30d']
const ALL_DIMENSIONS: DataUsageType[] = ['process', 'host']
const AUTO_REFRESH_INTERVAL_MS = 5000

function getTimeRange(range: TimeRange): { start: number; end: number; bucketSizeMs: number } {
  const end = Date.now()
  const ms: Record<TimeRange, number> = {
    '1h': 60 * 60 * 1000,
    '24h': 24 * 60 * 60 * 1000,
    '7d': 7 * 24 * 60 * 60 * 1000,
    '30d': 30 * 24 * 60 * 60 * 1000
  }
  const bucket: Record<TimeRange, number> = {
    '1h': 60 * 1000,
    '24h': 60 * 60 * 1000,
    '7d': 6 * 60 * 60 * 1000,
    '30d': 24 * 60 * 60 * 1000
  }
  return { start: end - ms[range], end, bucketSizeMs: bucket[range] }
}

function formatBucketLabel(dim: DataUsageType, raw: string): { text: string; isFallback: boolean } {
  if (dim === 'sourceIP' && raw === 'Inner') return { text: 'Inner (Core)', isFallback: true }
  if (dim === 'process' && raw === 'Unknown') return { text: 'Unknown / LAN', isFallback: true }
  if (dim === 'host' && raw === 'Unknown') return { text: 'Unsniffed / Raw IP', isFallback: true }
  if (dim === 'outbound' && (raw === 'DIRECT' || raw === 'REJECT')) {
    return { text: raw, isFallback: true }
  }
  return { text: raw, isFallback: false }
}

interface TrafficPageProps {
  embedded?: boolean
  controlledTimeRange?: TrafficTimeRange
}

const TrafficPage: React.FC<TrafficPageProps> = ({ embedded = false, controlledTimeRange }) => {
  const { t } = useTranslation()
  const [internalTimeRange, setInternalTimeRange] = useState<TimeRange>('24h')
  const timeRange = controlledTimeRange ?? internalTimeRange
  const [groupBy, setGroupBy] = useState<DataUsageType>('process')
  const [pivotFilters, setPivotFilters] = useState<Partial<Record<DataUsageType, string>>>({})

  const [trendData, setTrendData] = useState<
    { timestamp: number; upload: number; download: number }[]
  >([])
  const [totalStats, setTotalStats] = useState({ upload: 0, download: 0, total: 0, count: 0 })

  const [rows, setRows] = useState<AggregatedData[]>([])
  const [search, setSearch] = useState('')

  const [isFilterOpen, setIsFilterOpen] = useState(false)
  const [filterQuery, setFilterQuery] = useState('')
  const [activeFilterDim, setActiveFilterDim] = useState<DataUsageType | null>(null)
  const [dimOptions, setDimOptions] = useState<Partial<Record<DataUsageType, AggregatedData[]>>>({})

  const loadGenerationRef = useRef(0)
  const stateRef = useRef({ groupBy, pivotFilters, timeRange })
  stateRef.current = { groupBy, pivotFilters, timeRange }

  const loadData = useCallback(
    async (
      dim: DataUsageType,
      filters: Partial<Record<DataUsageType, string>>,
      range: TimeRange,
      generation: number,
      isCancelled: () => boolean = () => false
    ) => {
      const { start, end, bucketSizeMs: bms } = getTimeRange(range)
      const [overview, breakdown] = await Promise.all([
        getTrafficOverview(dim, start, end, bms),
        getTrafficBreakdown(dim, filters, start, end)
      ])
      if (isCancelled() || generation !== loadGenerationRef.current) return
      setTrendData(overview.trend)
      setTotalStats(overview.totals)
      setRows(breakdown)
    },
    []
  )

  useEffect(() => {
    const generation = ++loadGenerationRef.current
    let refreshTimer: ReturnType<typeof setTimeout> | null = null
    let cancelled = false
    let refreshing = false

    const clearRefreshTimer = (): void => {
      if (refreshTimer === null) return
      clearTimeout(refreshTimer)
      refreshTimer = null
    }

    const refresh = async (): Promise<void> => {
      if (cancelled || document.hidden || refreshing) return
      refreshing = true
      try {
        const { groupBy: dim, pivotFilters: filters, timeRange: range } = stateRef.current
        await loadData(dim, filters, range, generation, () => cancelled || document.hidden)
      } finally {
        refreshing = false
      }
      if (cancelled || document.hidden || generation !== loadGenerationRef.current) return
      refreshTimer = setTimeout(() => {
        refreshTimer = null
        void refresh()
      }, AUTO_REFRESH_INTERVAL_MS)
    }

    const handleVisibilityChange = (): void => {
      if (document.hidden) clearRefreshTimer()
      else void refresh()
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    void refresh()

    return () => {
      cancelled = true
      clearRefreshTimer()
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [groupBy, pivotFilters, timeRange, loadData])

  const openFilterDim = useCallback(
    async (dim: DataUsageType) => {
      setActiveFilterDim(dim)
      setFilterQuery('')
      const { start, end } = getTimeRange(timeRange)
      const list = await getTrafficBreakdown(dim, {}, start, end)
      setDimOptions((prev) => ({ ...prev, [dim]: list }))
    },
    [timeRange]
  )

  const handleDrillIn = useCallback(
    (label: string) => {
      const nextFilters: Partial<Record<DataUsageType, string>> = {
        ...pivotFilters,
        [groupBy]: label
      }
      const nextRemaining = ALL_DIMENSIONS.filter((d) => !(d in nextFilters))
      setPivotFilters(nextFilters)
      if (nextRemaining.length > 0) {
        setGroupBy(nextRemaining[0])
      }
      setSearch('')
    },
    [pivotFilters, groupBy]
  )

  const handleRemoveFilter = useCallback((dim: DataUsageType) => {
    setPivotFilters((prev) => {
      const next = { ...prev }
      delete next[dim]
      return next
    })
  }, [])

  const handleResetFilters = useCallback(() => {
    setPivotFilters({})
    setSearch('')
  }, [])

  const handleClearAll = useCallback(async () => {
    await clearTrafficUsageData()
    const generation = ++loadGenerationRef.current
    await loadData(groupBy, pivotFilters, timeRange, generation)
  }, [groupBy, pivotFilters, timeRange, loadData])

  const timeRangeLabel: Record<TimeRange, string> = {
    '1h': t('traffic.timeRange.1h'),
    '24h': t('traffic.timeRange.24h'),
    '7d': t('traffic.timeRange.7d'),
    '30d': t('traffic.timeRange.30d')
  }

  const viewLabels: Record<DataUsageType, string> = {
    sourceIP: t('traffic.view.sourceIP'),
    process: t('traffic.view.process'),
    host: t('traffic.view.host'),
    outbound: t('traffic.view.outbound')
  }

  const scopeTotal = useMemo(() => rows.reduce((acc, r) => acc + r.total, 0), [rows])
  const coveragePct = useMemo(() => {
    if (totalStats.total <= 0) return 100
    return Math.min(100, (scopeTotal / totalStats.total) * 100)
  }, [scopeTotal, totalStats.total])

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = q
      ? rows.filter((r) => {
          const formatted = formatBucketLabel(groupBy, r.label).text.toLowerCase()
          return r.label.toLowerCase().includes(q) || formatted.includes(q)
        })
      : [...rows]
    return list.sort((a, b) => (b.lastSeen ?? 0) - (a.lastSeen ?? 0) || b.total - a.total)
  }, [rows, search, groupBy])

  const windowMs = useMemo(() => {
    const map: Record<TimeRange, number> = {
      '1h': 60 * 60 * 1000,
      '24h': 24 * 60 * 60 * 1000,
      '7d': 7 * 24 * 60 * 60 * 1000,
      '30d': 30 * 24 * 60 * 60 * 1000
    }
    return map[timeRange]
  }, [timeRange])

  const timelineItems = useMemo((): TimelineItem[] => {
    const now = Date.now()
    const windowStart = now - windowMs
    return filteredRows.map((row) => {
      const { text } = formatBucketLabel(groupBy, row.label)
      const pct = scopeTotal > 0 ? (row.total / scopeTotal) * 100 : 0
      const startMs =
        row.firstSeen !== undefined ? Math.max(windowStart, row.firstSeen) : windowStart
      const endMs =
        row.lastSeen !== undefined ? Math.min(now, Math.max(startMs, row.lastSeen)) : now
      return {
        id: row.label,
        title: text,
        subtitle: `${row.count} sessions · ${pct.toFixed(1)}%`,
        total: row.total,
        startMs,
        endMs,
        badge: `${calcTraffic(row.download)}↓ ${calcTraffic(row.upload)}↑`,
        isDirect: row.label === 'DIRECT'
      }
    })
  }, [filteredRows, groupBy, scopeTotal, windowMs])

  const filterEntries = Object.entries(pivotFilters) as [DataUsageType, string][]
  const activeFilterCount = filterEntries.length
  const canDrillFurther = ALL_DIMENSIONS.some((d) => d !== groupBy && !(d in pivotFilters))

  const headerControls = (
    <div className="app-nodrag flex items-center gap-2">
      <Tabs
        size="sm"
        selectedKey={timeRange}
        onSelectionChange={(k) => setInternalTimeRange(k as TimeRange)}
      >
        {TIME_RANGES.map((r) => (
          <Tab key={r} title={timeRangeLabel[r]} />
        ))}
      </Tabs>
      <Button
        size="sm"
        variant="light"
        color="danger"
        isIconOnly
        title={t('traffic.clearAll')}
        onPress={handleClearAll}
      >
        <CgTrash className="text-[16px]" />
      </Button>
    </div>
  )

  const bodyContent = (
    <div className="flex flex-col h-full w-full">
      {/* Unified Filter & Group Header */}
      <div className="flex flex-col border-b border-divider bg-background/95">
        <div className="flex items-center justify-between gap-2 px-4 py-2 flex-wrap">
          <div className="inline-flex items-center gap-0.5 p-0.5 rounded-md border border-divider bg-content1 text-xs">
            <span className="px-1.5 text-xs text-default-400">Group:</span>
            {ALL_DIMENSIONS.map((dim) => (
              <button
                key={dim}
                type="button"
                onClick={() => {
                  setGroupBy(dim)
                  setSearch('')
                }}
                className={`px-2 py-0.5 rounded transition-colors ${
                  groupBy === dim
                    ? 'bg-primary text-primary-foreground font-medium'
                    : 'text-default-500 hover:text-foreground'
                }`}
              >
                {viewLabels[dim]}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="hidden md:inline text-xs font-mono text-default-400 mr-1">
              {totalStats.count} sessions · ↑{calcTraffic(totalStats.upload)} · ↓
              {calcTraffic(totalStats.download)} ({coveragePct.toFixed(1)}%)
            </span>
            <Input
              size="sm"
              className="w-48"
              placeholder={t('traffic.search')}
              value={search}
              onValueChange={setSearch}
              startContent={<LuSearch className="text-default-400 text-xs" />}
              isClearable
            />

            {/* Filter Icon + Searchable "Filter by..." Popover */}
            <Popover
              placement="bottom-end"
              isOpen={isFilterOpen}
              onOpenChange={(open) => {
                setIsFilterOpen(open)
                if (!open) {
                  setActiveFilterDim(null)
                  setFilterQuery('')
                }
              }}
            >
              <PopoverTrigger>
                <Button
                  size="sm"
                  isIconOnly
                  variant={activeFilterCount > 0 ? 'flat' : 'light'}
                  color={activeFilterCount > 0 ? 'primary' : 'default'}
                  className="relative"
                  title="Filter"
                  aria-label="Filter"
                >
                  <LuListFilter className="text-base" />
                  {activeFilterCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-primary text-primary-foreground text-2xs font-semibold flex items-center justify-center leading-none">
                      {activeFilterCount}
                    </span>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-72 p-2">
                <div className="w-full flex flex-col gap-2">
                  {activeFilterDim ? (
                    <>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveFilterDim(null)
                            setFilterQuery('')
                          }}
                          className="p-1 rounded hover:bg-default-100 text-default-500 hover:text-foreground"
                        >
                          <LuChevronLeft className="text-sm" />
                        </button>
                        <span className="text-xs font-semibold text-foreground">
                          {viewLabels[activeFilterDim]}
                        </span>
                      </div>
                      <Input
                        size="sm"
                        variant="flat"
                        autoFocus
                        isClearable
                        value={filterQuery}
                        placeholder={`Filter ${viewLabels[activeFilterDim].toLowerCase()}...`}
                        onValueChange={setFilterQuery}
                      />
                      <div className="max-h-60 overflow-y-auto flex flex-col gap-0.5">
                        {(dimOptions[activeFilterDim] ?? [])
                          .filter((opt) => {
                            if (!filterQuery.trim()) return true
                            const q = filterQuery.toLowerCase()
                            const text = formatBucketLabel(
                              activeFilterDim,
                              opt.label
                            ).text.toLowerCase()
                            return opt.label.toLowerCase().includes(q) || text.includes(q)
                          })
                          .map((opt) => {
                            const selected = pivotFilters[activeFilterDim] === opt.label
                            const { text } = formatBucketLabel(activeFilterDim, opt.label)
                            return (
                              <button
                                key={opt.label}
                                type="button"
                                onClick={() => {
                                  setPivotFilters((prev) => {
                                    const next = { ...prev }
                                    if (selected) delete next[activeFilterDim]
                                    else next[activeFilterDim] = opt.label
                                    return next
                                  })
                                }}
                                className={`flex items-center justify-between px-2 py-1.5 rounded-md text-xs transition-colors ${
                                  selected
                                    ? 'bg-primary/10 text-primary font-medium'
                                    : 'hover:bg-default-100 text-foreground'
                                }`}
                              >
                                <span className="truncate">{text}</span>
                                <span className="flex items-center gap-1.5 shrink-0 ml-2">
                                  <span className="font-mono text-2xs text-default-400">
                                    {calcTraffic(opt.total)}
                                  </span>
                                  {selected && <LuCheck className="text-xs text-primary" />}
                                </span>
                              </button>
                            )
                          })}
                      </div>
                    </>
                  ) : (
                    <>
                      <Input
                        size="sm"
                        variant="flat"
                        autoFocus
                        isClearable
                        value={filterQuery}
                        placeholder="Filter by..."
                        onValueChange={setFilterQuery}
                      />
                      <div className="flex flex-col gap-0.5">
                        {ALL_DIMENSIONS.filter((dim) =>
                          !filterQuery.trim()
                            ? true
                            : viewLabels[dim].toLowerCase().includes(filterQuery.toLowerCase())
                        ).map((dim) => {
                          const currentVal = pivotFilters[dim]
                          const currentText = currentVal
                            ? formatBucketLabel(dim, currentVal).text
                            : 'All'
                          return (
                            <button
                              key={dim}
                              type="button"
                              onClick={() => void openFilterDim(dim)}
                              className="flex items-center justify-between px-2 py-1.5 rounded-md text-xs hover:bg-default-100 transition-colors"
                            >
                              <span className="font-medium text-foreground">{viewLabels[dim]}</span>
                              <span className="flex items-center gap-1 text-default-400 max-w-[140px]">
                                <span className="truncate">{currentText}</span>
                                <LuChevronRight className="text-xs shrink-0" />
                              </span>
                            </button>
                          )
                        })}
                      </div>
                      {activeFilterCount > 0 && (
                        <div className="pt-1 border-t border-divider flex justify-end">
                          <button
                            type="button"
                            onClick={handleResetFilters}
                            className="text-xs text-default-500 hover:text-foreground px-2 py-0.5"
                          >
                            Reset filters
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </PopoverContent>
            </Popover>
          </div>
        </div>

        {/* Active Filter Breadcrumbs */}
        {activeFilterCount > 0 && (
          <div className="flex items-center gap-1.5 border-b border-divider/60 bg-content1/50 px-4 py-2 flex-wrap">
            {filterEntries.map(([dim, val]) => {
              const { text } = formatBucketLabel(dim, val)
              return (
                <button
                  key={dim}
                  type="button"
                  onClick={() => handleRemoveFilter(dim)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-primary/10 text-primary text-xs font-medium hover:bg-primary/20"
                >
                  <span className="opacity-70">{viewLabels[dim]}:</span>
                  <span className="max-w-[180px] truncate">{text}</span>
                  <LuX className="text-xs" />
                </button>
              )
            })}
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-xs text-default-400 hover:text-foreground underline ml-1"
            >
              Reset
            </button>
          </div>
        )}

        {/* Notion-style Timeline with Vertical Bar Chart Underlay */}
        <div className="flex-1 min-h-0">
          <ConnectionTimeline
            items={timelineItems}
            trendData={trendData}
            windowMs={windowMs}
            onSelectItem={(item) => {
              if (canDrillFurther && pivotFilters[groupBy] !== item.id) {
                handleDrillIn(item.id)
              }
            }}
          />
        </div>
      </div>
    </div>
  )

  if (embedded) {
    return bodyContent
  }

  return (
    <BasePage title={t('sider.cards.traffic')} header={headerControls}>
      {bodyContent}
    </BasePage>
  )
}

export default TrafficPage
