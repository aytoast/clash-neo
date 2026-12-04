import { parse, stringify } from 'yaml'
import { inferCountryFromName } from '../../../shared/proxy-tags'
import { cleanNodeName, isInfoNodeName } from './clean-nodes'

type ProxyRecord = Record<string, unknown> & { name: string }
type GroupRecord = Record<string, unknown> & { name: string; proxies?: string[] }

const REGION_PRIORITY = ['HK', 'TW', 'JP', 'SG', 'US'] as const
const HEALTH_TEST_URL = 'https://www.gstatic.com/generate_204'
const RULE_OPTIONS = new Set(['no-resolve', 'src'])

/** Split a Clash rule string on commas outside parentheses. */
function splitRuleTopLevel(rule: string): string[] {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < rule.length; i++) {
    const ch = rule[i]
    if (ch === '(') depth += 1
    else if (ch === ')' && depth > 0) depth -= 1
    else if (ch === ',' && depth === 0) {
      parts.push(rule.slice(start, i))
      start = i + 1
    }
  }
  parts.push(rule.slice(start))
  return parts
}

function mapRuleTarget(rawTarget: string, availableRegions: Set<string>): string {
  const target = rawTarget.trim()
  const lower = target.toLowerCase()
  if (lower === 'direct' || target.includes('全球直连') || target === '直连') return 'DIRECT'
  if (lower === 'reject' || lower === 'reject-drop' || lower.includes('reject')) {
    return lower === 'reject-drop' ? 'REJECT-DROP' : 'REJECT'
  }
  if (lower === 'pass' || lower === 'compatible') return target.toUpperCase()
  if (lower === 'auto' || target.includes('自动选择')) return 'Auto'
  if (lower === 'openai' || lower === 'claude' || lower === 'ai' || lower === 'gemini') {
    if (availableRegions.has('JP')) return 'JP'
    if (availableRegions.has('US')) return 'US'
    return 'Proxy'
  }
  if (target.includes('巴哈姆特') || lower === 'bahamut') {
    return availableRegions.has('TW') ? 'TW' : 'Proxy'
  }
  if (lower === 'tiktok') {
    if (availableRegions.has('SG')) return 'SG'
    if (availableRegions.has('US')) return 'US'
    return 'Proxy'
  }
  return 'Proxy'
}

function normalizeRule(rule: string, availableRegions: Set<string>): string {
  const parts = splitRuleTopLevel(rule.trim())
  if (parts.length < 2) return rule
  if (parts[0].trim().toUpperCase() === 'MATCH') {
    return `MATCH,${mapRuleTarget(parts[1], availableRegions)}`
  }
  if (parts.length < 3) return rule
  const last = parts[parts.length - 1].trim().toLowerCase()
  const targetIdx =
    RULE_OPTIONS.has(last) && parts.length >= 4 ? parts.length - 2 : parts.length - 1
  parts[targetIdx] = mapRuleTarget(parts[targetIdx], availableRegions)
  return parts.join(',')
}

function proxyFingerprint(proxy: ProxyRecord): string {
  const type = String(proxy.type ?? '')
  const server = String(proxy.server ?? '')
  const port = String(proxy.port ?? '')
  const auth = String(proxy.uuid ?? proxy.password ?? proxy.username ?? '')
  if (!server || !port) return `name:${proxy.name}`
  return `${type}|${server}|${port}|${auth}`
}

/** Merge and deduplicate multiple Clash YAML profile strings into one config. */
export function mergeAndDedupProfiles(
  rawProfiles: string[],
  options: { cleanNames?: boolean; countryByName?: Record<string, string> } = {}
): { yamlStr: string; proxyCount: number; dedupedCount: number; proxies: ProxyRecord[] } {
  const parsed = rawProfiles
    .map((raw) => {
      try {
        return parse(raw) as Record<string, unknown> | null
      } catch {
        return null
      }
    })
    .filter((doc): doc is Record<string, unknown> => Boolean(doc && typeof doc === 'object'))

  const seenFingerprints = new Set<string>()
  const usedNames = new Set<string>()
  const mergedProxies: ProxyRecord[] = []
  let totalSeen = 0

  for (const doc of parsed) {
    const proxies = Array.isArray(doc.proxies) ? (doc.proxies as ProxyRecord[]) : []
    for (const rawProxy of proxies) {
      if (!rawProxy || typeof rawProxy !== 'object' || typeof rawProxy.name !== 'string') continue
      if (isInfoNodeName(rawProxy.name)) continue
      totalSeen += 1
      const baseName = options.cleanNames ? cleanNodeName(rawProxy.name) : rawProxy.name
      const candidate: ProxyRecord = { ...rawProxy, name: baseName }
      const fp = proxyFingerprint(candidate)
      if (seenFingerprints.has(fp)) continue
      seenFingerprints.add(fp)

      let uniqueName = baseName
      let suffix = 2
      while (usedNames.has(uniqueName)) {
        uniqueName = `${baseName} (${suffix++})`
      }
      usedNames.add(uniqueName)
      mergedProxies.push({ ...candidate, name: uniqueName })
    }
  }

  const baseDoc = parsed[0] ? structuredClone(parsed[0]) : {}

  const regionBuckets = new Map<string, string[]>()
  for (const proxy of mergedProxies) {
    const raw = (options.countryByName?.[proxy.name] ?? inferCountryFromName(proxy.name))
      ?.trim()
      .toUpperCase()
    const bucket = raw && /^[A-Z]{2}$/.test(raw) ? raw : 'Other'
    const list = regionBuckets.get(bucket)
    if (list) list.push(proxy.name)
    else regionBuckets.set(bucket, [proxy.name])
  }

  const orderedRegions = Array.from(regionBuckets.keys()).sort((a, b) => {
    if (a === 'Other') return 1
    if (b === 'Other') return -1
    const ia = (REGION_PRIORITY as readonly string[]).indexOf(a)
    const ib = (REGION_PRIORITY as readonly string[]).indexOf(b)
    if (ia !== -1 && ib !== -1) return ia - ib
    if (ia !== -1) return -1
    if (ib !== -1) return 1
    return a.localeCompare(b)
  })

  const regionGroups: GroupRecord[] = []
  const availableRegions = new Set<string>()
  for (const region of orderedRegions) {
    const names = regionBuckets.get(region) ?? []
    if (names.length === 0) continue
    availableRegions.add(region)
    regionGroups.push({
      name: region,
      type: 'url-test',
      url: HEALTH_TEST_URL,
      interval: 300,
      tolerance: 10,
      proxies: names
    })
  }

  const allProxyNames = mergedProxies.map((p) => p.name)
  const regionGroupNames = regionGroups.map((g) => g.name)
  const standardizedGroups: GroupRecord[] = [
    {
      name: 'Proxy',
      type: 'select',
      proxies: allProxyNames.length > 0 ? ['Auto', ...regionGroupNames, 'DIRECT'] : ['DIRECT']
    },
    {
      name: 'Auto',
      type: 'url-test',
      url: HEALTH_TEST_URL,
      interval: 300,
      tolerance: 10,
      proxies: allProxyNames.length > 0 ? allProxyNames : ['DIRECT']
    },
    ...regionGroups
  ]

  const normalRules: string[] = []
  const seenRules = new Set<string>()
  for (const doc of parsed) {
    const rules = Array.isArray(doc.rules) ? (doc.rules as unknown[]) : []
    for (const rawRule of rules) {
      if (typeof rawRule !== 'string') continue
      const normalized = normalizeRule(rawRule, availableRegions)
      if (normalized.startsWith('MATCH,')) continue
      if (seenRules.has(normalized)) continue
      seenRules.add(normalized)
      normalRules.push(normalized)
    }
  }
  const matchRules = ['MATCH,Proxy']

  const mergedProviders: Record<string, unknown> = {}
  const mergedRuleProviders: Record<string, unknown> = {}
  for (const doc of parsed) {
    const pp = doc['proxy-providers']
    if (pp && typeof pp === 'object' && !Array.isArray(pp)) {
      Object.assign(mergedProviders, pp)
    }
    const rp = doc['rule-providers']
    if (rp && typeof rp === 'object' && !Array.isArray(rp)) {
      Object.assign(mergedRuleProviders, rp)
    }
  }

  const merged: Record<string, unknown> = {
    ...baseDoc,
    proxies: mergedProxies,
    'proxy-groups': standardizedGroups,
    rules: [...normalRules, ...matchRules]
  }
  if (Object.keys(mergedProviders).length > 0) merged['proxy-providers'] = mergedProviders
  if (Object.keys(mergedRuleProviders).length > 0) merged['rule-providers'] = mergedRuleProviders

  return {
    yamlStr: stringify(merged),
    proxyCount: mergedProxies.length,
    dedupedCount: Math.max(0, totalSeen - mergedProxies.length),
    proxies: mergedProxies
  }
}
