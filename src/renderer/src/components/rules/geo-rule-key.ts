import { normalizeRuleType } from '../../../../shared/local-rules'

export type GeoRuleType =
  | 'GEOSITE'
  | 'GEOIP'
  | 'IP-ASN'
  | 'DOMAIN'
  | 'DOMAIN-SUFFIX'
  | 'DOMAIN-KEYWORD'
  | 'DOMAIN-REGEX'
  | 'IP-CIDR'
  | 'IP-CIDR6'

// Mihomo reports both IP-CIDR and IP-CIDR6 as IPCIDR, and returns canonical IPv6.
function canonicalNetwork(payload: string): string {
  if (!payload.includes(':')) return payload
  const slash = payload.indexOf('/')
  if (slash < 0) return payload
  const address = payload.slice(0, slash)
  if (!/^[0-9a-f:.]+$/.test(address)) return payload
  try {
    return new URL('http://[' + address + ']').hostname.slice(1, -1) + payload.slice(slash)
  } catch {
    return payload
  }
}

// Binary readers already emit canonical network addresses. Avoid parsing every CIDR as a URL.
export function geoEntryKey(type: GeoRuleType, payload: string): string {
  if (type === 'IP-CIDR6' || type === 'IP-CIDR') return 'IP-CIDR|' + payload
  return type + '|' + (type === 'DOMAIN-REGEX' ? payload : payload.toLowerCase())
}

export function geoRuleKey(type: string, payload: string, options?: readonly string[]): string {
  let kind = normalizeRuleType(type)
  if (kind === 'IP-CIDR6') kind = 'IP-CIDR'
  if (options?.includes('src') && !kind.startsWith('SRC-')) kind = 'SRC-' + kind
  const value = payload.trim()
  if (kind === 'DOMAIN-REGEX') return kind + '|' + value
  const lower = value.toLowerCase()
  return kind + '|' + (kind === 'IP-CIDR' ? canonicalNetwork(lower) : lower)
}
