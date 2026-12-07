import BasePage from '@renderer/components/base/base-page'
import LogItem from '@renderer/components/logs/log-item'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, useReducedMotion } from 'motion/react'
import { Input } from '@heroui/react'
import { Virtuoso, VirtuosoHandle } from 'react-virtuoso'
import { IoLocationSharp } from 'react-icons/io5'
import { CgTrash } from 'react-icons/cg'
import { useTranslation } from 'react-i18next'
import { includesIgnoreCase } from '@renderer/utils/includes'

const LOGS_FILTER_KEY = 'logs-filter'
const LOGS_LEVEL_FILTER_KEY = 'logs-level-filter'
const MAX_CACHED_LOGS = 500
const LOG_RENDER_INTERVAL_MS = 100
const logLevelOrder: Record<LogLevel, number> = {
  silent: 0,
  error: 1,
  warning: 2,
  info: 3,
  debug: 4
}

const cachedLogs: {
  log: IMihomoLogInfo[]
  trigger: ((i: IMihomoLogInfo[]) => void) | null
  clean: () => void
} = {
  log: [],
  trigger: null,
  clean(): void {
    this.log = []
    if (this.trigger !== null) {
      this.trigger(this.log)
    }
  }
}

const onLog = (_e: unknown, ...args: unknown[]): void => {
  const log = args[0] as IMihomoLogInfo
  log.time = new Date().toLocaleString()
  cachedLogs.log.push(log)
  if (cachedLogs.log.length > MAX_CACHED_LOGS) {
    cachedLogs.log.splice(0, cachedLogs.log.length - MAX_CACHED_LOGS)
  }
  cachedLogs.trigger?.(cachedLogs.log)
}

// Keep streaming while this page is hidden so returning users can see intervening logs.
// The session cache is bounded by MAX_CACHED_LOGS, so stopping on unmount hurts UX
// without providing meaningful memory savings.
const unsubscribeLogs = window.electron.ipcRenderer.on('mihomoLogs', onLog)

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    unsubscribeLogs()
  })
}

interface LogsProps {
  embedded?: boolean
}

const Logs: React.FC<LogsProps> = ({ embedded = false }: LogsProps) => {
  const { t } = useTranslation()
  const reducedMotion = useReducedMotion()
  const navigate = useNavigate()
  const [logs, setLogs] = useState<IMihomoLogInfo[]>(cachedLogs.log)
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
    const old = cachedLogs.trigger
    let renderTimer: ReturnType<typeof setTimeout> | null = null

    cachedLogs.trigger = (): void => {
      if (renderTimer !== null) return
      renderTimer = setTimeout(() => {
        renderTimer = null
        setLogs([...cachedLogs.log])
      }, LOG_RENDER_INTERVAL_MS)
    }

    return (): void => {
      cachedLogs.trigger = old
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
        onClick={() => cachedLogs.clean()}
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
          <Input
            size="sm"
            value={filter}
            placeholder={t('logs.filter')}
            isClearable
            className="min-w-[160px] flex-1 max-w-sm"
            classNames={{
              inputWrapper: 'h-7 min-h-7 bg-content1/60 border border-divider shadow-none'
            }}
            onValueChange={setFilter}
          />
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
