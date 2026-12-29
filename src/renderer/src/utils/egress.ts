import type { EgressWhoisDetail } from '../components/proxies/proxy-detail-dialog'
import type { ProxyHealthInfo } from '../../../shared/proxy-health'
import { inferCountryFromName } from '../../../shared/proxy-tags'
import { cleanNodeName } from './clean-nodes'

export type IPProvider = 'ip.sb' | 'ipwho.is' | 'ipapi.is'

export const REGION_DISPLAY_NAMES: Record<string, string> = {
  HK: 'Hong Kong',
  TW: 'Taiwan',
  JP: 'Japan',
  SG: 'Singapore',
  US: 'United States',
  KR: 'South Korea',
  GB: 'United Kingdom',
  UK: 'United Kingdom',
  DE: 'Germany',
  FR: 'France',
  CA: 'Canada',
  AU: 'Australia',
  NL: 'Netherlands',
  CN: 'China',
  IN: 'India',
  RU: 'Russia',
  TR: 'Turkey',
  TH: 'Thailand',
  VN: 'Vietnam',
  MY: 'Malaysia',
  ID: 'Indonesia',
  PH: 'Philippines',
  AE: 'UAE',
  MD: 'Moldova'
}

export function formatRouteLabel(target: string): string {
  const clean = cleanNodeName(target).trim()
  const upper = clean.toUpperCase()
  if (upper === 'DIRECT') return 'Direct'
  if (upper === 'REJECT' || upper === 'REJECT-DROP') return 'Blocked'
  if (upper === 'GLOBAL') return 'Global'
  if (REGION_DISPLAY_NAMES[upper]) return REGION_DISPLAY_NAMES[upper]
  return clean
}

export function formatHealthText(health: ProxyHealthInfo): string {
  if (health.isAbuser || health.isTor) return 'Flagged'
  if (health.isDatacenter) return 'Datacenter'
  if (health.isProxy || health.isVpn) return 'Shared'
  return 'Clean'
}

export const IP_ENDPOINTS: Record<IPProvider, string> = {
  'ip.sb': 'https://api.ip.sb/geoip',
  'ipwho.is': 'https://ipwho.is/',
  'ipapi.is': 'https://api.ipapi.is/'
}

export function parseIpProvider(
  provider: IPProvider,
  data: Record<string, unknown>
): EgressWhoisDetail {
  if (provider === 'ip.sb') {
    return {
      ip: String(data.ip ?? ''),
      country: data.country ? String(data.country) : undefined,
      countryCode: data.country_code ? String(data.country_code) : undefined,
      city: data.city ? String(data.city) : undefined,
      asn: typeof data.asn === 'number' ? data.asn : undefined,
      org: data.asn_organization ? String(data.asn_organization) : undefined,
      latitude: typeof data.latitude === 'number' ? data.latitude : undefined,
      longitude: typeof data.longitude === 'number' ? data.longitude : undefined
    }
  }
  if (provider === 'ipwho.is') {
    const conn = data.connection as Record<string, unknown> | undefined
    return {
      ip: String(data.ip ?? ''),
      country: data.country ? String(data.country) : undefined,
      countryCode: data.country_code ? String(data.country_code) : undefined,
      city: data.city ? String(data.city) : undefined,
      region: data.region ? String(data.region) : undefined,
      asn: typeof conn?.asn === 'number' ? conn.asn : undefined,
      org: conn?.org ? String(conn.org) : conn?.isp ? String(conn.isp) : undefined,
      latitude: typeof data.latitude === 'number' ? data.latitude : undefined,
      longitude: typeof data.longitude === 'number' ? data.longitude : undefined
    }
  }
  const loc = data.location as Record<string, unknown> | undefined
  const asn = data.asn as Record<string, unknown> | undefined
  return {
    ip: String(data.ip ?? ''),
    country: loc?.country ? String(loc.country) : undefined,
    countryCode: loc?.country_code ? String(loc.country_code) : undefined,
    city: loc?.city ? String(loc.city) : undefined,
    region: loc?.state ? String(loc.state) : undefined,
    asn: typeof asn?.asn === 'number' ? asn.asn : undefined,
    org: asn?.org ? String(asn.org) : undefined,
    latitude: typeof loc?.latitude === 'number' ? loc.latitude : undefined,
    longitude: typeof loc?.longitude === 'number' ? loc.longitude : undefined
  }
}

export interface ResolvedExitTarget {
  leafNode?: IMihomoProxy | IMihomoGroup
  viaGroup?: IMihomoMixedGroup
  delay: number
  alive: boolean
  isBuiltin: boolean
}

function firstMemberPositiveDelay(
  group: IMihomoMixedGroup,
  groupMap: ReadonlyMap<string, IMihomoMixedGroup>,
  visited = new Set<string>()
): number {
  if (visited.has(group.name)) return -1
  visited.add(group.name)
  let best = -1
  for (const member of group.all ?? []) {
    if (!member) continue
    const nested = groupMap.get(member.name)
    const d = nested
      ? firstMemberPositiveDelay(nested, groupMap, visited)
      : member.history?.length
        ? member.history[member.history.length - 1].delay
        : -1
    if (d > 0 && (best < 0 || d < best)) {
      best = d
    }
  }
  return best
}

export function resolveExitTarget(
  groups: readonly IMihomoMixedGroup[],
  groupMap: ReadonlyMap<string, IMihomoMixedGroup>,
  targetName?: string
): ResolvedExitTarget {
  if (!targetName) return { delay: -1, alive: true, isBuiltin: false }
  const upper = targetName.toUpperCase()
  if (upper === 'DIRECT' || upper === 'REJECT') {
    return { delay: -1, alive: true, isBuiltin: true }
  }
  let currentName = targetName
  let viaGroup: IMihomoMixedGroup | undefined
  const visited = new Set<string>()
  while (currentName && !visited.has(currentName)) {
    visited.add(currentName)
    const g = groupMap.get(currentName)
    if (g && g.now) {
      viaGroup = g
      currentName = g.now
      continue
    }
    for (const grp of groups) {
      const found = grp.all?.find((p) => p.name === currentName && !groupMap.has(p.name))
      if (found) {
        let d = found.history?.length ? found.history[found.history.length - 1].delay : -1
        const alive = !('alive' in found && found.alive === false) && d !== 0
        if (d < 0 && viaGroup) {
          const fallbackDelay = firstMemberPositiveDelay(viaGroup, groupMap)
          if (fallbackDelay > 0) d = fallbackDelay
        }
        return { leafNode: found, viaGroup, delay: d, alive, isBuiltin: false }
      }
    }
    break
  }
  if (viaGroup) {
    const fallbackDelay = firstMemberPositiveDelay(viaGroup, groupMap)
    if (fallbackDelay > 0) {
      return { viaGroup, delay: fallbackDelay, alive: true, isBuiltin: false }
    }
  }
  return { viaGroup, delay: -1, alive: true, isBuiltin: false }
}

/** Format the currently selected proxy group or leaf node for a collapsed group header. */
export function formatGroupSelectionLabel(
  groups: readonly IMihomoMixedGroup[],
  groupMap: ReadonlyMap<string, IMihomoMixedGroup>,
  group: Pick<IMihomoMixedGroup, 'now'>
): string | null {
  const target = group.now?.trim()
  if (!target) return null

  const upper = target.toUpperCase()
  if (upper === 'DIRECT' || upper === 'REJECT' || upper === 'REJECT-DROP') {
    return formatRouteLabel(target)
  }

  if (groupMap.has(target)) {
    const nestedGroup = groupMap.get(target)
    const nestedUpper = nestedGroup?.now?.trim().toUpperCase()
    if (nestedUpper === 'DIRECT' || nestedUpper === 'REJECT' || nestedUpper === 'REJECT-DROP') {
      return `${target} · ${formatRouteLabel(nestedUpper)}`
    }
    const resolved = resolveExitTarget(groups, groupMap, target)
    const leafName = resolved.leafNode?.name?.trim()
    if (leafName) {
      const leafLabel = cleanNodeName(leafName).trim() || leafName
      if (leafLabel !== target) {
        return `${target} · ${leafLabel}`
      }
    }
    return target
  }

  return cleanNodeName(target).trim() || target
}

/** Reject unproxied or domestic-ISP egress results when a non-CN proxy exit is selected. */
export function shouldUseDashboardEgress(
  egress: Pick<EgressWhoisDetail, 'countryCode'> | null | undefined,
  nodeName: string,
  tunEnabled: boolean
): boolean {
  if (!tunEnabled || !egress) return false
  const upper = nodeName.trim().toUpperCase()
  if (upper === 'DIRECT' || upper === 'REJECT' || upper === 'REJECT-DROP') return false
  const expectedCountry = inferCountryFromName(nodeName)?.toUpperCase()
  const actualCountry = egress.countryCode?.trim().toUpperCase()
  if (expectedCountry && actualCountry && actualCountry !== expectedCountry) {
    return false
  }
  return true
}
