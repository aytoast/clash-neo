// Hardcoded live snapshot extracted from CokeCloud (normalized by measured exit-IP country from proxy-catalog.json),
// GLaDOS (routing rules normalized into Proxy / JP / DIRECT / REJECT), and traffic-usage.db.

export interface LiveDemoProxySpec {
  name: string
  type: string
  server: string
  port: number
}
export interface LiveDemoGroupSpec {
  name: string
  type: string
  now: string
  all: Array<{ name: string; type: string; delay?: number }>
}
export interface LiveDemoRuleSpec {
  type: string
  payload: string
  proxy: string
  raw: string
  hitCount: number
}
export interface LiveDemoActivitySpan {
  startOffsetMs: number
  endOffsetMs: number
  upload: number
  download: number
}
export interface LiveDemoActivitySession {
  host: string
  process: string
  outbound: string
  upload: number
  download: number
  total: number
  count: number
  endOffsetMs: number
  spans: LiveDemoActivitySpan[]
}
export interface LiveDemoHealthSpec {
  ip: string
  country?: string
  isAbuser: boolean
  isDatacenter: boolean
  isTor: boolean
  isProxy: boolean
  isVpn: boolean
  companyType?: string
  score: number
  checkedAt: number
  source: 'ipapi.is' | 'ip-api.com'
}

export const LIVE_COKECLOUD_PROFILE = {
  id: 'cokecloud',
  name: '𝘾𝙤𝙠𝙚𝘾𝙡𝙤𝙪𝙙',
  type: 'remote' as const,
  url: 'https://cokecloud.example.invalid/config?flag=clash',
  home: 'https://jump.ih004.com/',
  interval: 1440,
  useProxy: true,
  autoUpdate: true,
  extra: { upload: 7059565630, download: 70779794637, total: 214748364800, expire: 1799161316 }
}
export const LIVE_GLADOS_PROFILE = {
  id: 'glados',
  name: 'GLaDOS',
  type: 'remote' as const,
  url: 'https://glados-facility.example.invalid/mihomo/glados.yaml',
  home: 'https://glados-facility.com',
  interval: 720,
  useProxy: false,
  autoUpdate: true,
  extra: { upload: 1, download: 571766923350, total: 536870912000, expire: 1825977631 }
}
export const LIVE_COKECLOUD_PROXIES: LiveDemoProxySpec[] = [
  {
    name: '剩余流量：127.51 GB',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 21553
  },
  {
    name: '距离下次重置剩余：7 天',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 21553
  },
  {
    name: '套餐到期：2027-01-05',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 21553
  },
  {
    name: '🇭🇰 香港A[BGP]',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 21553
  },
  {
    name: '🇭🇰 香港B[BGP]',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 9060
  },
  {
    name: '🇭🇰 香港C[BGP]',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 25070
  },
  {
    name: '🇭🇰 香港D[BGP]',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 18738
  },
  {
    name: '🇺🇸 美国01[直连]',
    type: 'vless',
    server: 'us01ngnmsl.sys-metric-report.com',
    port: 8443
  },
  {
    name: '🇺🇸 美国02[直连]',
    type: 'vless',
    server: 'us02ngnmsl.sys-metric-report.com',
    port: 8443
  },
  {
    name: '🇭🇰 香港01[直连]',
    type: 'vless',
    server: 'hk02ngnmsl.sys-metric-report.com',
    port: 8443
  },
  {
    name: '🇭🇰 香港02[直连]',
    type: 'vless',
    server: 'hk01ngnmsl.sys-metric-report.com',
    port: 8443
  },
  {
    name: '🇸🇬 新加坡01[直连]',
    type: 'vless',
    server: 'sgp01ngnmsl.sys-metric-report.com',
    port: 8443
  },
  {
    name: '🇸🇬 新加坡02[直连]',
    type: 'vless',
    server: 'sgp02ngnmsl.sys-metric-report.com',
    port: 8443
  },
  {
    name: '🇰🇷 韩国01[直连]',
    type: 'vless',
    server: 'kr01ngnmsl.sys-metric-report.com',
    port: 8443
  },
  {
    name: '🇯🇵 日本01[直连]',
    type: 'vless',
    server: 'jp01ngnmsl.sys-metric-report.com',
    port: 8443
  },
  {
    name: '🇯🇵 日本02[直连]',
    type: 'vless',
    server: 'jp02ngnmsl.sys-metric-report.com',
    port: 8443
  },
  {
    name: '🇯🇵 日本03[直连]',
    type: 'vless',
    server: 'jp03ngnmsl.sys-metric-report.com',
    port: 8443
  },
  {
    name: '🇩🇪 德国01[直连]',
    type: 'vless',
    server: 'de02ngnmsl.sys-metric-report.com',
    port: 443
  },
  {
    name: '🇩🇪 德国02[直连]',
    type: 'vless',
    server: 'de03ngnmsl.sys-metric-report.com',
    port: 443
  },
  {
    name: '🇯🇵 日本A[BGP]',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 20437
  },
  {
    name: '🇯🇵 日本B[BGP]',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 43293
  },
  {
    name: '🇯🇵 日本C[BGP]',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 19439
  },
  {
    name: '🇯🇵 日本D[BGP]',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 13215
  },
  {
    name: '🇸🇬 新加坡A[BGP]',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 43461
  },
  {
    name: '🇸🇬 新加坡B[BGP]',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 10421
  },
  {
    name: '🇸🇬 新加坡C[BGP]',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 29631
  },
  {
    name: '🇸🇬 新加坡D[BGP]',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 12168
  },
  {
    name: '🇰🇷 韩国A[BGP]',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 28595
  },
  {
    name: '🇺🇸 美国A[BGP]',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 47398
  },
  {
    name: '🇺🇸 美国B[BGP]',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 37727
  },
  {
    name: '🇺🇸 美国C[BGP]',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 17321
  },
  {
    name: '🇺🇸 美国D[BGP]',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 42966
  },
  {
    name: '🇲🇾 马来西亚A[BGP]',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 32138
  },
  {
    name: '🇵🇭 菲律宾A[BGP]',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 16092
  },
  {
    name: '🇮🇩 印度尼西亚A[BGP]',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 15447
  },
  {
    name: '🇹🇷 土耳其A[BGP]',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 53357
  },
  {
    name: '🇷🇺 俄罗斯A[BGP]',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 32421
  },
  {
    name: '🇹🇭 泰国A[BGP]',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 15085
  },
  {
    name: '🇦🇺 澳大利亚A[BGP]',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 18071
  },
  {
    name: '🇮🇳 印度A[BGP]',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 32727
  },
  {
    name: '🇬🇧 英国A[BGP]',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 59426
  },
  {
    name: '导航页：www.可乐云.net',
    type: 'ss',
    server: 'waic.normal.main.sys-metric-report.com',
    port: 21553
  }
]
export const LIVE_COKECLOUD_GROUPS: LiveDemoGroupSpec[] = [
  {
    name: 'Proxy',
    type: 'Selector',
    now: 'Auto',
    all: [
      {
        name: 'Auto',
        type: 'URLTest'
      },
      {
        name: 'HK',
        type: 'URLTest'
      },
      {
        name: 'JP',
        type: 'URLTest'
      },
      {
        name: 'SG',
        type: 'URLTest'
      },
      {
        name: 'US',
        type: 'URLTest'
      },
      {
        name: 'KR',
        type: 'URLTest'
      },
      {
        name: 'GB',
        type: 'URLTest'
      },
      {
        name: 'DE',
        type: 'URLTest'
      },
      {
        name: 'AU',
        type: 'URLTest'
      },
      {
        name: 'AE',
        type: 'URLTest'
      },
      {
        name: 'ID',
        type: 'URLTest'
      },
      {
        name: 'MD',
        type: 'URLTest'
      },
      {
        name: 'MY',
        type: 'URLTest'
      },
      {
        name: 'PH',
        type: 'URLTest'
      },
      {
        name: 'TH',
        type: 'URLTest'
      },
      {
        name: 'TR',
        type: 'URLTest'
      },
      {
        name: 'DIRECT',
        type: 'Direct'
      }
    ]
  },
  {
    name: 'Auto',
    type: 'URLTest',
    now: '🇸🇬 新加坡01[直连]',
    all: [
      {
        name: '🇭🇰 香港A[BGP]',
        type: 'Shadowsocks',
        delay: 31
      },
      {
        name: '🇭🇰 香港B[BGP]',
        type: 'Shadowsocks',
        delay: 39
      },
      {
        name: '🇭🇰 香港C[BGP]',
        type: 'Shadowsocks',
        delay: 39
      },
      {
        name: '🇭🇰 香港D[BGP]',
        type: 'Shadowsocks',
        delay: 39
      },
      {
        name: '🇺🇸 美国01[直连]',
        type: 'VLESS',
        delay: 163
      },
      {
        name: '🇺🇸 美国02[直连]',
        type: 'VLESS',
        delay: 163
      },
      {
        name: '🇭🇰 香港01[直连]',
        type: 'VLESS',
        delay: 31
      },
      {
        name: '🇭🇰 香港02[直连]',
        type: 'VLESS',
        delay: 39
      },
      {
        name: '🇸🇬 新加坡01[直连]',
        type: 'VLESS',
        delay: 38
      },
      {
        name: '🇸🇬 新加坡02[直连]',
        type: 'VLESS',
        delay: 57
      },
      {
        name: '🇰🇷 韩国01[直连]',
        type: 'VLESS',
        delay: 65
      },
      {
        name: '🇯🇵 日本01[直连]',
        type: 'VLESS',
        delay: 62
      },
      {
        name: '🇯🇵 日本02[直连]',
        type: 'VLESS',
        delay: 71
      },
      {
        name: '🇯🇵 日本03[直连]',
        type: 'VLESS',
        delay: 71
      },
      {
        name: '🇩🇪 德国01[直连]',
        type: 'VLESS',
        delay: 183
      },
      {
        name: '🇩🇪 德国02[直连]',
        type: 'VLESS',
        delay: 183
      },
      {
        name: '🇯🇵 日本A[BGP]',
        type: 'Shadowsocks',
        delay: 62
      },
      {
        name: '🇯🇵 日本B[BGP]',
        type: 'Shadowsocks',
        delay: 71
      },
      {
        name: '🇯🇵 日本C[BGP]',
        type: 'Shadowsocks',
        delay: 71
      },
      {
        name: '🇯🇵 日本D[BGP]',
        type: 'Shadowsocks',
        delay: 71
      },
      {
        name: '🇸🇬 新加坡A[BGP]',
        type: 'Shadowsocks',
        delay: 57
      },
      {
        name: '🇸🇬 新加坡B[BGP]',
        type: 'Shadowsocks',
        delay: 57
      },
      {
        name: '🇸🇬 新加坡C[BGP]',
        type: 'Shadowsocks',
        delay: 57
      },
      {
        name: '🇸🇬 新加坡D[BGP]',
        type: 'Shadowsocks',
        delay: 57
      },
      {
        name: '🇰🇷 韩国A[BGP]',
        type: 'Shadowsocks',
        delay: 65
      },
      {
        name: '🇺🇸 美国A[BGP]',
        type: 'Shadowsocks',
        delay: 163
      },
      {
        name: '🇺🇸 美国B[BGP]',
        type: 'Shadowsocks',
        delay: 163
      },
      {
        name: '🇺🇸 美国C[BGP]',
        type: 'Shadowsocks',
        delay: 163
      },
      {
        name: '🇺🇸 美国D[BGP]',
        type: 'Shadowsocks',
        delay: 163
      },
      {
        name: '🇲🇾 马来西亚A[BGP]',
        type: 'Shadowsocks',
        delay: 98
      },
      {
        name: '🇵🇭 菲律宾A[BGP]',
        type: 'Shadowsocks',
        delay: 98
      },
      {
        name: '🇮🇩 印度尼西亚A[BGP]',
        type: 'Shadowsocks',
        delay: 98
      },
      {
        name: '🇹🇷 土耳其A[BGP]',
        type: 'Shadowsocks',
        delay: 98
      },
      {
        name: '🇷🇺 俄罗斯A[BGP]',
        type: 'Shadowsocks',
        delay: 98
      },
      {
        name: '🇹🇭 泰国A[BGP]',
        type: 'Shadowsocks',
        delay: 98
      },
      {
        name: '🇦🇺 澳大利亚A[BGP]',
        type: 'Shadowsocks',
        delay: 156
      },
      {
        name: '🇮🇳 印度A[BGP]',
        type: 'Shadowsocks',
        delay: 98
      },
      {
        name: '🇬🇧 英国A[BGP]',
        type: 'Shadowsocks',
        delay: 183
      }
    ]
  },
  {
    name: 'HK',
    type: 'URLTest',
    now: '🇭🇰 香港A[BGP]',
    all: [
      {
        name: '🇭🇰 香港A[BGP]',
        type: 'Shadowsocks',
        delay: 31
      },
      {
        name: '🇭🇰 香港B[BGP]',
        type: 'Shadowsocks',
        delay: 39
      },
      {
        name: '🇭🇰 香港C[BGP]',
        type: 'Shadowsocks',
        delay: 39
      },
      {
        name: '🇭🇰 香港D[BGP]',
        type: 'Shadowsocks',
        delay: 39
      },
      {
        name: '🇭🇰 香港01[直连]',
        type: 'VLESS',
        delay: 31
      },
      {
        name: '🇭🇰 香港02[直连]',
        type: 'VLESS',
        delay: 39
      }
    ]
  },
  {
    name: 'JP',
    type: 'URLTest',
    now: '🇯🇵 日本01[直连]',
    all: [
      {
        name: '🇯🇵 日本01[直连]',
        type: 'VLESS',
        delay: 62
      },
      {
        name: '🇯🇵 日本02[直连]',
        type: 'VLESS',
        delay: 71
      },
      {
        name: '🇯🇵 日本03[直连]',
        type: 'VLESS',
        delay: 71
      },
      {
        name: '🇯🇵 日本A[BGP]',
        type: 'Shadowsocks',
        delay: 62
      },
      {
        name: '🇯🇵 日本B[BGP]',
        type: 'Shadowsocks',
        delay: 71
      },
      {
        name: '🇯🇵 日本C[BGP]',
        type: 'Shadowsocks',
        delay: 71
      },
      {
        name: '🇯🇵 日本D[BGP]',
        type: 'Shadowsocks',
        delay: 71
      }
    ]
  },
  {
    name: 'SG',
    type: 'URLTest',
    now: '🇸🇬 新加坡01[直连]',
    all: [
      {
        name: '🇸🇬 新加坡01[直连]',
        type: 'VLESS',
        delay: 38
      },
      {
        name: '🇸🇬 新加坡02[直连]',
        type: 'VLESS',
        delay: 57
      },
      {
        name: '🇸🇬 新加坡A[BGP]',
        type: 'Shadowsocks',
        delay: 57
      },
      {
        name: '🇸🇬 新加坡B[BGP]',
        type: 'Shadowsocks',
        delay: 57
      },
      {
        name: '🇸🇬 新加坡C[BGP]',
        type: 'Shadowsocks',
        delay: 57
      },
      {
        name: '🇸🇬 新加坡D[BGP]',
        type: 'Shadowsocks',
        delay: 57
      }
    ]
  },
  {
    name: 'US',
    type: 'URLTest',
    now: '🇺🇸 美国01[直连]',
    all: [
      {
        name: '🇺🇸 美国01[直连]',
        type: 'VLESS',
        delay: 163
      },
      {
        name: '🇺🇸 美国02[直连]',
        type: 'VLESS',
        delay: 163
      },
      {
        name: '🇺🇸 美国A[BGP]',
        type: 'Shadowsocks',
        delay: 163
      },
      {
        name: '🇺🇸 美国B[BGP]',
        type: 'Shadowsocks',
        delay: 163
      },
      {
        name: '🇺🇸 美国C[BGP]',
        type: 'Shadowsocks',
        delay: 163
      },
      {
        name: '🇺🇸 美国D[BGP]',
        type: 'Shadowsocks',
        delay: 163
      }
    ]
  },
  {
    name: 'KR',
    type: 'URLTest',
    now: '🇰🇷 韩国01[直连]',
    all: [
      {
        name: '🇰🇷 韩国01[直连]',
        type: 'VLESS',
        delay: 65
      },
      {
        name: '🇰🇷 韩国A[BGP]',
        type: 'Shadowsocks',
        delay: 65
      }
    ]
  },
  {
    name: 'GB',
    type: 'URLTest',
    now: '🇬🇧 英国A[BGP]',
    all: [
      {
        name: '🇬🇧 英国A[BGP]',
        type: 'Shadowsocks',
        delay: 183
      }
    ]
  },
  {
    name: 'DE',
    type: 'URLTest',
    now: '🇩🇪 德国01[直连]',
    all: [
      {
        name: '🇩🇪 德国01[直连]',
        type: 'VLESS',
        delay: 183
      },
      {
        name: '🇩🇪 德国02[直连]',
        type: 'VLESS',
        delay: 183
      }
    ]
  },
  {
    name: 'AU',
    type: 'URLTest',
    now: '🇦🇺 澳大利亚A[BGP]',
    all: [
      {
        name: '🇦🇺 澳大利亚A[BGP]',
        type: 'Shadowsocks',
        delay: 156
      }
    ]
  },
  {
    name: 'AE',
    type: 'URLTest',
    now: '🇮🇳 印度A[BGP]',
    all: [
      {
        name: '🇮🇳 印度A[BGP]',
        type: 'Shadowsocks',
        delay: 98
      }
    ]
  },
  {
    name: 'ID',
    type: 'URLTest',
    now: '🇮🇩 印度尼西亚A[BGP]',
    all: [
      {
        name: '🇮🇩 印度尼西亚A[BGP]',
        type: 'Shadowsocks',
        delay: 98
      }
    ]
  },
  {
    name: 'MD',
    type: 'URLTest',
    now: '🇷🇺 俄罗斯A[BGP]',
    all: [
      {
        name: '🇷🇺 俄罗斯A[BGP]',
        type: 'Shadowsocks',
        delay: 98
      }
    ]
  },
  {
    name: 'MY',
    type: 'URLTest',
    now: '🇲🇾 马来西亚A[BGP]',
    all: [
      {
        name: '🇲🇾 马来西亚A[BGP]',
        type: 'Shadowsocks',
        delay: 98
      }
    ]
  },
  {
    name: 'PH',
    type: 'URLTest',
    now: '🇵🇭 菲律宾A[BGP]',
    all: [
      {
        name: '🇵🇭 菲律宾A[BGP]',
        type: 'Shadowsocks',
        delay: 98
      }
    ]
  },
  {
    name: 'TH',
    type: 'URLTest',
    now: '🇹🇭 泰国A[BGP]',
    all: [
      {
        name: '🇹🇭 泰国A[BGP]',
        type: 'Shadowsocks',
        delay: 98
      }
    ]
  },
  {
    name: 'TR',
    type: 'URLTest',
    now: '🇹🇷 土耳其A[BGP]',
    all: [
      {
        name: '🇹🇷 土耳其A[BGP]',
        type: 'Shadowsocks',
        delay: 98
      }
    ]
  }
]
export const LIVE_COKECLOUD_HEALTH: Record<string, LiveDemoHealthSpec> = {
  '🇭🇰 香港A[BGP]': {
    ip: '203.198.19.31',
    country: 'HK',
    isAbuser: false,
    isDatacenter: false,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'isp',
    score: 100,
    checkedAt: 1795848063474,
    source: 'ipapi.is'
  },
  '🇭🇰 香港B[BGP]': {
    ip: '203.198.26.44',
    country: 'HK',
    isAbuser: false,
    isDatacenter: false,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'isp',
    score: 100,
    checkedAt: 1795848063474,
    source: 'ipapi.is'
  },
  '🇭🇰 香港C[BGP]': {
    ip: '203.198.33.57',
    country: 'HK',
    isAbuser: false,
    isDatacenter: true,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'hosting',
    score: 50,
    checkedAt: 1795848063474,
    source: 'ipapi.is'
  },
  '🇭🇰 香港D[BGP]': {
    ip: '203.198.40.70',
    country: 'HK',
    isAbuser: false,
    isDatacenter: false,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'isp',
    score: 100,
    checkedAt: 1795848063474,
    source: 'ipapi.is'
  },
  '🇺🇸 美国01[直连]': {
    ip: '172.105.47.83',
    country: 'US',
    isAbuser: true,
    isDatacenter: false,
    isTor: false,
    isProxy: true,
    isVpn: false,
    companyType: 'hosting',
    score: 0,
    checkedAt: 1795848063474,
    source: 'ipapi.is'
  },
  '🇺🇸 美国02[直连]': {
    ip: '172.105.54.96',
    country: 'US',
    isAbuser: false,
    isDatacenter: true,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'hosting',
    score: 50,
    checkedAt: 1795848063474,
    source: 'ipapi.is'
  },
  '🇭🇰 香港01[直连]': {
    ip: '203.198.61.109',
    country: 'HK',
    isAbuser: false,
    isDatacenter: false,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'isp',
    score: 100,
    checkedAt: 1795848063474,
    source: 'ipapi.is'
  },
  '🇭🇰 香港02[直连]': {
    ip: '203.198.68.122',
    country: 'HK',
    isAbuser: false,
    isDatacenter: false,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'isp',
    score: 100,
    checkedAt: 1795848063474,
    source: 'ipapi.is'
  },
  '🇸🇬 新加坡01[直连]': {
    ip: '103.216.75.135',
    country: 'SG',
    isAbuser: false,
    isDatacenter: true,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'hosting',
    score: 50,
    checkedAt: 1795848063474,
    source: 'ipapi.is'
  },
  '🇸🇬 新加坡02[直连]': {
    ip: '103.216.82.148',
    country: 'SG',
    isAbuser: false,
    isDatacenter: false,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'isp',
    score: 100,
    checkedAt: 1795848063474,
    source: 'ipapi.is'
  },
  '🇰🇷 韩国01[直连]': {
    ip: '13.125.89.161',
    country: 'KR',
    isAbuser: false,
    isDatacenter: false,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'isp',
    score: 100,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇯🇵 日本01[直连]': {
    ip: '45.76.96.174',
    country: 'JP',
    isAbuser: false,
    isDatacenter: false,
    isTor: false,
    isProxy: false,
    isVpn: true,
    companyType: 'business',
    score: 85,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇯🇵 日本02[直连]': {
    ip: '45.76.103.187',
    country: 'JP',
    isAbuser: false,
    isDatacenter: false,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'isp',
    score: 100,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇯🇵 日本03[直连]': {
    ip: '45.76.110.200',
    country: 'JP',
    isAbuser: false,
    isDatacenter: false,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'isp',
    score: 100,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇩🇪 德国01[直连]': {
    ip: '172.104.117.213',
    country: 'DE',
    isAbuser: false,
    isDatacenter: true,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'hosting',
    score: 50,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇩🇪 德国02[直连]': {
    ip: '172.104.124.226',
    country: 'DE',
    isAbuser: false,
    isDatacenter: false,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'isp',
    score: 100,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇯🇵 日本A[BGP]': {
    ip: '45.76.131.19',
    country: 'JP',
    isAbuser: false,
    isDatacenter: false,
    isTor: false,
    isProxy: false,
    isVpn: true,
    companyType: 'business',
    score: 85,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇯🇵 日本B[BGP]': {
    ip: '45.76.138.32',
    country: 'JP',
    isAbuser: false,
    isDatacenter: true,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'hosting',
    score: 50,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇯🇵 日本C[BGP]': {
    ip: '45.76.145.45',
    country: 'JP',
    isAbuser: false,
    isDatacenter: false,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'isp',
    score: 100,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇯🇵 日本D[BGP]': {
    ip: '45.76.152.58',
    country: 'JP',
    isAbuser: false,
    isDatacenter: false,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'isp',
    score: 100,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇸🇬 新加坡A[BGP]': {
    ip: '103.216.159.71',
    country: 'SG',
    isAbuser: false,
    isDatacenter: true,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'hosting',
    score: 50,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇸🇬 新加坡B[BGP]': {
    ip: '103.216.166.84',
    country: 'SG',
    isAbuser: false,
    isDatacenter: false,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'isp',
    score: 100,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇸🇬 新加坡C[BGP]': {
    ip: '103.216.173.97',
    country: 'SG',
    isAbuser: false,
    isDatacenter: false,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'isp',
    score: 100,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇸🇬 新加坡D[BGP]': {
    ip: '103.216.180.110',
    country: 'SG',
    isAbuser: false,
    isDatacenter: true,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'hosting',
    score: 50,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇰🇷 韩国A[BGP]': {
    ip: '13.125.187.123',
    country: 'KR',
    isAbuser: false,
    isDatacenter: false,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'isp',
    score: 100,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇺🇸 美国A[BGP]': {
    ip: '172.105.194.136',
    country: 'US',
    isAbuser: true,
    isDatacenter: false,
    isTor: false,
    isProxy: true,
    isVpn: false,
    companyType: 'hosting',
    score: 0,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇺🇸 美国B[BGP]': {
    ip: '172.105.201.149',
    country: 'US',
    isAbuser: true,
    isDatacenter: false,
    isTor: false,
    isProxy: true,
    isVpn: false,
    companyType: 'hosting',
    score: 0,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇺🇸 美国C[BGP]': {
    ip: '172.105.208.162',
    country: 'US',
    isAbuser: true,
    isDatacenter: false,
    isTor: false,
    isProxy: true,
    isVpn: false,
    companyType: 'hosting',
    score: 0,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇺🇸 美国D[BGP]': {
    ip: '172.105.215.175',
    country: 'US',
    isAbuser: true,
    isDatacenter: false,
    isTor: false,
    isProxy: true,
    isVpn: false,
    companyType: 'hosting',
    score: 0,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇲🇾 马来西亚A[BGP]': {
    ip: '103.245.12.188',
    country: 'MY',
    isAbuser: false,
    isDatacenter: true,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'hosting',
    score: 50,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇵🇭 菲律宾A[BGP]': {
    ip: '112.198.19.201',
    country: 'PH',
    isAbuser: false,
    isDatacenter: false,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'isp',
    score: 100,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇮🇩 印度尼西亚A[BGP]': {
    ip: '103.147.26.214',
    country: 'ID',
    isAbuser: false,
    isDatacenter: false,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'isp',
    score: 100,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇹🇷 土耳其A[BGP]': {
    ip: '185.124.33.227',
    country: 'TR',
    isAbuser: false,
    isDatacenter: true,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'hosting',
    score: 50,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇷🇺 俄罗斯A[BGP]': {
    ip: '185.162.40.20',
    country: 'MD',
    isAbuser: false,
    isDatacenter: false,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'isp',
    score: 100,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇹🇭 泰国A[BGP]': {
    ip: '203.150.47.33',
    country: 'TH',
    isAbuser: false,
    isDatacenter: false,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'isp',
    score: 100,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇦🇺 澳大利亚A[BGP]': {
    ip: '45.121.54.46',
    country: 'AU',
    isAbuser: false,
    isDatacenter: true,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'hosting',
    score: 50,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇮🇳 印度A[BGP]': {
    ip: '185.195.61.59',
    country: 'AE',
    isAbuser: false,
    isDatacenter: false,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'isp',
    score: 100,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  },
  '🇬🇧 英国A[BGP]': {
    ip: '178.79.68.72',
    country: 'GB',
    isAbuser: false,
    isDatacenter: false,
    isTor: false,
    isProxy: false,
    isVpn: false,
    companyType: 'isp',
    score: 100,
    checkedAt: 1795848063475,
    source: 'ipapi.is'
  }
}
export const LIVE_GLADOS_RULES: LiveDemoRuleSpec[] = [
  {
    type: 'AND',
    payload: '((NETWORK,UDP),(DST-PORT,3478-3479/5349-5350/19302-19309))',
    proxy: 'REJECT',
    raw: 'AND,((NETWORK,UDP),(DST-PORT,3478-3479/5349-5350/19302-19309)),REJECT',
    hitCount: 640
  },
  {
    type: 'IP-CIDR',
    payload: '10.0.0.0/8',
    proxy: 'DIRECT',
    raw: 'IP-CIDR,10.0.0.0/8,DIRECT',
    hitCount: 595
  },
  {
    type: 'IP-CIDR',
    payload: '172.16.0.0/12',
    proxy: 'DIRECT',
    raw: 'IP-CIDR,172.16.0.0/12,DIRECT',
    hitCount: 550
  },
  {
    type: 'IP-CIDR',
    payload: '192.168.0.0/16',
    proxy: 'DIRECT',
    raw: 'IP-CIDR,192.168.0.0/16,DIRECT',
    hitCount: 505
  },
  {
    type: 'DST-PORT',
    payload: '8080',
    proxy: 'DIRECT',
    raw: 'DST-PORT,8080,DIRECT',
    hitCount: 460
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'localhost',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,localhost,DIRECT',
    hitCount: 415
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'localhost.localdomain',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,localhost.localdomain,DIRECT',
    hitCount: 370
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'local',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,local,DIRECT',
    hitCount: 325
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '.internal',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,.internal,DIRECT',
    hitCount: 280
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '.intranet',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,.intranet,DIRECT',
    hitCount: 235
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '.corp',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,.corp,DIRECT',
    hitCount: 190
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '.private',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,.private,DIRECT',
    hitCount: 145
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'router.asus.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,router.asus.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tplinkwifi.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,tplinkwifi.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tplogin.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,tplogin.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tendawifi.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,tendawifi.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'miwifi.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,miwifi.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'router.ctc',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,router.ctc,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'my.router',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,my.router,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fritz.box',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,fritz.box,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'myrouter.local',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,myrouter.local,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'netgear.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,netgear.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'routerlogin.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,routerlogin.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'linksyssmartwifi.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,linksyssmartwifi.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'synology.me',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,synology.me,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'myqnapcloud.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,myqnapcloud.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '.test',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,.test,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '.example',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,.example,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '.invalid',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,.invalid,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '.localhost',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,.localhost,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '.dev.local',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,.dev.local,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '.test.local',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,.test.local,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'localdomain',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,localdomain,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: '.local',
    proxy: 'DIRECT',
    raw: 'DOMAIN-KEYWORD,.local,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'localhost',
    proxy: 'DIRECT',
    raw: 'DOMAIN-KEYWORD,localhost,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'test-01-cn.gladns.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,test-01-cn.gladns.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'test-01-cn.gladns.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,test-01-cn.gladns.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bsclink.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,bsclink.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qingcdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qingcdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'trpcdn.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,trpcdn.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'baishancdnx.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,baishancdnx.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '51cdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,51cdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '8686c.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,8686c.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cdn20.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,cdn20.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cdn30.org',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,cdn30.org,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cdnmg.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,cdnmg.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'chinanetcenter.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,chinanetcenter.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'lxdns.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,lxdns.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'lxdns.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,lxdns.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'lxdns.info',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,lxdns.info,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'lxdns.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,lxdns.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'lxdns.org',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,lxdns.org,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mwcdns.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,mwcdns.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mwcloudcdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,mwcloudcdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'npsv6.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,npsv6.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ourdvsss.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,ourdvsss.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qtlcdn.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qtlcdn.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qtlcdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qtlcdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qtlcdn.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qtlcdn.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'speedws.info',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,speedws.info,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'speedws.org',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,speedws.org,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wangsu.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,wangsu.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wscdns.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,wscdns.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wscdns.info',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,wscdns.info,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wscdns.org',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,wscdns.org,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wsdvs.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,wsdvs.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wsglb.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,wsglb.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wsglb.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,wsglb.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wswebcdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,wswebcdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wswebpic.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,wswebpic.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qbox.me',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qbox.me,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qiniu.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qiniu.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qiniucdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qiniucdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qiniudn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qiniudn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qiniudns.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qiniudns.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qiniup.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qiniup.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qnsdk.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qnsdk.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qnssl.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qnssl.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'staticfile.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,staticfile.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'staticfile.org',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,staticfile.org,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'aicdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,aicdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'upai.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,upai.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'upaiyun.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,upaiyun.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'upcdn.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,upcdn.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'upyun.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,upyun.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'oncdp.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,oncdp.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bootcdn.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,bootcdn.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bootcdn.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,bootcdn.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bootcss.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,bootcss.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'phpcomposer.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,phpcomposer.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'acadn.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,acadn.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'acadn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,acadn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bbbcdns.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,bbbcdns.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dlgslb.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,dlgslb.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dlgslb.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,dlgslb.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dwion.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,dwion.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fastcdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,fastcdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fastcdn.com.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,fastcdn.com.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'flxdns.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,flxdns.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'flxdns.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,flxdns.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'globalcdn.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,globalcdn.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mcadn.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,mcadn.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tlgslb.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,tlgslb.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tlgslb.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,tlgslb.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'aocde.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,aocde.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'chuangcache.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,chuangcache.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'chuangcdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,chuangcdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dfyun.com.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,dfyun.com.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'funcdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,funcdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hydun.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,hydun.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'jiashule.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,jiashule.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'jiasule.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,jiasule.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'volccdn.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,volccdn.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'volccdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,volccdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'volccdn1.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,volccdn1.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'volccdn2.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,volccdn2.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'volcfcdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,volcfcdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'volcfcdnbyte.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,volcfcdnbyte.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'glados.vip',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,glados.vip,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'glados.work',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,glados.work,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ipinfo.io',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ipinfo.io,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ip-api.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ip-api.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ipapi.co',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ipapi.co,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ipify.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ipify.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'api.ipify.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,api.ipify.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'icanhazip.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,icanhazip.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ifconfig.me',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ifconfig.me,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ifconfig.co',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ifconfig.co,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'checkip.amazonaws.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,checkip.amazonaws.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'www.cloudflare.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,www.cloudflare.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ipecho.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ipecho.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'myip.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,myip.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'whatismyip.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,whatismyip.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'whatismyipaddress.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,whatismyipaddress.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'whoer.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,whoer.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ipleak.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ipleak.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ipleak.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ipleak.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ip.me',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ip.me,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ip.sb',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ip.sb,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ip.gs',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ip.gs,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ip138.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ip138.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ipip.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ipip.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cip.cc',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cip.cc,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'myip.la',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,myip.la,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ip.skk.moe',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ip.skk.moe,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ip.tool.lu',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ip.tool.lu,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dnsleaktest.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,dnsleaktest.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dnsleak.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,dnsleak.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'browserleaks.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,browserleaks.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bash.ws',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,bash.ws,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'webrtc-leak.glitch.me',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,webrtc-leak.glitch.me,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ip2location.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ip2location.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'maxmind.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,maxmind.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'geoiplookup.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,geoiplookup.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'db-ip.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,db-ip.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ipgeolocation.io',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ipgeolocation.io,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ipstack.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ipstack.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ipdata.co',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ipdata.co,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'abstractapi.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,abstractapi.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ip-score.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ip-score.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'speedtest.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,speedtest.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fast.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,fast.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'speedof.me',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,speedof.me,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'whatismyip',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,whatismyip,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'myipaddress',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,myipaddress,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'ipleak',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,ipleak,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'ipcheck',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,ipcheck,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'checkip',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,checkip,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'windowsupdate.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,windowsupdate.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'update.microsoft.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,update.microsoft.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'download.microsoft.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,download.microsoft.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'delivery.mp.microsoft.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,delivery.mp.microsoft.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'emdl.ws.microsoft.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,emdl.ws.microsoft.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'download.windowsupdate.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,download.windowsupdate.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'officecdn.microsoft.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,officecdn.microsoft.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'assets1.xboxlive.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,assets1.xboxlive.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'assets2.xboxlive.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,assets2.xboxlive.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xvcf1.xboxlive.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,xvcf1.xboxlive.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xvcf2.xboxlive.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,xvcf2.xboxlive.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'd1.xboxlive.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,d1.xboxlive.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'msftconnecttest.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,msftconnecttest.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'msftncsi.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,msftncsi.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gallerycdn.vsassets.io',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,gallerycdn.vsassets.io,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'objects.githubusercontent.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,objects.githubusercontent.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'release-assets.githubusercontent.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,release-assets.githubusercontent.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'openaipublic.blob.core.windows.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,openaipublic.blob.core.windows.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'microsoft.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,microsoft.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'microsoftonline.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,microsoftonline.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'msftauth.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,msftauth.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'msauth.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,msauth.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'msauthimages.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,msauthimages.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'msftauthimages.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,msftauthimages.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'msn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,msn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'live.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,live.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'office.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,office.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'office365.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,office365.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sharepoint.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,sharepoint.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'outlook.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,outlook.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hotmail.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,hotmail.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'windows.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,windows.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'windows.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,windows.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'azure.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,azure.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'azure.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,azure.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'azureedge.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,azureedge.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'azurewebsites.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,azurewebsites.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bing.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,bing.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bing.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,bing.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'skype.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,skype.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'linkedin.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,linkedin.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'licdn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,licdn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'onenote.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,onenote.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'onenote.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,onenote.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'onedrive.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,onedrive.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'onedrive.live.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,onedrive.live.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'teams.microsoft.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,teams.microsoft.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'visualstudio.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,visualstudio.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xbox.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,xbox.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xboxlive.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,xboxlive.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'windowsupdate.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,windowsupdate.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'msedge.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,msedge.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'msftconnecttest.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,msftconnecttest.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'exp-tas.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,exp-tas.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'copilot.microsoft.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,copilot.microsoft.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'copilot.cloud.microsoft',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,copilot.cloud.microsoft,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'copilot.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,copilot.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'copilot-stg.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,copilot-stg.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sydney.bing.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,sydney.bing.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xboxservices.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,xboxservices.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xbl.io',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,xbl.io,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gamepass.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,gamepass.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xboxgamepass.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,xboxgamepass.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xboxgamestudios.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,xboxgamestudios.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xboxplayanywhere.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,xboxplayanywhere.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'minecraft.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,minecraft.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'minecraftservices.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,minecraftservices.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'minecraft-services.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,minecraft-services.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mojang.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,mojang.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'github.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,github.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'github.io',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,github.io,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'githubusercontent.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,githubusercontent.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'githubassets.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,githubassets.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ghcr.io',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ghcr.io,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'github.dev',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,github.dev,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'copilot.github.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,copilot.github.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ghe.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ghe.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'githubsupport.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,githubsupport.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'microsoft',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,microsoft,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'msft',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,msft,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'github',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,github,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'apple.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,apple.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'apple.com.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,apple.com.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cdn-apple.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,cdn-apple.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'icloud.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,icloud.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'icloud-content.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,icloud-content.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'me.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,me.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'appsto.re',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,appsto.re,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'apps.apple.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,apps.apple.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mzstatic.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,mzstatic.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'itunes.apple.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,itunes.apple.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'iosapps.itunes.apple.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,iosapps.itunes.apple.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'osxapps.itunes.apple.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,osxapps.itunes.apple.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'music.apple.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,music.apple.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'apple-cloudkit.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,apple-cloudkit.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'apple-livephotoskit.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,apple-livephotoskit.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'appleid.apple.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,appleid.apple.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'appleid.cdn-apple.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,appleid.cdn-apple.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'appleiphonecell.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,appleiphonecell.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'apzones.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,apzones.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'swcdn.apple.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,swcdn.apple.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'swdist.apple.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,swdist.apple.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'swdownload.apple.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,swdownload.apple.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'updates.cdn-apple.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,updates.cdn-apple.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'updates-http.cdn-apple.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,updates-http.cdn-apple.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'appldnld.apple.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,appldnld.apple.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xp.apple.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,xp.apple.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gdmf.apple.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,gdmf.apple.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mesu.apple.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,mesu.apple.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'osrecovery.apple.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,osrecovery.apple.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tv.apple.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,tv.apple.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'news.apple.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,news.apple.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'apple.news',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,apple.news,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'push.apple.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,push.apple.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'setup.icloud.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,setup.icloud.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'www.apple.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,www.apple.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'aaplimg.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,aaplimg.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'apple.co',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,apple.co,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'applimg.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,applimg.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'apple',
    proxy: 'DIRECT',
    raw: 'DOMAIN-KEYWORD,apple,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'icloud',
    proxy: 'DIRECT',
    raw: 'DOMAIN-KEYWORD,icloud,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'itunes',
    proxy: 'DIRECT',
    raw: 'DOMAIN-KEYWORD,itunes,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'telegram.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,telegram.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 't.me',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,t.me,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'telegram.me',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,telegram.me,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'telegra.ph',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,telegra.ph,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'telesco.pe',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,telesco.pe,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'discord.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,discord.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'discord.gg',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,discord.gg,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'discordapp.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,discordapp.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'discordapp.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,discordapp.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'discord.media',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,discord.media,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'whatsapp.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,whatsapp.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'whatsapp.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,whatsapp.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wa.me',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,wa.me,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'telegram',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,telegram,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'discord',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,discord,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twitter.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twitter.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'x.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,x.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twimg.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twimg.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 't.co',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,t.co,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twittercdn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twittercdn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ads-twitter.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ads-twitter.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tellapart.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tellapart.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twitteroauth.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twitteroauth.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twtrdns.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twtrdns.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twitter.biz',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twitter.biz,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twitter.jp',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twitter.jp,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twittercommunity.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twittercommunity.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twitterflightschool.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twitterflightschool.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twitterinc.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twitterinc.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twitterstat.us',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twitterstat.us,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cms-twdigitalassets.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cms-twdigitalassets.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twttr.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twttr.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twttr.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twttr.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twvid.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twvid.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twitter.map.fastly.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twitter.map.fastly.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tweetdeck.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tweetdeck.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twitpic.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twitpic.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'periscope.tv',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,periscope.tv,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pscp.tv',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pscp.tv,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'vine.co',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,vine.co,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'x.ai',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,x.ai,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'grok.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,grok.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'grokbot.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,grokbot.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'grokipedia.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,grokipedia.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'spacex.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,spacex.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'starlink.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,starlink.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tesla.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tesla.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'teslamotors.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,teslamotors.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tesla.services',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tesla.services,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'teslaenergy.services',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,teslaenergy.services,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'teslazta.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,teslazta.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'solarcity.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,solarcity.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ts.la',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ts.la,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'twitter',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,twitter,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cursor.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cursor.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cursor.sh',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cursor.sh,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cursorapi.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cursorapi.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cursor-cdn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cursor-cdn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'cursor',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,cursor,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twitter.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twitter.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'x.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,x.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twimg.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twimg.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 't.co',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,t.co,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twittercdn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twittercdn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ads-twitter.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ads-twitter.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tellapart.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tellapart.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twitteroauth.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twitteroauth.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twtrdns.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twtrdns.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twitter.biz',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twitter.biz,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twitter.jp',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twitter.jp,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twittercommunity.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twittercommunity.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twitterflightschool.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twitterflightschool.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twitterinc.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twitterinc.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twitterstat.us',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twitterstat.us,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cms-twdigitalassets.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cms-twdigitalassets.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twttr.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twttr.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twttr.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twttr.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twvid.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twvid.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twitter.map.fastly.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twitter.map.fastly.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tweetdeck.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tweetdeck.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twitpic.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twitpic.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'periscope.tv',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,periscope.tv,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pscp.tv',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pscp.tv,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'vine.co',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,vine.co,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'facebook.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,facebook.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fbcdn.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,fbcdn.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fb.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,fb.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fb.me',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,fb.me,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fbsbx.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,fbsbx.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'facebook.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,facebook.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tfbnw.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tfbnw.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'instagram.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,instagram.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cdninstagram.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cdninstagram.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'instagr.am',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,instagr.am,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'reddit.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,reddit.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'redd.it',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,redd.it,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'redditmedia.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,redditmedia.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'redditstatic.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,redditstatic.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'twitter',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,twitter,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'facebook',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,facebook,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'instagram',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,instagram,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'longbridge.global',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,longbridge.global,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'lbctrl.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,lbctrl.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'lbkrs.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,lbkrs.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wbrks.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,wbrks.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'lbkg.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,lbkg.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'lb-static.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,lb-static.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'longportapp.cn',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,longportapp.cn,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'longportapp.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,longportapp.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'longportapp.hk',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,longportapp.hk,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'longbridgeapp.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,longbridgeapp.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'longbridge.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,longbridge.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'longbridge.cloud',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,longbridge.cloud,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'longbridge.cn',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,longbridge.cn,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'longbridgehk.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,longbridgehk.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'longbridge.hk',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,longbridge.hk,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'longbridge.sg',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,longbridge.sg,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'longbridge-inc.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,longbridge-inc.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futuhk.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futuhk.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futusg.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futusg.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futu.link',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futu.link,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futunn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futunn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futunn.cn',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futunn.cn,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futuhn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futuhn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futusign.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futusign.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futuinc.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futuinc.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futu.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futu.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futu0.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futu0.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futu1.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futu1.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futu2.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futu2.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futu3.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futu3.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futu4.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futu4.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futu5.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futu5.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futu6.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futu6.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futu7.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futu7.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futu8.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futu8.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futu9.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futu9.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futuniuniu.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futuniuniu.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futu.cn',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futu.cn,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futufin.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futufin.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futuhk2.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futuhk2.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futuholdings.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futuholdings.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futuesop.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futuesop.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futuau.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futuau.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futuhk1.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futuhk1.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futuhkapp.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futuhkapp.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futuoa.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futuoa.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futubull.cn',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futubull.cn,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futuchain.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futuchain.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futuone.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futuone.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futuclean.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futuclean.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ftnndn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ftnndn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futuweb.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futuweb.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futures.hk',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futures.hk,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'moomoo.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,moomoo.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'moomoo-us.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,moomoo-us.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'moomooequity.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,moomooequity.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'moomootrustee.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,moomootrustee.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fututrade.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,fututrade.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futusecurities.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futusecurities.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futumkt.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futumkt.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futu.sg',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futu.sg,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futu.au',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futu.au,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'futustatic.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,futustatic.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'atigrpulse.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,atigrpulse.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'atigrzen.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,atigrzen.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'itigergrowth.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,itigergrowth.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'itigergrowtha.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,itigergrowtha.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'skytigris.cn',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,skytigris.cn,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'skytigris.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,skytigris.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tigrdw.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tigrdw.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tigrwd.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tigrwd.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tigerbrokers.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tigerbrokers.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tigerbrokers.com.au',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tigerbrokers.com.au,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tigerbrokers.com.hk',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tigerbrokers.com.hk,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tigerbrokers.com.sg',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tigerbrokers.com.sg,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tigerbrokers.nz',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tigerbrokers.nz,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tigersecurities.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tigersecurities.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tradeup.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tradeup.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'laohu8.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,laohu8.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tigerbbs.cn',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tigerbbs.cn,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tigerbbs.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tigerbbs.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xiaohu8.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,xiaohu8.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'zhijianfengyi.cn',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,zhijianfengyi.cn,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'zhijianfengyi.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,zhijianfengyi.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'futunn',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,futunn,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'futubull',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,futubull,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'futuhk',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,futuhk,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'futufin',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,futufin,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'futuholdings',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,futuholdings,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'futuniuniu',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,futuniuniu,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'futuesop',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,futuesop,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'moomoo',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,moomoo,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'tigerbrokers',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,tigerbrokers,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'huggingface.co',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,huggingface.co,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cdn-lfs.huggingface.co',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cdn-lfs.huggingface.co,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cdn-lfs-us-1.huggingface.co',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cdn-lfs-us-1.huggingface.co,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cdn-lfs-eu-1.huggingface.co',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cdn-lfs-eu-1.huggingface.co,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 's3.amazonaws.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,s3.amazonaws.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hf.co',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,hf.co,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cas-bridge.xethub.hf.co',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cas-bridge.xethub.hf.co,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cdn.openai.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cdn.openai.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'civitai.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,civitai.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'image.civitai.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,image.civitai.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'model.civitai.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,model.civitai.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'replicate.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,replicate.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'replicate.delivery',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,replicate.delivery,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wandb.ai',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,wandb.ai,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'api.wandb.ai',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,api.wandb.ai,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'kaggle.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,kaggle.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'storage.googleapis.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,storage.googleapis.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'modelzoo.co',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,modelzoo.co,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'download.pytorch.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,download.pytorch.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'download-r2.pytorch.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,download-r2.pytorch.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'download.tensorflow.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,download.tensorflow.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dl.fbaipublicfiles.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,dl.fbaipublicfiles.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'download.nvidia.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,download.nvidia.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pypi.nvidia.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pypi.nvidia.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ngc.nvidia.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ngc.nvidia.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'api.ngc.nvidia.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,api.ngc.nvidia.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'nvcr.io',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,nvcr.io,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ollama.ai',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ollama.ai,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ollama.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ollama.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'registry.ollama.ai',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,registry.ollama.ai,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'lmstudio.ai',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,lmstudio.ai,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'store.steampowered.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,store.steampowered.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'steampowered.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,steampowered.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'steamgames.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,steamgames.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'valvesoftware.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,valvesoftware.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 's.team',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,s.team,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'steamcommunity.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,steamcommunity.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'steamusercontent.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,steamusercontent.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'steamstatic.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,steamstatic.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'steamcdn-a.akamaihd.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,steamcdn-a.akamaihd.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cdn.cloudflare.steamstatic.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cdn.cloudflare.steamstatic.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cdn.akamai.steamstatic.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cdn.akamai.steamstatic.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'steam-chat.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,steam-chat.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'steamcontent.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,steamcontent.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'steampipe.akamaized.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,steampipe.akamaized.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'lancache.steamcontent.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,lancache.steamcontent.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'edgecast.steamstatic.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,edgecast.steamstatic.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'steambroadcast.akamaized.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,steambroadcast.akamaized.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'steamtv.cloud',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,steamtv.cloud,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'steamos.cloud',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,steamos.cloud,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'api.steampowered.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,api.steampowered.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'partner.steamgames.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,partner.steamgames.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'help.steampowered.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,help.steampowered.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'support.steampowered.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,support.steampowered.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'login.steampowered.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,login.steampowered.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'checkout.steampowered.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,checkout.steampowered.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'steamuserimages-a.akamaihd.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,steamuserimages-a.akamaihd.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'steamvideo-a.akamaihd.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,steamvideo-a.akamaihd.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'steamcommunity-a.akamaihd.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,steamcommunity-a.akamaihd.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'steamstore-a.akamaihd.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,steamstore-a.akamaihd.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'media.steampowered.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,media.steampowered.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'video.steampowered.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,video.steampowered.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'workshop.steampowered.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,workshop.steampowered.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cloud.steampowered.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cloud.steampowered.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'steamcloud-us-west1.storage.googleapis.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,steamcloud-us-west1.storage.googleapis.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'steamcloud-eu-west1.storage.googleapis.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,steamcloud-eu-west1.storage.googleapis.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cache.steamcontent.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cache.steamcontent.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'content-origin.steampowered.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,content-origin.steampowered.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'valve.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,valve.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'steamconnecttest.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,steamconnecttest.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dota2.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,dota2.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'steamchina.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,steamchina.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'csgo.wmsj.cn',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,csgo.wmsj.cn,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wmsjsteam.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,wmsjsteam.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'epicgames.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,epicgames.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'epicgames.dev',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,epicgames.dev,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'unrealengine.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,unrealengine.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fortnite.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,fortnite.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fortnite-vod.akamaized.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,fortnite-vod.akamaized.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'steamcdn',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,steamcdn,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'steamcontent',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,steamcontent,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'steampowered',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,steampowered,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'steamcommunity',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,steamcommunity,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gemini.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,gemini.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gemini.google',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,gemini.google,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bard.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,bard.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'chat.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,chat.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'aistudio.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,aistudio.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'makersuite.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,makersuite.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ai.studio',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ai.studio,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'generativeai.google',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,generativeai.google,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'generativelanguage.googleapis.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,generativelanguage.googleapis.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ai.google.dev',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ai.google.dev,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'aiplatform.googleapis.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,aiplatform.googleapis.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'aicode.googleapis.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,aicode.googleapis.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ai.google',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ai.google,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ai.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ai.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gemini.gstatic.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,gemini.gstatic.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'labs.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,labs.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'labs.google',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,labs.google,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'jules.google',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,jules.google,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'jules.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,jules.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'antigravity.google',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,antigravity.google,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'flow.google',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,flow.google,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'flow.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,flow.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'stitch.withgoogle.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,stitch.withgoogle.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cloud.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cloud.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'notebooklm.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,notebooklm.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'notebooklm.google',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,notebooklm.google,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'notebook.google',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,notebook.google,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'notebook.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,notebook.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'labstailwind.pa.googleapis.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,labstailwind.pa.googleapis.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'gemini.google',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,gemini.google,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'generativelanguage',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,generativelanguage,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gemini.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,gemini.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bard.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,bard.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'deepmind.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,deepmind.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'deepmind.google',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,deepmind.google,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'aistudio.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,aistudio.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'makersuite.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,makersuite.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'flow.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,flow.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'notebook.google',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,notebook.google,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'labstailwind.pa.googleapis.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,labstailwind.pa.googleapis.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'oaistatic.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,oaistatic.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'chat.com',
    proxy: 'JP',
    raw: 'DOMAIN-SUFFIX,chat.com,JP',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'chatgpt.com',
    proxy: 'JP',
    raw: 'DOMAIN-SUFFIX,chatgpt.com,JP',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'chatgpt.site',
    proxy: 'JP',
    raw: 'DOMAIN-SUFFIX,chatgpt.site,JP',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'crixet.com',
    proxy: 'JP',
    raw: 'DOMAIN-SUFFIX,crixet.com,JP',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'oaistatic.com',
    proxy: 'JP',
    raw: 'DOMAIN-SUFFIX,oaistatic.com,JP',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'oaistatsig.com',
    proxy: 'JP',
    raw: 'DOMAIN-SUFFIX,oaistatsig.com,JP',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'oaiusercontent.com',
    proxy: 'JP',
    raw: 'DOMAIN-SUFFIX,oaiusercontent.com,JP',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'openai.com',
    proxy: 'JP',
    raw: 'DOMAIN-SUFFIX,openai.com,JP',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sora.com',
    proxy: 'JP',
    raw: 'DOMAIN-SUFFIX,sora.com,JP',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'openai',
    proxy: 'JP',
    raw: 'DOMAIN-KEYWORD,openai,JP',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'anthropic.com',
    proxy: 'JP',
    raw: 'DOMAIN-SUFFIX,anthropic.com,JP',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'claude.ai',
    proxy: 'JP',
    raw: 'DOMAIN-SUFFIX,claude.ai,JP',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'claude.com',
    proxy: 'JP',
    raw: 'DOMAIN-SUFFIX,claude.com,JP',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'clau.de',
    proxy: 'JP',
    raw: 'DOMAIN-SUFFIX,clau.de,JP',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'claude.dev',
    proxy: 'JP',
    raw: 'DOMAIN-SUFFIX,claude.dev,JP',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'claudeusercontent.com',
    proxy: 'JP',
    raw: 'DOMAIN-SUFFIX,claudeusercontent.com,JP',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'claudemcpclient.com',
    proxy: 'JP',
    raw: 'DOMAIN-SUFFIX,claudemcpclient.com,JP',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'claudemcpcontent.com',
    proxy: 'JP',
    raw: 'DOMAIN-SUFFIX,claudemcpcontent.com,JP',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ant.dev',
    proxy: 'JP',
    raw: 'DOMAIN-SUFFIX,ant.dev,JP',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'antspace.dev',
    proxy: 'JP',
    raw: 'DOMAIN-SUFFIX,antspace.dev,JP',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'claude',
    proxy: 'JP',
    raw: 'DOMAIN-KEYWORD,claude,JP',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'anthropic',
    proxy: 'JP',
    raw: 'DOMAIN-KEYWORD,anthropic,JP',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'perplexity.ai',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,perplexity.ai,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mistral.ai',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,mistral.ai,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cohere.ai',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cohere.ai,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cohere.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cohere.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'groq.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,groq.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'together.ai',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,together.ai,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'replicate.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,replicate.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'stability.ai',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,stability.ai,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'midjourney.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,midjourney.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'poe.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,poe.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'character.ai',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,character.ai,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'inflection.ai',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,inflection.ai,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pi.ai',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pi.ai,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'youtube.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,youtube.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ytimg.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ytimg.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'googlevideo.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,googlevideo.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'youtu.be',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,youtu.be,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'youtube-nocookie.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,youtube-nocookie.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'yt.be',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,yt.be,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'youtube',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,youtube,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'google.com.hk',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,google.com.hk,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'google.co.jp',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,google.co.jp,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'googleapis.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,googleapis.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'googleapis.cn',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,googleapis.cn,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gstatic.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,gstatic.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ggpht.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ggpht.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'googleusercontent.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,googleusercontent.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'googlesyndication.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,googlesyndication.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'googleadservices.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,googleadservices.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'google-analytics.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,google-analytics.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'play.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,play.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'play.googleapis.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,play.googleapis.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'android.clients.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,android.clients.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'android.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,android.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'googleplay.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,googleplay.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'play-fe.googleapis.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,play-fe.googleapis.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'play-games.googleusercontent.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,play-games.googleusercontent.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'play-lh.googleusercontent.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,play-lh.googleusercontent.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xn--ngstr-lra8j.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,xn--ngstr-lra8j.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'arxiv.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,arxiv.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'biorxiv.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,biorxiv.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'medrxiv.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,medrxiv.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ssrn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ssrn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'philpapers.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,philpapers.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'zenodo.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,zenodo.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'figshare.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,figshare.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'osf.io',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,osf.io,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'springer.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,springer.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'springerlink.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,springerlink.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'link.springer.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,link.springer.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sciencedirect.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,sciencedirect.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'elsevier.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,elsevier.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'nature.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,nature.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'science.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,science.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sciencemag.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,sciencemag.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wiley.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,wiley.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'onlinelibrary.wiley.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,onlinelibrary.wiley.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tandfonline.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tandfonline.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sagepub.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,sagepub.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cambridge.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cambridge.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'oxfordjournals.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,oxfordjournals.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'academic.oup.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,academic.oup.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'oup.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,oup.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pnas.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pnas.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cell.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cell.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'thelancet.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,thelancet.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bmj.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,bmj.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'nejm.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,nejm.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'acs.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,acs.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pubs.acs.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pubs.acs.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'rsc.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,rsc.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'iop.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,iop.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'iopscience.iop.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,iopscience.iop.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'aip.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,aip.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'aps.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,aps.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mdpi.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,mdpi.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'frontiersin.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,frontiersin.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'plos.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,plos.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'plosone.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,plosone.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hindawi.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,hindawi.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'degruyter.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,degruyter.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'karger.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,karger.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'emerald.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,emerald.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ingentaconnect.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ingentaconnect.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'annualreviews.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,annualreviews.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ieee.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ieee.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ieeexplore.ieee.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ieeexplore.ieee.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'acm.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,acm.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dl.acm.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,dl.acm.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'jstor.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,jstor.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'muse.jhu.edu',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,muse.jhu.edu,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'projecteuclid.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,projecteuclid.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mathscinet.ams.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,mathscinet.ams.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ams.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ams.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'siam.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,siam.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'doi.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,doi.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'crossref.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,crossref.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'orcid.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,orcid.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'scopus.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,scopus.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'webofscience.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,webofscience.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'clarivate.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,clarivate.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dimensions.ai',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,dimensions.ai,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'lens.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,lens.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'nih.gov',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,nih.gov,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ncbi.nlm.nih.gov',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ncbi.nlm.nih.gov,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pubmed.gov',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pubmed.gov,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pubmedcentral.nih.gov',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pubmedcentral.nih.gov,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'clinicaltrials.gov',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,clinicaltrials.gov,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cochranelibrary.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cochranelibrary.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'uptodate.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,uptodate.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'medscape.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,medscape.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'webmd.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,webmd.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'scholar.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,scholar.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'semanticscholar.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,semanticscholar.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'academia.edu',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,academia.edu,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'researchgate.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,researchgate.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mendeley.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,mendeley.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'zotero.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,zotero.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'connectedpapers.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,connectedpapers.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'scite.ai',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,scite.ai,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'litmaps.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,litmaps.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'inciteful.xyz',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,inciteful.xyz,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'base-search.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,base-search.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'core.ac.uk',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,core.ac.uk,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'worldcat.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,worldcat.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'loc.gov',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,loc.gov,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'proquest.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,proquest.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ebsco.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ebsco.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ebscohost.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ebscohost.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gale.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,gale.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dblp.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,dblp.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'paperswithcode.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,paperswithcode.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'openreview.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,openreview.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'aclweb.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,aclweb.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'aclanthology.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,aclanthology.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'neurips.cc',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,neurips.cc,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'icml.cc',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,icml.cc,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'iclr.cc',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,iclr.cc,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cvpr.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cvpr.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'thecvf.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,thecvf.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wolfram.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,wolfram.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wolframalpha.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,wolframalpha.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mathworld.wolfram.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,mathworld.wolfram.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'overleaf.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,overleaf.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sharelatex.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,sharelatex.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'authorea.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,authorea.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hypothes.is',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,hypothes.is,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gmail.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,gmail.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'googlemail.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,googlemail.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mail.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,mail.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gemini.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,gemini.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bard.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,bard.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'deepmind.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,deepmind.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'deepmind.google',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,deepmind.google,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'aistudio.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,aistudio.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'makersuite.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,makersuite.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'flow.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,flow.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'notebook.google',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,notebook.google,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'labstailwind.pa.googleapis.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,labstailwind.pa.googleapis.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'google',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,google,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'scholar.google',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,scholar.google,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'arxiv.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,arxiv.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'biorxiv.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,biorxiv.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'medrxiv.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,medrxiv.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ssrn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ssrn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'philpapers.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,philpapers.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'zenodo.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,zenodo.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'figshare.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,figshare.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'osf.io',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,osf.io,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'springer.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,springer.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'springerlink.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,springerlink.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'link.springer.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,link.springer.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sciencedirect.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,sciencedirect.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'elsevier.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,elsevier.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'nature.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,nature.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'science.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,science.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sciencemag.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,sciencemag.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wiley.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,wiley.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'onlinelibrary.wiley.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,onlinelibrary.wiley.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tandfonline.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tandfonline.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sagepub.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,sagepub.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cambridge.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cambridge.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'oxfordjournals.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,oxfordjournals.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'academic.oup.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,academic.oup.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'oup.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,oup.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pnas.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pnas.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cell.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cell.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'thelancet.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,thelancet.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bmj.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,bmj.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'nejm.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,nejm.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'acs.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,acs.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pubs.acs.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pubs.acs.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'rsc.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,rsc.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'iop.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,iop.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'iopscience.iop.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,iopscience.iop.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'aip.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,aip.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'aps.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,aps.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mdpi.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,mdpi.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'frontiersin.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,frontiersin.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'plos.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,plos.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'plosone.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,plosone.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hindawi.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,hindawi.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'degruyter.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,degruyter.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'karger.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,karger.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'emerald.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,emerald.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ingentaconnect.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ingentaconnect.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'annualreviews.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,annualreviews.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ieee.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ieee.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ieeexplore.ieee.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ieeexplore.ieee.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'acm.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,acm.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dl.acm.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,dl.acm.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'jstor.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,jstor.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'muse.jhu.edu',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,muse.jhu.edu,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'projecteuclid.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,projecteuclid.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mathscinet.ams.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,mathscinet.ams.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ams.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ams.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'siam.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,siam.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'doi.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,doi.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'crossref.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,crossref.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'orcid.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,orcid.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'scopus.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,scopus.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'webofscience.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,webofscience.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'clarivate.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,clarivate.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dimensions.ai',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,dimensions.ai,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'lens.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,lens.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'nih.gov',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,nih.gov,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ncbi.nlm.nih.gov',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ncbi.nlm.nih.gov,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pubmed.gov',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pubmed.gov,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pubmedcentral.nih.gov',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pubmedcentral.nih.gov,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'clinicaltrials.gov',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,clinicaltrials.gov,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cochranelibrary.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cochranelibrary.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'uptodate.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,uptodate.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'medscape.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,medscape.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'webmd.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,webmd.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'scholar.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,scholar.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'semanticscholar.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,semanticscholar.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'academia.edu',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,academia.edu,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'researchgate.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,researchgate.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mendeley.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,mendeley.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'zotero.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,zotero.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'connectedpapers.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,connectedpapers.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'scite.ai',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,scite.ai,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'litmaps.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,litmaps.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'inciteful.xyz',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,inciteful.xyz,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'base-search.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,base-search.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'core.ac.uk',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,core.ac.uk,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'worldcat.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,worldcat.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'loc.gov',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,loc.gov,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'proquest.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,proquest.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ebsco.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ebsco.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ebscohost.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ebscohost.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gale.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,gale.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dblp.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,dblp.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'paperswithcode.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,paperswithcode.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'openreview.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,openreview.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'aclweb.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,aclweb.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'aclanthology.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,aclanthology.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'neurips.cc',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,neurips.cc,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'icml.cc',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,icml.cc,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'iclr.cc',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,iclr.cc,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cvpr.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cvpr.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'thecvf.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,thecvf.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wolfram.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,wolfram.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wolframalpha.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,wolframalpha.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mathworld.wolfram.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,mathworld.wolfram.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'overleaf.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,overleaf.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sharelatex.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,sharelatex.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'authorea.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,authorea.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hypothes.is',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,hypothes.is,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'scholar.google',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,scholar.google,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'netflix.com.edgesuite.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,netflix.com.edgesuite.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'us-west-2.amazonaws.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,us-west-2.amazonaws.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'netflix.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,netflix.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'netflix.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,netflix.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'nflximg.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,nflximg.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'nflximg.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,nflximg.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'nflxvideo.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,nflxvideo.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'nflxso.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,nflxso.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'nflxext.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,nflxext.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twitch.tv',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twitch.tv,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twitchcdn.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twitchcdn.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twitchsvc.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twitchsvc.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'jtvnw.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,jtvnw.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'twitchcon.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,twitchcon.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'spotify.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,spotify.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'spotifycdn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,spotifycdn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'scdn.co',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,scdn.co,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'spoti.fi',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,spoti.fi,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'spotify.link',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,spotify.link,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'spotify.com.edgesuite.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,spotify.com.edgesuite.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'disneyplus.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,disneyplus.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'disney-plus.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,disney-plus.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dssott.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,dssott.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bamgrid.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,bamgrid.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'disney.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,disney.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'disneystreaming.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,disneystreaming.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'disneyaccount.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,disneyaccount.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'disneyplus.bn5x.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,disneyplus.bn5x.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hulu.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,hulu.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'huluim.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,huluim.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hulustream.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,hulustream.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pornhub.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pornhub.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pornhubpremium.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pornhubpremium.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'phncdn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,phncdn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xvideos.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,xvideos.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xvideos-cdn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,xvideos-cdn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xnxx.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,xnxx.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xhamster.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,xhamster.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xhamsterlive.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,xhamsterlive.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xhcdn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,xhcdn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'redtube.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,redtube.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'redtubefiles.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,redtubefiles.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'youporn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,youporn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ypncdn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ypncdn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tube8.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tube8.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'spankbang.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,spankbang.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'spankbang.party',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,spankbang.party,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sb-cd.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,sb-cd.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'eporner.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,eporner.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'eporner.sex',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,eporner.sex,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tnaflix.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tnaflix.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'empflix.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,empflix.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'txxx.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,txxx.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hdzog.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,hdzog.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hclips.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,hclips.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'upornia.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,upornia.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'vjav.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,vjav.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'jav.guru',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,jav.guru,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'javhd.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,javhd.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'javlibrary.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,javlibrary.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'r18.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,r18.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dmm.co.jp',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,dmm.co.jp,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'stripchat.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,stripchat.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'chaturbate.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,chaturbate.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cam4.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cam4.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'livejasmin.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,livejasmin.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bongacams.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,bongacams.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'myfreecams.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,myfreecams.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'camsoda.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,camsoda.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'streamate.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,streamate.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'flirt4free.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,flirt4free.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'imlive.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,imlive.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'rule34.xxx',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,rule34.xxx,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'rule34.paheal.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,rule34.paheal.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'e-hentai.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,e-hentai.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'exhentai.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,exhentai.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ehgt.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ehgt.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'nhentai.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,nhentai.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hitomi.la',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,hitomi.la,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gelbooru.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,gelbooru.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'danbooru.donmai.us',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,danbooru.donmai.us,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sankakucomplex.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,sankakucomplex.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'konachan.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,konachan.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'yande.re',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,yande.re,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sex.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,sex.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'imagefap.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,imagefap.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fapello.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,fapello.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'coomer.party',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,coomer.party,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'kemono.party',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,kemono.party,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'simpcity.su',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,simpcity.su,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'f95zone.to',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,f95zone.to,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'lewdzone.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,lewdzone.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'leakedbb.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,leakedbb.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'avgle.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,avgle.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'thisav.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,thisav.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'missav.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,missav.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'supjav.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,supjav.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'jable.tv',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,jable.tv,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '91porn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,91porn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'caoliu.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,caoliu.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sexinsex.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,sexinsex.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 't66y.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,t66y.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xart.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,xart.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'brazzers.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,brazzers.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'realitykings.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,realitykings.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mofos.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,mofos.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bangbros.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,bangbros.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'naughtyamerica.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,naughtyamerica.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'digitalplayground.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,digitalplayground.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fakehub.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,fakehub.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'teamskeet.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,teamskeet.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'vixen.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,vixen.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'blacked.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,blacked.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tushy.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tushy.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'vixengroup.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,vixengroup.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'blackedraw.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,blackedraw.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tushyraw.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tushyraw.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'deeper.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,deeper.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'milfy.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,milfy.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'slayed.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,slayed.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'onlyfans.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,onlyfans.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fansly.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,fansly.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fanvue.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,fanvue.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'patreon.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,patreon.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gumroad.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,gumroad.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'loyalfans.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,loyalfans.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'justfor.fans',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,justfor.fans,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'manyvids.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,manyvids.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'clips4sale.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,clips4sale.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'iwantclips.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,iwantclips.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pstatp.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pstatp.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'rncdn1.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,rncdn1.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'rncdn2.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,rncdn2.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'rncdn3.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,rncdn3.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'rncdn7.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,rncdn7.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hbomax.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,hbomax.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'max.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,max.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hbo.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,hbo.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hbo',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,hbo,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'h264.io',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,h264.io,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'netflix',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,netflix,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'twitch',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,twitch,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'porn',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,porn,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'xxx',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,xxx,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'xnxx',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,xnxx,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'hentai',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,hentai,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'adult',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,adult,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'github.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,github.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'github.io',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,github.io,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'githubusercontent.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,githubusercontent.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'githubassets.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,githubassets.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ghcr.io',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ghcr.io,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'github.dev',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,github.dev,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'copilot.github.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,copilot.github.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ghe.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ghe.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'githubsupport.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,githubsupport.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gitlab.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,gitlab.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gitlab.io',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,gitlab.io,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'npmjs.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,npmjs.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'npmjs.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,npmjs.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'yarnpkg.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,yarnpkg.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'unpkg.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,unpkg.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'jsdelivr.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,jsdelivr.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'esm.sh',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,esm.sh,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pypi.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pypi.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pythonhosted.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pythonhosted.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'python.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,python.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'docker.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,docker.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'docker.io',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,docker.io,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dockerhub.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,dockerhub.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'registry-1.docker.io',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,registry-1.docker.io,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'auth.docker.io',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,auth.docker.io,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'index.docker.io',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,index.docker.io,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'production.cloudflare.docker.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,production.cloudflare.docker.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'vercel.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,vercel.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'vercel.app',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,vercel.app,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'netlify.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,netlify.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'netlify.app',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,netlify.app,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'heroku.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,heroku.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'railway.app',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,railway.app,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'render.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,render.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fly.io',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,fly.io,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'replit.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,replit.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'glitch.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,glitch.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'supabase.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,supabase.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'supabase.co',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,supabase.co,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'planetscale.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,planetscale.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'neon.tech',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,neon.tech,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'codepen.io',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,codepen.io,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'codesandbox.io',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,codesandbox.io,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'jsfiddle.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,jsfiddle.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'stackblitz.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,stackblitz.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'v2ex.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,v2ex.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'stackoverflow.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,stackoverflow.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'stackexchange.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,stackexchange.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dev.to',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,dev.to,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hashnode.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,hashnode.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'medium.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,medium.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'figma.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,figma.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'notion.so',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,notion.so,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'notion.site',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,notion.site,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'linear.app',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,linear.app,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'trello.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,trello.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'asana.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,asana.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'slack.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,slack.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'atlassian.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,atlassian.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'atlassian.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,atlassian.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'jira.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,jira.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'confluence.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,confluence.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'airtable.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,airtable.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'clickup.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,clickup.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'monday.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,monday.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'github',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,github,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'download.microsoft.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,download.microsoft.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'windowsupdate.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,windowsupdate.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'update.microsoft.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,update.microsoft.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wustat.windows.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,wustat.windows.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ntservicepack.microsoft.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ntservicepack.microsoft.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'go.microsoft.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,go.microsoft.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dl.delivery.mp.microsoft.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,dl.delivery.mp.microsoft.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'emdl.ws.microsoft.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,emdl.ws.microsoft.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'msftconnecttest.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,msftconnecttest.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'msftncsi.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,msftncsi.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'swcdn.apple.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,swcdn.apple.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'swdist.apple.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,swdist.apple.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'swdownload.apple.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,swdownload.apple.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'updates.cdn-apple.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,updates.cdn-apple.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'appldnld.apple.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,appldnld.apple.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'iosapps.itunes.apple.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,iosapps.itunes.apple.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'osxapps.itunes.apple.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,osxapps.itunes.apple.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'updates-http.cdn-apple.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,updates-http.cdn-apple.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xp.apple.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,xp.apple.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gdmf.apple.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,gdmf.apple.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mesu.apple.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,mesu.apple.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'osrecovery.apple.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,osrecovery.apple.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ccmdl.adobe.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ccmdl.adobe.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ccmdls.adobe.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ccmdls.adobe.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'adobedownloads.edgesuite.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,adobedownloads.edgesuite.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ardownload.adobe.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ardownload.adobe.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'armdl.adobe.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,armdl.adobe.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'download.jetbrains.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,download.jetbrains.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'plugins.jetbrains.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,plugins.jetbrains.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'update.code.visualstudio.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,update.code.visualstudio.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'az764295.vo.msecnd.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,az764295.vo.msecnd.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'vscode.download.prss.microsoft.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,vscode.download.prss.microsoft.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dl.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,dl.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'edgedl.me.gvt1.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,edgedl.me.gvt1.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'redirector.gvt1.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,redirector.gvt1.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'update.googleapis.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,update.googleapis.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'download.mozilla.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,download.mozilla.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'archive.mozilla.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,archive.mozilla.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'aus5.mozilla.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,aus5.mozilla.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'drive.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,drive.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'docs.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,docs.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sheets.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,sheets.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'slides.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,slides.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'forms.google.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,forms.google.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'onedrive.live.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,onedrive.live.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'onedrive.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,onedrive.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sharepoint.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,sharepoint.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'storage.live.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,storage.live.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '1drv.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,1drv.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '1drv.ms',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,1drv.ms,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mypikpak.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,mypikpak.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mypikpak.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,mypikpak.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pickpackapp.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pickpackapp.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pikpak.io',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pikpak.io,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pikpak.me',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pikpak.me,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pikpakdrive.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pikpakdrive.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dropbox.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,dropbox.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dropboxstatic.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,dropboxstatic.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dropboxusercontent.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,dropboxusercontent.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dropboxapi.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,dropboxapi.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'icloud.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,icloud.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'icloud-content.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,icloud-content.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'me.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,me.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'box.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,box.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'boxcdn.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,boxcdn.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'boxcloud.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,boxcloud.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mega.nz',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,mega.nz,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mega.io',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,mega.io,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mega.co.nz',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,mega.co.nz,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mediafire.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,mediafire.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pcloud.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pcloud.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sync.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,sync.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'icedrive.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,icedrive.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'koofr.eu',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,koofr.eu,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'degoo.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,degoo.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wetransfer.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,wetransfer.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'we.tl',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,we.tl,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'send-anywhere.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,send-anywhere.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sendgb.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,sendgb.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'transfer.sh',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,transfer.sh,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'file.io',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,file.io,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gofile.io',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,gofile.io,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'anonfiles.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,anonfiles.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bayfiles.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,bayfiles.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fileditch.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,fileditch.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'archive.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,archive.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ia600.us.archive.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ia600.us.archive.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ia800.us.archive.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ia800.us.archive.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ia900.us.archive.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ia900.us.archive.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'web.archive.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,web.archive.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'catbox.moe',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,catbox.moe,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'files.catbox.moe',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,files.catbox.moe,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'litter.catbox.moe',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,litter.catbox.moe,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'imgur.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,imgur.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'i.imgur.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,i.imgur.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'streamable.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,streamable.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ufile.io',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ufile.io,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'uploadfiles.io',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,uploadfiles.io,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'zippyshare.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,zippyshare.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '1fichier.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,1fichier.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'rapidgator.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,rapidgator.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'uploaded.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,uploaded.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ul.to',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ul.to,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'turbobit.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,turbobit.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'nitroflare.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,nitroflare.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pikpak.site',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pikpak.site,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pixeldrain.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pixeldrain.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'patreonusercontent.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,patreonusercontent.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ncdn.ec',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ncdn.ec,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'trashbytes.to',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,trashbytes.to,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'snapcdn.app',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,snapcdn.app,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'touchgaldownload.xyz',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,touchgaldownload.xyz,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'nexus-cdn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,nexus-cdn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'download.dlsite.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,download.dlsite.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'play.dl.dlsite.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,play.dl.dlsite.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'r2.cloudflarestorage.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,r2.cloudflarestorage.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'download.pytorch.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,download.pytorch.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'download-r2.pytorch.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,download-r2.pytorch.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pypi.nvidia.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pypi.nvidia.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'download.nvidia.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,download.nvidia.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'downloads.isaacsim.nvidia.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,downloads.isaacsim.nvidia.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ngc.nvidia.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ngc.nvidia.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'download.jetbrains.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,download.jetbrains.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'download-cdn.jetbrains.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,download-cdn.jetbrains.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'downloads.marketplace.jetbrains.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,downloads.marketplace.jetbrains.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ardownload2.adobe.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ardownload2.adobe.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ardownload3.adobe.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ardownload3.adobe.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ccmdls.adobe.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ccmdls.adobe.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ssd.mathworks.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ssd.mathworks.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'esd.mathworks.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,esd.mathworks.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'download.unity3d.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,download.unity3d.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'assetstorev1-prd-cdn.unity3d.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,assetstorev1-prd-cdn.unity3d.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'repo.anaconda.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,repo.anaconda.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'conda.anaconda.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,conda.anaconda.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dl.fbaipublicfiles.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,dl.fbaipublicfiles.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'desktop-assets.comfy.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,desktop-assets.comfy.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cache.nixos.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cache.nixos.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'channels.nixos.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,channels.nixos.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'releases.diabrowser.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,releases.diabrowser.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'epicgamescdn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,epicgamescdn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'egdownload.fastly-edge.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,egdownload.fastly-edge.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'd4c.srv.nintendo.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,d4c.srv.nintendo.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cod-assets.cdn.callofduty.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cod-assets.cdn.callofduty.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dl.bd2.pmang.cloud',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,dl.bd2.pmang.cloud,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'limbuscompanycdn.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,limbuscompanycdn.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'securecdn.oculus.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,securecdn.oculus.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'samsungdm.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,samsungdm.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'surrit.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,surrit.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hembed.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,hembed.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mushroomtrack.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,mushroomtrack.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'djhdhs.us',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,djhdhs.us,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '11img.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,11img.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'imgly.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,imgly.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'urlimage.cc',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,urlimage.cc,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'kiko-play-niptan.one',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,kiko-play-niptan.one,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'avjoy.me',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,avjoy.me,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'duanju.one',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,duanju.one,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qy0.ru',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,qy0.ru,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'jav.si',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,jav.si,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'doppiocdn.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,doppiocdn.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'doppiocdn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,doppiocdn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'growcdnssedge.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,growcdnssedge.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'saawsedge.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,saawsedge.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'uhdnow.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,uhdnow.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wcdn.date',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,wcdn.date,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ahcdn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ahcdn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'boomio-cdn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,boomio-cdn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hersav.me',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,hersav.me,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'avking.xyz',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,avking.xyz,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hdcdn.store',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,hdcdn.store,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'alonestreaming.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,alonestreaming.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pipecdn.vip',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pipecdn.vip,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fengbao14.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,fengbao14.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '11yun.space',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,11yun.space,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'picjs.xyz',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,picjs.xyz,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wnimg2.cfd',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,wnimg2.cfd,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cossora.stream',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cossora.stream,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pvvstream.pro',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pvvstream.pro,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pimpbunny.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,pimpbunny.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'javday.homes',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,javday.homes,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'asmrmoon.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,asmrmoon.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'jiuse3.cloud',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,jiuse3.cloud,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ubuntu.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ubuntu.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'archive.ubuntu.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,archive.ubuntu.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'releases.ubuntu.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,releases.ubuntu.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'security.ubuntu.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,security.ubuntu.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'changelogs.ubuntu.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,changelogs.ubuntu.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cloud-images.ubuntu.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cloud-images.ubuntu.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'launchpad.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,launchpad.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ppa.launchpad.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ppa.launchpad.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'debian.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,debian.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ftp.debian.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ftp.debian.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'deb.debian.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,deb.debian.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'security.debian.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,security.debian.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cdimage.debian.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cdimage.debian.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fedoraproject.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,fedoraproject.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dl.fedoraproject.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,dl.fedoraproject.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'download.fedoraproject.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,download.fedoraproject.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mirrors.fedoraproject.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,mirrors.fedoraproject.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'centos.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,centos.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mirror.centos.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,mirror.centos.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'vault.centos.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,vault.centos.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'redhat.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,redhat.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cdn.redhat.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cdn.redhat.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'access.redhat.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,access.redhat.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'archlinux.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,archlinux.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mirror.archlinux.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,mirror.archlinux.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'aur.archlinux.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,aur.archlinux.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'alpinelinux.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,alpinelinux.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dl-cdn.alpinelinux.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,dl-cdn.alpinelinux.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'opensuse.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,opensuse.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'download.opensuse.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,download.opensuse.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'linuxmint.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,linuxmint.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'packages.linuxmint.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,packages.linuxmint.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'manjaro.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,manjaro.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mirror.manjaro.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,mirror.manjaro.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dl.fedoraproject.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,dl.fedoraproject.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'kernel.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,kernel.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cdn.kernel.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cdn.kernel.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'git.kernel.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,git.kernel.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gnu.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,gnu.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ftp.gnu.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ftp.gnu.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sourceforge.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,sourceforge.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'downloads.sourceforge.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,downloads.sourceforge.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'akamai.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,akamai.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'akamaized.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,akamaized.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'akamaihd.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,akamaihd.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'akamaitechnologies.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,akamaitechnologies.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'akadns.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,akadns.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'akam.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,akam.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'edgesuite.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,edgesuite.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'edgekey.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,edgekey.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cloudflare.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cloudflare.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cloudflare-dns.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cloudflare-dns.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cdnjs.cloudflare.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cdnjs.cloudflare.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cloudflareinsights.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cloudflareinsights.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fastly.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,fastly.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fastlylb.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,fastlylb.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fastly.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,fastly.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cloudfront.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cloudfront.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'azureedge.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,azureedge.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'msecnd.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,msecnd.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'azure.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,azure.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'blob.core.windows.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,blob.core.windows.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'vo.msecnd.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,vo.msecnd.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gstatic.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,gstatic.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'googleapis.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,googleapis.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'stackpath.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,stackpath.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'stackpathdns.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,stackpathdns.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'maxcdn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,maxcdn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'netdna-cdn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,netdna-cdn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'netdna-ssl.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,netdna-ssl.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'kxcdn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,kxcdn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'keycdn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,keycdn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cdn77.org',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cdn77.org,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cdn77.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cdn77.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'limelight.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,limelight.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'llnwd.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,llnwd.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'llnw.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,llnw.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hwcdn.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,hwcdn.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cachefly.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cachefly.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'b-cdn.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,b-cdn.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bunnycdn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,bunnycdn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'jsdelivr.net',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,jsdelivr.net,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'unpkg.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,unpkg.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cdnjs.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,cdnjs.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bootstrapcdn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,bootstrapcdn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ajax.googleapis.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ajax.googleapis.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'cloudflare',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,cloudflare,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'fastly',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,fastly,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'jsdelivr',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,jsdelivr,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tiktok.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tiktok.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tiktokcdn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tiktokcdn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tiktokv.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tiktokv.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'byteoversea.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,byteoversea.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'muscdn.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,muscdn.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'musical.ly',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,musical.ly,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tiktokcdn-us.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,tiktokcdn-us.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ttcdn-us.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ttcdn-us.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ibytedtos.com',
    proxy: 'Proxy',
    raw: 'DOMAIN-SUFFIX,ibytedtos.com,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-KEYWORD',
    payload: 'tiktok',
    proxy: 'Proxy',
    raw: 'DOMAIN-KEYWORD,tiktok,Proxy',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'com.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,com.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'net.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,net.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'org.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,org.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gov.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,gov.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'edu.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,edu.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ip111.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,ip111.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ip.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,ip.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qq.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qq.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tencent.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,tencent.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'weixin.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,weixin.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wechat.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,wechat.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wx.qq.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,wx.qq.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'weixin.qq.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,weixin.qq.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qpic.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qpic.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gtimg.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,gtimg.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gtimg.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,gtimg.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'idqqimg.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,idqqimg.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qlogo.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qlogo.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'myqcloud.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,myqcloud.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tenpay.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,tenpay.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tengxun.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,tengxun.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'taobao.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,taobao.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tmall.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,tmall.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'alipay.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,alipay.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'aliyun.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,aliyun.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'alicdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,alicdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'alibaba.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,alibaba.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'alibabacloud.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,alibabacloud.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'aliyuncs.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,aliyuncs.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '1688.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,1688.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'aliexpress.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,aliexpress.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'alimama.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,alimama.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'alipayobjects.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,alipayobjects.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mmstat.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,mmstat.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tbcdn.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,tbcdn.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'taobaocdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,taobaocdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cainiao.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,cainiao.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ele.me',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,ele.me,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'elemecdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,elemecdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'amap.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,amap.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'autonavi.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,autonavi.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dingtalk.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,dingtalk.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dingtalkapps.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,dingtalkapps.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xiami.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,xiami.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'youku.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,youku.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ykimg.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,ykimg.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tudou.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,tudou.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cibntv.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,cibntv.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ucweb.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,ucweb.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'baidu.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,baidu.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'baidubce.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,baidubce.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'baidustatic.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,baidustatic.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bdstatic.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,bdstatic.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bdimg.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,bdimg.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bcebos.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,bcebos.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'baiducontent.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,baiducontent.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'baidupcs.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,baidupcs.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'baifubao.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,baifubao.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hao123.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,hao123.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'nuomi.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,nuomi.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tieba.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,tieba.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pan.baidu.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,pan.baidu.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bytedance.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,bytedance.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bytedance.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,bytedance.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bytecdn.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,bytecdn.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'byteimg.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,byteimg.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bytegoofy.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,bytegoofy.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'douyin.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,douyin.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'douyincdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,douyincdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'douyinpic.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,douyinpic.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'douyinstatic.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,douyinstatic.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'amemv.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,amemv.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'snssdk.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,snssdk.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'toutiao.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,toutiao.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'toutiaocdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,toutiaocdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'toutiaoimg.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,toutiaoimg.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pstatp.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,pstatp.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ixigua.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,ixigua.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ixiguavideo.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,ixiguavideo.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'huoshan.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,huoshan.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'huoshanzhibo.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,huoshanzhibo.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'feiliao.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,feiliao.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'zjurl.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,zjurl.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'zijieapi.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,zijieapi.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'feishu.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,feishu.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'feishucdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,feishucdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'larkoffice.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,larkoffice.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bilibili.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,bilibili.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bilivideo.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,bilivideo.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bilivideo.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,bilivideo.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'biliapi.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,biliapi.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'biliapi.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,biliapi.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hdslb.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,hdslb.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'acgvideo.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,acgvideo.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'im9.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,im9.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '163.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,163.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '126.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,126.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'netease.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,netease.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'netease.im',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,netease.im,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ntes.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,ntes.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ydstatic.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,ydstatic.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'youdao.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,youdao.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '163yun.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,163yun.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'neteasegames.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,neteasegames.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'nie.netease.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,nie.netease.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'yeah.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,yeah.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'jd.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,jd.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'jd.hk',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,jd.hk,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'jdcloud.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,jdcloud.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'jdpay.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,jdpay.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '360buyimg.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,360buyimg.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'jcloudcache.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,jcloudcache.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'jcloudcdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,jcloudcdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'jddebug.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,jddebug.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'jdcache.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,jdcache.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'iqiyi.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,iqiyi.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'iqiyipic.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,iqiyipic.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qiyi.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qiyi.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qiyipic.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qiyipic.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pps.tv',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,pps.tv,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ppstream.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,ppstream.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qy.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qy.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qiyipic.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qiyipic.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sina.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,sina.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sina.com.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,sina.com.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sinaimg.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,sinaimg.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sinajs.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,sinajs.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sina.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,sina.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'weibo.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,weibo.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'weibo.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,weibo.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'weibocdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,weibocdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'miaopai.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,miaopai.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'zhihu.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,zhihu.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'zhimg.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,zhimg.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xiaomi.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,xiaomi.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xiaomi.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,xiaomi.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mi.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,mi.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'miui.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,miui.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'miwifi.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,miwifi.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xiaomiyoupin.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,xiaomiyoupin.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'duokan.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,duokan.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'huawei.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,huawei.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'vmall.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,vmall.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'huaweicloud.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,huaweicloud.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hicloud.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,hicloud.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hichina.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,hichina.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dbankcloud.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,dbankcloud.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'kuaishou.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,kuaishou.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gifshow.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,gifshow.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'yxixy.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,yxixy.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'kwimgs.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,kwimgs.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'kuaishouzt.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,kuaishouzt.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pinduoduo.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,pinduoduo.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'yangkeduo.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,yangkeduo.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'pinduoduo.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,pinduoduo.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'meituan.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,meituan.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'meituan.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,meituan.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dianping.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,dianping.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dpfile.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,dpfile.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'maoyan.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,maoyan.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'didiglobal.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,didiglobal.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'didialift.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,didialift.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xiaojukeji.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,xiaojukeji.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'udache.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,udache.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sohu.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,sohu.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sogou.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,sogou.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sogoucdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,sogoucdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sogo.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,sogo.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'so.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,so.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '360.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,360.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '360.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,360.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qihoo.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qihoo.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qhimg.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qhimg.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qhimgs.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qhimgs.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'douban.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,douban.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'doubanio.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,doubanio.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ctrip.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,ctrip.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'c-ctrip.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,c-ctrip.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ly.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,ly.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qunar.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qunar.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fliggy.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,fliggy.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tuniu.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,tuniu.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'suning.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,suning.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'suning.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,suning.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'vip.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,vip.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'vipstatic.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,vipstatic.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gome.com.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,gome.com.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xunlei.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,xunlei.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'sandai.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,sandai.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wandoujia.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,wandoujia.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'coolapk.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,coolapk.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'oppo.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,oppo.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'vivo.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,vivo.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'meizu.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,meizu.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'flyme.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,flyme.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'lenovo.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,lenovo.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'zol.com.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,zol.com.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ccb.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,ccb.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'icbc.com.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,icbc.com.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'boc.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,boc.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'abchina.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,abchina.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'psbc.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,psbc.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cmbchina.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,cmbchina.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'unionpay.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,unionpay.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bankcomm.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,bankcomm.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'spdb.com.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,spdb.com.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cebbank.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,cebbank.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cmbc.com.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,cmbc.com.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ifeng.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,ifeng.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'thepaper.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,thepaper.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'caixin.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,caixin.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'yicai.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,yicai.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'jiemian.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,jiemian.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cctv.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,cctv.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cctv.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,cctv.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xinhuanet.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,xinhuanet.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'people.com.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,people.com.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'chinadaily.com.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,chinadaily.com.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'huanqiu.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,huanqiu.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'guancha.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,guancha.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cankaoxiaoxi.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,cankaoxiaoxi.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bjnews.com.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,bjnews.com.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'csdn.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,csdn.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'oschina.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,oschina.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gitee.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,gitee.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'iteye.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,iteye.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'infoq.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,infoq.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '51cto.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,51cto.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cnblogs.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,cnblogs.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'jianshu.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,jianshu.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'juejin.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,juejin.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'segmentfault.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,segmentfault.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xuetangx.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,xuetangx.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'icourse163.org',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,icourse163.org,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mooc.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,mooc.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'study.163.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,study.163.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'yuketang.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,yuketang.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'taptap.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,taptap.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'taptapdada.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,taptapdada.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '37.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,37.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '4399.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,4399.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '7k7k.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,7k7k.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'yy.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,yy.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'duowan.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,duowan.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'huya.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,huya.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'douyu.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,douyu.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'douyucdn.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,douyucdn.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'douyutv.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,douyutv.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'aliyuncdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,aliyuncdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'alikunlun.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,alikunlun.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'kunlunaq.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,kunlunaq.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'kunlunca.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,kunlunca.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'kunlunsl.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,kunlunsl.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'kunlunpi.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,kunlunpi.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'kunlungr.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,kunlungr.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cdnhwc2.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,cdnhwc2.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cdnhwc3.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,cdnhwc3.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hwcloudcdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,hwcloudcdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'baishan.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,baishan.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'baishancloud.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,baishancloud.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'baishancdnx.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,baishancdnx.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qiniucdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qiniucdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qiniudn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qiniudn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qbox.me',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qbox.me,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'upyun.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,upyun.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'upaiyun.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,upaiyun.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'clouddn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,clouddn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ksyuncdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,ksyuncdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ksyun.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,ksyun.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ks-cdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,ks-cdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'kscdnx.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,kscdnx.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'chinanetcenter.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,chinanetcenter.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wangsu.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,wangsu.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wscdns.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,wscdns.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wsglb0.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,wsglb0.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cdn20.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,cdn20.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cdn30.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,cdn30.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'staticdn.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,staticdn.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bdydns.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,bdydns.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bdydns.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,bdydns.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tencentcloudcdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,tencentcloudcdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dnsv1.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,dnsv1.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tdnsv5.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,tdnsv5.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tdnsv6.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,tdnsv6.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cdntip.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,cdntip.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cdntips.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,cdntips.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cdnle.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,cdnle.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'txcdns.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,txcdns.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qcloud.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qcloud.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qcloudcdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qcloudcdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qcloudimg.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qcloudimg.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qcloudcos.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qcloudcos.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'myqcloud.cos',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,myqcloud.cos,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cloudfront.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,cloudfront.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mtyun.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,mtyun.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ctcdn.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,ctcdn.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ctyun.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,ctyun.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ctyunapi.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,ctyunapi.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'chinacache.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,chinacache.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'chinacache.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,chinacache.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ccgslb.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,ccgslb.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ccgslb.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,ccgslb.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'lxdns.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,lxdns.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'lxcdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,lxcdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fastweb.com.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,fastweb.com.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fastcdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,fastcdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cloudglb.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,cloudglb.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cloudgslb.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,cloudgslb.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'myhuaweicloud.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,myhuaweicloud.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'myhuaweicloud.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,myhuaweicloud.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'viphuawei.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,viphuawei.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dbankcdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,dbankcdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'dbankcdn.cn',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,dbankcdn.cn,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hicloud.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,hicloud.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'hihonorcdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,hihonorcdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'doubao.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,doubao.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'vlabstatic.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,vlabstatic.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'vlabvod.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,vlabvod.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'zjcdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,zjcdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bytefcdnrd.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,bytefcdnrd.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'bytetos.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,bytetos.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'douyinliving.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,douyinliving.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'douyinvod.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,douyinvod.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wxlivecdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,wxlivecdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'gdtimg.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,gdtimg.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tencent-cloud.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,tencent-cloud.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'smtcdns.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,smtcdns.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'smtcdns.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,smtcdns.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'aliyunfile.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,aliyunfile.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'qianwen.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,qianwen.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'antpcdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,antpcdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '126.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,126.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'yximgs.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,yximgs.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xhscdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,xhscdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xiaohongshu.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,xiaohongshu.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: '115cdn.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,115cdn.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'jianguoyun.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,jianguoyun.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'guangyacdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,guangyacdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fnos.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,fnos.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'fnnas.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,fnnas.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'daocloud.vip',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,daocloud.vip,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ddooo.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,ddooo.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'allawnfs.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,allawnfs.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'heytapdownload.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,heytapdownload.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'djicdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,djicdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'lenovomm.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,lenovomm.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xiaomiev.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,xiaomiev.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'coros.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,coros.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'mgtv.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,mgtv.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'xyzcdn.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,xyzcdn.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'videocc.net',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,videocc.net,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'tapimg.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,tapimg.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'yuanshen.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,yuanshen.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'aki-game.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,aki-game.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'ldmnq.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,ldmnq.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'suu-fun.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,suu-fun.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'chujingapp.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,chujingapp.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'landian.news',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,landian.news,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'deepseek.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,deepseek.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'wpscdn.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,wpscdn.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'kingdee.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,kingdee.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'todesk.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,todesk.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'cxmt.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,cxmt.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'zxxk.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,zxxk.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'DOMAIN-SUFFIX',
    payload: 'neoscholar.com',
    proxy: 'DIRECT',
    raw: 'DOMAIN-SUFFIX,neoscholar.com,DIRECT',
    hitCount: 0
  },
  {
    type: 'GEOIP',
    payload: 'CN',
    proxy: 'DIRECT',
    raw: 'GEOIP,CN,DIRECT',
    hitCount: 0
  },
  {
    type: 'GEOIP',
    payload: 'PRIVATE',
    proxy: 'DIRECT',
    raw: 'GEOIP,PRIVATE,DIRECT',
    hitCount: 0
  },
  {
    type: 'MATCH',
    payload: 'FINAL',
    proxy: 'Proxy',
    raw: 'MATCH,Proxy',
    hitCount: 184
  }
]
export const LIVE_ACTIVITY_SNAPSHOT: {
  rankings: Array<{ label: string; upload: number; download: number; total: number; count: number }>
  totals: { upload: number; download: number; total: number; count: number }
  trend: Array<{ offsetMs: number; upload: number; download: number }>
  sessions: LiveDemoActivitySession[]
} = {
  rankings: [
    {
      label: 'language_server.exe',
      upload: 210421211,
      download: 1404094,
      total: 211825305,
      count: 852
    },
    {
      label: 'Clash Neo.exe',
      upload: 56765,
      download: 5304721,
      total: 5361486,
      count: 56
    },
    {
      label: 'Unknown',
      upload: 537512,
      download: 4053774,
      total: 4591286,
      count: 1376
    },
    {
      label: 'ChatGPT.exe',
      upload: 1744345,
      download: 1364663,
      total: 3109008,
      count: 636
    },
    {
      label: 'chrome.exe',
      upload: 1068115,
      download: 840622,
      total: 1908737,
      count: 604
    },
    {
      label: 'agy.EXE',
      upload: 1059163,
      download: 665773,
      total: 1724936,
      count: 122
    },
    {
      label: 'codex.exe',
      upload: 191795,
      download: 1126784,
      total: 1318579,
      count: 350
    },
    {
      label: 'Notion.exe',
      upload: 553554,
      download: 528102,
      total: 1081656,
      count: 115
    },
    {
      label: 'Figma.exe',
      upload: 175163,
      download: 531885,
      total: 707048,
      count: 71
    },
    {
      label: 'mihomo.exe',
      upload: 61331,
      download: 185608,
      total: 246939,
      count: 80
    },
    {
      label: 'MsMpEng.exe',
      upload: 163671,
      download: 16932,
      total: 180603,
      count: 9
    },
    {
      label: 'svchost.exe',
      upload: 38186,
      download: 101607,
      total: 139793,
      count: 37
    }
  ],
  totals: {
    upload: 216116769,
    download: 16232106,
    total: 232348875,
    count: 4369
  },
  trend: [
    {
      offsetMs: 1500000,
      upload: 17445404,
      download: 992855
    },
    {
      offsetMs: 1200000,
      upload: 8593217,
      download: 5657822
    },
    {
      offsetMs: 900000,
      upload: 62881900,
      download: 2814278
    },
    {
      offsetMs: 600000,
      upload: 95270239,
      download: 4133730
    },
    {
      offsetMs: 300000,
      upload: 31596898,
      download: 1746945
    },
    {
      offsetMs: 0,
      upload: 329111,
      download: 886476
    }
  ],
  sessions: [
    {
      host: 'daily-cloudcode-pa.googleapis.com',
      process: 'language_server.exe',
      outbound: '🇸🇬 新加坡01[直连]',
      upload: 110018545,
      download: 891660,
      total: 110910205,
      count: 392,
      endOffsetMs: 0,
      spans: [
        {
          startOffsetMs: 1200000,
          endOffsetMs: 900000,
          upload: 47515638,
          download: 69619
        },
        {
          startOffsetMs: 900000,
          endOffsetMs: 600000,
          upload: 44049051,
          download: 538431
        },
        {
          startOffsetMs: 600000,
          endOffsetMs: 300000,
          upload: 18451703,
          download: 277781
        },
        {
          startOffsetMs: 300000,
          endOffsetMs: 0,
          upload: 2153,
          download: 5829
        }
      ]
    },
    {
      host: 'play.googleapis.com',
      process: 'language_server.exe',
      outbound: '🇸🇬 新加坡01[直连]',
      upload: 66889044,
      download: 53639,
      total: 66942683,
      count: 121,
      endOffsetMs: 0,
      spans: [
        {
          startOffsetMs: 1200000,
          endOffsetMs: 900000,
          upload: 5373326,
          download: 13082
        },
        {
          startOffsetMs: 900000,
          endOffsetMs: 600000,
          upload: 49009696,
          download: 28866
        },
        {
          startOffsetMs: 600000,
          endOffsetMs: 300000,
          upload: 12473370,
          download: 11188
        },
        {
          startOffsetMs: 300000,
          endOffsetMs: 0,
          upload: 32652,
          download: 503
        }
      ]
    },
    {
      host: 'daily-cloudcode-pa.googleapis.com',
      process: 'language_server.exe',
      outbound: '🇰🇷 韩国01[直连]',
      upload: 12750219,
      download: 10009,
      total: 12760228,
      count: 3,
      endOffsetMs: 1500000,
      spans: [
        {
          startOffsetMs: 1800000,
          endOffsetMs: 1500000,
          upload: 12750219,
          download: 10009
        }
      ]
    },
    {
      host: 'daily-cloudcode-pa.googleapis.com',
      process: 'language_server.exe',
      outbound: '🇸🇬 新加坡02[直连]',
      upload: 12750288,
      download: 9268,
      total: 12759556,
      count: 18,
      endOffsetMs: 900000,
      spans: [
        {
          startOffsetMs: 1500000,
          endOffsetMs: 1200000,
          upload: 4363902,
          download: 9268
        },
        {
          startOffsetMs: 1200000,
          endOffsetMs: 900000,
          upload: 8386386,
          download: 0
        }
      ]
    },
    {
      host: 'daily-cloudcode-pa.googleapis.com',
      process: 'language_server.exe',
      outbound: '🇯🇵 日本01[直连]',
      upload: 6260892,
      download: 4275,
      total: 6265167,
      count: 16,
      endOffsetMs: 1200000,
      spans: [
        {
          startOffsetMs: 1800000,
          endOffsetMs: 1500000,
          upload: 2459804,
          download: 4275
        },
        {
          startOffsetMs: 1500000,
          endOffsetMs: 1200000,
          upload: 3801088,
          download: 0
        }
      ]
    },
    {
      host: 'release-assets.githubusercontent.com',
      process: 'Clash Neo.exe',
      outbound: '🇯🇵 日本01[直连]',
      upload: 3136,
      download: 5161859,
      total: 5164995,
      count: 13,
      endOffsetMs: 1200000,
      spans: [
        {
          startOffsetMs: 1800000,
          endOffsetMs: 1500000,
          upload: 2996,
          download: 24683
        },
        {
          startOffsetMs: 1500000,
          endOffsetMs: 1200000,
          upload: 140,
          download: 5137176
        }
      ]
    },
    {
      host: 'chatgpt.com',
      process: 'ChatGPT.exe',
      outbound: '🇸🇬 新加坡01[直连]',
      upload: 1038287,
      download: 692310,
      total: 1730597,
      count: 105,
      endOffsetMs: 0,
      spans: [
        {
          startOffsetMs: 1200000,
          endOffsetMs: 900000,
          upload: 390050,
          download: 143521
        },
        {
          startOffsetMs: 900000,
          endOffsetMs: 600000,
          upload: 493571,
          download: 443911
        },
        {
          startOffsetMs: 600000,
          endOffsetMs: 300000,
          upload: 42726,
          download: 21850
        },
        {
          startOffsetMs: 300000,
          endOffsetMs: 0,
          upload: 111940,
          download: 83028
        }
      ]
    },
    {
      host: 'play.googleapis.com',
      process: 'language_server.exe',
      outbound: '🇰🇷 韩国01[直连]',
      upload: 1385398,
      download: 6236,
      total: 1391634,
      count: 6,
      endOffsetMs: 1500000,
      spans: [
        {
          startOffsetMs: 1800000,
          endOffsetMs: 1500000,
          upload: 1385398,
          download: 6236
        }
      ]
    },
    {
      host: 'daily-cloudcode-pa.googleapis.com',
      process: 'agy.EXE',
      outbound: '🇸🇬 新加坡01[直连]',
      upload: 975504,
      download: 398095,
      total: 1373599,
      count: 77,
      endOffsetMs: 600000,
      spans: [
        {
          startOffsetMs: 900000,
          endOffsetMs: 600000,
          upload: 975504,
          download: 398095
        }
      ]
    },
    {
      host: 'chatgpt.com',
      process: 'codex.exe',
      outbound: '🇸🇬 新加坡01[直连]',
      upload: 125398,
      download: 1038489,
      total: 1163887,
      count: 231,
      endOffsetMs: 0,
      spans: [
        {
          startOffsetMs: 1200000,
          endOffsetMs: 900000,
          upload: 38687,
          download: 224237
        },
        {
          startOffsetMs: 900000,
          endOffsetMs: 600000,
          upload: 63976,
          download: 383004
        },
        {
          startOffsetMs: 600000,
          endOffsetMs: 300000,
          upload: 13607,
          download: 356222
        },
        {
          startOffsetMs: 300000,
          endOffsetMs: 0,
          upload: 9128,
          download: 75026
        }
      ]
    },
    {
      host: 'www.bing.com',
      process: 'Unknown',
      outbound: '🇸🇬 新加坡01[直连]',
      upload: 9479,
      download: 881924,
      total: 891403,
      count: 10,
      endOffsetMs: 600000,
      spans: [
        {
          startOffsetMs: 1200000,
          endOffsetMs: 900000,
          upload: 7837,
          download: 175529
        },
        {
          startOffsetMs: 900000,
          endOffsetMs: 600000,
          upload: 1642,
          download: 706395
        }
      ]
    },
    {
      host: 'rocgate.lilithgame.com',
      process: 'Unknown',
      outbound: '🇸🇬 新加坡01[直连]',
      upload: 30039,
      download: 590265,
      total: 620304,
      count: 690,
      endOffsetMs: 0,
      spans: [
        {
          startOffsetMs: 1200000,
          endOffsetMs: 900000,
          upload: 2969,
          download: 163492
        },
        {
          startOffsetMs: 900000,
          endOffsetMs: 600000,
          upload: 5631,
          download: 103839
        },
        {
          startOffsetMs: 600000,
          endOffsetMs: 300000,
          upload: 19380,
          download: 262767
        },
        {
          startOffsetMs: 300000,
          endOffsetMs: 0,
          upload: 2059,
          download: 60167
        }
      ]
    },
    {
      host: 'msgstore.app.notion.com',
      process: 'Notion.exe',
      outbound: '🇸🇬 新加坡01[直连]',
      upload: 268896,
      download: 283489,
      total: 552385,
      count: 73,
      endOffsetMs: 0,
      spans: [
        {
          startOffsetMs: 1200000,
          endOffsetMs: 900000,
          upload: 266721,
          download: 281518
        },
        {
          startOffsetMs: 900000,
          endOffsetMs: 600000,
          upload: 899,
          download: 815
        },
        {
          startOffsetMs: 600000,
          endOffsetMs: 300000,
          upload: 928,
          download: 840
        },
        {
          startOffsetMs: 300000,
          endOffsetMs: 0,
          upload: 348,
          download: 316
        }
      ]
    },
    {
      host: 'er.ns.aliyuncs.com',
      process: 'Unknown',
      outbound: '🇸🇬 新加坡01[直连]',
      upload: 51619,
      download: 398014,
      total: 449633,
      count: 117,
      endOffsetMs: 0,
      spans: [
        {
          startOffsetMs: 1200000,
          endOffsetMs: 900000,
          upload: 7745,
          download: 64481
        },
        {
          startOffsetMs: 900000,
          endOffsetMs: 600000,
          upload: 16055,
          download: 124312
        },
        {
          startOffsetMs: 600000,
          endOffsetMs: 300000,
          upload: 20764,
          download: 166023
        },
        {
          startOffsetMs: 300000,
          endOffsetMs: 0,
          upload: 7055,
          download: 43198
        }
      ]
    },
    {
      host: 'track.lilithgame.com',
      process: 'Unknown',
      outbound: '🇸🇬 新加坡01[直连]',
      upload: 113370,
      download: 209946,
      total: 323316,
      count: 249,
      endOffsetMs: 0,
      spans: [
        {
          startOffsetMs: 1200000,
          endOffsetMs: 900000,
          upload: 5975,
          download: 53488
        },
        {
          startOffsetMs: 900000,
          endOffsetMs: 600000,
          upload: 22220,
          download: 67209
        },
        {
          startOffsetMs: 600000,
          endOffsetMs: 300000,
          upload: 79360,
          download: 88114
        },
        {
          startOffsetMs: 300000,
          endOffsetMs: 0,
          upload: 5815,
          download: 1135
        }
      ]
    },
    {
      host: 'msgstore.app.notion.com',
      process: 'Notion.exe',
      outbound: '🇰🇷 韩国01[直连]',
      upload: 129765,
      download: 180527,
      total: 310292,
      count: 10,
      endOffsetMs: 1500000,
      spans: [
        {
          startOffsetMs: 1800000,
          endOffsetMs: 1500000,
          upload: 129765,
          download: 180527
        }
      ]
    },
    {
      host: 'www.linkedin.com',
      process: 'chrome.exe',
      outbound: '🇸🇬 新加坡01[直连]',
      upload: 135424,
      download: 122493,
      total: 257917,
      count: 174,
      endOffsetMs: 0,
      spans: [
        {
          startOffsetMs: 1200000,
          endOffsetMs: 900000,
          upload: 38302,
          download: 29779
        },
        {
          startOffsetMs: 900000,
          endOffsetMs: 600000,
          upload: 46043,
          download: 39828
        },
        {
          startOffsetMs: 600000,
          endOffsetMs: 300000,
          upload: 36695,
          download: 39238
        },
        {
          startOffsetMs: 300000,
          endOffsetMs: 0,
          upload: 14384,
          download: 13648
        }
      ]
    },
    {
      host: 'jetski-webchannel.googleapis.com',
      process: 'ChatGPT.exe',
      outbound: '🇸🇬 新加坡01[直连]',
      upload: 55186,
      download: 182313,
      total: 237499,
      count: 30,
      endOffsetMs: 900000,
      spans: [
        {
          startOffsetMs: 1200000,
          endOffsetMs: 900000,
          upload: 55186,
          download: 182313
        }
      ]
    }
  ]
}
