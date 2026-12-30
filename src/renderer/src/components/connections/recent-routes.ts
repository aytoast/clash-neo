import type { LocalRuleEditor } from '../../../../shared/local-config'
import type { RouteSample } from '../../../../shared/trafficUsage'
import type { ServiceMatch } from '../../utils/service-attribution'
import type { ServiceRouteReview } from './service-activity'

export type ActivityRequest =
  | { kind: 'inspect'; match: RouteMatch }
  | { kind: 'service'; review: ServiceRouteReview }
  | { kind: 'override'; host: string }
  | { kind: 'editor'; ruleValue: string; data: LocalRuleEditor }

// Browser history gets a one-use number, never hostnames, rules or profile data.
let sequence = 0
let pending:
  { key: number; request: ActivityRequest; timer: ReturnType<typeof setTimeout> } | undefined
export function reviewInRouting(request: ActivityRequest) {
  if (pending) clearTimeout(pending.timer)
  const key = ++sequence
  pending = {
    key,
    request,
    timer: setTimeout(() => {
      if (pending?.key === key) pending = undefined
    }, 30000)
  }
  return { state: { activityRequest: key } }
}

export function takeActivityRequest(state: unknown) {
  if (!pending || (state as { activityRequest?: number } | null)?.activityRequest !== pending.key)
    return
  const { request, timer } = pending
  clearTimeout(timer)
  pending = undefined
  return request
}

export function exactHostRule(host: string) {
  const value = host.trim().replace(/\.$/, '')
  if (value.includes(':') && /^[0-9a-f:.]+$/i.test(value))
    return { type: 'IP-CIDR6', payload: value + '/128' }
  if (/^\d+\.\d+\.\d+\.\d+$/.test(value)) return { type: 'IP-CIDR', payload: value + '/32' }
  return { type: 'DOMAIN', payload: /^[a-z\d._-]+$/i.test(value) ? value : '' }
}

export function observedHost(connection: IMihomoConnectionDetail) {
  const { host, sniffHost, destinationIP } = connection.metadata
  return host || sniffHost || destinationIP || ''
}

export function signalFor(s: RouteSample) {
  if (s.error) return s.error
  if (s.lookup + s.dial >= 1500) return s.lookup > s.dial ? 'lookup' : 'setup'
  return s.attempts > 1 ? 'retry' : 'ok'
}

function priority(s: RouteSample) {
  const kind = signalFor(s)
  if (kind === 'ok') return 0
  if (kind === 'blocked') return 1
  if (kind === 'retry') return 2
  return s.error && kind !== 'waiting' ? 4 : 3
}

export const elapsed = (s: RouteSample) => s.waitMs || s.lookup + s.dial
const rank = (a: RouteSample, b: RouteSample) =>
  priority(b) - priority(a) || elapsed(b) - elapsed(a) || b.at - a.at
type RouteRow = { key: string; worst: RouteSample; last: RouteSample; count: number }
export type RouteGroup = { id: string; service?: ServiceMatch; rows: RouteRow[] }

export function groupRoutes(
  samples: RouteSample[],
  resolve: (host: string) => ServiceMatch | undefined,
  now: number,
  serviceId?: string,
  query = ''
): RouteGroup[] {
  const map = new Map<string, { service?: ServiceMatch; rows: Map<string, RouteRow> }>()
  const text = query.toLowerCase().trim()
  for (const s of samples) {
    if (s.at < now - 300000 || s.at > now) continue
    const service = resolve(s.host)
    if (serviceId && service?.id !== serviceId) continue
    if (
      text &&
      ![s.host, service?.name, service?.id, s.group, s.node, s.payload, s.rule].some((value) =>
        value?.toLowerCase().includes(text)
      )
    )
      continue
    const id = service?.id ?? 'host:' + s.host
    let group = map.get(id)
    if (!group) {
      group = { service, rows: new Map() }
      map.set(id, group)
    }
    const key = JSON.stringify([s.host, s.network, s.rule, s.payload, s.group, s.node])
    const row = group.rows.get(key)
    if (!row) group.rows.set(key, { key, worst: s, last: s, count: 1 })
    else {
      row.count++
      if (rank(s, row.worst) < 0) row.worst = s
      if (s.at > row.last.at) row.last = s
    }
  }
  return [...map]
    .map(([id, g]) => ({
      id,
      service: g.service,
      rows: [...g.rows.values()].sort((a, b) => rank(a.worst, b.worst))
    }))
    .sort(
      (a, b) =>
        priority(b.rows[0].worst) - priority(a.rows[0].worst) ||
        b.rows[0].worst.at - a.rows[0].worst.at
    )
}

// Restrict the labels to purpose-specific domain suffixes. Other hosts keep
// their observed name instead of guessing a screen, API or media type.
export function routePurpose(host: string) {
  if (/(?:^|\.)i?douyinvod\.com$/.test(host)) return 'video'
  if (/(?:^|\.)i?douyinpic\.com$/.test(host)) return 'image'
  if (/(?:^|\.)i?douyinstatic\.com$/.test(host)) return 'static'
  return undefined
}

export function laterSetup(row: RouteGroup['rows'][number]) {
  const { last, worst } = row
  return last.at > worst.at && signalFor(last) === 'ok' && !worst.error ? elapsed(last) : undefined
}

export type RouteMatch = Pick<RouteSample, 'host' | 'rule' | 'payload' | 'group'>
const kind = (s: string) => s.replace(/[-_]/g, '').toLowerCase()
export function matchedRule(
  s: RouteMatch,
  r: Pick<IMihomoRulesDetail, 'type' | 'payload' | 'proxy'>
) {
  return (
    !!s.rule &&
    kind(s.rule) === kind(r.type) &&
    (kind(s.rule) === 'match' || s.payload === (r.payload || '')) &&
    s.group === r.proxy
  )
}
