import { parse } from 'yaml'
import { isCustomRulesFile } from '../components/rules/rule-provenance'
import { parseLocalRule } from '../../../shared/local-rules'
import {
  canEditProfileFile,
  LEGACY_SIMPLE_PROFILE_ID,
  LOCAL_PROFILE_ID
} from '../../../shared/local-config'

export type SourceBacking = 'profile' | 'override' | 'geo'
export type GeoSourceKey = 'geoip' | 'geosite' | 'mmdb' | 'asn'

export interface GeoSourceDef {
  key: GeoSourceKey
  id: `geo:${GeoSourceKey}`
  label: string
  defaultUrl: string
}

export const GEO_SOURCE_DEFS: ReadonlyArray<GeoSourceDef> = [
  {
    key: 'geoip',
    id: 'geo:geoip',
    label: 'GeoIP',
    defaultUrl:
      'https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/geoip-lite.dat'
  },
  {
    key: 'geosite',
    id: 'geo:geosite',
    label: 'GeoSite',
    defaultUrl: 'https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/geosite.dat'
  },
  {
    key: 'mmdb',
    id: 'geo:mmdb',
    label: 'MMDB',
    defaultUrl: 'https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/geoip.metadb'
  },
  {
    key: 'asn',
    id: 'geo:asn',
    label: 'ASN',
    defaultUrl:
      'https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/GeoLite2-ASN.mmdb'
  }
]

export interface ProfileCapabilities {
  proxyCount: number
  ruleCount: number
  providesProxies: boolean
  providesRules: boolean
  ruleKeys: Set<string>
}

export interface AppSource {
  /** Stable unified ID: `profile:<id>`, `override:<id>`, or `geo:<key>`. */
  id: string
  backing: SourceBacking
  name: string
  /** True when this source contributes proxy nodes or proxy providers. */
  providesProxies: boolean
  /** True when this source contributes routing rules (including rule-only & geo sources). */
  providesRules: boolean
  proxyCount: number | null
  ruleCount: number | null
  enabled: boolean
  canUpdate: boolean
  canEditFile: boolean
  canDelete: boolean
  profile?: IProfileItem
  override?: IOverrideItem
  geoKey?: GeoSourceKey
}

export function normalizeSourceRuleKey(type: string, payload?: string): string {
  const normType = type.replace(/[-_]/g, '').toUpperCase()
  const normPayload = (payload ?? '').trim().toLowerCase()
  return normType === 'MATCH' ? 'MATCH' : `${normType}:${normPayload}`
}

export function isGeoRuleType(ruleType: string): boolean {
  const norm = ruleType.replace(/[-_]/g, '').toUpperCase()
  return (
    norm === 'GEOIP' ||
    norm === 'GEOSITE' ||
    norm === 'MMDB' ||
    norm === 'IPASN' ||
    norm === 'SRCGEOIP' ||
    norm === 'SRCIPASN'
  )
}

export function matchesGeoSourceRule(ruleType: string, geoKey: GeoSourceKey): boolean {
  const norm = ruleType.replace(/[-_]/g, '').toUpperCase()
  if (geoKey === 'geoip') return norm === 'GEOIP' || norm === 'SRCGEOIP'
  if (geoKey === 'geosite') return norm === 'GEOSITE'
  if (geoKey === 'mmdb') return norm === 'MMDB' || norm === 'GEOIP' || norm === 'SRCGEOIP'
  return norm === 'IPASN' || norm === 'SRCIPASN'
}

export function getGeoSourceForRuleType(ruleType: string): GeoSourceDef | null {
  const norm = ruleType.replace(/[-_]/g, '').toUpperCase()
  if (norm === 'GEOSITE') return GEO_SOURCE_DEFS[1]
  if (norm === 'MMDB') return GEO_SOURCE_DEFS[2]
  if (norm === 'IPASN' || norm === 'SRCIPASN') return GEO_SOURCE_DEFS[3]
  if (norm === 'GEOIP' || norm === 'SRCGEOIP') return GEO_SOURCE_DEFS[0]
  return null
}

/**
 * Inspect a profile YAML payload to classify whether it provides proxy nodes,
 * routing rules, or both. Empty profiles default to both so newly created files
 * stay visible until populated.
 */
export function inspectProfileCapabilities(rawYaml: string): ProfileCapabilities {
  const ruleKeys = new Set<string>()
  let proxyCount = 0
  let ruleCount = 0

  try {
    const parsed = parse(rawYaml) as Record<string, unknown> | null
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      if (Array.isArray(parsed.proxies)) {
        proxyCount += parsed.proxies.length
      }
      const proxyProviders = parsed['proxy-providers']
      if (proxyProviders && typeof proxyProviders === 'object' && !Array.isArray(proxyProviders)) {
        proxyCount += Object.keys(proxyProviders).length
      }
      if (Array.isArray(parsed.rules)) {
        for (const entry of parsed.rules) {
          if (typeof entry !== 'string') continue
          ruleCount += 1
          const parsedRule = parseLocalRule(entry)
          ruleKeys.add(normalizeSourceRuleKey(parsedRule.type, parsedRule.payload))
        }
      }
      const ruleProviders = parsed['rule-providers']
      if (ruleProviders && typeof ruleProviders === 'object' && !Array.isArray(ruleProviders)) {
        ruleCount += Object.keys(ruleProviders).length
      }
    }
  } catch {
    // Unparseable content falls back to keeping source visible.
  }

  const isEmpty = proxyCount === 0 && ruleCount === 0
  return {
    proxyCount,
    ruleCount,
    providesProxies: isEmpty || proxyCount > 0,
    providesRules: isEmpty || ruleCount > 0,
    ruleKeys
  }
}

export function buildUnifiedSources(params: {
  profileItems: readonly IProfileItem[]
  profileCapabilities?: Record<string, ProfileCapabilities>
  overrideItems?: readonly IOverrideItem[]
}): AppSource[] {
  const { profileItems, profileCapabilities, overrideItems = [] } = params
  const sources: AppSource[] = []

  for (const item of profileItems) {
    if (item.id === LOCAL_PROFILE_ID || item.id === LEGACY_SIMPLE_PROFILE_ID) continue
    const caps = profileCapabilities?.[item.id]
    sources.push({
      id: `profile:${item.id}`,
      backing: 'profile',
      name: item.name || item.id || 'Source',
      providesProxies: caps ? caps.providesProxies : true,
      providesRules: caps ? caps.providesRules : true,
      proxyCount: caps ? caps.proxyCount : null,
      ruleCount: caps ? caps.ruleCount : null,
      enabled: true,
      canUpdate: item.type === 'remote' && Boolean(item.url),
      canEditFile: canEditProfileFile(item),
      canDelete: true,
      profile: item
    })
  }

  for (const item of overrideItems) {
    if (isCustomRulesFile(item)) continue
    sources.push({
      id: `override:${item.id}`,
      backing: 'override',
      name: item.name || item.id || 'Source',
      providesProxies: false,
      providesRules: true,
      proxyCount: 0,
      ruleCount: null,
      enabled: Boolean(item.global),
      canUpdate: item.type === 'remote' && Boolean(item.url),
      canEditFile: item.type === 'local',
      canDelete: true,
      override: item
    })
  }

  for (const geo of GEO_SOURCE_DEFS) {
    sources.push({
      id: geo.id,
      backing: 'geo',
      name: geo.label,
      providesProxies: false,
      providesRules: true,
      proxyCount: 0,
      ruleCount: null,
      enabled: true,
      canUpdate: true,
      canEditFile: false,
      canDelete: false,
      geoKey: geo.key
    })
  }

  return sources
}

export function filterProxySources(sources: readonly AppSource[]): AppSource[] {
  return sources.filter((s) => s.providesProxies)
}

export function filterRuleSources(sources: readonly AppSource[]): AppSource[] {
  return sources.filter((s) => s.providesRules)
}
