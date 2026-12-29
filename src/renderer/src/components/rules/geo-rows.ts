import { normalizeRuleType } from '../../../../shared/local-rules'
import {
  matchesNotionValue,
  isNotionRuleActive,
  type NotionFilterRule
} from '../base/notion-filter-helpers'
import { parseGeoSite, type GeoSiteCategory } from '../../utils/geosite'
import {
  parseGeoNetworks,
  geoNetworkRow,
  searchGeoNetworks,
  compareGeoNetworks,
  isGeoNetworkV6,
  type GeoNetworkIndex
} from '../../utils/geo-network'
import type { GeoSourceKey } from '../../utils/sources'
import { geoEntryKey, geoRuleKey, type GeoRuleType } from './geo-rule-key'
import type { RuleSortDirection, RuleSortField } from './rule-filters'

export interface GeoScope {
  type: GeoRuleType
  name: string
  count: number
  organization?: string
}

export interface GeoRow extends IMihomoRulesDetail {
  type: GeoRuleType
  scopes: GeoScope[]
  via?: string
  networkLabel?: string
  hits?: number
}

export interface GeoQuery {
  search: string
  filters: NotionFilterRule[]
  sortBy: RuleSortField
  direction: RuleSortDirection
}

export interface GeoPage {
  rows: GeoRow[]
  total: number
  start: number
  choices: { types: string[]; targets: string[] }
  counts: { types: Map<string, number>; targets: Map<string, number> }
}

export type RoutingCondition = Pick<IMihomoRulesDetail, 'type' | 'payload' | 'proxy'> & {
  hits?: number
}
export type GeoInput =
  | { task: 'load'; source: GeoSourceKey; bytes: ArrayBuffer | Uint8Array }
  | { task: 'routes'; rules: RoutingCondition[]; active: boolean }
  | { task: 'query'; query: GeoQuery; start: number; id: number }
  | { task: 'page'; start: number; id: number }

export type GeoOutput = { id: number; page: GeoPage } | { error: string }

// Keep large databases off the renderer heap. Only one window crosses the worker boundary.
export const geoPageSize = 10000
const domainTypes = ['DOMAIN-KEYWORD', 'DOMAIN-REGEX', 'DOMAIN-SUFFIX', 'DOMAIN'] as const
interface Site {
  payload: string
  type: GeoRuleType
  scopes: GeoScope[]
}
interface Match {
  rule: RoutingCondition
  order: number
  via?: string
}

export function flattenSites(categories: GeoSiteCategory[]): Site[] {
  const indexes = domainTypes.map(() => new Map<string, Site>())
  const rows: Site[] = []
  // Keep overlapping memberships on one rule. Put the narrowest service first for bulk edits.
  for (const { name, entries } of [...categories].sort(
    (a, b) => a.entries.length - b.entries.length
  )) {
    const scope: GeoScope = { type: 'GEOSITE', name, count: entries.length }
    for (const { type, value } of entries) {
      const map = indexes[type]
      if (!map) continue
      const key = type === 1 ? value : value.toLowerCase()
      const existing = map.get(key)
      if (existing) {
        if (existing.scopes.at(-1) !== scope) existing.scopes.push(scope)
      } else {
        const site = { type: domainTypes[type], payload: value, scopes: [scope] }
        map.set(key, site)
        rows.push(site)
      }
    }
  }
  return rows
}

const countBy = (map: Map<string, number>, key: string): void => {
  map.set(key, (map.get(key) ?? 0) + 1)
}

export class GeoRows {
  private sites?: Site[]
  private networks?: GeoNetworkIndex
  private networkType: 'GEOIP' | 'IP-ASN' = 'GEOIP'
  private count: number
  private matches = new Map<number, Match>()
  private routeByNetwork?: Uint32Array
  private networkRoutes: Match[] = []
  private offsets = new Uint32Array(0)
  private choices: GeoPage['choices'] = { types: [], targets: [] }
  private counts: GeoPage['counts'] = { types: new Map(), targets: new Map() }

  constructor(source: GeoSourceKey, bytes: ArrayBuffer | Uint8Array) {
    if (source === 'geosite') {
      this.sites = flattenSites(parseGeoSite(bytes))
      this.count = this.sites.length
    } else {
      const networks = parseGeoNetworks(bytes, source)
      this.networks = networks
      this.count = networks.count
      this.networkType = source === 'asn' ? 'IP-ASN' : 'GEOIP'
    }
  }
  private type(i: number): GeoRuleType {
    if (this.sites) return this.sites[i].type
    return this.networks && isGeoNetworkV6(this.networks, i) ? 'IP-CIDR6' : 'IP-CIDR'
  }
  private payload(i: number): string {
    if (this.sites) return this.sites[i].payload
    const network = this.networks && geoNetworkRow(this.networks, i)
    if (!network) throw Error('Missing network record')
    return network.cidr
  }
  private match(i: number): Match | undefined {
    const explicit = this.matches.get(i)
    if (!this.routeByNetwork) return explicit
    const inherited = this.networkRoutes[this.routeByNetwork[i] - 1]
    return inherited && (!explicit || inherited.order < explicit.order) ? inherited : explicit
  }
  private row(i: number): GeoRow {
    const site = this.sites?.[i]
    const network = this.networks && geoNetworkRow(this.networks, i)
    const group = network?.group
    const match = this.match(i)
    return {
      type: this.type(i),
      payload: network?.cidr ?? this.payload(i),
      proxy: match?.rule.proxy ?? '',
      index: -1,
      size: 0,
      scopes:
        site?.scopes ??
        (group
          ? [
              {
                type: this.networkType,
                name: group.value,
                count: group.count,
                organization: group.organization
              }
            ]
          : []),
      networkLabel: group
        ? this.networkType === 'IP-ASN'
          ? 'AS' + group.value + (group.organization ? ' · ' + group.organization : '')
          : group.value
        : undefined,
      via: match?.via,
      hits: match?.via ? undefined : match?.rule.hits
    }
  }
  setRoutes(rules: RoutingCondition[], active: boolean) {
    this.matches.clear()
    this.networkRoutes = []
    this.routeByNetwork = undefined
    const direct = new Map<string, Match>()
    const bulk = new Map<string, Match>()
    const bulkType = this.sites ? 'GEOSITE' : this.networkType
    rules.forEach((rule, order) => {
      const type = normalizeRuleType(rule.type)
      if (type === bulkType && active) {
        const name = rule.payload.toUpperCase()
        if (!bulk.has(name)) bulk.set(name, { rule, order, via: type + ' ' + name })
      } else if (
        this.sites ? type.startsWith('DOMAIN') : type === 'IP-CIDR' || type === 'IP-CIDR6'
      ) {
        const key = geoRuleKey(type, rule.payload)
        if (!direct.has(key)) direct.set(key, { rule, order })
      }
    })
    if (this.networks && bulk.size) {
      this.routeByNetwork = new Uint32Array(this.count)
      for (const { value, start, count } of this.networks.groups) {
        const route = bulk.get(value)
        if (route) this.routeByNetwork.fill(this.networkRoutes.push(route), start, start + count)
      }
    }
    if (!direct.size && (!this.sites || !bulk.size)) return
    for (let i = 0; i < this.count; i++) {
      let match = direct.size ? direct.get(geoEntryKey(this.type(i), this.payload(i))) : undefined
      if (this.sites && bulk.size)
        for (const scope of this.sites[i].scopes) {
          const group = bulk.get(scope.name)
          if (group && (!match || group.order < match.order)) match = group
        }
      if (match) this.matches.set(i, match)
    }
  }
  query({ search, filters, sortBy, direction }: GeoQuery, start = 0) {
    const term = search.trim().toLowerCase().replace(/\.$/, '')
    const active = filters.filter(isNotionRuleActive)
    const selected = (name: string) =>
      active.find((f) => f.propertyId === name && f.operator === 'is')?.value
    const selectedType = selected('type'),
      selectedTarget = selected('target')
    const types = new Map<string, number>(),
      targets = new Map<string, number>()
    const typeSet = new Set<string>(),
      targetSet = new Set<string>()
    const offsets = new Uint32Array(this.count)
    const networkHits = term && this.networks ? searchGeoNetworks(this.networks, term) : undefined
    let length = 0,
      networkCursor = 0
    for (let i = 0; i < this.count; i++) {
      const type = this.type(i)
      const proxy = this.match(i)?.rule.proxy ?? ''
      if (term) {
        const site = this.sites?.[i]
        if (networkHits)
          while (networkCursor < networkHits.length && networkHits[networkCursor] < i)
            networkCursor++
        const hit = site
          ? site.payload.toLowerCase().includes(term) ||
            (site.type === 'DOMAIN-SUFFIX' && term.endsWith('.' + site.payload.toLowerCase())) ||
            (site.type === 'DOMAIN-KEYWORD' &&
              term.includes('.') &&
              term.includes(site.payload.toLowerCase())) ||
            site.scopes.some((s) => s.name.toLowerCase() === term)
          : networkHits?.[networkCursor] === i
        if (!hit && !type.toLowerCase().includes(term) && !proxy.toLowerCase().includes(term))
          continue
      }
      typeSet.add(type)
      if (proxy) targetSet.add(proxy)
      if (!selectedTarget || proxy === selectedTarget) countBy(types, type)
      if (proxy && (!selectedType || type === selectedType)) countBy(targets, proxy)
      if (
        active.length &&
        !active.every((f) =>
          matchesNotionValue(
            f.propertyId === 'type' ? type : f.propertyId === 'target' ? proxy : this.payload(i),
            f.propertyId === 'payload' ? 'text' : 'select',
            f
          )
        )
      )
        continue
      offsets[length++] = i
    }
    this.choices = { types: [...typeSet].sort(), targets: [...targetSet].sort() }
    this.counts = { types, targets }
    this.offsets = offsets.subarray(0, length)
    if (sortBy !== 'current') {
      const factor = direction === 'asc' ? 1 : -1
      const compare = new Intl.Collator(undefined, { sensitivity: 'base' }).compare
      const key = (i: number) =>
        sortBy === 'type'
          ? this.type(i)
          : sortBy === 'proxy'
            ? (this.match(i)?.rule.proxy ?? '')
            : this.payload(i)
      this.offsets.sort(
        (a, b) =>
          factor *
          (this.networks && sortBy === 'payload'
            ? compareGeoNetworks(this.networks, a, b)
            : compare(key(a), key(b)))
      )
    }
    return this.page(start)
  }
  page(offset: number): GeoPage {
    const start = Math.max(
      0,
      Math.min(
        offset,
        Math.max(0, Math.floor((this.offsets.length - 1) / geoPageSize) * geoPageSize)
      )
    )
    return {
      rows: Array.from(this.offsets.subarray(start, start + geoPageSize), (i) => this.row(i)),
      total: this.offsets.length,
      start,
      choices: this.choices,
      counts: this.counts
    }
  }
}
