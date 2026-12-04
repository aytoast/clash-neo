import type { ProxyHealthInfo } from '../../../../shared/proxy-health'

export interface ProxyAddressPresentation {
  exitIp: string
  serverAddress: string
  hasExitSection: boolean
  primarySectionTitle: string
  primaryRowLabel: string
  primaryAddress: string
  showServerInNodeInfo: boolean
  showServerInPrimarySection: boolean
}

export function resolveProxyAddressPresentation(detail: {
  server?: string
  proxy?: unknown
  health?: { ip?: string }
  egress?: { ip?: string }
}): ProxyAddressPresentation {
  const exitIp = detail.egress?.ip?.trim() || detail.health?.ip?.trim() || ''
  const serverAddress = detail.server?.trim() || ''
  const hasExitSection = Boolean(detail.egress || detail.health)
  const primarySectionTitle = hasExitSection ? 'Exit details' : 'Address'
  const primaryRowLabel = hasExitSection ? 'Exit address' : 'Server address'
  const primaryAddress = hasExitSection ? exitIp : serverAddress
  const hasDistinctServer = Boolean(serverAddress) && hasExitSection && serverAddress !== exitIp
  const hasProxy = Boolean(detail.proxy)

  return {
    exitIp,
    serverAddress,
    hasExitSection,
    primarySectionTitle,
    primaryRowLabel,
    primaryAddress,
    showServerInNodeInfo: hasDistinctServer && hasProxy,
    showServerInPrimarySection: hasDistinctServer && !hasProxy
  }
}

export function resolveProxyAliveLabel(
  proxy?: { alive?: unknown } | null
): 'Alive' | 'Offline' | 'Unknown' {
  if (proxy?.alive === true) return 'Alive'
  if (proxy?.alive === false) return 'Offline'
  return 'Unknown'
}

export async function writeClipboardText(
  value: string,
  clipboard: Pick<Clipboard, 'writeText'> | undefined = globalThis.navigator?.clipboard
): Promise<boolean> {
  if (!value || !clipboard?.writeText) return false
  try {
    await clipboard.writeText(value)
    return true
  } catch {
    return false
  }
}

const PROTOCOL_LABELS: Record<string, string> = {
  ss: 'Shadowsocks',
  ssr: 'ShadowsocksR',
  vmess: 'VMess',
  vless: 'VLESS',
  trojan: 'Trojan',
  hysteria: 'Hysteria',
  hysteria2: 'Hysteria2',
  hy2: 'Hysteria2',
  tuic: 'TUIC',
  snell: 'Snell',
  wireguard: 'WireGuard',
  wg: 'WireGuard',
  socks5: 'SOCKS5',
  http: 'HTTP',
  anytls: 'AnyTLS',
  ssh: 'SSH',
  direct: 'Direct',
  reject: 'Reject'
}

export function resolveProtocolLabel(type?: string): string {
  const raw = type?.trim()
  if (!raw) return 'Unknown'
  return PROTOCOL_LABELS[raw.toLowerCase()] ?? raw
}

export function resolveCountryDisplay(code?: string): string | undefined {
  const upper = code?.trim().toUpperCase()
  if (!upper) return undefined
  try {
    const label = new Intl.DisplayNames(['en'], { type: 'region' }).of(upper)
    if (label && label !== upper) {
      return `${label} (${upper})`
    }
  } catch {
    // Fallback to raw ISO code if runtime lacks Intl.DisplayNames.
  }
  return upper
}

const COMPANY_TYPE_LABELS: Record<string, string> = {
  isp: 'Residential ISP',
  hosting: 'Hosting / Cloud',
  business: 'Business',
  education: 'Education',
  government: 'Government'
}

export interface HealthBreakdown {
  verdictLabel: string
  networkTypeLabel: string
  checks: Array<{ label: string; passed: boolean; statusText: string }>
}

export function resolveHealthBreakdown(health: ProxyHealthInfo): HealthBreakdown {
  const verdictLabel =
    health.isAbuser && health.isTor
      ? 'Abuser / Tor'
      : health.isAbuser
        ? 'Abuser'
        : health.isTor
          ? 'Tor Exit'
          : health.isDatacenter
            ? 'Datacenter'
            : health.isProxy || health.isVpn
              ? 'VPN / Proxy'
              : 'Clean'

  const rawCompany = health.companyType?.trim().toLowerCase()
  const networkTypeLabel =
    (rawCompany && COMPANY_TYPE_LABELS[rawCompany]) ||
    (health.isDatacenter ? 'Hosting / Cloud' : 'Standard Network')

  const checks: Array<{ label: string; passed: boolean; statusText: string }> = [
    { label: 'Abuse', passed: !health.isAbuser, statusText: health.isAbuser ? 'Flagged' : 'Clear' },
    { label: 'Tor', passed: !health.isTor, statusText: health.isTor ? 'Flagged' : 'Clear' },
    {
      label: 'Datacenter',
      passed: !health.isDatacenter,
      statusText: health.isDatacenter ? 'Hosting' : 'Clear'
    },
    {
      label: 'Proxy / VPN',
      passed: !health.isProxy && !health.isVpn,
      statusText: health.isProxy || health.isVpn ? 'Flagged' : 'Clear'
    }
  ]

  return {
    verdictLabel,
    networkTypeLabel,
    checks
  }
}
