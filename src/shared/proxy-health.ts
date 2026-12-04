export interface ProxyHealthInfo {
  ip: string
  country?: string
  city?: string
  isAbuser: boolean
  isDatacenter: boolean
  isTor: boolean
  isProxy: boolean
  isVpn: boolean
  companyType?: string
  abuserScore?: string
  score: number
  checkedAt: number
  source: 'ipapi.is' | 'ip-api.com'
}

function asBool(val: unknown): boolean {
  return val === true
}

function asObj(val: unknown): Record<string, unknown> | undefined {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : undefined
}

/** Parse https://api.ipapi.is/ JSON into a normalized 0-100 proxy health score. */
export function computeIpapiHealth(raw: Record<string, unknown>): ProxyHealthInfo {
  const isAbuser = asBool(raw.is_abuser)
  const isDatacenter = asBool(raw.is_datacenter)
  const isTor = asBool(raw.is_tor)
  const isProxy = asBool(raw.is_proxy)
  const isVpn = asBool(raw.is_vpn)

  const company = asObj(raw.company)
  const asn = asObj(raw.asn)
  const location = asObj(raw.location)

  const companyType = typeof company?.type === 'string' ? company.type : undefined
  const abuserScore =
    typeof company?.abuser_score === 'string'
      ? company.abuser_score
      : typeof asn?.abuser_score === 'string'
        ? asn.abuser_score
        : undefined
  const country =
    typeof location?.country_code === 'string' ? location.country_code.toUpperCase() : undefined
  const city = typeof location?.city === 'string' ? location.city.trim() || undefined : undefined

  let score = 100
  if (isAbuser || isTor) {
    score = 0
  } else if (isDatacenter) {
    score = 50
  }

  return {
    ip: typeof raw.ip === 'string' ? raw.ip : '',
    country,
    city,
    isAbuser,
    isDatacenter,
    isTor,
    isProxy,
    isVpn,
    companyType,
    abuserScore,
    score,
    checkedAt: Date.now(),
    source: 'ipapi.is'
  }
}

export function healthBadgeLabel(health: ProxyHealthInfo): string {
  if (health.isAbuser && health.isTor) return 'abuser/tor'
  if (health.isAbuser) return 'abuser'
  if (health.isTor) return 'tor'
  if (health.isDatacenter) return 'datacenter'
  if (health.isProxy || health.isVpn) return 'vpn'
  return 'clean'
}

export function healthBadgeClass(score: number): string {
  if (score >= 80) {
    return 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/30'
  }
  if (score >= 50) {
    return 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/30'
  }
  return 'text-danger bg-danger/10 border-danger/30'
}

/** Parse http://ip-api.com/json/ + ipinfo.io into a normalized 0-100 proxy health score. */
export function computeIpApiComHealth(
  ip: string,
  ipApiRaw?: Record<string, unknown>,
  ipInfoRaw?: Record<string, unknown>
): ProxyHealthInfo {
  const isDatacenter = asBool(ipApiRaw?.hosting)
  const isProxy = asBool(ipApiRaw?.proxy)
  const countryRaw =
    typeof ipApiRaw?.countryCode === 'string'
      ? ipApiRaw.countryCode
      : typeof ipInfoRaw?.country === 'string'
        ? ipInfoRaw.country
        : undefined
  const country = countryRaw ? countryRaw.toUpperCase() : undefined
  const cityRaw = typeof ipApiRaw?.city === 'string' ? ipApiRaw.city : ipInfoRaw?.city
  const city = typeof cityRaw === 'string' ? cityRaw.trim() || undefined : undefined

  const score = isDatacenter ? 50 : 100

  return {
    ip,
    country,
    city,
    isAbuser: false,
    isDatacenter,
    isTor: false,
    isProxy,
    isVpn: isProxy,
    companyType: isDatacenter ? 'hosting' : 'isp',
    score,
    checkedAt: Date.now(),
    source: 'ip-api.com'
  }
}
