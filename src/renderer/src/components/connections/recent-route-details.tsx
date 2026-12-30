import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { LuChevronRight, LuRoute } from 'react-icons/lu'
import BottomSheet from '../mobile/bottom-sheet'
import type { ServiceMatch } from '../../utils/service-attribution'
import type { RouteSample } from '../../../../shared/trafficUsage'
import { ServiceName } from './service-badge'
import {
  elapsed,
  groupRoutes,
  signalFor,
  reviewInRouting,
  routePurpose,
  laterSetup,
  type RouteGroup
} from './recent-routes'

function duration(ms: number) {
  if (ms === 0) return '<1 ms'
  return ms >= 1000 ? (ms / 1000).toFixed(1) + ' s' : ms + ' ms'
}

function signal(s: RouteSample, zh: boolean) {
  const value = duration(elapsed(s))
  switch (signalFor(s)) {
    case 'waiting':
      return (zh ? '等回包 ≥ ' : 'Wait ≥ ') + value
    case 'lookup':
      return (zh ? '规则匹配慢 · ' : 'Slow lookup · ') + value
    case 'setup':
      return (zh ? '连接慢 · ' : 'Slow setup · ') + value
    case 'dns':
      return zh ? 'DNS 失败' : 'DNS failure'
    case 'tls':
      return zh ? 'TLS 失败' : 'TLS failure'
    case 'timeout':
      return zh ? '连接超时' : 'Timeout'
    case 'refused':
      return zh ? '连接被拒绝' : 'Refused'
    case 'failed':
      return zh ? '连接失败' : 'Failed'
    case 'blocked':
      return zh ? '规则拦截' : 'Blocked'
    case 'retry':
      return zh ? '连接重试' : 'Retried'
    default:
      return value
  }
}

function purpose(s: RouteSample, zh: boolean) {
  const role = routePurpose(s.host)
  return (
    role &&
    (zh
      ? { video: '视频域名', image: '图片域名', static: '静态资源域名' }
      : { video: 'Video host', image: 'Image host', static: 'Static host' })[role]
  )
}

function overview(group: RouteGroup, zh: boolean) {
  const row = group.rows[0]
  const s = row.worst
  const which = purpose(s, zh) || s.host
  const exit = s.node || s.group
  const later = laterSetup(row)
  const kind = signalFor(s)
  if (kind === 'ok')
    return zh
      ? '已记录的连接均在 1.5 秒内建立。页面或视频仍可能加载缓慢。'
      : 'All observed setups took under 1.5 s. Page and playback times are not measured.'
  if (kind === 'waiting') {
    return zh
      ? which + '等待回包至少 ' + duration(s.waitMs) + (s.replied ? '，之后已收到数据。' : '。')
      : which +
          ' waited at least ' +
          duration(s.waitMs) +
          ' for data.' +
          (s.replied ? ' Data arrived later.' : '')
  }
  if (kind === 'setup' || kind === 'lookup') {
    const stage = kind === 'setup' ? (zh ? '建立连接' : 'setup') : zh ? '选路' : 'rule lookup'
    const ms = duration(kind === 'setup' ? s.dial : s.lookup)
    const line = zh
      ? which + (exit ? '走 ' + exit : '') + '，' + stage + '用时 ' + ms + '。'
      : which + (exit ? ' via ' + exit : '') + ' took ' + ms + ' for ' + stage + '.'
    return (
      line +
      (later === undefined
        ? ''
        : zh
          ? '最近一次总耗时 ' + duration(later) + '。'
          : ' Latest total setup time was ' + duration(later) + '.')
    )
  }
  if (kind === 'blocked')
    return zh
      ? '规则拦截了部分连接，可能符合预期。'
      : 'Some connections were blocked by a rule. This may be intentional.'
  const text = which + ' · ' + signal(s, zh)
  if (!s.group) return text
  return text + (zh ? '。命中策略 ' + s.group + '。' : ' · Policy ' + s.group)
}

export function RecentRoutes({
  samples,
  resolve,
  selected,
  query,
  onSelect,
  now
}: {
  samples: RouteSample[]
  resolve: (host: string) => ServiceMatch | undefined
  selected?: ServiceMatch
  query: string
  onSelect: (service: ServiceMatch) => void
  now: number
}) {
  const { i18n } = useTranslation()
  const zh = i18n.language.startsWith('zh')
  const navigate = useNavigate()
  const [openId, setOpenId] = useState<string>()
  const groups = useMemo(
    () =>
      groupRoutes(samples, resolve, now, selected?.id, query).filter(
        (g) => g.service || query || signalFor(g.rows[0].worst) !== 'ok'
      ),
    [samples, resolve, now, selected, query]
  )
  const open = groups.find((group) => group.id === openId)
  useEffect(() => {
    if (openId && !open) setOpenId(undefined)
  }, [open, openId])
  const dismiss = () => setOpenId(undefined)
  const period = zh ? '近 5 分钟' : 'Last 5 min'
  const service = open?.service
  if (!groups.length && !open) return null
  return (
    <>
      <div
        data-recent-routes=""
        className="flex shrink-0 items-center gap-2.5 overflow-x-auto border-b border-divider/60 px-3 py-1 text-xs custom-scrollbar"
      >
        <span className="shrink-0 text-[11px] text-default-500">{period}</span>
        {groups.map((group) => {
          const s = group.rows[0].worst
          return (
            <button
              key={group.id}
              type="button"
              data-route-group={group.id}
              onClick={() => setOpenId(group.id)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-1.5 min-h-9 hover:bg-default-100 focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span className="inline-flex max-w-32 items-center gap-1 truncate font-medium">
                {group.service ? <ServiceName service={group.service} /> : s.host}
              </span>
              <span
                className={
                  signalFor(s) === 'ok' || s.error === 'blocked'
                    ? 'text-default-500'
                    : 'text-amber-700 dark:text-amber-400'
                }
              >
                {signal(s, zh)}
              </span>
              <LuChevronRight className="size-3.5 text-default-400" />
            </button>
          )
        })}
      </div>
      <BottomSheet
        open={!!open}
        onClose={dismiss}
        title={service?.name ?? open?.rows[0].worst.host}
        subtitle={(zh ? '连接诊断 · ' : 'Connection details · ') + period}
        headerAction={
          service &&
          !selected && (
            <button
              type="button"
              className="min-h-8 px-1 text-xs font-medium text-primary"
              onClick={() => {
                dismiss()
                onSelect(service)
              }}
            >
              {zh ? '查看流量' : 'View activity'}
            </button>
          )
        }
      >
        {open && (
          <div data-route-details="" className="text-xs">
            <p className="pb-1 break-words leading-relaxed" data-route-summary="">
              {overview(open, zh)}
            </p>
            {signalFor(open.rows[0].worst) !== 'ok' && (
              <p className="pb-2 text-default-500 leading-relaxed">
                {zh
                  ? '按连接显示，耗时不代表页面加载时间。'
                  : 'Connection timings only. Page load time is not measured.'}
              </p>
            )}
            <div className="divide-y divide-divider/60">
              {open.rows.map(({ key, worst: s, last, count }) => {
                const later = laterSetup({ key, worst: s, last, count }) !== undefined
                const label = purpose(s, zh)
                const path = [s.group, s.node !== s.group ? s.node : ''].filter(Boolean).join(' → ')
                const rule = [s.rule, s.payload].filter(Boolean).join(' · ')
                return (
                  <div key={key} className="py-3 space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="min-w-0 break-all text-[13px] font-semibold">{s.host}</span>
                      <span className="shrink-0 text-[11px] tabular-nums text-default-500">
                        {new Date(s.at).toLocaleTimeString([], { hour12: false })}
                      </span>
                    </div>
                    <div className="flex items-center gap-x-2 gap-y-1 flex-wrap">
                      <span
                        className={
                          signalFor(s) === 'ok' || s.error === 'blocked'
                            ? 'font-medium'
                            : 'font-medium text-amber-700 dark:text-amber-400'
                        }
                      >
                        {signal(s, zh)}
                      </span>
                      {s.replied && (
                        <span className="text-default-500">
                          {zh ? '之后已回包' : 'Data arrived later'}
                        </span>
                      )}
                      {label && <span className="text-default-500">{label}</span>}
                      <span className="text-default-500">
                        {s.network.toUpperCase()}
                        {s.attempts > 1 &&
                          (zh ? ' · 尝试 ' + s.attempts + ' 次' : ' · ' + s.attempts + ' attempts')}
                      </span>
                    </div>
                    {s.error !== 'waiting' && s.error !== 'blocked' && (
                      <p className="text-default-500 tabular-nums">
                        {zh ? '选路 ' : 'Lookup '}
                        {duration(s.lookup)} · {zh ? '建立连接 ' : 'Setup '}
                        {duration(s.dial)}
                      </p>
                    )}
                    <div className="flex items-center gap-2">
                      <div className="flex-1 min-w-0 break-all leading-relaxed">
                        {rule && <div>{rule}</div>}
                        <div className="text-default-500">
                          {path || (zh ? '出口未知' : 'Unknown exit')}
                          {s.group &&
                            !s.node &&
                            s.error &&
                            (zh ? ' · 未确认出口' : ' · Exit unconfirmed')}
                        </div>
                      </div>
                      {s.rule && s.group && (
                        <button
                          type="button"
                          data-inspect-rule=""
                          className="flex shrink-0 items-center gap-1 min-h-9 px-1.5 rounded-lg text-primary font-medium hover:bg-default-100"
                          onClick={() =>
                            navigate(
                              '/routing',
                              reviewInRouting({
                                kind: 'inspect',
                                match: {
                                  host: s.host,
                                  rule: s.rule,
                                  payload: s.payload,
                                  group: s.group
                                }
                              })
                            )
                          }
                        >
                          <LuRoute className="size-3.5" />
                          {zh ? '查看规则' : 'View rule'}
                        </button>
                      )}
                    </div>
                    {count > 1 && (
                      <p className="text-[11px] text-default-500">
                        {zh ? count + ' 条记录' : count + ' observations'}
                        {later && (zh ? ' · 最近一次连接 ' : ' · Latest setup ')}
                        {later && duration(elapsed(last))}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </BottomSheet>
    </>
  )
}
