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

const PROXY_ENDPOINTS = [
  'ss|waic.normal.main.sys-metric-report.com|21553',
  'ss|waic.normal.main.sys-metric-report.com|9060',
  'ss|waic.normal.main.sys-metric-report.com|25070',
  'ss|waic.normal.main.sys-metric-report.com|18738',
  'vless|us01ngnmsl.sys-metric-report.com|8443',
  'vless|us02ngnmsl.sys-metric-report.com|8443',
  'vless|hk02ngnmsl.sys-metric-report.com|8443',
  'vless|hk01ngnmsl.sys-metric-report.com|8443',
  'vless|sgp01ngnmsl.sys-metric-report.com|8443',
  'vless|sgp02ngnmsl.sys-metric-report.com|8443',
  'vless|kr01ngnmsl.sys-metric-report.com|8443',
  'vless|jp01ngnmsl.sys-metric-report.com|8443',
  'vless|jp02ngnmsl.sys-metric-report.com|8443',
  'vless|jp03ngnmsl.sys-metric-report.com|8443',
  'vless|de02ngnmsl.sys-metric-report.com|443',
  'vless|de03ngnmsl.sys-metric-report.com|443',
  'ss|waic.normal.main.sys-metric-report.com|20437',
  'ss|waic.normal.main.sys-metric-report.com|43293',
  'ss|waic.normal.main.sys-metric-report.com|19439',
  'ss|waic.normal.main.sys-metric-report.com|13215',
  'ss|waic.normal.main.sys-metric-report.com|43461',
  'ss|waic.normal.main.sys-metric-report.com|10421',
  'ss|waic.normal.main.sys-metric-report.com|29631',
  'ss|waic.normal.main.sys-metric-report.com|12168',
  'ss|waic.normal.main.sys-metric-report.com|28595',
  'ss|waic.normal.main.sys-metric-report.com|47398',
  'ss|waic.normal.main.sys-metric-report.com|37727',
  'ss|waic.normal.main.sys-metric-report.com|17321',
  'ss|waic.normal.main.sys-metric-report.com|42966',
  'ss|waic.normal.main.sys-metric-report.com|32138',
  'ss|waic.normal.main.sys-metric-report.com|16092',
  'ss|waic.normal.main.sys-metric-report.com|15447',
  'ss|waic.normal.main.sys-metric-report.com|53357',
  'ss|waic.normal.main.sys-metric-report.com|32421',
  'ss|waic.normal.main.sys-metric-report.com|15085',
  'ss|waic.normal.main.sys-metric-report.com|18071',
  'ss|waic.normal.main.sys-metric-report.com|32727',
  'ss|waic.normal.main.sys-metric-report.com|59426'
]
export const LIVE_COKECLOUD_PROXIES: LiveDemoProxySpec[] = `
0|剩余流量：127.51 GB;0|距离下次重置剩余：7 天;0|套餐到期：2027-01-05;0|🇭🇰 香港A[BGP];1|🇭🇰 香港B[BGP]
2|🇭🇰 香港C[BGP];3|🇭🇰 香港D[BGP];4|🇺🇸 美国01[直连];5|🇺🇸 美国02[直连];6|🇭🇰 香港01[直连];7|🇭🇰 香港02[直连]
8|🇸🇬 新加坡01[直连];9|🇸🇬 新加坡02[直连];10|🇰🇷 韩国01[直连];11|🇯🇵 日本01[直连];12|🇯🇵 日本02[直连]
13|🇯🇵 日本03[直连];14|🇩🇪 德国01[直连];15|🇩🇪 德国02[直连];16|🇯🇵 日本A[BGP];17|🇯🇵 日本B[BGP]
18|🇯🇵 日本C[BGP];19|🇯🇵 日本D[BGP];20|🇸🇬 新加坡A[BGP];21|🇸🇬 新加坡B[BGP];22|🇸🇬 新加坡C[BGP]
23|🇸🇬 新加坡D[BGP];24|🇰🇷 韩国A[BGP];25|🇺🇸 美国A[BGP];26|🇺🇸 美国B[BGP];27|🇺🇸 美国C[BGP]
28|🇺🇸 美国D[BGP];29|🇲🇾 马来西亚A[BGP];30|🇵🇭 菲律宾A[BGP];31|🇮🇩 印度尼西亚A[BGP];32|🇹🇷 土耳其A[BGP]
33|🇷🇺 俄罗斯A[BGP];34|🇹🇭 泰国A[BGP];35|🇦🇺 澳大利亚A[BGP];36|🇮🇳 印度A[BGP];37|🇬🇧 英国A[BGP]
0|导航页：www.可乐云.net
`
  .trim()
  .split(/[;\n]/)
  .map((entry) => {
    const sep = entry.indexOf('|')
    const [type, server, port] = PROXY_ENDPOINTS[Number(entry.slice(0, sep))].split('|')
    return { name: entry.slice(sep + 1), type, server, port: Number(port) }
  })

export const LIVE_COKECLOUD_GROUPS: LiveDemoGroupSpec[] = `
Proxy|Selector|Auto|Auto~URLTest~,HK~URLTest~,JP~URLTest~,SG~URLTest~,US~URLTest~,KR~URLTest~,GB~URLTest~,DE~URLTest~,AU~URLTest~,AE~URLTest~,ID~URLTest~,MD~URLTest~,MY~URLTest~,PH~URLTest~,TH~URLTest~,TR~URLTest~,DIRECT~Direct~
Auto|URLTest|🇸🇬 新加坡01[直连]|🇭🇰 香港A[BGP]~Shadowsocks~31,🇭🇰 香港B[BGP]~Shadowsocks~39,🇭🇰 香港C[BGP]~Shadowsocks~39,🇭🇰 香港D[BGP]~Shadowsocks~39,🇺🇸 美国01[直连]~VLESS~163,🇺🇸 美国02[直连]~VLESS~163,🇭🇰 香港01[直连]~VLESS~31,🇭🇰 香港02[直连]~VLESS~39,🇸🇬 新加坡01[直连]~VLESS~38,🇸🇬 新加坡02[直连]~VLESS~57,🇰🇷 韩国01[直连]~VLESS~65,🇯🇵 日本01[直连]~VLESS~62,🇯🇵 日本02[直连]~VLESS~71,🇯🇵 日本03[直连]~VLESS~71,🇩🇪 德国01[直连]~VLESS~183,🇩🇪 德国02[直连]~VLESS~183,🇯🇵 日本A[BGP]~Shadowsocks~62,🇯🇵 日本B[BGP]~Shadowsocks~71,🇯🇵 日本C[BGP]~Shadowsocks~71,🇯🇵 日本D[BGP]~Shadowsocks~71,🇸🇬 新加坡A[BGP]~Shadowsocks~57,🇸🇬 新加坡B[BGP]~Shadowsocks~57,🇸🇬 新加坡C[BGP]~Shadowsocks~57,🇸🇬 新加坡D[BGP]~Shadowsocks~57,🇰🇷 韩国A[BGP]~Shadowsocks~65,🇺🇸 美国A[BGP]~Shadowsocks~163,🇺🇸 美国B[BGP]~Shadowsocks~163,🇺🇸 美国C[BGP]~Shadowsocks~163,🇺🇸 美国D[BGP]~Shadowsocks~163,🇲🇾 马来西亚A[BGP]~Shadowsocks~98,🇵🇭 菲律宾A[BGP]~Shadowsocks~98,🇮🇩 印度尼西亚A[BGP]~Shadowsocks~98,🇹🇷 土耳其A[BGP]~Shadowsocks~98,🇷🇺 俄罗斯A[BGP]~Shadowsocks~98,🇹🇭 泰国A[BGP]~Shadowsocks~98,🇦🇺 澳大利亚A[BGP]~Shadowsocks~156,🇮🇳 印度A[BGP]~Shadowsocks~98,🇬🇧 英国A[BGP]~Shadowsocks~183
HK|URLTest|🇭🇰 香港A[BGP]|🇭🇰 香港A[BGP]~Shadowsocks~31,🇭🇰 香港B[BGP]~Shadowsocks~39,🇭🇰 香港C[BGP]~Shadowsocks~39,🇭🇰 香港D[BGP]~Shadowsocks~39,🇭🇰 香港01[直连]~VLESS~31,🇭🇰 香港02[直连]~VLESS~39
JP|URLTest|🇯🇵 日本01[直连]|🇯🇵 日本01[直连]~VLESS~62,🇯🇵 日本02[直连]~VLESS~71,🇯🇵 日本03[直连]~VLESS~71,🇯🇵 日本A[BGP]~Shadowsocks~62,🇯🇵 日本B[BGP]~Shadowsocks~71,🇯🇵 日本C[BGP]~Shadowsocks~71,🇯🇵 日本D[BGP]~Shadowsocks~71
SG|URLTest|🇸🇬 新加坡01[直连]|🇸🇬 新加坡01[直连]~VLESS~38,🇸🇬 新加坡02[直连]~VLESS~57,🇸🇬 新加坡A[BGP]~Shadowsocks~57,🇸🇬 新加坡B[BGP]~Shadowsocks~57,🇸🇬 新加坡C[BGP]~Shadowsocks~57,🇸🇬 新加坡D[BGP]~Shadowsocks~57
US|URLTest|🇺🇸 美国01[直连]|🇺🇸 美国01[直连]~VLESS~163,🇺🇸 美国02[直连]~VLESS~163,🇺🇸 美国A[BGP]~Shadowsocks~163,🇺🇸 美国B[BGP]~Shadowsocks~163,🇺🇸 美国C[BGP]~Shadowsocks~163,🇺🇸 美国D[BGP]~Shadowsocks~163
KR|URLTest|🇰🇷 韩国01[直连]|🇰🇷 韩国01[直连]~VLESS~65,🇰🇷 韩国A[BGP]~Shadowsocks~65
GB|URLTest|🇬🇧 英国A[BGP]|🇬🇧 英国A[BGP]~Shadowsocks~183
DE|URLTest|🇩🇪 德国01[直连]|🇩🇪 德国01[直连]~VLESS~183,🇩🇪 德国02[直连]~VLESS~183
AU|URLTest|🇦🇺 澳大利亚A[BGP]|🇦🇺 澳大利亚A[BGP]~Shadowsocks~156
AE|URLTest|🇮🇳 印度A[BGP]|🇮🇳 印度A[BGP]~Shadowsocks~98
ID|URLTest|🇮🇩 印度尼西亚A[BGP]|🇮🇩 印度尼西亚A[BGP]~Shadowsocks~98
MD|URLTest|🇷🇺 俄罗斯A[BGP]|🇷🇺 俄罗斯A[BGP]~Shadowsocks~98
MY|URLTest|🇲🇾 马来西亚A[BGP]|🇲🇾 马来西亚A[BGP]~Shadowsocks~98
PH|URLTest|🇵🇭 菲律宾A[BGP]|🇵🇭 菲律宾A[BGP]~Shadowsocks~98
TH|URLTest|🇹🇭 泰国A[BGP]|🇹🇭 泰国A[BGP]~Shadowsocks~98
TR|URLTest|🇹🇷 土耳其A[BGP]|🇹🇷 土耳其A[BGP]~Shadowsocks~98
`
  .trim()
  .split('\n')
  .map((line) => {
    const [name, type, now, rawAll] = line.split('|')
    return {
      name,
      type,
      now,
      all: rawAll.split(',').map((item) => {
        const [n, t, d] = item.split('~')
        return d === '' ? { name: n, type: t } : { name: n, type: t, delay: Number(d) }
      })
    }
  })

export const LIVE_COKECLOUD_HEALTH: Record<string, LiveDemoHealthSpec> = Object.fromEntries(
  `
🇭🇰 香港A[BGP]|203.198.19.31|HK|0|isp|100|1795848063474|0
🇭🇰 香港B[BGP]|203.198.26.44|HK|0|isp|100|1795848063474|0
🇭🇰 香港C[BGP]|203.198.33.57|HK|2|hosting|50|1795848063474|0
🇭🇰 香港D[BGP]|203.198.40.70|HK|0|isp|100|1795848063474|0
🇺🇸 美国01[直连]|172.105.47.83|US|9|hosting|0|1795848063474|0
🇺🇸 美国02[直连]|172.105.54.96|US|2|hosting|50|1795848063474|0
🇭🇰 香港01[直连]|203.198.61.109|HK|0|isp|100|1795848063474|0
🇭🇰 香港02[直连]|203.198.68.122|HK|0|isp|100|1795848063474|0
🇸🇬 新加坡01[直连]|103.216.75.135|SG|2|hosting|50|1795848063474|0
🇸🇬 新加坡02[直连]|103.216.82.148|SG|0|isp|100|1795848063474|0
🇰🇷 韩国01[直连]|13.125.89.161|KR|0|isp|100|1795848063475|0
🇯🇵 日本01[直连]|45.76.96.174|JP|16|business|85|1795848063475|0
🇯🇵 日本02[直连]|45.76.103.187|JP|0|isp|100|1795848063475|0
🇯🇵 日本03[直连]|45.76.110.200|JP|0|isp|100|1795848063475|0
🇩🇪 德国01[直连]|172.104.117.213|DE|2|hosting|50|1795848063475|0
🇩🇪 德国02[直连]|172.104.124.226|DE|0|isp|100|1795848063475|0
🇯🇵 日本A[BGP]|45.76.131.19|JP|16|business|85|1795848063475|0
🇯🇵 日本B[BGP]|45.76.138.32|JP|2|hosting|50|1795848063475|0
🇯🇵 日本C[BGP]|45.76.145.45|JP|0|isp|100|1795848063475|0
🇯🇵 日本D[BGP]|45.76.152.58|JP|0|isp|100|1795848063475|0
🇸🇬 新加坡A[BGP]|103.216.159.71|SG|2|hosting|50|1795848063475|0
🇸🇬 新加坡B[BGP]|103.216.166.84|SG|0|isp|100|1795848063475|0
🇸🇬 新加坡C[BGP]|103.216.173.97|SG|0|isp|100|1795848063475|0
🇸🇬 新加坡D[BGP]|103.216.180.110|SG|2|hosting|50|1795848063475|0
🇰🇷 韩国A[BGP]|13.125.187.123|KR|0|isp|100|1795848063475|0
🇺🇸 美国A[BGP]|172.105.194.136|US|9|hosting|0|1795848063475|0
🇺🇸 美国B[BGP]|172.105.201.149|US|9|hosting|0|1795848063475|0
🇺🇸 美国C[BGP]|172.105.208.162|US|9|hosting|0|1795848063475|0
🇺🇸 美国D[BGP]|172.105.215.175|US|9|hosting|0|1795848063475|0
🇲🇾 马来西亚A[BGP]|103.245.12.188|MY|2|hosting|50|1795848063475|0
🇵🇭 菲律宾A[BGP]|112.198.19.201|PH|0|isp|100|1795848063475|0
🇮🇩 印度尼西亚A[BGP]|103.147.26.214|ID|0|isp|100|1795848063475|0
🇹🇷 土耳其A[BGP]|185.124.33.227|TR|2|hosting|50|1795848063475|0
🇷🇺 俄罗斯A[BGP]|185.162.40.20|MD|0|isp|100|1795848063475|0
🇹🇭 泰国A[BGP]|203.150.47.33|TH|0|isp|100|1795848063475|0
🇦🇺 澳大利亚A[BGP]|45.121.54.46|AU|2|hosting|50|1795848063475|0
🇮🇳 印度A[BGP]|185.195.61.59|AE|0|isp|100|1795848063475|0
🇬🇧 英国A[BGP]|178.79.68.72|GB|0|isp|100|1795848063475|0
`
    .trim()
    .split('\n')
    .map((line) => {
      const [key, ip, country, bitsStr, companyType, score, checkedAt, srcIdx] = line.split('|')
      const bits = Number(bitsStr)
      const spec: LiveDemoHealthSpec = {
        ip,
        ...(country ? { country } : {}),
        isAbuser: Boolean(bits & 1),
        isDatacenter: Boolean(bits & 2),
        isTor: Boolean(bits & 4),
        isProxy: Boolean(bits & 8),
        isVpn: Boolean(bits & 16),
        ...(companyType ? { companyType } : {}),
        score: Number(score),
        checkedAt: Number(checkedAt),
        source: srcIdx === '0' ? 'ipapi.is' : 'ip-api.com'
      }
      return [key, spec]
    })
)

const RULE_TYPES = [
  'AND',
  'IP-CIDR',
  'DST-PORT',
  'DOMAIN-SUFFIX',
  'DOMAIN-KEYWORD',
  'GEOIP',
  'MATCH'
]
const RULE_PROXIES = ['REJECT', 'DIRECT', 'Proxy', 'JP']
export const LIVE_GLADOS_RULES: LiveDemoRuleSpec[] = `
0|0|((NETWORK,UDP),(DST-PORT,3478-3479/5349-5350/19302-19309))|640;1|1|10.0.0.0/8|595
1|1|172.16.0.0/12|550;1|1|192.168.0.0/16|505;2|1|8080|460;3|1|localhost|415
3|1|localhost.localdomain|370;3|1|local|325;3|1|.internal|280;3|1|.intranet|235;3|1|.corp|190
3|1|.private|145;3|1|router.asus.com|0;3|1|tplinkwifi.net|0;3|1|tplogin.cn|0;3|1|tendawifi.com|0
3|1|miwifi.com|0;3|1|router.ctc|0;3|1|my.router|0;3|1|fritz.box|0;3|1|myrouter.local|0
3|1|netgear.com|0;3|1|routerlogin.net|0;3|1|linksyssmartwifi.com|0;3|1|synology.me|0
3|1|myqnapcloud.com|0;3|1|.test|0;3|1|.example|0;3|1|.invalid|0;3|1|.localhost|0
3|1|.dev.local|0;3|1|.test.local|0;3|1|localdomain|0;4|1|.local|0;4|1|localhost|0
3|1|test-01-cn.gladns.com|0;3|1|test-01-cn.gladns.net|0;3|1|bsclink.cn|0;3|1|qingcdn.com|0
3|1|trpcdn.net|0;3|1|baishancdnx.com|0;3|1|51cdn.com|0;3|1|8686c.com|0;3|1|cdn20.com|0
3|1|cdn30.org|0;3|1|cdnmg.com|0;3|1|chinanetcenter.com|0;3|1|lxdns.cn|0;3|1|lxdns.com|0
3|1|lxdns.info|0;3|1|lxdns.net|0;3|1|lxdns.org|0;3|1|mwcdns.com|0;3|1|mwcloudcdn.com|0
3|1|npsv6.com|0;3|1|ourdvsss.com|0;3|1|qtlcdn.cn|0;3|1|qtlcdn.com|0;3|1|qtlcdn.net|0
3|1|speedws.info|0;3|1|speedws.org|0;3|1|wangsu.com|0;3|1|wscdns.com|0;3|1|wscdns.info|0
3|1|wscdns.org|0;3|1|wsdvs.com|0;3|1|wsglb.com|0;3|1|wsglb.net|0;3|1|wswebcdn.com|0
3|1|wswebpic.com|0;3|1|qbox.me|0;3|1|qiniu.com|0;3|1|qiniucdn.com|0;3|1|qiniudn.com|0
3|1|qiniudns.com|0;3|1|qiniup.com|0;3|1|qnsdk.com|0;3|1|qnssl.com|0;3|1|staticfile.net|0
3|1|staticfile.org|0;3|1|aicdn.com|0;3|1|upai.com|0;3|1|upaiyun.com|0;3|1|upcdn.net|0
3|1|upyun.com|0;3|1|oncdp.com|0;3|1|bootcdn.cn|0;3|1|bootcdn.net|0;3|1|bootcss.com|0
3|1|phpcomposer.com|0;3|1|acadn.cn|0;3|1|acadn.com|0;3|1|bbbcdns.com|0;3|1|dlgslb.cn|0
3|1|dlgslb.net|0;3|1|dwion.com|0;3|1|fastcdn.com|0;3|1|fastcdn.com.cn|0;3|1|flxdns.cn|0
3|1|flxdns.com|0;3|1|globalcdn.cn|0;3|1|mcadn.cn|0;3|1|tlgslb.cn|0;3|1|tlgslb.com|0
3|1|aocde.com|0;3|1|chuangcache.com|0;3|1|chuangcdn.com|0;3|1|dfyun.com.cn|0;3|1|funcdn.com|0
3|1|hydun.com|0;3|1|jiashule.com|0;3|1|jiasule.com|0;3|1|volccdn.cn|0;3|1|volccdn.com|0
3|1|volccdn1.com|0;3|1|volccdn2.com|0;3|1|volcfcdn.com|0;3|1|volcfcdnbyte.com|0;3|2|glados.vip|0
3|2|glados.work|0;3|2|ipinfo.io|0;3|2|ip-api.com|0;3|2|ipapi.co|0;3|2|ipify.org|0
3|2|api.ipify.org|0;3|2|icanhazip.com|0;3|2|ifconfig.me|0;3|2|ifconfig.co|0
3|2|checkip.amazonaws.com|0;3|2|www.cloudflare.com|0;3|2|ipecho.net|0;3|2|myip.com|0
3|2|whatismyip.com|0;3|2|whatismyipaddress.com|0;3|2|whoer.net|0;3|2|ipleak.net|0
3|2|ipleak.org|0;3|2|ip.me|0;3|2|ip.sb|0;3|2|ip.gs|0;3|2|ip138.com|0;3|2|ipip.net|0;3|2|cip.cc|0
3|2|myip.la|0;3|2|ip.skk.moe|0;3|2|ip.tool.lu|0;3|2|dnsleaktest.com|0;3|2|dnsleak.com|0
3|2|browserleaks.com|0;3|2|bash.ws|0;3|2|webrtc-leak.glitch.me|0;3|2|ip2location.com|0
3|2|maxmind.com|0;3|2|geoiplookup.net|0;3|2|db-ip.com|0;3|2|ipgeolocation.io|0;3|2|ipstack.com|0
3|2|ipdata.co|0;3|2|abstractapi.com|0;3|2|ip-score.com|0;3|2|speedtest.net|0;3|2|fast.com|0
3|2|speedof.me|0;4|2|whatismyip|0;4|2|myipaddress|0;4|2|ipleak|0;4|2|ipcheck|0;4|2|checkip|0
3|1|windowsupdate.com|0;3|1|update.microsoft.com|0;3|1|download.microsoft.com|0
3|1|delivery.mp.microsoft.com|0;3|1|emdl.ws.microsoft.com|0;3|1|download.windowsupdate.com|0
3|1|officecdn.microsoft.com|0;3|1|assets1.xboxlive.com|0;3|1|assets2.xboxlive.com|0
3|1|xvcf1.xboxlive.com|0;3|1|xvcf2.xboxlive.com|0;3|1|d1.xboxlive.com|0
3|1|msftconnecttest.com|0;3|1|msftncsi.com|0;3|2|gallerycdn.vsassets.io|0
3|2|objects.githubusercontent.com|0;3|2|release-assets.githubusercontent.com|0
3|2|openaipublic.blob.core.windows.net|0;3|2|microsoft.com|0;3|2|microsoftonline.com|0
3|2|msftauth.net|0;3|2|msauth.net|0;3|2|msauthimages.net|0;3|2|msftauthimages.net|0
3|2|msn.com|0;3|2|live.com|0;3|2|office.com|0;3|2|office365.com|0;3|2|sharepoint.com|0
3|2|outlook.com|0;3|2|hotmail.com|0;3|2|windows.com|0;3|2|windows.net|0;3|2|azure.com|0
3|2|azure.net|0;3|2|azureedge.net|0;3|2|azurewebsites.net|0;3|2|bing.com|0;3|2|bing.net|0
3|2|skype.com|0;3|2|linkedin.com|0;3|2|licdn.com|0;3|2|onenote.com|0;3|2|onenote.net|0
3|2|onedrive.com|0;3|2|onedrive.live.com|0;3|2|teams.microsoft.com|0;3|2|visualstudio.com|0
3|2|xbox.com|0;3|2|xboxlive.com|0;3|2|windowsupdate.com|0;3|2|msedge.net|0
3|2|msftconnecttest.com|0;3|2|exp-tas.com|0;3|2|copilot.microsoft.com|0
3|2|copilot.cloud.microsoft|0;3|2|copilot.com|0;3|2|copilot-stg.com|0;3|2|sydney.bing.com|0
3|2|xboxservices.com|0;3|2|xbl.io|0;3|2|gamepass.com|0;3|2|xboxgamepass.com|0
3|2|xboxgamestudios.com|0;3|2|xboxplayanywhere.com|0;3|2|minecraft.net|0
3|2|minecraftservices.com|0;3|2|minecraft-services.net|0;3|2|mojang.com|0;3|2|github.com|0
3|2|github.io|0;3|2|githubusercontent.com|0;3|2|githubassets.com|0;3|2|ghcr.io|0
3|2|github.dev|0;3|2|copilot.github.com|0;3|2|ghe.com|0;3|2|githubsupport.com|0;4|2|microsoft|0
4|2|msft|0;4|2|github|0;3|1|apple.com|0;3|1|apple.com.cn|0;3|1|cdn-apple.com|0;3|1|icloud.com|0
3|1|icloud-content.com|0;3|1|me.com|0;3|1|appsto.re|0;3|1|apps.apple.com|0;3|1|mzstatic.com|0
3|1|itunes.apple.com|0;3|1|iosapps.itunes.apple.com|0;3|1|osxapps.itunes.apple.com|0
3|1|music.apple.com|0;3|1|apple-cloudkit.com|0;3|1|apple-livephotoskit.com|0
3|1|appleid.apple.com|0;3|1|appleid.cdn-apple.com|0;3|1|appleiphonecell.com|0;3|1|apzones.com|0
3|1|swcdn.apple.com|0;3|1|swdist.apple.com|0;3|1|swdownload.apple.com|0
3|1|updates.cdn-apple.com|0;3|1|updates-http.cdn-apple.com|0;3|1|appldnld.apple.com|0
3|1|xp.apple.com|0;3|1|gdmf.apple.com|0;3|1|mesu.apple.com|0;3|1|osrecovery.apple.com|0
3|1|tv.apple.com|0;3|1|news.apple.com|0;3|1|apple.news|0;3|1|push.apple.com|0
3|1|setup.icloud.com|0;3|1|www.apple.com|0;3|1|aaplimg.com|0;3|1|apple.co|0;3|1|applimg.com|0
4|1|apple|0;4|1|icloud|0;4|1|itunes|0;3|2|telegram.org|0;3|2|t.me|0;3|2|telegram.me|0
3|2|telegra.ph|0;3|2|telesco.pe|0;3|2|discord.com|0;3|2|discord.gg|0;3|2|discordapp.com|0
3|2|discordapp.net|0;3|2|discord.media|0;3|2|whatsapp.com|0;3|2|whatsapp.net|0;3|2|wa.me|0
4|2|telegram|0;4|2|discord|0;3|2|twitter.com|0;3|2|x.com|0;3|2|twimg.com|0;3|2|t.co|0
3|2|twittercdn.com|0;3|2|ads-twitter.com|0;3|2|tellapart.com|0;3|2|twitteroauth.com|0
3|2|twtrdns.net|0;3|2|twitter.biz|0;3|2|twitter.jp|0;3|2|twittercommunity.com|0
3|2|twitterflightschool.com|0;3|2|twitterinc.com|0;3|2|twitterstat.us|0
3|2|cms-twdigitalassets.com|0;3|2|twttr.com|0;3|2|twttr.net|0;3|2|twvid.com|0
3|2|twitter.map.fastly.net|0;3|2|tweetdeck.com|0;3|2|twitpic.com|0;3|2|periscope.tv|0
3|2|pscp.tv|0;3|2|vine.co|0;3|2|x.ai|0;3|2|grok.com|0;3|2|grokbot.com|0;3|2|grokipedia.com|0
3|2|spacex.com|0;3|2|starlink.com|0;3|2|tesla.com|0;3|2|teslamotors.com|0;3|2|tesla.services|0
3|2|teslaenergy.services|0;3|2|teslazta.net|0;3|2|solarcity.com|0;3|2|ts.la|0;4|2|twitter|0
3|2|cursor.com|0;3|2|cursor.sh|0;3|2|cursorapi.com|0;3|2|cursor-cdn.com|0;4|2|cursor|0
3|2|twitter.com|0;3|2|x.com|0;3|2|twimg.com|0;3|2|t.co|0;3|2|twittercdn.com|0
3|2|ads-twitter.com|0;3|2|tellapart.com|0;3|2|twitteroauth.com|0;3|2|twtrdns.net|0
3|2|twitter.biz|0;3|2|twitter.jp|0;3|2|twittercommunity.com|0;3|2|twitterflightschool.com|0
3|2|twitterinc.com|0;3|2|twitterstat.us|0;3|2|cms-twdigitalassets.com|0;3|2|twttr.com|0
3|2|twttr.net|0;3|2|twvid.com|0;3|2|twitter.map.fastly.net|0;3|2|tweetdeck.com|0
3|2|twitpic.com|0;3|2|periscope.tv|0;3|2|pscp.tv|0;3|2|vine.co|0;3|2|facebook.com|0
3|2|fbcdn.net|0;3|2|fb.com|0;3|2|fb.me|0;3|2|fbsbx.com|0;3|2|facebook.net|0;3|2|tfbnw.net|0
3|2|instagram.com|0;3|2|cdninstagram.com|0;3|2|instagr.am|0;3|2|reddit.com|0;3|2|redd.it|0
3|2|redditmedia.com|0;3|2|redditstatic.com|0;4|2|twitter|0;4|2|facebook|0;4|2|instagram|0
3|2|longbridge.global|0;3|2|lbctrl.com|0;3|2|lbkrs.com|0;3|2|wbrks.com|0;3|2|lbkg.net|0
3|2|lb-static.com|0;3|2|longportapp.cn|0;3|2|longportapp.com|0;3|2|longportapp.hk|0
3|2|longbridgeapp.com|0;3|2|longbridge.com|0;3|2|longbridge.cloud|0;3|2|longbridge.cn|0
3|2|longbridgehk.com|0;3|2|longbridge.hk|0;3|2|longbridge.sg|0;3|2|longbridge-inc.com|0
3|2|futuhk.com|0;3|2|futusg.com|0;3|2|futu.link|0;3|2|futunn.com|0;3|2|futunn.cn|0
3|2|futuhn.com|0;3|2|futusign.com|0;3|2|futuinc.com|0;3|2|futu.com|0;3|2|futu0.com|0
3|2|futu1.com|0;3|2|futu2.com|0;3|2|futu3.com|0;3|2|futu4.com|0;3|2|futu5.com|0;3|2|futu6.com|0
3|2|futu7.com|0;3|2|futu8.com|0;3|2|futu9.com|0;3|2|futuniuniu.com|0;3|2|futu.cn|0
3|2|futufin.com|0;3|2|futuhk2.com|0;3|2|futuholdings.com|0;3|2|futuesop.com|0;3|2|futuau.com|0
3|2|futuhk1.com|0;3|2|futuhkapp.com|0;3|2|futuoa.com|0;3|2|futubull.cn|0;3|2|futuchain.com|0
3|2|futuone.com|0;3|2|futuclean.com|0;3|2|ftnndn.com|0;3|2|futuweb.com|0;3|2|futures.hk|0
3|2|moomoo.com|0;3|2|moomoo-us.com|0;3|2|moomooequity.com|0;3|2|moomootrustee.com|0
3|2|fututrade.com|0;3|2|futusecurities.com|0;3|2|futumkt.com|0;3|2|futu.sg|0;3|2|futu.au|0
3|2|futustatic.com|0;3|2|atigrpulse.com|0;3|2|atigrzen.com|0;3|2|itigergrowth.com|0
3|2|itigergrowtha.com|0;3|2|skytigris.cn|0;3|2|skytigris.com|0;3|2|tigrdw.com|0;3|2|tigrwd.com|0
3|2|tigerbrokers.com|0;3|2|tigerbrokers.com.au|0;3|2|tigerbrokers.com.hk|0
3|2|tigerbrokers.com.sg|0;3|2|tigerbrokers.nz|0;3|2|tigersecurities.com|0;3|2|tradeup.com|0
3|2|laohu8.com|0;3|2|tigerbbs.cn|0;3|2|tigerbbs.com|0;3|2|xiaohu8.com|0;3|2|zhijianfengyi.cn|0
3|2|zhijianfengyi.com|0;4|2|futunn|0;4|2|futubull|0;4|2|futuhk|0;4|2|futufin|0
4|2|futuholdings|0;4|2|futuniuniu|0;4|2|futuesop|0;4|2|moomoo|0;4|2|tigerbrokers|0
3|2|huggingface.co|0;3|2|cdn-lfs.huggingface.co|0;3|2|cdn-lfs-us-1.huggingface.co|0
3|2|cdn-lfs-eu-1.huggingface.co|0;3|2|s3.amazonaws.com|0;3|2|hf.co|0
3|2|cas-bridge.xethub.hf.co|0;3|2|cdn.openai.com|0;3|2|civitai.com|0;3|2|image.civitai.com|0
3|2|model.civitai.com|0;3|2|replicate.com|0;3|2|replicate.delivery|0;3|2|wandb.ai|0
3|2|api.wandb.ai|0;3|2|kaggle.com|0;3|2|storage.googleapis.com|0;3|2|modelzoo.co|0
3|2|download.pytorch.org|0;3|2|download-r2.pytorch.org|0;3|2|download.tensorflow.org|0
3|2|dl.fbaipublicfiles.com|0;3|2|download.nvidia.com|0;3|2|pypi.nvidia.com|0
3|2|ngc.nvidia.com|0;3|2|api.ngc.nvidia.com|0;3|2|nvcr.io|0;3|2|ollama.ai|0;3|2|ollama.com|0
3|2|registry.ollama.ai|0;3|2|lmstudio.ai|0;3|2|store.steampowered.com|0;3|2|steampowered.com|0
3|2|steamgames.com|0;3|2|valvesoftware.com|0;3|2|s.team|0;3|2|steamcommunity.com|0
3|2|steamusercontent.com|0;3|2|steamstatic.com|0;3|2|steamcdn-a.akamaihd.net|0
3|2|cdn.cloudflare.steamstatic.com|0;3|2|cdn.akamai.steamstatic.com|0;3|2|steam-chat.com|0
3|2|steamcontent.com|0;3|2|steampipe.akamaized.net|0;3|2|lancache.steamcontent.com|0
3|2|edgecast.steamstatic.com|0;3|2|steambroadcast.akamaized.net|0;3|2|steamtv.cloud|0
3|2|steamos.cloud|0;3|2|api.steampowered.com|0;3|2|partner.steamgames.com|0
3|2|help.steampowered.com|0;3|2|support.steampowered.com|0;3|2|login.steampowered.com|0
3|2|checkout.steampowered.com|0;3|2|steamuserimages-a.akamaihd.net|0
3|2|steamvideo-a.akamaihd.net|0;3|2|steamcommunity-a.akamaihd.net|0
3|2|steamstore-a.akamaihd.net|0;3|2|media.steampowered.com|0;3|2|video.steampowered.com|0
3|2|workshop.steampowered.com|0;3|2|cloud.steampowered.com|0
3|2|steamcloud-us-west1.storage.googleapis.com|0
3|2|steamcloud-eu-west1.storage.googleapis.com|0;3|2|cache.steamcontent.com|0
3|2|content-origin.steampowered.com|0;3|2|valve.net|0;3|2|steamconnecttest.com|0;3|2|dota2.com|0
3|2|steamchina.com|0;3|2|csgo.wmsj.cn|0;3|2|wmsjsteam.com|0;3|2|epicgames.com|0
3|2|epicgames.dev|0;3|2|unrealengine.com|0;3|2|fortnite.com|0;3|2|fortnite-vod.akamaized.net|0
4|2|steamcdn|0;4|2|steamcontent|0;4|2|steampowered|0;4|2|steamcommunity|0
3|2|gemini.google.com|0;3|2|gemini.google|0;3|2|bard.google.com|0;3|2|chat.google.com|0
3|2|aistudio.google.com|0;3|2|makersuite.google.com|0;3|2|ai.studio|0;3|2|generativeai.google|0
3|2|generativelanguage.googleapis.com|0;3|2|ai.google.dev|0;3|2|aiplatform.googleapis.com|0
3|2|aicode.googleapis.com|0;3|2|ai.google|0;3|2|ai.google.com|0;3|2|gemini.gstatic.com|0
3|2|labs.google.com|0;3|2|labs.google|0;3|2|jules.google|0;3|2|jules.google.com|0
3|2|antigravity.google|0;3|2|flow.google|0;3|2|flow.google.com|0;3|2|stitch.withgoogle.com|0
3|2|cloud.google.com|0;3|2|notebooklm.google.com|0;3|2|notebooklm.google|0;3|2|notebook.google|0
3|2|notebook.google.com|0;3|2|labstailwind.pa.googleapis.com|0;4|2|gemini.google|0
4|2|generativelanguage|0;3|2|gemini.google.com|0;3|2|bard.google.com|0;3|2|deepmind.com|0
3|2|deepmind.google|0;3|2|aistudio.google.com|0;3|2|makersuite.google.com|0
3|2|flow.google.com|0;3|2|notebook.google|0;3|2|labstailwind.pa.googleapis.com|0
3|2|oaistatic.com|0;3|3|chat.com|0;3|3|chatgpt.com|0;3|3|chatgpt.site|0;3|3|crixet.com|0
3|3|oaistatic.com|0;3|3|oaistatsig.com|0;3|3|oaiusercontent.com|0;3|3|openai.com|0
3|3|sora.com|0;4|3|openai|0;3|3|anthropic.com|0;3|3|claude.ai|0;3|3|claude.com|0;3|3|clau.de|0
3|3|claude.dev|0;3|3|claudeusercontent.com|0;3|3|claudemcpclient.com|0
3|3|claudemcpcontent.com|0;3|3|ant.dev|0;3|3|antspace.dev|0;4|3|claude|0;4|3|anthropic|0
3|2|perplexity.ai|0;3|2|mistral.ai|0;3|2|cohere.ai|0;3|2|cohere.com|0;3|2|groq.com|0
3|2|together.ai|0;3|2|replicate.com|0;3|2|stability.ai|0;3|2|midjourney.com|0;3|2|poe.com|0
3|2|character.ai|0;3|2|inflection.ai|0;3|2|pi.ai|0;3|2|youtube.com|0;3|2|ytimg.com|0
3|2|googlevideo.com|0;3|2|youtu.be|0;3|2|youtube-nocookie.com|0;3|2|yt.be|0;4|2|youtube|0
3|2|google.com|0;3|2|google.com.hk|0;3|2|google.co.jp|0;3|2|googleapis.com|0;3|2|googleapis.cn|0
3|2|gstatic.com|0;3|2|ggpht.com|0;3|2|googleusercontent.com|0;3|2|googlesyndication.com|0
3|2|googleadservices.com|0;3|2|google-analytics.com|0;3|2|play.google.com|0
3|2|play.googleapis.com|0;3|2|android.clients.google.com|0;3|2|android.com|0
3|2|googleplay.com|0;3|2|play-fe.googleapis.com|0;3|2|play-games.googleusercontent.com|0
3|2|play-lh.googleusercontent.com|0;3|2|xn--ngstr-lra8j.com|0;3|2|arxiv.org|0;3|2|biorxiv.org|0
3|2|medrxiv.org|0;3|2|ssrn.com|0;3|2|philpapers.org|0;3|2|zenodo.org|0;3|2|figshare.com|0
3|2|osf.io|0;3|2|springer.com|0;3|2|springerlink.com|0;3|2|link.springer.com|0
3|2|sciencedirect.com|0;3|2|elsevier.com|0;3|2|nature.com|0;3|2|science.org|0
3|2|sciencemag.org|0;3|2|wiley.com|0;3|2|onlinelibrary.wiley.com|0;3|2|tandfonline.com|0
3|2|sagepub.com|0;3|2|cambridge.org|0;3|2|oxfordjournals.org|0;3|2|academic.oup.com|0
3|2|oup.com|0;3|2|pnas.org|0;3|2|cell.com|0;3|2|thelancet.com|0;3|2|bmj.com|0;3|2|nejm.org|0
3|2|acs.org|0;3|2|pubs.acs.org|0;3|2|rsc.org|0;3|2|iop.org|0;3|2|iopscience.iop.org|0
3|2|aip.org|0;3|2|aps.org|0;3|2|mdpi.com|0;3|2|frontiersin.org|0;3|2|plos.org|0
3|2|plosone.org|0;3|2|hindawi.com|0;3|2|degruyter.com|0;3|2|karger.com|0;3|2|emerald.com|0
3|2|ingentaconnect.com|0;3|2|annualreviews.org|0;3|2|ieee.org|0;3|2|ieeexplore.ieee.org|0
3|2|acm.org|0;3|2|dl.acm.org|0;3|2|jstor.org|0;3|2|muse.jhu.edu|0;3|2|projecteuclid.org|0
3|2|mathscinet.ams.org|0;3|2|ams.org|0;3|2|siam.org|0;3|2|doi.org|0;3|2|crossref.org|0
3|2|orcid.org|0;3|2|scopus.com|0;3|2|webofscience.com|0;3|2|clarivate.com|0;3|2|dimensions.ai|0
3|2|lens.org|0;3|2|nih.gov|0;3|2|ncbi.nlm.nih.gov|0;3|2|pubmed.gov|0;3|2|pubmedcentral.nih.gov|0
3|2|clinicaltrials.gov|0;3|2|cochranelibrary.com|0;3|2|uptodate.com|0;3|2|medscape.com|0
3|2|webmd.com|0;3|2|scholar.google.com|0;3|2|semanticscholar.org|0;3|2|academia.edu|0
3|2|researchgate.net|0;3|2|mendeley.com|0;3|2|zotero.org|0;3|2|connectedpapers.com|0
3|2|scite.ai|0;3|2|litmaps.com|0;3|2|inciteful.xyz|0;3|2|base-search.net|0;3|2|core.ac.uk|0
3|2|worldcat.org|0;3|2|loc.gov|0;3|2|proquest.com|0;3|2|ebsco.com|0;3|2|ebscohost.com|0
3|2|gale.com|0;3|2|dblp.org|0;3|2|paperswithcode.com|0;3|2|openreview.net|0;3|2|aclweb.org|0
3|2|aclanthology.org|0;3|2|neurips.cc|0;3|2|icml.cc|0;3|2|iclr.cc|0;3|2|cvpr.org|0
3|2|thecvf.com|0;3|2|wolfram.com|0;3|2|wolframalpha.com|0;3|2|mathworld.wolfram.com|0
3|2|overleaf.com|0;3|2|sharelatex.com|0;3|2|authorea.com|0;3|2|hypothes.is|0;3|2|gmail.com|0
3|2|googlemail.com|0;3|2|mail.google.com|0;3|2|gemini.google.com|0;3|2|bard.google.com|0
3|2|deepmind.com|0;3|2|deepmind.google|0;3|2|aistudio.google.com|0;3|2|makersuite.google.com|0
3|2|flow.google.com|0;3|2|notebook.google|0;3|2|labstailwind.pa.googleapis.com|0;4|2|google|0
4|2|scholar.google|0;3|2|arxiv.org|0;3|2|biorxiv.org|0;3|2|medrxiv.org|0;3|2|ssrn.com|0
3|2|philpapers.org|0;3|2|zenodo.org|0;3|2|figshare.com|0;3|2|osf.io|0;3|2|springer.com|0
3|2|springerlink.com|0;3|2|link.springer.com|0;3|2|sciencedirect.com|0;3|2|elsevier.com|0
3|2|nature.com|0;3|2|science.org|0;3|2|sciencemag.org|0;3|2|wiley.com|0
3|2|onlinelibrary.wiley.com|0;3|2|tandfonline.com|0;3|2|sagepub.com|0;3|2|cambridge.org|0
3|2|oxfordjournals.org|0;3|2|academic.oup.com|0;3|2|oup.com|0;3|2|pnas.org|0;3|2|cell.com|0
3|2|thelancet.com|0;3|2|bmj.com|0;3|2|nejm.org|0;3|2|acs.org|0;3|2|pubs.acs.org|0;3|2|rsc.org|0
3|2|iop.org|0;3|2|iopscience.iop.org|0;3|2|aip.org|0;3|2|aps.org|0;3|2|mdpi.com|0
3|2|frontiersin.org|0;3|2|plos.org|0;3|2|plosone.org|0;3|2|hindawi.com|0;3|2|degruyter.com|0
3|2|karger.com|0;3|2|emerald.com|0;3|2|ingentaconnect.com|0;3|2|annualreviews.org|0
3|2|ieee.org|0;3|2|ieeexplore.ieee.org|0;3|2|acm.org|0;3|2|dl.acm.org|0;3|2|jstor.org|0
3|2|muse.jhu.edu|0;3|2|projecteuclid.org|0;3|2|mathscinet.ams.org|0;3|2|ams.org|0;3|2|siam.org|0
3|2|doi.org|0;3|2|crossref.org|0;3|2|orcid.org|0;3|2|scopus.com|0;3|2|webofscience.com|0
3|2|clarivate.com|0;3|2|dimensions.ai|0;3|2|lens.org|0;3|2|nih.gov|0;3|2|ncbi.nlm.nih.gov|0
3|2|pubmed.gov|0;3|2|pubmedcentral.nih.gov|0;3|2|clinicaltrials.gov|0;3|2|cochranelibrary.com|0
3|2|uptodate.com|0;3|2|medscape.com|0;3|2|webmd.com|0;3|2|scholar.google.com|0
3|2|semanticscholar.org|0;3|2|academia.edu|0;3|2|researchgate.net|0;3|2|mendeley.com|0
3|2|zotero.org|0;3|2|connectedpapers.com|0;3|2|scite.ai|0;3|2|litmaps.com|0;3|2|inciteful.xyz|0
3|2|base-search.net|0;3|2|core.ac.uk|0;3|2|worldcat.org|0;3|2|loc.gov|0;3|2|proquest.com|0
3|2|ebsco.com|0;3|2|ebscohost.com|0;3|2|gale.com|0;3|2|dblp.org|0;3|2|paperswithcode.com|0
3|2|openreview.net|0;3|2|aclweb.org|0;3|2|aclanthology.org|0;3|2|neurips.cc|0;3|2|icml.cc|0
3|2|iclr.cc|0;3|2|cvpr.org|0;3|2|thecvf.com|0;3|2|wolfram.com|0;3|2|wolframalpha.com|0
3|2|mathworld.wolfram.com|0;3|2|overleaf.com|0;3|2|sharelatex.com|0;3|2|authorea.com|0
3|2|hypothes.is|0;4|2|scholar.google|0;3|2|netflix.com.edgesuite.net|0
3|2|us-west-2.amazonaws.com|0;3|2|netflix.com|0;3|2|netflix.net|0;3|2|nflximg.net|0
3|2|nflximg.com|0;3|2|nflxvideo.net|0;3|2|nflxso.net|0;3|2|nflxext.com|0;3|2|twitch.tv|0
3|2|twitchcdn.net|0;3|2|twitchsvc.net|0;3|2|jtvnw.net|0;3|2|twitchcon.com|0;3|2|spotify.com|0
3|2|spotifycdn.com|0;3|2|scdn.co|0;3|2|spoti.fi|0;3|2|spotify.link|0
3|2|spotify.com.edgesuite.net|0;3|2|disneyplus.com|0;3|2|disney-plus.net|0;3|2|dssott.com|0
3|2|bamgrid.com|0;3|2|disney.com|0;3|2|disneystreaming.com|0;3|2|disneyaccount.com|0
3|2|disneyplus.bn5x.net|0;3|2|hulu.com|0;3|2|huluim.com|0;3|2|hulustream.com|0;3|2|pornhub.com|0
3|2|pornhubpremium.com|0;3|2|phncdn.com|0;3|2|xvideos.com|0;3|2|xvideos-cdn.com|0;3|2|xnxx.com|0
3|2|xhamster.com|0;3|2|xhamsterlive.com|0;3|2|xhcdn.com|0;3|2|redtube.com|0
3|2|redtubefiles.com|0;3|2|youporn.com|0;3|2|ypncdn.com|0;3|2|tube8.com|0;3|2|spankbang.com|0
3|2|spankbang.party|0;3|2|sb-cd.com|0;3|2|eporner.com|0;3|2|eporner.sex|0;3|2|tnaflix.com|0
3|2|empflix.com|0;3|2|txxx.com|0;3|2|hdzog.com|0;3|2|hclips.com|0;3|2|upornia.com|0
3|2|vjav.com|0;3|2|jav.guru|0;3|2|javhd.com|0;3|2|javlibrary.com|0;3|2|r18.com|0;3|2|dmm.co.jp|0
3|2|stripchat.com|0;3|2|chaturbate.com|0;3|2|cam4.com|0;3|2|livejasmin.com|0;3|2|bongacams.com|0
3|2|myfreecams.com|0;3|2|camsoda.com|0;3|2|streamate.com|0;3|2|flirt4free.com|0;3|2|imlive.com|0
3|2|rule34.xxx|0;3|2|rule34.paheal.net|0;3|2|e-hentai.org|0;3|2|exhentai.org|0;3|2|ehgt.org|0
3|2|nhentai.net|0;3|2|hitomi.la|0;3|2|gelbooru.com|0;3|2|danbooru.donmai.us|0
3|2|sankakucomplex.com|0;3|2|konachan.com|0;3|2|yande.re|0;3|2|sex.com|0;3|2|imagefap.com|0
3|2|fapello.com|0;3|2|coomer.party|0;3|2|kemono.party|0;3|2|simpcity.su|0;3|2|f95zone.to|0
3|2|lewdzone.com|0;3|2|leakedbb.com|0;3|2|avgle.com|0;3|2|thisav.com|0;3|2|missav.com|0
3|2|supjav.com|0;3|2|jable.tv|0;3|2|91porn.com|0;3|2|caoliu.com|0;3|2|sexinsex.net|0
3|2|t66y.com|0;3|2|xart.com|0;3|2|brazzers.com|0;3|2|realitykings.com|0;3|2|mofos.com|0
3|2|bangbros.com|0;3|2|naughtyamerica.com|0;3|2|digitalplayground.com|0;3|2|fakehub.com|0
3|2|teamskeet.com|0;3|2|vixen.com|0;3|2|blacked.com|0;3|2|tushy.com|0;3|2|vixengroup.com|0
3|2|blackedraw.com|0;3|2|tushyraw.com|0;3|2|deeper.com|0;3|2|milfy.com|0;3|2|slayed.com|0
3|2|onlyfans.com|0;3|2|fansly.com|0;3|2|fanvue.com|0;3|2|patreon.com|0;3|2|gumroad.com|0
3|2|loyalfans.com|0;3|2|justfor.fans|0;3|2|manyvids.com|0;3|2|clips4sale.com|0
3|2|iwantclips.com|0;3|2|pstatp.com|0;3|2|rncdn1.com|0;3|2|rncdn2.com|0;3|2|rncdn3.com|0
3|2|rncdn7.com|0;3|2|hbomax.com|0;3|2|max.com|0;3|2|hbo.com|0;3|2|hbo|0;3|2|h264.io|0
4|2|netflix|0;4|2|twitch|0;4|2|porn|0;4|2|xxx|0;4|2|xnxx|0;4|2|hentai|0;4|2|adult|0
3|2|github.com|0;3|2|github.io|0;3|2|githubusercontent.com|0;3|2|githubassets.com|0
3|2|ghcr.io|0;3|2|github.dev|0;3|2|copilot.github.com|0;3|2|ghe.com|0;3|2|githubsupport.com|0
3|2|gitlab.com|0;3|2|gitlab.io|0;3|2|npmjs.com|0;3|2|npmjs.org|0;3|2|yarnpkg.com|0
3|2|unpkg.com|0;3|2|jsdelivr.net|0;3|2|esm.sh|0;3|2|pypi.org|0;3|2|pythonhosted.org|0
3|2|python.org|0;3|2|docker.com|0;3|2|docker.io|0;3|2|dockerhub.com|0;3|2|registry-1.docker.io|0
3|2|auth.docker.io|0;3|2|index.docker.io|0;3|2|production.cloudflare.docker.com|0
3|2|vercel.com|0;3|2|vercel.app|0;3|2|netlify.com|0;3|2|netlify.app|0;3|2|heroku.com|0
3|2|railway.app|0;3|2|render.com|0;3|2|fly.io|0;3|2|replit.com|0;3|2|glitch.com|0
3|2|supabase.com|0;3|2|supabase.co|0;3|2|planetscale.com|0;3|2|neon.tech|0;3|2|codepen.io|0
3|2|codesandbox.io|0;3|2|jsfiddle.net|0;3|2|stackblitz.com|0;3|2|v2ex.com|0
3|2|stackoverflow.com|0;3|2|stackexchange.com|0;3|2|dev.to|0;3|2|hashnode.com|0;3|2|medium.com|0
3|2|figma.com|0;3|2|notion.so|0;3|2|notion.site|0;3|2|linear.app|0;3|2|trello.com|0
3|2|asana.com|0;3|2|slack.com|0;3|2|atlassian.com|0;3|2|atlassian.net|0;3|2|jira.com|0
3|2|confluence.com|0;3|2|airtable.com|0;3|2|clickup.com|0;3|2|monday.com|0;4|2|github|0
3|2|download.microsoft.com|0;3|2|windowsupdate.com|0;3|2|update.microsoft.com|0
3|2|wustat.windows.com|0;3|2|ntservicepack.microsoft.com|0;3|2|go.microsoft.com|0
3|2|dl.delivery.mp.microsoft.com|0;3|2|emdl.ws.microsoft.com|0;3|2|msftconnecttest.com|0
3|2|msftncsi.com|0;3|2|swcdn.apple.com|0;3|2|swdist.apple.com|0;3|2|swdownload.apple.com|0
3|2|updates.cdn-apple.com|0;3|2|appldnld.apple.com|0;3|2|iosapps.itunes.apple.com|0
3|2|osxapps.itunes.apple.com|0;3|2|updates-http.cdn-apple.com|0;3|2|xp.apple.com|0
3|2|gdmf.apple.com|0;3|2|mesu.apple.com|0;3|2|osrecovery.apple.com|0;3|2|ccmdl.adobe.com|0
3|2|ccmdls.adobe.com|0;3|2|adobedownloads.edgesuite.net|0;3|2|ardownload.adobe.com|0
3|2|armdl.adobe.com|0;3|2|download.jetbrains.com|0;3|2|plugins.jetbrains.com|0
3|2|update.code.visualstudio.com|0;3|2|az764295.vo.msecnd.net|0
3|2|vscode.download.prss.microsoft.com|0;3|2|dl.google.com|0;3|2|edgedl.me.gvt1.com|0
3|2|redirector.gvt1.com|0;3|2|update.googleapis.com|0;3|2|download.mozilla.org|0
3|2|archive.mozilla.org|0;3|2|aus5.mozilla.org|0;3|2|drive.google.com|0;3|2|docs.google.com|0
3|2|sheets.google.com|0;3|2|slides.google.com|0;3|2|forms.google.com|0;3|2|onedrive.live.com|0
3|2|onedrive.com|0;3|2|sharepoint.com|0;3|2|storage.live.com|0;3|2|1drv.com|0;3|2|1drv.ms|0
3|2|mypikpak.com|0;3|2|mypikpak.net|0;3|2|pickpackapp.com|0;3|2|pikpak.io|0;3|2|pikpak.me|0
3|2|pikpakdrive.com|0;3|2|dropbox.com|0;3|2|dropboxstatic.com|0;3|2|dropboxusercontent.com|0
3|2|dropboxapi.com|0;3|2|icloud.com|0;3|2|icloud-content.com|0;3|2|me.com|0;3|2|box.com|0
3|2|boxcdn.net|0;3|2|boxcloud.com|0;3|2|mega.nz|0;3|2|mega.io|0;3|2|mega.co.nz|0
3|2|mediafire.com|0;3|2|pcloud.com|0;3|2|sync.com|0;3|2|icedrive.net|0;3|2|koofr.eu|0
3|2|degoo.com|0;3|2|wetransfer.com|0;3|2|we.tl|0;3|2|send-anywhere.com|0;3|2|sendgb.com|0
3|2|transfer.sh|0;3|2|file.io|0;3|2|gofile.io|0;3|2|anonfiles.com|0;3|2|bayfiles.com|0
3|2|fileditch.com|0;3|2|archive.org|0;3|2|ia600.us.archive.org|0;3|2|ia800.us.archive.org|0
3|2|ia900.us.archive.org|0;3|2|web.archive.org|0;3|2|catbox.moe|0;3|2|files.catbox.moe|0
3|2|litter.catbox.moe|0;3|2|imgur.com|0;3|2|i.imgur.com|0;3|2|streamable.com|0;3|2|ufile.io|0
3|2|uploadfiles.io|0;3|2|zippyshare.com|0;3|2|1fichier.com|0;3|2|rapidgator.net|0
3|2|uploaded.net|0;3|2|ul.to|0;3|2|turbobit.net|0;3|2|nitroflare.com|0;3|2|pikpak.site|0
3|2|pixeldrain.com|0;3|2|patreonusercontent.com|0;3|2|ncdn.ec|0;3|2|trashbytes.to|0
3|2|snapcdn.app|0;3|2|touchgaldownload.xyz|0;3|2|nexus-cdn.com|0;3|2|download.dlsite.com|0
3|2|play.dl.dlsite.com|0;3|2|r2.cloudflarestorage.com|0;3|2|download.pytorch.org|0
3|2|download-r2.pytorch.org|0;3|2|pypi.nvidia.com|0;3|2|download.nvidia.com|0
3|2|downloads.isaacsim.nvidia.com|0;3|2|ngc.nvidia.com|0;3|2|download.jetbrains.com|0
3|2|download-cdn.jetbrains.com|0;3|2|downloads.marketplace.jetbrains.com|0
3|2|ardownload2.adobe.com|0;3|2|ardownload3.adobe.com|0;3|2|ccmdls.adobe.com|0
3|2|ssd.mathworks.com|0;3|2|esd.mathworks.com|0;3|2|download.unity3d.com|0
3|2|assetstorev1-prd-cdn.unity3d.com|0;3|2|repo.anaconda.com|0;3|2|conda.anaconda.org|0
3|2|dl.fbaipublicfiles.com|0;3|2|desktop-assets.comfy.org|0;3|2|cache.nixos.org|0
3|2|channels.nixos.org|0;3|2|releases.diabrowser.com|0;3|2|epicgamescdn.com|0
3|2|egdownload.fastly-edge.com|0;3|2|d4c.srv.nintendo.net|0;3|2|cod-assets.cdn.callofduty.com|0
3|2|dl.bd2.pmang.cloud|0;3|2|limbuscompanycdn.org|0;3|2|securecdn.oculus.com|0
3|2|samsungdm.com|0;3|2|surrit.com|0;3|2|hembed.com|0;3|2|mushroomtrack.com|0;3|2|djhdhs.us|0
3|2|11img.com|0;3|2|imgly.net|0;3|2|urlimage.cc|0;3|2|kiko-play-niptan.one|0;3|2|avjoy.me|0
3|2|duanju.one|0;3|2|qy0.ru|0;3|2|jav.si|0;3|2|doppiocdn.net|0;3|2|doppiocdn.com|0
3|2|growcdnssedge.com|0;3|2|saawsedge.com|0;3|2|uhdnow.com|0;3|2|wcdn.date|0;3|2|ahcdn.com|0
3|2|boomio-cdn.com|0;3|2|hersav.me|0;3|2|avking.xyz|0;3|2|hdcdn.store|0;3|2|alonestreaming.com|0
3|2|pipecdn.vip|0;3|2|fengbao14.com|0;3|2|11yun.space|0;3|2|picjs.xyz|0;3|2|wnimg2.cfd|0
3|2|cossora.stream|0;3|2|pvvstream.pro|0;3|2|pimpbunny.com|0;3|2|javday.homes|0
3|2|asmrmoon.com|0;3|2|jiuse3.cloud|0;3|2|ubuntu.com|0;3|2|archive.ubuntu.com|0
3|2|releases.ubuntu.com|0;3|2|security.ubuntu.com|0;3|2|changelogs.ubuntu.com|0
3|2|cloud-images.ubuntu.com|0;3|2|launchpad.net|0;3|2|ppa.launchpad.net|0;3|2|debian.org|0
3|2|ftp.debian.org|0;3|2|deb.debian.org|0;3|2|security.debian.org|0;3|2|cdimage.debian.org|0
3|2|fedoraproject.org|0;3|2|dl.fedoraproject.org|0;3|2|download.fedoraproject.org|0
3|2|mirrors.fedoraproject.org|0;3|2|centos.org|0;3|2|mirror.centos.org|0;3|2|vault.centos.org|0
3|2|redhat.com|0;3|2|cdn.redhat.com|0;3|2|access.redhat.com|0;3|2|archlinux.org|0
3|2|mirror.archlinux.org|0;3|2|aur.archlinux.org|0;3|2|alpinelinux.org|0
3|2|dl-cdn.alpinelinux.org|0;3|2|opensuse.org|0;3|2|download.opensuse.org|0;3|2|linuxmint.com|0
3|2|packages.linuxmint.com|0;3|2|manjaro.org|0;3|2|mirror.manjaro.org|0
3|2|dl.fedoraproject.org|0;3|2|kernel.org|0;3|2|cdn.kernel.org|0;3|2|git.kernel.org|0
3|2|gnu.org|0;3|2|ftp.gnu.org|0;3|2|sourceforge.net|0;3|2|downloads.sourceforge.net|0
3|2|akamai.net|0;3|2|akamaized.net|0;3|2|akamaihd.net|0;3|2|akamaitechnologies.com|0
3|2|akadns.net|0;3|2|akam.net|0;3|2|edgesuite.net|0;3|2|edgekey.net|0;3|2|cloudflare.com|0
3|2|cloudflare-dns.com|0;3|2|cdnjs.cloudflare.com|0;3|2|cloudflareinsights.com|0
3|2|fastly.net|0;3|2|fastlylb.net|0;3|2|fastly.com|0;3|2|cloudfront.net|0;3|2|azureedge.net|0
3|2|msecnd.net|0;3|2|azure.com|0;3|2|blob.core.windows.net|0;3|2|vo.msecnd.net|0
3|2|gstatic.com|0;3|2|googleapis.com|0;3|2|stackpath.com|0;3|2|stackpathdns.com|0
3|2|maxcdn.com|0;3|2|netdna-cdn.com|0;3|2|netdna-ssl.com|0;3|2|kxcdn.com|0;3|2|keycdn.com|0
3|2|cdn77.org|0;3|2|cdn77.com|0;3|2|limelight.com|0;3|2|llnwd.net|0;3|2|llnw.net|0
3|2|hwcdn.net|0;3|2|cachefly.net|0;3|2|b-cdn.net|0;3|2|bunnycdn.com|0;3|2|jsdelivr.net|0
3|2|unpkg.com|0;3|2|cdnjs.com|0;3|2|bootstrapcdn.com|0;3|2|ajax.googleapis.com|0
4|2|cloudflare|0;4|2|fastly|0;4|2|jsdelivr|0;3|2|tiktok.com|0;3|2|tiktokcdn.com|0
3|2|tiktokv.com|0;3|2|byteoversea.com|0;3|2|muscdn.com|0;3|2|musical.ly|0;3|2|tiktokcdn-us.com|0
3|2|ttcdn-us.com|0;3|2|ibytedtos.com|0;4|2|tiktok|0;3|1|cn|0;3|1|com.cn|0;3|1|net.cn|0
3|1|org.cn|0;3|1|gov.cn|0;3|1|edu.cn|0;3|1|ip111.cn|0;3|1|ip.cn|0;3|1|qq.com|0;3|1|tencent.com|0
3|1|weixin.com|0;3|1|wechat.com|0;3|1|wx.qq.com|0;3|1|weixin.qq.com|0;3|1|qpic.cn|0
3|1|gtimg.cn|0;3|1|gtimg.com|0;3|1|idqqimg.com|0;3|1|qlogo.cn|0;3|1|myqcloud.com|0
3|1|tenpay.com|0;3|1|tengxun.com|0;3|1|taobao.com|0;3|1|tmall.com|0;3|1|alipay.com|0
3|1|aliyun.com|0;3|1|alicdn.com|0;3|1|alibaba.com|0;3|1|alibabacloud.com|0;3|1|aliyuncs.com|0
3|1|1688.com|0;3|1|aliexpress.com|0;3|1|alimama.com|0;3|1|alipayobjects.com|0;3|1|mmstat.com|0
3|1|tbcdn.cn|0;3|1|taobaocdn.com|0;3|1|cainiao.com|0;3|1|ele.me|0;3|1|elemecdn.com|0
3|1|amap.com|0;3|1|autonavi.com|0;3|1|dingtalk.com|0;3|1|dingtalkapps.com|0;3|1|xiami.com|0
3|1|youku.com|0;3|1|ykimg.com|0;3|1|tudou.com|0;3|1|cibntv.net|0;3|1|ucweb.com|0;3|1|baidu.com|0
3|1|baidubce.com|0;3|1|baidustatic.com|0;3|1|bdstatic.com|0;3|1|bdimg.com|0;3|1|bcebos.com|0
3|1|baiducontent.com|0;3|1|baidupcs.com|0;3|1|baifubao.com|0;3|1|hao123.com|0;3|1|nuomi.com|0
3|1|tieba.com|0;3|1|pan.baidu.com|0;3|1|bytedance.com|0;3|1|bytedance.net|0;3|1|bytecdn.cn|0
3|1|byteimg.com|0;3|1|bytegoofy.com|0;3|1|douyin.com|0;3|1|douyincdn.com|0;3|1|douyinpic.com|0
3|1|douyinstatic.com|0;3|1|amemv.com|0;3|1|snssdk.com|0;3|1|toutiao.com|0;3|1|toutiaocdn.com|0
3|1|toutiaoimg.com|0;3|1|pstatp.com|0;3|1|ixigua.com|0;3|1|ixiguavideo.com|0;3|1|huoshan.com|0
3|1|huoshanzhibo.com|0;3|1|feiliao.com|0;3|1|zjurl.cn|0;3|1|zijieapi.com|0;3|1|feishu.cn|0
3|1|feishucdn.com|0;3|1|larkoffice.com|0;3|1|bilibili.com|0;3|1|bilivideo.com|0
3|1|bilivideo.cn|0;3|1|biliapi.net|0;3|1|biliapi.com|0;3|1|hdslb.com|0;3|1|acgvideo.com|0
3|1|im9.com|0;3|1|163.com|0;3|1|126.com|0;3|1|netease.com|0;3|1|netease.im|0;3|1|ntes.com|0
3|1|ydstatic.com|0;3|1|youdao.com|0;3|1|163yun.com|0;3|1|neteasegames.com|0
3|1|nie.netease.com|0;3|1|yeah.net|0;3|1|jd.com|0;3|1|jd.hk|0;3|1|jdcloud.com|0;3|1|jdpay.com|0
3|1|360buyimg.com|0;3|1|jcloudcache.com|0;3|1|jcloudcdn.com|0;3|1|jddebug.com|0
3|1|jdcache.com|0;3|1|iqiyi.com|0;3|1|iqiyipic.com|0;3|1|qiyi.com|0;3|1|qiyipic.com|0
3|1|pps.tv|0;3|1|ppstream.com|0;3|1|qy.net|0;3|1|qiyipic.com|0;3|1|sina.com|0;3|1|sina.com.cn|0
3|1|sinaimg.cn|0;3|1|sinajs.cn|0;3|1|sina.cn|0;3|1|weibo.com|0;3|1|weibo.cn|0;3|1|weibocdn.com|0
3|1|miaopai.com|0;3|1|zhihu.com|0;3|1|zhimg.com|0;3|1|xiaomi.com|0;3|1|xiaomi.cn|0;3|1|mi.com|0
3|1|miui.com|0;3|1|miwifi.com|0;3|1|xiaomiyoupin.com|0;3|1|duokan.com|0;3|1|huawei.com|0
3|1|vmall.com|0;3|1|huaweicloud.com|0;3|1|hicloud.com|0;3|1|hichina.com|0;3|1|dbankcloud.com|0
3|1|kuaishou.com|0;3|1|gifshow.com|0;3|1|yxixy.com|0;3|1|kwimgs.com|0;3|1|kuaishouzt.com|0
3|1|pinduoduo.com|0;3|1|yangkeduo.com|0;3|1|pinduoduo.net|0;3|1|meituan.com|0;3|1|meituan.net|0
3|1|dianping.com|0;3|1|dpfile.com|0;3|1|maoyan.com|0;3|1|didiglobal.com|0;3|1|didialift.com|0
3|1|xiaojukeji.com|0;3|1|udache.com|0;3|1|sohu.com|0;3|1|sogou.com|0;3|1|sogoucdn.com|0
3|1|sogo.com|0;3|1|so.com|0;3|1|360.cn|0;3|1|360.com|0;3|1|qihoo.com|0;3|1|qhimg.com|0
3|1|qhimgs.com|0;3|1|douban.com|0;3|1|doubanio.com|0;3|1|ctrip.com|0;3|1|c-ctrip.com|0
3|1|ly.com|0;3|1|qunar.com|0;3|1|fliggy.com|0;3|1|tuniu.com|0;3|1|suning.com|0;3|1|suning.cn|0
3|1|vip.com|0;3|1|vipstatic.com|0;3|1|gome.com.cn|0;3|1|xunlei.com|0;3|1|sandai.net|0
3|1|wandoujia.com|0;3|1|coolapk.com|0;3|1|oppo.com|0;3|1|vivo.com|0;3|1|meizu.com|0
3|1|flyme.cn|0;3|1|lenovo.com|0;3|1|zol.com.cn|0;3|1|ccb.com|0;3|1|icbc.com.cn|0;3|1|boc.cn|0
3|1|abchina.com|0;3|1|psbc.com|0;3|1|cmbchina.com|0;3|1|unionpay.com|0;3|1|bankcomm.com|0
3|1|spdb.com.cn|0;3|1|cebbank.com|0;3|1|cmbc.com.cn|0;3|1|ifeng.com|0;3|1|thepaper.cn|0
3|1|caixin.com|0;3|1|yicai.com|0;3|1|jiemian.com|0;3|1|cctv.com|0;3|1|cctv.cn|0
3|1|xinhuanet.com|0;3|1|people.com.cn|0;3|1|chinadaily.com.cn|0;3|1|huanqiu.com|0
3|1|guancha.cn|0;3|1|cankaoxiaoxi.com|0;3|1|bjnews.com.cn|0;3|1|csdn.net|0;3|1|oschina.net|0
3|1|gitee.com|0;3|1|iteye.com|0;3|1|infoq.cn|0;3|1|51cto.com|0;3|1|cnblogs.com|0
3|1|jianshu.com|0;3|1|juejin.cn|0;3|1|segmentfault.com|0;3|1|xuetangx.com|0;3|1|icourse163.org|0
3|1|mooc.cn|0;3|1|study.163.com|0;3|1|yuketang.cn|0;3|1|taptap.com|0;3|1|taptapdada.com|0
3|1|37.com|0;3|1|4399.com|0;3|1|7k7k.com|0;3|1|yy.com|0;3|1|duowan.com|0;3|1|huya.com|0
3|1|douyu.com|0;3|1|douyucdn.cn|0;3|1|douyutv.com|0;3|1|aliyuncdn.com|0;3|1|alikunlun.com|0
3|1|kunlunaq.com|0;3|1|kunlunca.com|0;3|1|kunlunsl.com|0;3|1|kunlunpi.com|0;3|1|kunlungr.com|0
3|1|cdnhwc2.com|0;3|1|cdnhwc3.com|0;3|1|hwcloudcdn.com|0;3|1|baishan.com|0
3|1|baishancloud.com|0;3|1|baishancdnx.com|0;3|1|qiniucdn.com|0;3|1|qiniudn.com|0;3|1|qbox.me|0
3|1|upyun.com|0;3|1|upaiyun.com|0;3|1|clouddn.com|0;3|1|ksyuncdn.com|0;3|1|ksyun.com|0
3|1|ks-cdn.com|0;3|1|kscdnx.com|0;3|1|chinanetcenter.com|0;3|1|wangsu.com|0;3|1|wscdns.com|0
3|1|wsglb0.com|0;3|1|cdn20.com|0;3|1|cdn30.com|0;3|1|staticdn.net|0;3|1|bdydns.com|0
3|1|bdydns.net|0;3|1|tencentcloudcdn.com|0;3|1|dnsv1.com|0;3|1|tdnsv5.com|0;3|1|tdnsv6.com|0
3|1|cdntip.com|0;3|1|cdntips.com|0;3|1|cdnle.com|0;3|1|txcdns.com|0;3|1|qcloud.com|0
3|1|qcloudcdn.com|0;3|1|qcloudimg.com|0;3|1|qcloudcos.com|0;3|1|myqcloud.cos|0
3|1|cloudfront.cn|0;3|1|mtyun.com|0;3|1|ctcdn.cn|0;3|1|ctyun.cn|0;3|1|ctyunapi.cn|0
3|1|chinacache.com|0;3|1|chinacache.net|0;3|1|ccgslb.com|0;3|1|ccgslb.net|0;3|1|lxdns.com|0
3|1|lxcdn.com|0;3|1|fastweb.com.cn|0;3|1|fastcdn.com|0;3|1|cloudglb.com|0;3|1|cloudgslb.com|0
3|1|myhuaweicloud.com|0;3|1|myhuaweicloud.cn|0;3|1|viphuawei.com|0;3|1|dbankcdn.com|0
3|1|dbankcdn.cn|0;3|1|hicloud.com|0;3|1|hihonorcdn.com|0;3|1|doubao.com|0;3|1|vlabstatic.com|0
3|1|vlabvod.com|0;3|1|zjcdn.com|0;3|1|bytefcdnrd.com|0;3|1|bytetos.com|0;3|1|douyinliving.com|0
3|1|douyinvod.com|0;3|1|wxlivecdn.com|0;3|1|gdtimg.com|0;3|1|tencent-cloud.com|0
3|1|smtcdns.com|0;3|1|smtcdns.net|0;3|1|aliyunfile.com|0;3|1|qianwen.com|0;3|1|antpcdn.com|0
3|1|126.net|0;3|1|yximgs.com|0;3|1|xhscdn.com|0;3|1|xiaohongshu.com|0;3|1|115cdn.net|0
3|1|jianguoyun.com|0;3|1|guangyacdn.com|0;3|1|fnos.net|0;3|1|fnnas.com|0;3|1|daocloud.vip|0
3|1|ddooo.com|0;3|1|allawnfs.com|0;3|1|heytapdownload.com|0;3|1|djicdn.com|0;3|1|lenovomm.com|0
3|1|xiaomiev.com|0;3|1|coros.com|0;3|1|mgtv.com|0;3|1|xyzcdn.net|0;3|1|videocc.net|0
3|1|tapimg.com|0;3|1|yuanshen.com|0;3|1|aki-game.com|0;3|1|ldmnq.com|0;3|1|suu-fun.com|0
3|1|chujingapp.com|0;3|1|landian.news|0;3|1|deepseek.com|0;3|1|wpscdn.com|0;3|1|kingdee.com|0
3|1|todesk.com|0;3|1|cxmt.com|0;3|1|zxxk.com|0;3|1|neoscholar.com|0;5|1|CN|0;5|1|PRIVATE|0
6|2|FINAL|184
`
  .trim()
  .split(/[;\n]/)
  .map((entry) => {
    const [ti, pi, payload, hitCount] = entry.split('|')
    const type = RULE_TYPES[Number(ti)]
    const proxy = RULE_PROXIES[Number(pi)]
    return {
      type,
      payload,
      proxy,
      raw: type === 'MATCH' ? `MATCH,${proxy}` : `${type},${payload},${proxy}`,
      hitCount: Number(hitCount)
    }
  })

export const LIVE_ACTIVITY_SNAPSHOT: {
  rankings: Array<{ label: string; upload: number; download: number; total: number; count: number }>
  totals: { upload: number; download: number; total: number; count: number }
  trend: Array<{ offsetMs: number; upload: number; download: number }>
  sessions: LiveDemoActivitySession[]
} = {
  rankings: `
language_server.exe|210421211|1404094|211825305|852
Clash Neo.exe|56765|5304721|5361486|56
Unknown|537512|4053774|4591286|1376
ChatGPT.exe|1744345|1364663|3109008|636
chrome.exe|1068115|840622|1908737|604
agy.EXE|1059163|665773|1724936|122
codex.exe|191795|1126784|1318579|350
Notion.exe|553554|528102|1081656|115
Figma.exe|175163|531885|707048|71
mihomo.exe|61331|185608|246939|80
MsMpEng.exe|163671|16932|180603|9
svchost.exe|38186|101607|139793|37
`
    .trim()
    .split('\n')
    .map((line) => {
      const [label, upload, download, total, count] = line.split('|')
      return {
        label,
        upload: Number(upload),
        download: Number(download),
        total: Number(total),
        count: Number(count)
      }
    }),
  totals: { upload: 216116769, download: 16232106, total: 232348875, count: 4369 },
  trend: `
1500000|17445404|992855;1200000|8593217|5657822;900000|62881900|2814278;600000|95270239|4133730
300000|31596898|1746945;0|329111|886476
`
    .trim()
    .split(/[;\n]/)
    .map((entry) => {
      const [offsetMs, upload, download] = entry.split('|')
      return { offsetMs: Number(offsetMs), upload: Number(upload), download: Number(download) }
    }),
  sessions: `
daily-cloudcode-pa.googleapis.com|language_server.exe|🇸🇬 新加坡01[直连]|110018545|891660|110910205|392|0|1200000,900000,47515638,69619~900000,600000,44049051,538431~600000,300000,18451703,277781~300000,0,2153,5829
play.googleapis.com|language_server.exe|🇸🇬 新加坡01[直连]|66889044|53639|66942683|121|0|1200000,900000,5373326,13082~900000,600000,49009696,28866~600000,300000,12473370,11188~300000,0,32652,503
daily-cloudcode-pa.googleapis.com|language_server.exe|🇰🇷 韩国01[直连]|12750219|10009|12760228|3|1500000|1800000,1500000,12750219,10009
daily-cloudcode-pa.googleapis.com|language_server.exe|🇸🇬 新加坡02[直连]|12750288|9268|12759556|18|900000|1500000,1200000,4363902,9268~1200000,900000,8386386,0
daily-cloudcode-pa.googleapis.com|language_server.exe|🇯🇵 日本01[直连]|6260892|4275|6265167|16|1200000|1800000,1500000,2459804,4275~1500000,1200000,3801088,0
release-assets.githubusercontent.com|Clash Neo.exe|🇯🇵 日本01[直连]|3136|5161859|5164995|13|1200000|1800000,1500000,2996,24683~1500000,1200000,140,5137176
chatgpt.com|ChatGPT.exe|🇸🇬 新加坡01[直连]|1038287|692310|1730597|105|0|1200000,900000,390050,143521~900000,600000,493571,443911~600000,300000,42726,21850~300000,0,111940,83028
play.googleapis.com|language_server.exe|🇰🇷 韩国01[直连]|1385398|6236|1391634|6|1500000|1800000,1500000,1385398,6236
daily-cloudcode-pa.googleapis.com|agy.EXE|🇸🇬 新加坡01[直连]|975504|398095|1373599|77|600000|900000,600000,975504,398095
chatgpt.com|codex.exe|🇸🇬 新加坡01[直连]|125398|1038489|1163887|231|0|1200000,900000,38687,224237~900000,600000,63976,383004~600000,300000,13607,356222~300000,0,9128,75026
www.bing.com|Unknown|🇸🇬 新加坡01[直连]|9479|881924|891403|10|600000|1200000,900000,7837,175529~900000,600000,1642,706395
rocgate.lilithgame.com|Unknown|🇸🇬 新加坡01[直连]|30039|590265|620304|690|0|1200000,900000,2969,163492~900000,600000,5631,103839~600000,300000,19380,262767~300000,0,2059,60167
msgstore.app.notion.com|Notion.exe|🇸🇬 新加坡01[直连]|268896|283489|552385|73|0|1200000,900000,266721,281518~900000,600000,899,815~600000,300000,928,840~300000,0,348,316
er.ns.aliyuncs.com|Unknown|🇸🇬 新加坡01[直连]|51619|398014|449633|117|0|1200000,900000,7745,64481~900000,600000,16055,124312~600000,300000,20764,166023~300000,0,7055,43198
track.lilithgame.com|Unknown|🇸🇬 新加坡01[直连]|113370|209946|323316|249|0|1200000,900000,5975,53488~900000,600000,22220,67209~600000,300000,79360,88114~300000,0,5815,1135
msgstore.app.notion.com|Notion.exe|🇰🇷 韩国01[直连]|129765|180527|310292|10|1500000|1800000,1500000,129765,180527
www.linkedin.com|chrome.exe|🇸🇬 新加坡01[直连]|135424|122493|257917|174|0|1200000,900000,38302,29779~900000,600000,46043,39828~600000,300000,36695,39238~300000,0,14384,13648
jetski-webchannel.googleapis.com|ChatGPT.exe|🇸🇬 新加坡01[直连]|55186|182313|237499|30|900000|1200000,900000,55186,182313
`
    .trim()
    .split('\n')
    .map((line) => {
      const [host, process, outbound, upload, download, total, count, endOffsetMs, rawSpans] =
        line.split('|')
      return {
        host,
        process,
        outbound,
        upload: Number(upload),
        download: Number(download),
        total: Number(total),
        count: Number(count),
        endOffsetMs: Number(endOffsetMs),
        spans: rawSpans
          ? rawSpans.split('~').map((sp) => {
              const [startOffsetMs, spanEnd, up, down] = sp.split(',')
              return {
                startOffsetMs: Number(startOffsetMs),
                endOffsetMs: Number(spanEnd),
                upload: Number(up),
                download: Number(down)
              }
            })
          : []
      }
    })
}
