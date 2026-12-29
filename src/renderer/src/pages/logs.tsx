import BasePage from '@renderer/components/base/base-page'
import { clearLogs, readLogs, subscribeLogs } from '@renderer/components/logs/session-logs'
import LogItem from '@renderer/components/logs/log-item'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, useReducedMotion } from 'motion/react'
import { Input } from '@renderer/components/ui/input'
import { LuX } from 'react-icons/lu'
import { Virtuoso, VirtuosoHandle } from 'react-virtuoso'
import { IoLocationSharp } from 'react-icons/io5'
import { CgTrash } from 'react-icons/cg'
import { useTranslation } from 'react-i18next'
import { includesIgnoreCase } from '@renderer/utils/includes'

const LOGS_FILTER_KEY = 'logs-filter'
const LOGS_LEVEL_FILTER_KEY = 'logs-level-filter'
const LOG_RENDER_INTERVAL_MS = 100
const logLevelOrder: Record<LogLevel, number> = {
  silent: 0,
  error: 1,
  warning: 2,
  info: 3,
  debug: 4
}

interface LogsProps {
  embedded?: boolean
}

const Logs: React.FC<LogsProps> = ({ embedded = false }: LogsProps) => {
  const { t } = useTranslation()
  const reducedMotion = useReducedMotion()
  const navigate = useNavigate()
  const [logs, setLogs] = useState(readLogs)
  const [filter, setFilter] = useState(() => {
    return localStorage.getItem(LOGS_FILTER_KEY) || ''
  })
  const [levelFilter, setLevelFilter] = useState<LogLevel>(() => {
    const savedLevel = localStorage.getItem(LOGS_LEVEL_FILTER_KEY)
    return savedLevel && savedLevel in logLevelOrder ? (savedLevel as LogLevel) : 'debug'
  })
  const [trace, setTrace] = useState(true)

  const virtuosoRef = useRef<VirtuosoHandle>(null)

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      return (
        logLevelOrder[log.type] <= logLevelOrder[levelFilter] &&
        (filter === '' ||
          includesIgnoreCase(log.payload, filter) ||
          includesIgnoreCase(log.type, filter))
      )
    })
  }, [logs, filter, levelFilter])

  useEffect(() => {
    localStorage.setItem(LOGS_FILTER_KEY, filter)
  }, [filter])

  useEffect(() => {
    localStorage.setItem(LOGS_LEVEL_FILTER_KEY, levelFilter)
  }, [levelFilter])

  useEffect(() => {
    let renderTimer: ReturnType<typeof setTimeout> | null = null

    const unsubscribe = subscribeLogs(() => {
      if (renderTimer !== null) return
      renderTimer = setTimeout(() => {
        renderTimer = null
        setLogs(readLogs())
      }, LOG_RENDER_INTERVAL_MS)
    })

    return (): void => {
      unsubscribe()
      if (renderTimer !== null) {
        clearTimeout(renderTimer)
      }
    }
  }, [])

  const headerControls = (
    <div className="flex items-center gap-1.5 app-nodrag">
      <div className="inline-flex items-center gap-0.5 p-0.5 rounded-md border border-divider bg-content1/80 text-xs">
        {(['error', 'warning', 'info', 'debug'] as const).map((lvl) => (
          <button
            key={lvl}
            type="button"
            onClick={() => setLevelFilter(lvl)}
            className={`relative px-2 py-0.5 rounded-sm transition-[color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97] capitalize ${
              levelFilter === lvl
                ? 'text-primary font-semibold'
                : 'text-default-500 hover:text-foreground hover:bg-content2/50 font-medium'
            }`}
          >
            {levelFilter === lvl && (
              <motion.span
                layoutId="logs-level-pill"
                transition={
                  reducedMotion ? { duration: 0 } : { type: 'spring', duration: 0.25, bounce: 0.12 }
                }
                className="absolute inset-0 rounded-sm bg-primary/15 -z-0"
              />
            )}
            <span className="relative z-10">{t(`mihomo.${lvl}`)}</span>
          </button>
        ))}
      </div>
      <div className="w-[1px] h-3.5 bg-divider/60 mx-0.5 shrink-0" />
      <button
        type="button"
        title={t('logs.autoScroll')}
        aria-label={t('logs.autoScroll')}
        onClick={() => setTrace((prev) => !prev)}
        className={`h-7 w-7 inline-flex items-center justify-center rounded-md transition-colors ${
          trace
            ? 'bg-primary/15 text-primary'
            : 'text-default-500 hover:text-foreground hover:bg-default-200/50'
        }`}
      >
        <IoLocationSharp className="text-sm" />
      </button>
      <button
        type="button"
        title={t('logs.clear')}
        aria-label={t('logs.clear')}
        onClick={clearLogs}
        className="h-7 w-7 inline-flex items-center justify-center rounded-md text-danger hover:bg-danger/10 transition-colors"
      >
        <CgTrash className="text-base" />
      </button>
    </div>
  )

  const bodyContent = (
    <div className="flex flex-col h-full w-full">
      <div className="sticky top-0 z-30 bg-background/95 backdrop-blur-sm border-b border-divider shrink-0">
        <div className="w-full flex flex-wrap px-4 py-2 min-h-[40px] items-center justify-between gap-2">
          <div className="relative min-w-[160px] flex-1 max-w-sm">
            <Input
              value={filter}
              placeholder={t('logs.filter')}
              aria-label={t('logs.filter')}
              className="h-7 border-divider bg-content1/60 pr-7 text-xs shadow-none"
              onChange={(e) => setFilter(e.target.value)}
            />
            {filter && (
              <button
                type="button"
                aria-label="Clear filter"
                onClick={() => setFilter('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-default-400 hover:bg-content2 hover:text-foreground"
              >
                <LuX className="size-3.5" />
              </button>
            )}
          </div>
          {headerControls}
        </div>
      </div>
      <div className="flex-1 min-h-0">
        <Virtuoso
          ref={virtuosoRef}
          data={filteredLogs}
          initialTopMostItemIndex={filteredLogs.length - 1}
          followOutput={trace}
          itemContent={(i, log) => (
            <LogItem index={i} time={log.time} type={log.type} payload={log.payload} />
          )}
        />
      </div>
    </div>
  )

  if (embedded) {
    return bodyContent
  }

  return (
    <BasePage
      title={t('logs.title')}
      breadcrumb={{ parentLabel: 'Settings', onBack: () => navigate('/settings?tab=about') }}
    >
      {bodyContent}
    </BasePage>
  )
}

export default Logs
