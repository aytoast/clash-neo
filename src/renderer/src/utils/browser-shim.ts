import { parse, stringify } from 'yaml'
import { parseLocalRule } from '../../../shared/local-rules'
import {
  LIVE_ACTIVITY_SNAPSHOT,
  LIVE_COKECLOUD_GROUPS,
  LIVE_COKECLOUD_HEALTH,
  LIVE_COKECLOUD_PROFILE,
  LIVE_COKECLOUD_PROXIES,
  LIVE_GLADOS_PROFILE,
  LIVE_GLADOS_RULES
} from './demo-live-snapshot'

/**
 * Browser polyfill & isolated review shim for Clash Neo UI.
 * Activates outside Electron or inside `?reviewVersion=current|new` review iframes.
 */
const reviewVersionParam =
  typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get('reviewVersion')
    : null
const dataModeParam =
  typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('data') : null
const isDataFixtureMode =
  dataModeParam === 'demo' ||
  dataModeParam === 'worst' ||
  dataModeParam === 'empty' ||
  dataModeParam === 'one' ||
  dataModeParam === 'huge'
const isIsolatedReview =
  typeof window !== 'undefined' &&
  (!window.electron || reviewVersionParam === 'current' || reviewVersionParam === 'new')

export type DemoMockConnection = {
  id: string
  isActive: boolean
  metadata: {
    network: 'tcp' | 'udp'
    type: string
    sourceIP: string
    sourceGeoIP: string[]
    sourceIPASN: string
    destinationIP: string
    destinationGeoIP: string[]
    destinationIPASN: string
    sourcePort: string
    destinationPort: string
    inboundIP: string
    inboundPort: string
    inboundName: string
    inboundUser: string
    host: string
    dnsMode: string
    uid: number
    process: string
    processPath: string
    specialProxy: string
    specialRules: string
    remoteDestination: string
    dscp: number
    sniffHost: string
  }
  uploadSpeed: number
  downloadSpeed: number
  upload: number
  download: number
  start: string
  chains: string[]
  providerChains: string[]
  rule: string
  rulePayload: string
}

export function buildDemoLiveConnections(
  tick: number,
  isEmpty: boolean,
  closedIds: ReadonlySet<string> = new Set(),
  isHuge = false
): {
  downloadTotal: number
  uploadTotal: number
  memory: number
  connections: DemoMockConnection[]
} {
  if (isEmpty) {
    return { downloadTotal: 0, uploadTotal: 0, memory: 0, connections: [] }
  }
  const now = Date.now()
  const wave = Math.sin(tick * 0.9) * 0.45 + 0.55
  const burst = tick % 3 === 0 ? 1.35 : 0.72 + wave * 0.4
  const mkConn = (
    id: string,
    ip: string,
    geo: string,
    asn: string,
    srcPort: string,
    host: string,
    process: string,
    processPath: string,
    uploadSpeed: number,
    downloadSpeed: number,
    upload: number,
    download: number,
    ageMs: number,
    chains: string[],
    providerChains: string[],
    rule: string,
    rulePayload: string,
    network: 'tcp' | 'udp' = 'tcp'
  ): DemoMockConnection => ({
    id,
    isActive: true,
    metadata: {
      network,
      type: 'HTTPS',
      sourceIP: '127.0.0.1',
      sourceGeoIP: ['LAN'],
      sourceIPASN: '',
      destinationIP: ip,
      destinationGeoIP: [geo],
      destinationIPASN: asn,
      sourcePort: srcPort,
      destinationPort: '443',
      inboundIP: '127.0.0.1',
      inboundPort: '7890',
      inboundName: 'mixed-in',
      inboundUser: '',
      host,
      dnsMode: 'normal',
      uid: 1000,
      process,
      processPath,
      specialProxy: '',
      specialRules: '',
      remoteDestination: `${ip}:443`,
      dscp: 0,
      sniffHost: host
    },
    uploadSpeed,
    downloadSpeed,
    upload,
    download,
    start: new Date(now - ageMs).toISOString(),
    chains,
    providerChains,
    rule,
    rulePayload
  })
  const rawConns: DemoMockConnection[] = [
    mkConn(
      'conn-1',
      '142.250.198.10',
      'SG',
      'AS15169',
      '52140',
      'daily-cloudcode-pa.googleapis.com',
      'language_server.exe',
      'C:\\Users\\user\\AppData\\Local\\Programs\\language_server.exe',
      Math.round(1024 * (28 + 34 * burst)),
      Math.round(1024 * (110 + 180 * wave)),
      110_018_545 + tick * 1024 * 32,
      891_660 + tick * 1024 * 120,
      180_000,
      ['🇸🇬 新加坡01[直连]', 'Auto', 'Proxy'],
      ['𝘾𝙤𝙠𝙚𝘾𝙡𝙤𝙪𝙙'],
      'DOMAIN-SUFFIX',
      'googleapis.com'
    ),
    mkConn(
      'conn-2',
      '104.18.32.47',
      'US',
      'AS13335',
      '52182',
      'chatgpt.com',
      'ChatGPT.exe',
      'C:\\Program Files\\WindowsApps\\OpenAI.ChatGPT\\ChatGPT.exe',
      Math.round(1024 * (6 + (tick % 5) * 3)),
      Math.round(1024 * (140 + 260 * burst)),
      1_038_287 + tick * 1024 * 8,
      692_310 + tick * 1024 * 190,
      420_000,
      ['🇯🇵 日本01[直连]', 'JP', 'Proxy'],
      ['𝘾𝙤𝙠𝙚𝘾𝙡𝙤𝙪𝙙'],
      'DOMAIN-SUFFIX',
      'chatgpt.com'
    ),
    mkConn(
      'conn-3',
      '185.199.108.154',
      'JP',
      'AS54113',
      '52204',
      'release-assets.githubusercontent.com',
      'Clash Neo.exe',
      'C:\\Program Files\\Clash Neo\\Clash Neo.exe',
      Math.round(1024 * (3 + (tick % 4) * 2)),
      Math.round(1024 * (95 + 185 * (1 - wave))),
      3_136 + tick * 1024 * 4,
      5_161_859 + tick * 1024 * 120,
      300_000,
      ['🇯🇵 日本01[直连]', 'JP', 'Proxy'],
      ['𝘾𝙤𝙠𝙚𝘾𝙡𝙤𝙪𝙙'],
      'DOMAIN-SUFFIX',
      'githubusercontent.com'
    ),
    mkConn(
      'conn-4',
      '208.103.161.1',
      'SG',
      'AS13335',
      '52240',
      'msgstore.app.notion.com',
      'Notion.exe',
      'C:\\Users\\user\\AppData\\Local\\Programs\\Notion\\Notion.exe',
      Math.round(1024 * (9 + (tick % 6) * 2)),
      Math.round(1024 * (38 + 64 * burst)),
      268_896 + tick * 1024 * 10,
      283_489 + tick * 1024 * 48,
      120_000,
      ['🇸🇬 新加坡01[直连]', 'SG', 'Proxy'],
      ['𝘾𝙤𝙠𝙚𝘾𝙡𝙤𝙪𝙙'],
      'DOMAIN-SUFFIX',
      'notion.com'
    ),
    mkConn(
      'conn-5',
      '47.110.22.18',
      'CN',
      'AS37963',
      '52290',
      'er.ns.aliyuncs.com',
      'Unknown',
      '',
      1024 * (2 + (tick % 3)),
      1024 * (14 + ((tick * 3) % 18)),
      51_619 + tick * 1024 * 2,
      398_014 + tick * 1024 * 16,
      90_000,
      ['DIRECT'],
      [],
      'GEOIP',
      'CN'
    ),
    mkConn(
      'conn-6',
      '150.171.22.12',
      'SG',
      'AS8075',
      '52310',
      'www.linkedin.com',
      'chrome.exe',
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      Math.round(1024 * (7 + (tick % 4) * 3)),
      Math.round(1024 * (52 + 88 * wave)),
      135_424 + tick * 1024 * 7,
      122_493 + tick * 1024 * 60,
      210_000,
      ['🇸🇬 新加坡01[直连]', 'SG', 'Proxy'],
      ['𝘾𝙤𝙠𝙚𝘾𝙡𝙤𝙪𝙙'],
      'MATCH',
      'Proxy'
    )
  ]
  if (isHuge) {
    const hugeHosts = [
      'api.github.com',
      'objects.githubusercontent.com',
      'daily-cloudcode-pa.googleapis.com',
      'chat.openai.com',
      'cdn.jsdelivr.net',
      'fonts.gstatic.com',
      'edge.microsoft.com',
      'registry.npmjs.org',
      'weixin.qq.com',
      'api.bilibili.com',
      'telemetry.ads.example.net',
      'metrics.doubleclick.net'
    ]
    const hugeProcesses = [
      'chrome.exe',
      'code.exe',
      'language_server.exe',
      'node.exe',
      'WeChat.exe',
      'curl.exe'
    ]
    const burstCohort = Math.floor(tick / 2)
    for (let i = 0; i < 132; i++) {
      const routeKind = i % 10 === 0 ? 'blocked' : i % 4 === 0 ? 'direct' : 'proxy'
      const baseHost = hugeHosts[i % hugeHosts.length]
      const shard = Math.floor(i / hugeHosts.length)
      const host = shard === 0 ? baseHost : `s${shard}.${baseHost}`
      const proc = hugeProcesses[(i + shard) % hugeProcesses.length]
      const ageMs = 175_000 - (i % 6) * 28_000 - ((i * 7919) % 14_000)
      const isHeavy = i % 7 === 0
      const downSpeed =
        routeKind === 'blocked'
          ? 0
          : Math.round(1024 * ((isHeavy ? 85 : 14) + ((i * 13) % 28) * wave))
      const upSpeed =
        routeKind === 'blocked'
          ? 0
          : Math.round(1024 * ((isHeavy ? 18 : 4) + ((i * 7) % 11) * burst))
      rawConns.push(
        mkConn(
          `huge-conn-${i}`,
          `198.51.${100 + (i % 40)}.${(i % 200) + 10}`,
          routeKind === 'direct' ? 'CN' : 'SG',
          routeKind === 'direct' ? 'AS45090' : 'AS15169',
          String(40000 + i),
          host,
          proc,
          `C:\\Program Files\\App\\${proc}`,
          upSpeed,
          downSpeed,
          upSpeed * (6 + (i % 12)) + tick * 2048,
          downSpeed * (8 + (i % 18)) + tick * 12288,
          Math.max(1500, ageMs),
          routeKind === 'blocked'
            ? ['REJECT']
            : routeKind === 'direct'
              ? ['DIRECT']
              : ['🇸🇬 新加坡 01', 'Proxy'],
          routeKind === 'proxy' ? ['𝘾𝙤𝙠𝙚𝘾𝙡𝙤𝙪𝙙'] : [],
          routeKind === 'blocked' ? 'DOMAIN-KEYWORD' : routeKind === 'direct' ? 'GEOIP' : 'MATCH',
          routeKind === 'blocked' ? 'ads' : routeKind === 'direct' ? 'CN' : 'Proxy',
          i % 5 === 0 ? 'udp' : 'tcp'
        )
      )
    }
    for (let j = 0; j < 18; j++) {
      const routeKind = j % 6 === 0 ? 'blocked' : j % 3 === 0 ? 'direct' : 'proxy'
      rawConns.push(
        mkConn(
          `huge-burst-${burstCohort}-${j}`,
          `203.0.113.${20 + j}`,
          routeKind === 'direct' ? 'CN' : 'JP',
          'AS13335',
          String(55000 + j),
          hugeHosts[(j + burstCohort) % hugeHosts.length],
          'chrome.exe',
          'C:\\Program Files\\Google\\Chrome\\chrome.exe',
          routeKind === 'blocked' ? 0 : Math.round(1024 * (12 + j * 3)),
          routeKind === 'blocked' ? 0 : Math.round(1024 * (64 + j * 14)),
          18_432 + j * 4096,
          145_000 + j * 24_576,
          1200 + j * 350,
          routeKind === 'blocked'
            ? ['REJECT']
            : routeKind === 'direct'
              ? ['DIRECT']
              : ['🇯🇵 日本 01', 'Proxy'],
          routeKind === 'proxy' ? ['𝘾𝙤𝙠𝙚𝘾𝙡𝙤𝙪𝙙'] : [],
          routeKind === 'blocked' ? 'DOMAIN-SUFFIX' : routeKind === 'direct' ? 'GEOIP' : 'MATCH',
          routeKind === 'blocked' ? 'doubleclick.net' : routeKind === 'direct' ? 'CN' : 'Proxy'
        )
      )
    }
  }
  const conns = rawConns.filter((c) => !closedIds.has(c.id))
  return {
    downloadTotal: LIVE_ACTIVITY_SNAPSHOT.totals.download + tick * 1024 * (isHuge ? 1800 : 320),
    uploadTotal: LIVE_ACTIVITY_SNAPSHOT.totals.upload + tick * 1024 * (isHuge ? 320 : 48),
    memory: (isHuge ? 118 : 52) * 1024 * 1024,
    connections: conns
  }
}

if (typeof window !== 'undefined' && (!window.electron || isIsolatedReview)) {
  const listeners = new Map<string, Set<(...args: unknown[]) => void>>()
  const emit = (channel: string, ...args: unknown[]): void => {
    listeners.get(channel)?.forEach((cb) => cb({}, ...args))
  }

  const closedMockConnIds = new Set<string>()
  let activeDataMode: 'demo' | 'worst' | 'empty' | 'one' | 'huge' = (
    isDataFixtureMode ? dataModeParam : 'demo'
  ) as 'demo' | 'worst' | 'empty' | 'one' | 'huge'

  const getLiveMockConnections = (tick: number, isEmpty: boolean) =>
    buildDemoLiveConnections(tick, isEmpty, closedMockConnIds, activeDataMode === 'huge')

  let mockTelemetryTick = 0
  let getCurrentMockIsEmpty = (): boolean => false
  const emitTelemetry = (): void => {
    mockTelemetryTick++
    const info = getLiveMockConnections(mockTelemetryTick, getCurrentMockIsEmpty())
    emit('mihomoConnections', info)
    const activeConns = info.connections || []
    const downRate = activeConns.reduce((sum, c) => sum + (c.downloadSpeed || 0), 0)
    const upRate = activeConns.reduce((sum, c) => sum + (c.uploadSpeed || 0), 0)
    emit('mihomoTraffic', { up: upRate, down: downRate })
  }

  if (typeof window !== 'undefined') {
    setTimeout(emitTelemetry, 20)
    setInterval(emitTelemetry, 1500)
  }

  let mockAlwaysOnTop = false

  type MockHealthEntry = {
    ip: string
    country?: string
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

  type MockState = {
    appConfig: Record<string, unknown>
    mihomoConfig: Record<string, unknown>
    profileConfig: { current: string | undefined; items: Array<Record<string, unknown>> }
    overrideConfig: { items: Array<Record<string, unknown>> }
    overrideFiles: Record<string, string>
    groupsList: Array<Record<string, unknown>>
    baseRules: Array<Record<string, unknown>>
    proxyHealth: Record<string, MockHealthEntry>
  }

  const MOCK_PROXY_SPECS: Record<string, { type: string; server: string; port: number }> = {
    'Hong Kong 01': { type: 'ss', server: '203.198.23.41', port: 8388 },
    'Hong Kong 02': { type: 'trojan', server: '203.198.24.18', port: 443 },
    'Hong Kong 03': { type: 'vmess', server: '202.40.151.72', port: 443 },
    'Singapore 01': { type: 'trojan', server: '103.216.122.18', port: 443 },
    'Singapore 02': { type: 'vless', server: '103.216.124.92', port: 443 },
    'Tokyo 01': { type: 'vmess', server: '45.76.198.64', port: 443 },
    'Osaka 02': { type: 'trojan', server: '133.167.42.19', port: 443 },
    'Tokyo 03': { type: 'vless', server: '45.77.181.33', port: 443 },
    'Los Angeles 01': { type: 'vless', server: '172.105.92.14', port: 443 },
    'San Jose 02': { type: 'trojan', server: '198.58.118.47', port: 443 },
    'Seattle 03': { type: 'ss', server: '172.104.210.88', port: 8388 }
  }

  const DEMO_PROXY_HEALTH: Record<string, MockHealthEntry> = LIVE_COKECLOUD_HEALTH

  const DEMO_PROFILE = {
    ...LIVE_COKECLOUD_PROFILE,
    updated: Date.now()
  }

  const DEMO_PROFILE_2 = {
    ...LIVE_GLADOS_PROFILE,
    updated: Date.now() - 3600_000
  }

  const DEMO_GROUPS = LIVE_COKECLOUD_GROUPS

  const DEMO_BASE_RULES = LIVE_GLADOS_RULES.map((r) => ({
    type: r.type,
    payload: r.payload,
    proxy: r.proxy,
    size: 1,
    extra: { disabled: false, hitCount: r.hitCount }
  }))

  const createInitialMockState = (mode: 'onboarding' | 'routing'): MockState => ({
    appConfig: {
      autoCloseConnection: true,
      useSubStore: true,
      siderWidth: 220,
      font: { size: '14px' },
      disableRoutingRules: false
    },
    mihomoConfig: {
      mode: 'rule',
      tun: { enable: mode === 'routing' },
      'geodata-mode': true,
      'mixed-port': 17890
    },
    profileConfig:
      mode === 'onboarding'
        ? { current: undefined, items: [] }
        : { current: DEMO_PROFILE.id, items: [{ ...DEMO_PROFILE }, { ...DEMO_PROFILE_2 }] },
    overrideConfig: {
      items:
        mode === 'onboarding'
          ? []
          : [
              {
                id: 'custom-rules',
                name: 'Custom Rules',
                type: 'local',
                ext: 'yaml',
                global: true,
                updated: Date.now()
              }
            ]
    },
    overrideFiles:
      mode === 'onboarding'
        ? {}
        : {
            'custom-rules': stringify({
              '+rules': ['DOMAIN-SUFFIX,openai.com,JP', 'DOMAIN-SUFFIX,anthropic.com,JP']
            })
          },
    groupsList: mode === 'onboarding' ? [] : JSON.parse(JSON.stringify(DEMO_GROUPS)),
    baseRules: mode === 'onboarding' ? [] : JSON.parse(JSON.stringify(DEMO_BASE_RULES)),
    proxyHealth: mode === 'onboarding' ? {} : JSON.parse(JSON.stringify(DEMO_PROXY_HEALTH))
  })

  type DataFixtureMode = 'demo' | 'worst' | 'empty' | 'one' | 'huge'

  const createDatasetState = (dataset: DataFixtureMode): MockState => {
    if (dataset === 'empty') {
      return createInitialMockState('onboarding')
    }
    if (dataset === 'one') {
      return {
        ...createInitialMockState('routing'),
        profileConfig: { current: DEMO_PROFILE.id, items: [{ ...DEMO_PROFILE }] },
        overrideConfig: {
          items: [
            {
              id: 'custom-rules',
              name: 'Custom Rules',
              type: 'local',
              ext: 'yaml',
              global: true,
              updated: Date.now()
            }
          ]
        },
        overrideFiles: {
          'custom-rules': stringify({ '+rules': ['DOMAIN-SUFFIX,example.com,AI'] })
        },
        groupsList: [JSON.parse(JSON.stringify(DEMO_GROUPS[0]))],
        baseRules: [
          {
            type: 'MATCH',
            payload: 'FINAL',
            proxy: 'Default Proxy',
            size: 1,
            extra: { disabled: false, hitCount: 1 }
          }
        ]
      }
    }
    if (dataset === 'huge') {
      const hugeRules = Array.from({ length: 1000 }, (_, idx) => ({
        type: idx % 3 === 0 ? 'DOMAIN-SUFFIX' : idx % 3 === 1 ? 'DOMAIN-KEYWORD' : 'IP-CIDR',
        payload:
          idx % 3 === 2
            ? `10.${Math.floor(idx / 256) % 256}.${idx % 256}.0/24`
            : `service-${idx + 1}.northwind-enterprise.example.test`,
        proxy: idx % 4 === 0 ? 'DIRECT' : idx % 4 === 1 ? 'HK' : idx % 4 === 2 ? 'SG' : 'US',
        size: idx + 1,
        extra: { disabled: idx % 17 === 0, hitCount: (idx + 1) * 7 }
      }))
      return {
        ...createInitialMockState('routing'),
        baseRules: hugeRules
      }
    }
    if (dataset === 'worst') {
      const longGroupName = 'Primary-International-Failover-Selector-Group-With-Extremely-Long-Name'
      const longNodeName = '🇭🇰 Hong Kong IPLC Dedicated Low-Latency Enterprise Node #001-Backup-BGP'
      return {
        appConfig: {
          autoCloseConnection: true,
          useSubStore: true,
          siderWidth: 220,
          font: { size: '13px' },
          disableRoutingRules: false
        },
        mihomoConfig: {
          mode: 'rule',
          tun: { enable: true },
          'geodata-mode': true,
          'mixed-port': 17890
        },
        profileConfig: {
          current: 'worst-1',
          items: [
            {
              id: 'worst-1',
              name: 'Northwind Enterprise Global High-Availability Mesh Subscription — Q4 Primary (Revised)',
              type: 'remote',
              url: 'https://example.com/workspaces/acme/projects/q3-launch/docs/9f8e7d6c5b4a?tab=comments',
              updated: Date.now() - 86400_000 * 12,
              extra: { upload: 12345678901, download: 98765432109, total: 109951162777 }
            },
            {
              id: 'worst-2',
              name: '👩🏽‍💻 Đặng Thị Ngọc Hân — 香港/東京/シンガポール 🇯🇵',
              type: 'remote',
              updated: Date.now() - 3600_000
            },
            {
              id: 'worst-3',
              name: 'J',
              type: 'local',
              updated: Date.now()
            },
            {
              id: 'worst-4',
              name: '<script>alert(1)</script> &amp; **bold**',
              type: 'local',
              updated: Date.now()
            }
          ]
        },
        overrideConfig: {
          items: [
            {
              id: 'worst-ovr-1',
              name: 'Benachrichtigungseinstellungen — Enterprise Compliance Override Rules (v12)',
              type: 'remote',
              ext: 'yaml',
              global: true,
              updated: Date.now() - 120_000
            },
            {
              id: 'worst-ovr-2',
              name: '1',
              type: 'local',
              ext: 'js',
              global: false,
              updated: Date.now()
            }
          ]
        },
        overrideFiles: {
          'worst-ovr-1': stringify({
            '+rules': [
              `DOMAIN-SUFFIX,bartholomew.fitzgerald.northwind-industries-holdings.example.com,${longGroupName}`,
              'DOMAIN-KEYWORD,Đặng-Thị-Ngọc-Hân-نور-الهدى,DIRECT'
            ]
          })
        },
        groupsList: [
          {
            name: 'Proxy',
            type: 'Selector',
            now: 'Auto',
            all: [
              { name: 'Auto', type: 'URLTest' },
              { name: 'HK', type: 'URLTest' },
              { name: 'SG', type: 'URLTest' },
              { name: 'JP', type: 'URLTest' },
              { name: 'US', type: 'URLTest' },
              { name: 'DIRECT', type: 'Direct' }
            ]
          },
          {
            name: 'Auto',
            type: 'URLTest',
            now: '🦊 Fox Tunnel',
            all: [
              { name: longNodeName, type: 'Shadowsocks', delay: 1284 },
              { name: '👩🏽‍💻 Đặng Thị Ngọc Hân Edge', type: 'Trojan', delay: 9999 },
              { name: '🦊 Fox Tunnel', type: 'VMess', delay: 42 },
              { name: 'A', type: 'VLESS', delay: 1 }
            ]
          },
          {
            name: 'HK',
            type: 'URLTest',
            now: longNodeName,
            all: [{ name: longNodeName, type: 'Shadowsocks', delay: 1284 }]
          },
          {
            name: 'SG',
            type: 'URLTest',
            now: '👩🏽‍💻 Đặng Thị Ngọc Hân Edge',
            all: [{ name: '👩🏽‍💻 Đặng Thị Ngọc Hân Edge', type: 'Trojan', delay: 9999 }]
          },
          {
            name: 'JP',
            type: 'URLTest',
            now: '🦊 Fox Tunnel',
            all: [{ name: '🦊 Fox Tunnel', type: 'VMess', delay: 42 }]
          },
          {
            name: 'US',
            type: 'URLTest',
            now: 'A',
            all: [{ name: 'A', type: 'VLESS', delay: 1 }]
          }
        ],
        baseRules: (
          [
            ['IP-CIDR', '2001:0db8:85a3:0000:0000:8a2e:0370:7334/128', 'REJECT', 1000000, false],
            [
              'PROCESS-NAME',
              'Q3 Board Deck — FINAL (revised) v12 [approved by legal].exe',
              longGroupName,
              1284,
              false
            ],
            ['DOMAIN', 'a.b', 'DIRECT', 1, true],
            ['DOMAIN-KEYWORD', 'Benachrichtigungseinstellungen', longGroupName, 0, false],
            ['GEOIP', 'CN', 'DIRECT', 940, false],
            ['GEOSITE', 'category-ads-all', 'REJECT', 512, false],
            ['IP-ASN', '13335', 'Proxy', 128, false],
            ['MATCH', 'FINAL', 'Proxy', 42, false]
          ] as const
        ).map(([type, payload, proxy, size, disabled]) => ({
          type,
          payload,
          proxy,
          size,
          extra: { disabled, hitCount: size }
        })),
        proxyHealth: Object.fromEntries(
          (
            [
              [longNodeName, '203.0.113.42', 'HK', true, true, false, 'hosting', 0],
              [
                '👩🏽‍💻 Đặng Thị Ngọc Hân Edge',
                '198.51.100.77',
                'VN',
                false,
                true,
                false,
                'hosting',
                50
              ],
              ['🦊 Fox Tunnel', '192.0.2.88', 'JP', false, false, false, 'isp', 100],
              ['A', '45.77.181.33', 'US', false, false, true, 'business', 85]
            ] as const
          ).map(([name, ip, country, isAbuser, isDatacenter, isVpn, companyType, score]) => [
            name,
            {
              ip,
              country,
              isAbuser,
              isDatacenter,
              isTor: false,
              isProxy: false,
              isVpn,
              companyType,
              score,
              checkedAt: Date.now() - 180_000,
              source: 'ipapi.is' as const
            }
          ])
        )
      }
    }
    return createInitialMockState('routing')
  }

  let state: MockState = isDataFixtureMode
    ? createDatasetState(dataModeParam as DataFixtureMode)
    : createInitialMockState('routing')
  getCurrentMockIsEmpty = () => state.profileConfig.items.length === 0
  const disabledRuleIndexes = new Set<number>()

  const computeEffectiveRules = (): Array<Record<string, unknown>> => {
    if (state.appConfig.disableRoutingRules === true) {
      const primary =
        state.groupsList.find((g) => g.type === 'Selector' && g.name !== 'GLOBAL') ??
        state.groupsList[0]
      return [
        {
          index: 0,
          type: 'MATCH',
          payload: 'FINAL',
          proxy: String(primary?.name ?? 'Proxy'),
          size: 1,
          extra: { disabled: false, hitCount: 0 }
        }
      ]
    }
    const overrideRules: Array<Record<string, unknown>> = []
    for (const item of state.overrideConfig.items) {
      if (!item.global || item.ext !== 'yaml' || typeof item.id !== 'string') continue
      const content = state.overrideFiles[item.id]
      if (!content) continue
      try {
        const doc = parse(content) as Record<string, unknown> | null
        if (!doc || typeof doc !== 'object') continue
        for (const key of ['+rules', 'prepend-rules', 'rules']) {
          const list = doc[key]
          if (!Array.isArray(list)) continue
          for (const entry of list) {
            if (typeof entry !== 'string') continue
            const parsed = parseLocalRule(entry)
            overrideRules.push({
              type: parsed.type,
              payload: parsed.payload || parsed.type,
              proxy: parsed.target || 'Proxy',
              size: 12,
              extra: { disabled: false, hitCount: 0 }
            })
          }
        }
      } catch {
        // ignore unparseable mock override
      }
    }
    return [...overrideRules, ...state.baseRules].map((rule, index) => {
      const baseExtra =
        rule.extra && typeof rule.extra === 'object' ? (rule.extra as Record<string, unknown>) : {}
      return {
        index,
        ...rule,
        extra: {
          ...baseExtra,
          disabled: disabledRuleIndexes.has(index) || Boolean(baseExtra.disabled)
        }
      }
    })
  }

  const defaultLocalModules = {
    general: 'mode: rule\n',
    proxies: '[]\n',
    'proxy-providers': '{}\n',
    'proxy-groups': '[]\n',
    rules: '[]\n',
    'rule-providers': '{}\n',
    'sub-rules': '{}\n',
    dns: '{}\n',
    hosts: '{}\n',
    tun: '{}\n',
    sniffer: '{}\n'
  }
  const defaultLocalConfig = {
    revision: 1,
    draft: { sources: [], modules: { ...defaultLocalModules } },
    published: { sources: [], modules: { ...defaultLocalModules } }
  }

  const emitAllConfigUpdates = (): void => {
    emit('appConfigUpdated')
    emit('controledMihomoConfigUpdated')
    emit('profileConfigUpdated')
    emit('overrideConfigUpdated')
    emit('groupsUpdated')
    emit('rulesUpdated')
  }

  const mockInvokeHandlers: Record<string, (...args: unknown[]) => unknown> = {
    getGeoSiteData: async () => {
      const response = await fetch(new URL('../../../../extra/files/geosite.dat', import.meta.url))
      if (!response.ok) throw new Error('GeoSite demo file unavailable')
      return response.arrayBuffer()
    },
    getGeoNetworkData: async (kind) => {
      if (kind !== 'geoip' && kind !== 'mmdb' && kind !== 'asn') throw new Error('Unknown database')
      const files = {
        geoip: new URL('../../../../extra/files/geoip.dat', import.meta.url),
        mmdb: new URL('../../../../extra/files/country.mmdb', import.meta.url),
        asn: new URL('../../../../extra/files/ASN.mmdb', import.meta.url)
      }
      const response = await fetch(files[kind])
      if (!response.ok) throw new Error('Geo database demo file unavailable')
      return response.arrayBuffer()
    },
    getPlatform: () => 'win32',
    getVersion: () => '2.0.4',
    getAppConfig: () => state.appConfig,
    patchAppConfig: (patch) => {
      if (patch && typeof patch === 'object') {
        state.appConfig = { ...state.appConfig, ...(patch as Record<string, unknown>) }
        emit('appConfigUpdated')
      }
      return state.appConfig
    },
    setRoutingRulesDisabled: (disabled) => {
      state.appConfig = { ...state.appConfig, disableRoutingRules: Boolean(disabled) }
      emit('appConfigUpdated')
      emit('rulesUpdated')
      emit('groupsUpdated')
    },
    getControledMihomoConfig: () => state.mihomoConfig,
    getRuntimeConfig: () => state.mihomoConfig,
    patchControledMihomoConfig: (patch) => {
      if (patch && typeof patch === 'object') {
        state.mihomoConfig = { ...state.mihomoConfig, ...(patch as Record<string, unknown>) }
        emit('controledMihomoConfigUpdated')
      }
      return state.mihomoConfig
    },
    patchMihomoConfig: () => undefined,
    getProfileConfig: () => state.profileConfig,
    setProfileConfig: (cfg) => {
      if (cfg && typeof cfg === 'object') {
        state.profileConfig = cfg as MockState['profileConfig']
        emit('profileConfigUpdated')
      }
    },
    getCurrentProfileItem: () =>
      state.profileConfig.items.find((i) => i.id === state.profileConfig.current),
    getProfileItem: (id) => state.profileConfig.items.find((i) => i.id === id),
    getProfileStr: (id) => {
      if (id === LIVE_COKECLOUD_PROFILE.id) {
        const proxiesYaml = LIVE_COKECLOUD_PROXIES.map(
          (p) =>
            `  - name: ${JSON.stringify(p.name)}\n    type: ${p.type}\n    server: ${p.server}\n    port: ${p.port}`
        ).join('\n')
        return `proxies:\n${proxiesYaml || '  []'}\nproxy-groups: []\nrules: []`
      }
      if (id === LIVE_GLADOS_PROFILE.id) {
        const rulesYaml = LIVE_GLADOS_RULES.map((r) => `  - ${JSON.stringify(r.raw)}`).join('\n')
        return `proxies: []\nproxy-groups: []\nrules:\n${rulesYaml || '  []'}`
      }
      const idx = state.profileConfig.items.findIndex((i) => i.id === id)
      const total = Math.max(1, state.profileConfig.items.length)
      const rules =
        idx < 0
          ? []
          : state.baseRules
              .filter((_, rIdx) => rIdx % total === idx)
              .map((r) => {
                const ruleType = String(r.type ?? '')
                const payload = String(r.payload ?? '')
                const proxy = String(r.proxy ?? 'DIRECT')
                return ruleType.toUpperCase() === 'MATCH'
                  ? `MATCH,${proxy}`
                  : `${ruleType},${payload},${proxy}`
              })
      const groupNames = new Set(state.groupsList.map((g) => String(g.name ?? '')))
      const leafProxies: Array<{ name: string; type: string; server: string; port: number }> = []
      const seenLeaves = new Set<string>()
      for (const grp of state.groupsList) {
        const list = Array.isArray(grp.all) ? (grp.all as Array<Record<string, unknown>>) : []
        for (const entry of list) {
          const name = String(entry?.name ?? '')
          const upper = name.toUpperCase()
          if (!name || groupNames.has(name) || seenLeaves.has(name)) continue
          if (upper === 'DIRECT' || upper === 'REJECT' || upper === 'GLOBAL') continue
          seenLeaves.add(name)
          const spec = MOCK_PROXY_SPECS[name] || LIVE_COKECLOUD_PROXIES.find((p) => p.name === name)
          const seededHealth = state.proxyHealth[name]
          leafProxies.push(
            spec
              ? { name, type: spec.type, server: spec.server, port: spec.port }
              : {
                  name,
                  type: String(entry.type ?? 'ss').toLowerCase(),
                  server: seededHealth?.ip || `198.51.100.${10 + leafProxies.length}`,
                  port: 443
                }
          )
        }
      }
      const fallbackProxies = Object.entries(MOCK_PROXY_SPECS).map(([name, spec]) => ({
        name,
        ...spec
      }))
      const sourcePool = leafProxies.length > 0 ? leafProxies : fallbackProxies
      const subset = sourcePool.filter((_, pIdx) => pIdx % total === Math.max(0, idx))
      const proxiesYaml = subset
        .map(
          (p) =>
            `  - name: ${JSON.stringify(p.name)}\n    type: ${p.type}\n    server: ${p.server}\n    port: ${p.port}`
        )
        .join('\n')
      return `proxies:\n${proxiesYaml || '  []'}\nproxy-groups: []\nrules:\n${rules.map((r) => `  - ${JSON.stringify(r)}`).join('\n') || '  []'}`
    },
    setProfileStr: () => undefined,
    addProfileItem: (item) => {
      const incoming = item && typeof item === 'object' ? (item as Record<string, unknown>) : {}
      const incomingId = typeof incoming.id === 'string' && incoming.id ? incoming.id : ''
      const existingIdx = incomingId
        ? state.profileConfig.items.findIndex((i) => i.id === incomingId)
        : -1
      const nextItem: Record<string, unknown> = {
        id: incomingId || `profile-${Date.now()}`,
        name: 'Imported Profile',
        type: 'remote',
        ...incoming,
        updated: Date.now()
      }
      if (existingIdx >= 0) {
        const nextItems = state.profileConfig.items.slice()
        nextItems[existingIdx] = { ...nextItems[existingIdx], ...nextItem }
        state.profileConfig = {
          current: state.profileConfig.current || String(nextItem.id),
          items: nextItems
        }
      } else {
        state.profileConfig = {
          current: String(nextItem.id),
          items: [...state.profileConfig.items, nextItem]
        }
      }
      if (state.groupsList.length === 0) {
        state.groupsList = JSON.parse(JSON.stringify(DEMO_GROUPS))
        state.baseRules = JSON.parse(JSON.stringify(DEMO_BASE_RULES))
      }
      emit('profileConfigUpdated')
      emit('groupsUpdated')
      emit('rulesUpdated')
      return nextItem
    },
    updateProfileItem: () => {
      emit('profileConfigUpdated')
    },
    removeProfileItem: (id) => {
      const remaining = state.profileConfig.items.filter((i) => i.id !== id)
      state.profileConfig = {
        current: remaining[0]?.id as string | undefined,
        items: remaining
      }
      if (remaining.length === 0) {
        state.groupsList = []
        state.baseRules = []
      }
      emit('profileConfigUpdated')
      emit('groupsUpdated')
      emit('rulesUpdated')
    },
    changeCurrentProfile: (id) => {
      state.profileConfig = { ...state.profileConfig, current: String(id) }
      emit('profileConfigUpdated')
    },
    localSwitchNeedsDnsConfirm: () => false,
    getOverrideConfig: () => state.overrideConfig,
    setOverrideConfig: (cfg) => {
      if (cfg && typeof cfg === 'object') {
        state.overrideConfig = cfg as MockState['overrideConfig']
        emit('overrideConfigUpdated')
      }
    },
    getOverride: (id) => state.overrideFiles[String(id)] ?? '',
    setOverride: (id, _ext, str) => {
      state.overrideFiles[String(id)] = String(str ?? '')
      emit('overrideConfigUpdated')
      emit('rulesUpdated')
    },
    addOverrideItem: (item) => {
      const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>
      const id = String(obj.id || `override-${Date.now()}`)
      const nextItem = {
        id,
        name: obj.name || 'Custom Override',
        type: obj.type || 'local',
        ext: obj.ext || 'yaml',
        global: Boolean(obj.global),
        updated: Date.now()
      }
      if (typeof obj.file === 'string') {
        state.overrideFiles[id] = obj.file
      }
      state.overrideConfig = {
        items: [...state.overrideConfig.items, nextItem]
      }
      emit('overrideConfigUpdated')
      emit('rulesUpdated')
      return nextItem
    },
    updateOverrideItem: (item) => {
      if (!item || typeof item !== 'object') return
      const obj = item as Record<string, unknown>
      state.overrideConfig = {
        items: state.overrideConfig.items.map((existing) =>
          existing.id === obj.id ? { ...existing, ...obj } : existing
        )
      }
      emit('overrideConfigUpdated')
      emit('rulesUpdated')
    },
    removeOverrideItem: (id) => {
      state.overrideConfig = {
        items: state.overrideConfig.items.filter((i) => i.id !== id)
      }
      delete state.overrideFiles[String(id)]
      emit('overrideConfigUpdated')
      emit('rulesUpdated')
    },
    mihomoHotReloadConfig: () => {
      emit('rulesUpdated')
      emit('groupsUpdated')
    },
    getLocalConfig: () => defaultLocalConfig,
    getLocalRulesEditor: () => ({
      rules: [
        'DOMAIN-SUFFIX,google.com,PROXY',
        'DOMAIN-KEYWORD,github,PROXY',
        'GEOIP,CN,DIRECT',
        'MATCH,PROXY'
      ],
      ruleProviders: {},
      outbounds: ['DIRECT', 'REJECT', 'PROXY'],
      subRules: []
    }),
    saveLocalRules: () => undefined,
    mihomoVersion: () => ({ version: 'Mihomo v1.19.21' }),
    mihomoRules: () => ({ rules: computeEffectiveRules() }),
    mihomoRuleProviders: () => ({ providers: {} }),
    getRuleProviders: () => ({}),
    mihomoGroups: () =>
      state.groupsList.map((grp) => ({
        ...grp,
        all: Array.isArray(grp.all)
          ? grp.all.map((node) => {
              const n = node as Record<string, unknown>
              if (Array.isArray(n.history)) return n
              if (typeof n.delay === 'number') {
                return { ...n, history: [{ time: new Date().toISOString(), delay: n.delay }] }
              }
              return { ...n, history: [] }
            })
          : []
      })),
    mihomoProxies: () => ({
      proxies: {
        DIRECT: { name: 'DIRECT', type: 'Direct', alive: true, history: [] },
        REJECT: { name: 'REJECT', type: 'Reject', alive: true, history: [] }
      }
    }),
    mihomoCloseConnection: (id) => {
      closedMockConnIds.add(String(id))
      const info = getLiveMockConnections(mockTelemetryTick, getCurrentMockIsEmpty())
      emit('mihomoConnections', info)
    },
    mihomoCloseAllConnections: () => {
      closedMockConnIds.clear()
      emit('mihomoConnections', {
        downloadTotal: 0,
        uploadTotal: 0,
        memory: 45000000,
        connections: []
      })
      emit('mihomoTraffic', { up: 0, down: 0 })
    },
    mihomoChangeProxy: (groupName, proxyName) => {
      const grp = state.groupsList.find((g) => g.name === groupName)
      if (grp) {
        grp.now = String(proxyName)
        if (grp.type !== 'Selector') {
          grp.fixed = String(proxyName)
        }
        emit('groupsUpdated')
      }
      return { name: String(proxyName), type: 'Selector', alive: true, history: [] }
    },
    mihomoUnfixedProxy: (groupName) => {
      const grp = state.groupsList.find((g) => g.name === groupName)
      if (grp) {
        delete grp.fixed
        const nodes = Array.isArray(grp.all) ? (grp.all as Array<Record<string, unknown>>) : []
        const fastest = nodes
          .filter((n) => typeof n.name === 'string' && typeof n.delay === 'number' && n.delay > 0)
          .sort((a, b) => Number(a.delay) - Number(b.delay))[0]
        if (fastest && typeof fastest.name === 'string') {
          grp.now = fastest.name
        }
        emit('groupsUpdated')
      }
      return { name: String(grp?.now ?? ''), type: 'URLTest', alive: true, history: [] }
    },
    restartCore: () => {
      emitAllConfigUpdates()
    },
    mihomoProxyDelay: (name) => {
      for (const grp of state.groupsList) {
        if (!Array.isArray(grp.all)) continue
        const found = grp.all.find((n) => (n as Record<string, unknown>).name === name) as
          Record<string, unknown> | undefined
        if (found && typeof found.delay === 'number') {
          return { delay: found.delay }
        }
      }
      return { delay: 42 }
    },
    mihomoGroupDelay: (groupName) => {
      const grp = state.groupsList.find((g) => g.name === groupName)
      const out: Record<string, number> = {}
      const updatedNodes = new Map<string, number>()
      if (grp && Array.isArray(grp.all)) {
        for (const node of grp.all) {
          const n = node as Record<string, unknown>
          if (typeof n.name !== 'string') continue
          const base = typeof n.delay === 'number' && n.delay > 0 ? n.delay : 42
          const jitter = Math.floor(Math.random() * 7) - 3
          const nextDelay = Math.max(18, base + jitter)
          out[n.name] = nextDelay
          updatedNodes.set(n.name, nextDelay)
        }
      }
      if (updatedNodes.size > 0) {
        const nowIso = new Date().toISOString()
        for (const g of state.groupsList) {
          if (!Array.isArray(g.all)) continue
          for (const node of g.all) {
            const n = node as Record<string, unknown>
            if (typeof n.name === 'string' && updatedNodes.has(n.name)) {
              const nextDelay = updatedNodes.get(n.name) as number
              n.delay = nextDelay
              n.history = [{ time: nowIso, delay: nextDelay }]
            }
          }
        }
        emit('groupsUpdated')
      }
      return out
    },
    mihomoRulesDisable: (patch) => {
      if (patch && typeof patch === 'object') {
        for (const [key, value] of Object.entries(patch as Record<string, unknown>)) {
          const idx = Number(key)
          if (!Number.isInteger(idx)) continue
          if (value) disabledRuleIndexes.add(idx)
          else disabledRuleIndexes.delete(idx)
        }
        emit('rulesUpdated')
      }
    },
    subStoreSubs: () => [],
    subStoreCollections: () => [],
    subStorePort: () => 0,
    subStoreFrontendPort: () => 0,
    ensureSubStoreServices: () => ({ backendPort: 0, frontendPort: 0 }),
    convertSubStoreContent: () => {
      throw new Error('Sub-Store backend is not available')
    },
    checkAutoRun: () => false,
    enableAutoRun: () => undefined,
    disableAutoRun: () => undefined,
    checkUpdate: () => undefined,
    showMainWindow: () => undefined,
    triggerMainWindow: () => undefined,
    closeMainWindow: () => undefined,
    checkMihomoCorePermissions: () => true,
    showTunPermissionDialog: () => true,
    showErrorDialog: () => undefined,
    queryTrafficUsageOverview: (_type, startTime, endTime, bucketSizeMs) => {
      if (state.profileConfig.items.length === 0) {
        return {
          rankings: [],
          trend: [],
          totals: { upload: 0, download: 0, total: 0, count: 0 },
          sessions: []
        }
      }
      const now = Date.now()
      const start = Number(startTime) || now - 86400000
      const end = Number(endTime) || now
      const bucket = Number(bucketSizeMs) || 300000
      const bucketMap = new Map<number, { timestamp: number; upload: number; download: number }>()
      for (let t = Math.floor(start / bucket) * bucket; t <= end; t += bucket) {
        bucketMap.set(t, { timestamp: t, upload: 0, download: 0 })
      }
      const slots = bucket < 300_000 ? Math.max(1, Math.round(300_000 / bucket)) : 1
      for (const b of LIVE_ACTIVITY_SNAPSHOT.trend) {
        const endTs = Math.floor((end - b.offsetMs) / bucket) * bucket
        const perUp = b.upload / slots
        const perDown = b.download / slots
        for (let i = 0; i < slots; i++) {
          const existing = bucketMap.get(endTs - i * bucket)
          if (existing) {
            existing.upload += perUp
            existing.download += perDown
          }
        }
      }
      const trend = Array.from(bucketMap.values())
      const sessions = LIVE_ACTIVITY_SNAPSHOT.sessions
        .map((s) => ({
          host: s.host,
          process: s.process,
          outbound: s.outbound,
          upload: s.upload,
          download: s.download,
          total: s.total,
          count: s.count,
          lastSeen: end - s.endOffsetMs,
          spans: s.spans.map((sp) => ({
            startMs: end - sp.startOffsetMs,
            endMs: end - sp.endOffsetMs,
            upload: sp.upload,
            download: sp.download
          }))
        }))
        .filter((s) => s.lastSeen >= start && s.lastSeen <= end)
      return {
        rankings: LIVE_ACTIVITY_SNAPSHOT.rankings,
        trend,
        totals: LIVE_ACTIVITY_SNAPSHOT.totals,
        sessions
      }
    },
    queryTrafficUsageBreakdown: (query) => {
      if (state.profileConfig.items.length === 0) return []
      const dim =
        query && typeof query === 'object' && 'dimension' in query
          ? String((query as { dimension?: string }).dimension || 'process')
          : 'process'
      if (dim === 'process') {
        return LIVE_ACTIVITY_SNAPSHOT.rankings
      }
      const grouped = new Map<
        string,
        { label: string; upload: number; download: number; total: number; count: number }
      >()
      for (const s of LIVE_ACTIVITY_SNAPSHOT.sessions) {
        const key = dim === 'outbound' ? s.outbound : s.host
        const existing = grouped.get(key) || {
          label: key,
          upload: 0,
          download: 0,
          total: 0,
          count: 0
        }
        existing.upload += s.upload
        existing.download += s.download
        existing.total += s.total
        existing.count += s.count
        grouped.set(key, existing)
      }
      return Array.from(grouped.values()).sort((a, b) => b.total - a.total)
    },
    fetchIPInfo: async (_urlArg?: unknown, directArg?: unknown) => {
      const direct = directArg === true
      let activeLeaf = 'DIRECT'
      if (!direct && state.groupsList.length > 0) {
        const primary =
          state.groupsList.find((g) => g.type === 'Selector' && g.name !== 'GLOBAL') ??
          state.groupsList[0]
        let current = String(primary?.now ?? '')
        const visited = new Set<string>()
        while (current && !visited.has(current)) {
          visited.add(current)
          const nested = state.groupsList.find((g) => g.name === current)
          if (nested?.now) {
            current = String(nested.now)
            continue
          }
          break
        }
        activeLeaf = current || activeLeaf
      }

      const upper = activeLeaf.toUpperCase()
      const seededHealth = state.proxyHealth[activeLeaf]
      const mkProfile = (
        ip: string,
        country: string,
        country_code: string,
        city: string,
        latitude: number,
        longitude: number,
        asn: number,
        asn_organization: string
      ) => ({ ip, country, country_code, city, latitude, longitude, asn, asn_organization })
      const countryProfiles: Record<string, ReturnType<typeof mkProfile>> = {
        AE: mkProfile(
          '185.107.56.31',
          'United Arab Emirates',
          'AE',
          'Dubai',
          25.2048,
          55.2708,
          5384,
          'Emirates Telecom'
        ),
        MD: mkProfile(
          '185.181.229.18',
          'Moldova',
          'MD',
          'Chisinau',
          47.0105,
          28.8638,
          8926,
          'Moldtelecom'
        ),
        TH: mkProfile(
          '203.150.19.44',
          'Thailand',
          'TH',
          'Bangkok',
          13.7563,
          100.5018,
          132061,
          'CS Loxinfo'
        ),
        MY: mkProfile(
          '103.252.118.21',
          'Malaysia',
          'MY',
          'Kuala Lumpur',
          3.139,
          101.6869,
          4788,
          'TM Net'
        ),
        ID: mkProfile(
          '103.147.92.35',
          'Indonesia',
          'ID',
          'Jakarta',
          -6.2088,
          106.8456,
          7713,
          'Telkom Indonesia'
        ),
        PH: mkProfile(
          '122.54.180.17',
          'Philippines',
          'PH',
          'Manila',
          14.5995,
          120.9842,
          9299,
          'PLDT'
        ),
        TR: mkProfile(
          '185.85.190.42',
          'Turkey',
          'TR',
          'Istanbul',
          41.0082,
          28.9784,
          9121,
          'Turk Telekom'
        ),
        AU: mkProfile(
          '139.99.212.14',
          'Australia',
          'AU',
          'Sydney',
          -33.8688,
          151.2093,
          16276,
          'OVH Sydney'
        ),
        US: mkProfile(
          '104.244.78.15',
          'United States',
          'US',
          'Los Angeles',
          34.0522,
          -118.2437,
          25820,
          'IT7 Networks'
        ),
        JP: mkProfile(
          '45.76.198.64',
          'Japan',
          'JP',
          'Tokyo',
          35.6762,
          139.6503,
          20473,
          'Vultr Tokyo'
        ),
        KR: mkProfile(
          '13.125.98.42',
          'South Korea',
          'KR',
          'Seoul',
          37.5665,
          126.978,
          16509,
          'Amazon Seoul'
        ),
        DE: mkProfile(
          '172.104.132.18',
          'Germany',
          'DE',
          'Frankfurt',
          50.1109,
          8.6821,
          63949,
          'Akamai Frankfurt'
        ),
        GB: mkProfile(
          '178.79.138.22',
          'United Kingdom',
          'GB',
          'London',
          51.5074,
          -0.1278,
          63949,
          'Akamai London'
        ),
        SG: mkProfile(
          '103.216.122.18',
          'Singapore',
          'SG',
          'Singapore',
          1.3521,
          103.8198,
          45102,
          'Alibaba Cloud SG'
        ),
        HK: mkProfile(
          '203.198.23.41',
          'Hong Kong',
          'HK',
          'Hong Kong',
          22.3193,
          114.1694,
          4760,
          'HKT Limited'
        )
      }
      const baseSeeded = seededHealth?.country ? countryProfiles[seededHealth.country] : undefined
      const matchers: Array<[RegExp, ReturnType<typeof mkProfile>]> = [
        [
          /SAN\s*JOSE/i,
          mkProfile(
            '198.18.42.91',
            'United States',
            'US',
            'San Jose',
            37.3382,
            -121.8863,
            13335,
            'Cloudflare Edge'
          )
        ],
        [
          /SEATTLE/i,
          mkProfile(
            '198.18.55.12',
            'United States',
            'US',
            'Seattle',
            47.6062,
            -122.3321,
            16509,
            'Amazon AWS'
          )
        ],
        [/\bUS\b|LOS\s*ANGELES|UNITED\s*STATES|美国|🇺🇸/i, countryProfiles.US],
        [
          /OSAKA/i,
          mkProfile(
            '153.127.84.19',
            'Japan',
            'JP',
            'Osaka',
            34.6937,
            135.5023,
            9370,
            'Sakura Internet'
          )
        ],
        [/\bJP\b|TOKYO|JAPAN|日本|🇯🇵/i, countryProfiles.JP],
        [/\bKR\b|SEOUL|KOREA|韩国|🇰🇷/i, countryProfiles.KR],
        [/\bDE\b|GERMANY|FRANKFURT|德国|🇩🇪/i, countryProfiles.DE],
        [/\bGB\b|\bUK\b|LONDON|英国|🇬🇧/i, countryProfiles.GB],
        [/\bSG\b|SINGAPORE|新加坡|🇸🇬/i, countryProfiles.SG]
      ]
      const profile =
        upper === 'DIRECT'
          ? mkProfile(
              '116.228.89.14',
              'China',
              'CN',
              'Shanghai',
              31.2304,
              121.4737,
              4134,
              'ChinaNet'
            )
          : baseSeeded
            ? { ...baseSeeded, ip: seededHealth.ip || baseSeeded.ip }
            : (matchers.find(([re]) => re.test(activeLeaf))?.[1] ?? countryProfiles.HK)

      return {
        ...profile,
        isp: profile.asn_organization,
        connection: { asn: profile.asn, org: profile.asn_organization },
        location: {
          country: profile.country,
          country_code: profile.country_code,
          city: profile.city,
          latitude: profile.latitude,
          longitude: profile.longitude
        }
      }
    },
    getSmartOverrideContent: () => null,
    getAppInfo: async (metadataArg) => {
      const meta = (metadataArg || {}) as { process?: string; processPath?: string }
      const clean = (meta.process || '').replace(/\.exe$/i, '')
      if (isDataFixtureMode) return { name: clean, icon: '' }
      try {
        const params = new URLSearchParams()
        if (meta.process) params.set('process', meta.process)
        if (meta.processPath) params.set('processPath', meta.processPath)
        const resp = await fetch(`/__dev/app-info?${params.toString()}`)
        if (resp.ok) {
          const data = (await resp.json()) as { name?: string; icon?: string }
          return {
            name: typeof data.name === 'string' && data.name.trim() ? data.name.trim() : clean,
            icon: typeof data.icon === 'string' ? data.icon : ''
          }
        }
      } catch {
        // ignore outside Vite dev server
      }
      return { name: clean, icon: '' }
    },
    getProxyTags: () => ({}),
    setProxyTags: () => undefined,
    getProxyHealth: () => ({ ...state.proxyHealth }),
    probeProxyHealth: async (proxyName) => {
      const name = String(proxyName ?? '')
      if (state.proxyHealth[name]) return state.proxyHealth[name]
      const spec = MOCK_PROXY_SPECS[name] || LIVE_COKECLOUD_PROXIES.find((p) => p.name === name)
      const isIpLiteral = (value?: string): boolean =>
        Boolean(value && (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(value) || value.includes(':')))
      const country = /Tokyo|Osaka|日本|🇯🇵/i.test(name)
        ? 'JP'
        : /Singapore|新加坡|🇸🇬/i.test(name)
          ? 'SG'
          : /Los Angeles|San Jose|Seattle|美国|🇺🇸/i.test(name)
            ? 'US'
            : /韩国|🇰🇷/i.test(name)
              ? 'KR'
              : /德国|🇩🇪/i.test(name)
                ? 'DE'
                : /英国|🇬🇧/i.test(name)
                  ? 'GB'
                  : /泰国|🇹🇭/i.test(name)
                    ? 'TH'
                    : /马来|🇲🇾/i.test(name)
                      ? 'MY'
                      : /印尼|印度尼西亚|🇮🇩/i.test(name)
                        ? 'ID'
                        : /菲律宾|🇵🇭/i.test(name)
                          ? 'PH'
                          : /土耳其|🇹🇷/i.test(name)
                            ? 'TR'
                            : /澳|🇦🇺/i.test(name)
                              ? 'AU'
                              : /阿联酋|🇦🇪/i.test(name)
                                ? 'AE'
                                : /摩尔多瓦|🇲🇩/i.test(name)
                                  ? 'MD'
                                  : 'HK'
      const fallbackExitIp: Record<string, string> = {
        HK: '203.198.23.41',
        JP: '45.76.198.64',
        SG: '103.216.122.18',
        US: '172.105.92.14',
        KR: '13.125.98.42',
        DE: '172.104.132.18',
        GB: '178.79.138.22',
        TH: '203.150.19.44',
        MY: '103.252.118.21',
        ID: '103.147.92.35',
        PH: '122.54.180.17',
        TR: '185.85.190.42',
        AU: '139.99.212.14',
        AE: '185.107.56.31',
        MD: '185.181.229.18'
      }
      const entry: MockHealthEntry = {
        ip:
          (isIpLiteral(spec?.server) ? spec?.server : '') ||
          fallbackExitIp[country] ||
          '198.51.100.24',
        country,
        isAbuser: false,
        isDatacenter: false,
        isTor: false,
        isProxy: false,
        isVpn: false,
        companyType: 'isp',
        score: 100,
        checkedAt: Date.now(),
        source: 'ipapi.is'
      }
      state.proxyHealth[name] = entry
      return entry
    },
    getPluginConfig: () => ({ items: [] }),
    updatePluginProfile: () => undefined,
    getLocalNode: () => ({}),
    createLocalNodes: () => undefined,
    exportLocalConfig: () => ({ path: '' }),
    previewLocalConfig: () => ({}),
    getFilePath: () => [],
    readTextFile: () => '',
    openFile: () => undefined,
    openDirectory: () => undefined,
    openDevTools: () => undefined,
    quitApp: () => undefined,
    isAlwaysOnTop: () => mockAlwaysOnTop,
    setAlwaysOnTop: (value) => {
      mockAlwaysOnTop = Boolean(value)
    },
    windowMinimize: () => undefined,
    windowMaximize: () => undefined,
    windowClose: () => undefined,
    windowIsMaximized: () => false,
    updateTrayIcon: () => undefined,
    updateTrayIconImmediate: () => undefined,
    setNativeTheme: () => undefined,
    applyTheme: () => undefined,
    setTitleBarOverlay: () => undefined,
    resolveThemes: () => [{ key: 'default.css', label: 'Default' }],
    fetchThemes: () => undefined,
    getImageDataURL: () => '',
    setAlwaysOnTopState: () => undefined,
    takeDnsOverrideAutoDisabledNotice: () => null
  }

  if (typeof window !== 'undefined') {
    ;(
      window as unknown as {
        __dataCtl?: {
          setDataMode: (mode: DataFixtureMode) => void
          getDataMode: () => DataFixtureMode
        }
      }
    ).__dataCtl = {
      setDataMode(mode: DataFixtureMode): void {
        activeDataMode = mode
        closedMockConnIds.clear()
        state = createDatasetState(mode)
        emitAllConfigUpdates()
        emitTelemetry()
      },
      getDataMode(): DataFixtureMode {
        return activeDataMode
      }
    }
  }

  if (isIsolatedReview) {
    ;(
      window as unknown as {
        __reviewCtl?: {
          setStepMode: (mode: 'onboarding' | 'routing') => void
          reset: (mode: 'onboarding' | 'routing') => void
          getVersion: () => 'current' | 'new' | null
        }
      }
    ).__reviewCtl = {
      setStepMode(mode: 'onboarding' | 'routing'): void {
        if (mode === 'onboarding') {
          state.profileConfig = { current: undefined, items: [] }
          state.groupsList = []
          state.baseRules = []
        } else {
          if (state.profileConfig.items.length === 0) {
            state.profileConfig = { current: DEMO_PROFILE.id, items: [{ ...DEMO_PROFILE }] }
          }
          if (state.groupsList.length === 0) {
            state.groupsList = JSON.parse(JSON.stringify(DEMO_GROUPS))
          }
          if (state.baseRules.length === 0) {
            state.baseRules = JSON.parse(JSON.stringify(DEMO_BASE_RULES))
          }
          if (state.overrideConfig.items.length === 0) {
            state.overrideConfig = createInitialMockState('routing').overrideConfig
            state.overrideFiles = createInitialMockState('routing').overrideFiles
          }
        }
        emitAllConfigUpdates()
      },
      reset(mode: 'onboarding' | 'routing'): void {
        closedMockConnIds.clear()
        state = createInitialMockState(mode)
        emitAllConfigUpdates()
      },
      getVersion(): 'current' | 'new' | null {
        return reviewVersionParam as 'current' | 'new' | null
      }
    }
  }

  // Define window.electron
  ;(window as unknown as { electron: unknown }).electron = {
    __isBrowserShim: true,
    ipcRenderer: {
      invoke: async (channel: string, ...args: unknown[]): Promise<unknown> => {
        if (!isIsolatedReview) {
          try {
            const res = await fetch(`/api/ipc/${encodeURIComponent(channel)}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(args)
            })
            if (res.ok) {
              const payload = (await res.json()) as { result?: unknown }
              return payload.result
            }
          } catch {
            // Fall back to local mock handlers when bridge is unavailable
          }
        }
        if (channel in mockInvokeHandlers) {
          return mockInvokeHandlers[channel](...args)
        }
        if (!isIsolatedReview) {
          console.warn(`[BrowserShim] unhandled invoke channel: ${channel}`, args)
        }
        return null
      },
      on: (channel: string, callback: (...args: unknown[]) => void): (() => void) => {
        let set = listeners.get(channel)
        if (!set) {
          set = new Set()
          listeners.set(channel, set)
        }
        set.add(callback)
        return (): void => {
          listeners.get(channel)?.delete(callback)
        }
      },
      removeListener: (channel: string, callback: (...args: unknown[]) => void): void => {
        listeners.get(channel)?.delete(callback)
      },
      send: (): void => {
        // No-op in web preview shim
      }
    },
    process: {
      platform: 'win32'
    }
  }

  // Define window.api
  ;(window as unknown as { api: unknown }).api = {
    webUtils: {
      getPathForFile: (file: File): string => file.name
    }
  }
}
