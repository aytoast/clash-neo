import { useMemo, useState } from 'react'
import { LuArrowLeft, LuRoute, LuUndo2 } from 'react-icons/lu'
import { Button } from '@renderer/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@renderer/components/ui/dialog'
import { useGroups } from '@renderer/hooks/use-groups'
import { useOverrideConfig } from '@renderer/hooks/use-override-config'
import { useProfileProxies } from '@renderer/hooks/use-profile-proxies'
import { useRules } from '@renderer/hooks/use-rules'
import { cleanNodeName } from '@renderer/utils/clean-nodes'
import { normalizeGeoSiteHost } from '@renderer/utils/geosite'
import * as ipc from '@renderer/utils/ipc'
import type { RepairStatus, RouteHealth } from '../../../../shared/service-health'
import type { ServiceMatch } from '../../utils/service-attribution'
import { buildRoutingTargets } from '../rules/rule-filters'
import RoutePill from '../base/route-pill'
import type { ActivityTimelineItem } from './activity-helpers'
import { ServiceName } from './service-badge'
import { saveServiceRoute, type ServiceRouteChange } from './service-routing'

interface Host {
  domain: string
  routable: boolean
  evidence: string
  routes: Set<string>
  diagnosticOnly?: boolean
}

export function serviceHosts(items: ActivityTimelineItem[]) {
  const hosts = new Map<string, Host>()
  for (const item of items) {
    if (!item.service) continue
    const domain = normalizeGeoSiteHost(item.title) || item.title
    const host = hosts.get(domain) ?? {
      domain,
      routable: item.service.routable,
      evidence: item.service.evidence,
      routes: new Set<string>()
    }
    if (!item.service.routable) {
      host.routable = false
      host.evidence = item.service.evidence
    }
    host.routes.add(item.isDirect ? 'DIRECT' : item.badge || 'DIRECT')
    hosts.set(domain, host)
  }
  return Array.from(hosts.values()).sort(
    (a, b) => Number(b.routable) - Number(a.routable) || a.domain.localeCompare(b.domain)
  )
}

export type LastServiceChange = ServiceRouteChange & { service: ServiceMatch }
type ServiceIssue = RouteHealth & { service?: ServiceMatch }

export function ServiceIssues({
  issues,
  repair,
  selected,
  onSelect,
  resolve
}: {
  issues: ServiceIssue[]
  repair?: RepairStatus
  selected: boolean
  onSelect: (service: ServiceMatch) => void
  resolve: (host: string) => ServiceMatch | undefined
}) {
  const [expanded, setExpanded] = useState(false)
  const [error, setError] = useState(false)
  const reason = issues.find((i) => i.host === repair?.host)
  const relevant = issues.filter(
    (i) => i.host !== repair?.host && (selected || (i.failures >= 2 && !i.recovered))
  )
  if (!relevant.length && !repair) return null
  const undo = async () => {
    setError(false)
    try {
      await ipc.undoServiceRepair()
    } catch {
      setError(true)
    }
  }
  const label = (service?: ServiceMatch) =>
    !selected &&
    service && (
      <button
        type="button"
        className="inline-flex items-center shrink-0 font-semibold gap-1 hover:underline"
        onClick={() => onSelect(service)}
      >
        <ServiceName service={service} />
      </button>
    )
  const phases = {
    checking: 'Checking route',
    unchanged: 'Route unchanged',
    verifying: 'Checking new connections',
    repaired: 'Traffic resumed · temporary route',
    restored: 'Original route restored',
    retrying: 'Retrying restore'
  }
  return (
    <div
      role="status"
      data-service-issues=""
      className="shrink-0 max-h-32 overflow-y-auto border-b border-divider/50 px-3 py-1 text-[11px]"
    >
      {repair && (
        <div className="flex flex-wrap gap-x-2 gap-y-1 items-center py-1">
          {label(resolve(repair.host))}
          <span className="break-all">{repair.host}</span>
          {reason && (
            <span className="text-default-500 break-all">
              {reason.cause} × {reason.failures} · {reason.rule}
            </span>
          )}
          <span>{phases[repair.phase]}</span>
          <span className="text-default-500">
            {repair.from}
            {repair.to && repair.phase !== 'restored' && ' → ' + repair.to}
            {repair.phase === 'verifying' && ' · ' + repair.successes + '/2'}
            {repair.phase === 'repaired' &&
              ' · until ' +
                new Date(repair.until).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit'
                })}
          </span>
          {['verifying', 'repaired', 'retrying'].includes(repair.phase) && (
            <button
              type="button"
              className="text-primary hover:underline"
              onClick={() => void undo()}
            >
              {error ? 'Retry undo' : 'Undo'}
            </button>
          )}
        </div>
      )}
      {relevant.slice(0, expanded ? relevant.length : 1).map((i) => (
        <div key={i.host} className="flex flex-wrap gap-x-2 gap-y-1 items-center py-1">
          {label(i.service)}
          <span className="break-all">{i.host}</span>
          <span className={i.recovered ? 'text-default-500' : 'text-amber-700 dark:text-amber-400'}>
            {i.recovered ? 'Traffic resumed' : i.cause + ' × ' + i.failures}
          </span>
          <span className="text-default-500 break-all">
            {i.rule} → {i.group}
          </span>
          {i === relevant[0] && relevant.length > 1 && (
            <button
              type="button"
              onClick={() => setExpanded(!expanded)}
              className="font-medium hover:underline"
            >
              {expanded ? 'Less' : '+' + (relevant.length - 1) + ' more'}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}

export type ServiceRouteReview = { service: ServiceMatch; hosts: Host[] }

interface BarProps {
  observed?: { domain: string; match: ServiceMatch; route: string }[]
  onReview?: (review: ServiceRouteReview) => void
  failures: ServiceIssue[]
  service: ServiceMatch
  items: ActivityTimelineItem[]
  onBack: () => void
  change?: LastServiceChange
  onChange: (value?: LastServiceChange) => void
}

const countLabel = (count: number, noun: string) => count + ' ' + noun + (count === 1 ? '' : 's')

export function ServiceActivityBar({
  service,
  items,
  failures,
  onBack,
  change,
  onChange,
  observed,
  onReview
}: BarProps) {
  const hosts = useMemo(() => {
    const entries = serviceHosts(items)
    for (const issue of failures) {
      if (
        issue.recovered ||
        !issue.service ||
        issue.service.id !== service.id ||
        entries.some((e) => e.domain === issue.host)
      )
        continue
      entries.push({
        domain: issue.host,
        evidence: issue.rule,
        routes: new Set([issue.group]),
        routable: issue.service.routable
      })
    }
    if (observed?.length) {
      // Include short-lived connections that fell between throughput snapshots.
      // An extra host requires explicit selection before a rule can be written.
      const byDomain = new Map(entries.map((entry) => [entry.domain, entry]))
      for (const { domain, match, route } of observed) {
        if (match.id !== service.id) continue
        let host = byDomain.get(domain)
        if (!host) {
          host = {
            domain,
            routable: match.routable,
            evidence: match.evidence,
            routes: new Set(),
            diagnosticOnly: true
          }
          byDomain.set(domain, host)
          entries.push(host)
        }
        if (!match.routable) host.routable = false
        if (route) host.routes.add(route)
      }
    }
    return entries
  }, [items, failures, service.id, observed])
  const [review, setReview] = useState<Host[]>()
  const [undoing, setUndoing] = useState(false)
  const [error, setError] = useState('')
  const { mutateOverrideConfig } = useOverrideConfig()
  const { mutate } = useRules()
  const refresh = () => {
    mutateOverrideConfig()
    mutate()
  }
  const undo = async () => {
    if (!change || undoing) return
    setUndoing(true)
    try {
      await change.undo()
      setError('')
      onChange(undefined)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not restore routes.')
    } finally {
      refresh()
      setUndoing(false)
    }
  }
  const routes = new Set(hosts.flatMap((h) => [...h.routes]))
  return (
    <div
      data-service-summary={service.id}
      className="shrink-0 border-b border-divider/60 bg-background px-2.5 py-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            data-service-back=""
            onClick={onBack}
            aria-label="All activity"
            title="All activity"
            className="group inline-flex items-center gap-1 rounded-md py-1 px-1 text-xs text-default-500 hover:bg-default-100 hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary"
          >
            <LuArrowLeft className="size-4" />
            <span className="hidden @[600px]:inline">All activity</span>
          </button>
          <span className="h-3.5 w-px bg-divider" />
          <span className="inline-flex min-w-0 max-w-[43vw] items-center gap-1.5 text-[13px] font-semibold">
            <ServiceName service={service} />
          </span>
          <span className="hidden @[530px]:inline text-[11px] text-default-500">
            {countLabel(hosts.length, 'host')} · {countLabel(routes.size, 'route')}
          </span>
        </div>
        <Button
          type="button"
          size="sm"
          data-route-service=""
          className="h-8 rounded-lg text-xs"
          disabled={undoing || !hosts.some((h) => h.routable)}
          onClick={() => {
            setError('')
            if (onReview) onReview({ service, hosts })
            else setReview(hosts)
          }}
        >
          <LuRoute /> {onReview ? 'Routing' : 'Route together'}
        </Button>
      </div>
      {change && (
        <div
          role="status"
          data-service-saved=""
          className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-primary/[0.06] px-2 py-1 text-xs"
        >
          <span>{countLabel(change.hosts.length, 'domain')} · New connections</span>
          <RoutePill route={change.target} className="max-w-[140px]" />
          <button
            type="button"
            className="ml-auto inline-flex gap-1 items-center px-1 py-1 font-medium text-primary hover:underline"
            disabled={undoing}
            onClick={() => void undo()}
          >
            <LuUndo2 />
            Undo
          </button>
        </div>
      )}
      {error && (
        <div role="alert" className="mt-1 text-xs text-danger">
          {error}
        </div>
      )}
      {review && (
        <ServiceRouteDialog
          service={service}
          hosts={review}
          onClose={() => setReview(undefined)}
          onSaved={(result) => {
            onChange({ ...result, service })
            setReview(undefined)
          }}
          refresh={refresh}
        />
      )}
    </div>
  )
}

export function ServiceRouteDialog({
  service,
  hosts,
  onClose,
  onSaved,
  refresh
}: {
  service: ServiceMatch
  hosts: Host[]
  onClose: () => void
  onSaved: (result: ServiceRouteChange) => void
  refresh: () => void
}) {
  const { groups } = useGroups()
  const { proxies } = useProfileProxies()
  const targets = useMemo(() => buildRoutingTargets(groups, proxies), [groups, proxies])
  const choices = [...targets.groups, ...targets.builtIn, ...targets.nodes]
  const [target, setTarget] = useState('')
  const [selected, setSelected] = useState(
    () => new Set(hosts.filter((h) => h.routable && !h.diagnosticOnly).map((h) => h.domain))
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const excluded = hosts.filter((h) => !h.routable)
  const save = async () => {
    if (!selected.size || !choices.includes(target) || saving) return
    setSaving(true)
    setError('')
    try {
      const change = await saveServiceRoute(ipc, [...selected], target)
      onSaved(change)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save these routes.')
    } finally {
      refresh()
      setSaving(false)
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!saving && !open) onClose()
      }}
    >
      <DialogContent
        data-service-editor={service.id}
        showCloseButton={!saving}
        className="max-w-[440px] gap-3.5"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-1.5 pr-6 leading-6">
            <ServiceName service={service} />{' '}
            <span className="font-normal text-default-500">/ Route together</span>
          </DialogTitle>
          <DialogDescription className="text-xs leading-5">
            New connections to the selected domains will use this route across apps. These rules
            take priority over subscription rules.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <label htmlFor="service-route" className="block text-xs font-medium">
            Route via
          </label>
          <div className="flex gap-1.5 flex-wrap">
            {['JP', 'US', 'HK', 'SG', 'DIRECT']
              .filter((name) => choices.includes(name))
              .map((name) => (
                <button
                  key={name}
                  type="button"
                  data-service-choice={name}
                  aria-pressed={target === name}
                  disabled={saving}
                  onClick={() => setTarget(name)}
                  className="h-8 grow rounded-lg border border-divider/70 px-2 text-xs font-medium hover:bg-content2 aria-pressed:bg-primary/10 aria-pressed:text-primary aria-pressed:border-primary/50 focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {name === 'DIRECT' ? 'Direct' : name}
                </button>
              ))}
          </div>
          <select
            data-service-target=""
            id="service-route"
            className="h-9 w-full min-w-0 cursor-pointer truncate rounded-lg border border-divider/70 bg-background px-2 text-xs text-foreground focus-visible:ring-2 focus-visible:ring-primary"
            value={target}
            disabled={saving}
            onChange={(e) => setTarget(e.target.value)}
          >
            <option value="" disabled>
              Choose a group or node
            </option>
            {(
              [
                ['Groups', targets.groups],
                ['Built-in', targets.builtIn],
                ['Nodes', targets.nodes]
              ] as const
            ).map(([label, entries]) =>
              entries.length ? (
                <optgroup key={label} label={label}>
                  {entries.map((name) => (
                    <option value={name} key={name}>
                      {cleanNodeName(name)}
                    </option>
                  ))}
                </optgroup>
              ) : null
            )}
          </select>
        </div>
        <div>
          <div className="flex items-center justify-between text-[11px] font-medium text-default-500 mb-1">
            <span>Domains · {selected.size} selected</span>
            <span>Observed route</span>
          </div>
          <div className="max-h-[32vh] overflow-y-auto custom-scrollbar divide-y divide-divider/50 border-y border-divider/60">
            {hosts.map((h) => (
              <label
                key={h.domain}
                title={h.evidence}
                className={
                  'flex min-h-9 items-center gap-2 py-1 text-xs ' +
                  (h.routable ? 'cursor-pointer hover:bg-content2/50' : 'text-default-500')
                }
              >
                <input
                  className="size-3.5 shrink-0 accent-primary"
                  type="checkbox"
                  checked={selected.has(h.domain)}
                  disabled={!h.routable || saving}
                  onChange={(e) => {
                    const next = new Set(selected)
                    if (e.target.checked) next.add(h.domain)
                    else next.delete(h.domain)
                    setSelected(next)
                  }}
                />
                <span className="min-w-0 flex-1 break-all">{h.domain}</span>
                {h.routable ? (
                  <span className="flex min-w-0 max-w-[44%] gap-1 flex-wrap justify-end">
                    {[...h.routes].map((r) => (
                      <RoutePill route={r} key={r} />
                    ))}
                  </span>
                ) : (
                  <span className="shrink-0 text-2xs">Excluded</span>
                )}
              </label>
            ))}
          </div>
          {excluded.length > 0 && (
            <p className="mt-2 text-[11px] leading-4 text-default-500">
              Shared or uncertain hosts stay on their existing routes.
            </p>
          )}
        </div>
        {error && (
          <div role="alert" className="text-xs text-danger">
            {error}
          </div>
        )}
        <DialogFooter className="flex-row justify-end">
          <Button size="sm" variant="ghost" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button
            data-service-apply=""
            size="sm"
            disabled={!choices.includes(target) || !selected.size || saving}
            onClick={() => void save()}
          >
            {saving ? 'Applying…' : 'Apply to ' + countLabel(selected.size, 'domain')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
