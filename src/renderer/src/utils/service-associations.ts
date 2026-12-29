import { normalizeGeoSiteHost } from './geosite'
import { getHash } from './hash'
import type { ServiceMatch } from './service-attribution'

const WINDOW = 12_000
const SESSION_GAP = 120_000
const RETENTION = 14 * 86_400_000
const MAX_APPS = 16
const MAX_KEYS = 128

type Observation = { host: string; process?: string; service?: ServiceMatch }
type Burst = { start: number; anchors: Set<string>; hosts: Set<string> }
type Counts = { anchor: string; seen: number; hits: number; sessions: number; last: number }
type Stats = { windows: number; anchors: Record<string, number>; hosts: Record<string, Counts> }

function appKey(process?: string) {
  const app = process
    ?.trim()
    .split(/[\\/]/)
    .pop()
    ?.toLowerCase()
    .replace(/\.exe$/, '')
  return app && !/^(system|unknown|kernel|[.\d:]+)$/.test(app) ? app : ''
}

function domainKey(raw: string) {
  const host = normalizeGeoSiteHost(raw)
  return host.includes('.') &&
    host.split('.').every((s) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(s))
    ? host
    : ''
}

const validKey = (key: string) => /^[a-f\d]{32}$/.test(key)
const count = (n: number) => Number.isSafeInteger(n) && n >= 0
function validStats(stats: Stats): boolean {
  return (
    count(stats.windows) &&
    Object.keys(stats.anchors).length <= MAX_KEYS &&
    Object.entries(stats.anchors).every(
      ([key, n]) => validKey(key) && count(n) && n <= stats.windows
    ) &&
    Object.keys(stats.hosts).length <= MAX_KEYS &&
    Object.entries(stats.hosts).every(
      ([key, c]) =>
        validKey(key) &&
        (c.anchor === '' || c.anchor === 'conflict' || validKey(c.anchor)) &&
        count(c.seen) &&
        c.seen <= stats.windows &&
        count(c.hits) &&
        c.hits <= c.seen &&
        count(c.sessions) &&
        c.sessions <= c.hits &&
        count(c.last)
    )
  )
}

/** Observe new connections only. A direct match always takes precedence over match(). */
export class ServiceAssociations {
  private start?: number
  private salt = crypto.randomUUID().toString()
  private readonly stats = new Map<string, Stats>()
  private readonly bursts = new Map<string, Burst>()
  private readonly names = new Map<string, Pick<ServiceMatch, 'id' | 'name'>>()
  private version = 0

  get revision() {
    return this.version
  }

  constructor(serialized?: string, nowMs = Date.now()) {
    if (!serialized || serialized.length > 500_000) return
    try {
      const data = JSON.parse(serialized)
      if (
        data.v !== 1 ||
        !/^[a-f0-9-]{36}$/.test(data.salt) ||
        !count(data.start) ||
        data.start > nowMs ||
        nowMs - data.start >= RETENTION
      )
        return
      const entries = Object.entries<Stats>(data.stats)
      if (
        entries.length > MAX_APPS ||
        !entries.every(([key, stats]) => validKey(key) && validStats(stats))
      )
        return
      this.start = data.start
      this.salt = data.salt
      for (const [key, stats] of entries) this.stats.set(key, stats)
    } catch {
      // Discard corrupt optional learning data without affecting Activity.
    }
  }

  serialize(): string {
    // Salted lookup keys reduce disclosure in the local cache. This is not encryption.
    if (this.start === undefined || !this.stats.size) return ''
    return JSON.stringify({
      v: 1,
      start: this.start,
      salt: this.salt,
      stats: Object.fromEntries(this.stats)
    })
  }

  observe(nowMs: number, observations: Observation[]): void {
    if (this.start !== undefined && (nowMs < this.start || nowMs - this.start >= RETENTION)) {
      this.stats.clear()
      this.bursts.clear()
      this.names.clear()
      this.start = undefined
      this.salt = crypto.randomUUID()
      this.version++
    }
    for (const [app, burst] of this.bursts) {
      if (nowMs - burst.start < WINDOW) continue
      this.record(app, burst)
      this.bursts.delete(app)
      this.version++
    }
    for (const { host, process, service } of observations) {
      const domain = domainKey(host)
      const processName = appKey(process)
      if (!domain || !processName || (service && !service.routable)) continue
      this.start ??= nowMs
      const app = getHash(this.salt + processName)
      const key = getHash(app + domain)
      let burst = this.bursts.get(app)
      if (!burst) {
        if (this.bursts.size >= MAX_APPS) continue
        burst = { start: nowMs, anchors: new Set(), hosts: new Set() }
        this.bursts.set(app, burst)
      }
      if (service) {
        const id = getHash(this.salt + service.id)
        if (!this.names.has(id)) {
          if (this.names.size >= MAX_APPS * MAX_KEYS) continue
          this.names.set(id, { id: service.id, name: service.name })
          this.version++
        }
        if (burst.anchors.size < MAX_KEYS) burst.anchors.add(id)
        burst.hosts.delete(key)
        const stats = this.stats.get(app)
        if (stats?.hosts[key]) {
          delete stats.hosts[key]
          this.version++
        }
      } else if (burst.hosts.size < MAX_KEYS) burst.hosts.add(key)
    }
  }

  private record(app: string, { start, hosts, anchors }: Burst) {
    // Windows without a service or without a candidate still count toward the baseline.
    const stats: Stats = this.stats.get(app) ?? { windows: 0, anchors: {}, hosts: {} }
    this.stats.delete(app)
    if (this.stats.size >= MAX_APPS) {
      const oldest = this.stats.keys().next().value
      if (oldest) this.stats.delete(oldest)
    }
    this.stats.set(app, stats)
    stats.windows++
    for (const id of anchors) {
      if (!stats.anchors[id] && Object.keys(stats.anchors).length >= MAX_KEYS) continue
      stats.anchors[id] = (stats.anchors[id] ?? 0) + 1
    }
    const anchor: string = anchors.size === 1 ? [...anchors][0] : ''
    for (const key of hosts) {
      if (!stats.hosts[key]) {
        const keys = Object.keys(stats.hosts)
        if (keys.length >= MAX_KEYS) delete stats.hosts[keys[0]]
        stats.hosts[key] = { anchor: '', seen: 0, hits: 0, sessions: 0, last: 0 }
      }
      const entry = stats.hosts[key]
      entry.seen++
      if (!anchor || !stats.anchors[anchor]) continue
      entry.anchor ||= anchor
      if (entry.anchor !== anchor) {
        // The same host independently accompanied another service. Suppress it.
        entry.anchor = 'conflict'
        continue
      }
      entry.hits++
      if (!entry.sessions || start - entry.last >= SESSION_GAP) entry.sessions++
      entry.last = start
    }
  }

  match(host: string, process?: string): ServiceMatch | undefined {
    if (!this.stats.size) return
    const processName = appKey(process)
    const domain = domainKey(host)
    if (!processName || !domain) return
    const app = getHash(this.salt + processName)
    const stats = this.stats.get(app)
    if (!stats || stats.windows < 12) return
    const key = getHash(app + domain)
    const entry = stats.hosts[key]
    if (!entry || entry.sessions < 4) return
    const burst = this.bursts.get(app)
    if (
      burst?.hosts.has(key) &&
      burst.anchors.size &&
      (burst.anchors.size > 1 || !burst.anchors.has(entry.anchor))
    )
      return
    const service = this.names.get(entry.anchor)
    if (!service) return
    // Lift compares P(service | host) with P(service) in the same app.
    const precision = entry.hits / entry.seen
    const baseline = stats.anchors[entry.anchor] / stats.windows
    if (!baseline || precision < 0.9 || precision / baseline < 3) return
    return {
      ...service,
      evidence: 'Observed together in ' + entry.sessions + ' sessions',
      routable: false
    }
  }
}
