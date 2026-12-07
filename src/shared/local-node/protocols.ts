import type { LocalNodeField, LocalNodeFieldKind, LocalNodeOption, LocalNodeType } from './types'

const KINDS: readonly LocalNodeFieldKind[] = [
  'text',
  'password',
  'number',
  'bool',
  'select',
  'list',
  'map',
  'object'
]

type EncExtra = {
  r?: 1
  h?: 1
  s?: 1
  o?: number | readonly (string | LocalNodeOption)[]
  d?: string | number | boolean
  p?: string
  i?: string
  u?: string
  vk?: string
  v?: Record<string, EncField[]>
  c?: EncField[]
}
type EncTuple = [string, string, number, EncExtra?]
type EncField = number | EncTuple
type EncProtocol = [string, string, string, string[], EncField[]]

const parseData = <T>(raw: string): T => JSON.parse(raw.replace(/\n/g, '')) as T

const OPTS = parseData<Array<readonly (string | LocalNodeOption)[]>>(`
[["chrome","firefox","safari","iOS","android","edge","360","qq","random","randomized"],["aes-1
28-gcm","aes-192-gcm","aes-256-gcm","aes-128-cfb","aes-192-cfb","aes-256-cfb","aes-128-ctr","a
es-192-ctr","aes-256-ctr","rc4-md5","chacha20-ietf-poly1305","xchacha20-ietf-poly1305","chacha
20-ietf","chacha20","2022-blake3-aes-128-gcm","2022-blake3-aes-256-gcm","2022-blake3-chacha20-
poly1305","none"],["cubic","new_reno","bbr_meta_v1","bbr_meta_v2","bbr"],["standard","conserva
tive","aggressive"],["h2","http/1.1","h3"],["plain","http_simple","http_post","random_head","t
ls1.2_ticket_auth","tls1.2_ticket_fastauth"],["GET","POST","HEAD","PUT","DELETE","OPTIONS","PA
TCH"],["none","noop","srtp","utp","wechat-video","wechat","dtls","wireguard"],["auto","gvisor"
,"system","mixed"],["http","tls","websocket","quic"],["tls12","tls13"],["1","2","3"],["Sec-Web
Socket-Protocol"],["path","query","cookie","header"],["udp","wechat-video","faketcp"],["packet
addr","packet","xudp"],["off","auto","on"]]
`)

function decodeField(entry: EncField, shared: readonly LocalNodeField[]): LocalNodeField {
  if (typeof entry === 'number') return shared[entry]
  const [key, label, kc, extra] = entry
  const field: LocalNodeField = { key, label, kind: KINDS[kc] }
  if (!extra) return field
  if (extra.r) field.required = true
  if (extra.h) field.hidden = true
  if (extra.s) field.secret = true
  if (extra.o !== undefined) field.options = typeof extra.o === 'number' ? OPTS[extra.o] : extra.o
  if (extra.d !== undefined) field.default = extra.d
  if (extra.p !== undefined) field.placeholder = extra.p
  if (extra.i !== undefined) field.hint = extra.i
  if (extra.u !== undefined) field.unit = extra.u
  if (extra.vk !== undefined) field.variantKey = extra.vk
  if (extra.v) {
    field.variants = Object.fromEntries(
      Object.entries(extra.v).map(([k, list]) => [k, list.map((item) => decodeField(item, shared))])
    )
  }
  if (extra.c) field.children = extra.c.map((item) => decodeField(item, shared))
  return field
}

const SHARED_FIELDS: LocalNodeField[] = []
for (const entry of parseData<EncTuple[]>(`
[["cwnd","拥塞窗口",2],["username","用户名",0],["hostname","主机名",0],["enable","启用 ECH",3],["config","
ECH 配置",0],["public-key","公钥",0],["certificate","证书",0],["servername","SNI",0],["state-dir","状
态目录",0],["congestion","拥塞控制",3],["fingerprint","证书指纹",0],["short-id","Short ID",0],["read-buff
er","读缓冲",2],["min-streams","最小流数",2],["max-streams","最大流数",2],["write-buffer","写缓冲",2],["recv
-window","流接收窗口",2],["max-concurrency","最大并发",0],["max-connections","最大连接数",0],["query-server-
name","查询域名",0],["uplink-capacity","上行容量",2],["max-connections","最大连接数",2],["name","名称",0,{"r"
:1}],["skip-cert-verify","跳过证书验证",3],["name-cert-verify","证书校验名称",0],["restls-script","Restls 
脚本",0],["base-nanoseconds","基准纳秒",2],["ping-interval","Ping 间隔",2],["max-early-data","最大早期数据",
2],["fast-open","TCP Fast Open",3],["key","密钥",1,{"s":1}],["downlink-capacity","下行容量",2],["han
dshake-timeout","握手超时",2],["max-open-streams","最大并发流",2],["port","端口",2,{"r":1}],["recv-window
-conn","连接接收窗口",2],["server","服务器",0,{"r":1}],["grpc-service-name","gRPC 服务名",0],["packet-addr
","Packet Address",3],["c-max-reuse-times","连接最大复用次数",0],["congestion-controller","拥塞控制",0],["
remote-dns-resolve","远程 DNS 解析",3],["username","用户名",0,{"r":1}],["password","密码",1,{"s":1}],["
token","Token",1,{"s":1}],["username","用户名",0,{"i":"JLS认证用户名"}],["v2ray-http-upgrade","HTTP Up
grade",3],["grpc-user-agent","gRPC User-Agent",0],["h-max-request-times","HTTP 最大请求次数",0],["h-
max-reusable-secs","HTTP 最大复用秒数",0],["h-keep-alive-period","HTTP 保活周期",2],["disable-mtu-discov
ery","禁用 MTU 探测",3],["udp-over-stream","UDP over Stream",3],["private-key","私钥",1,{"s":1}],["m
ax-datagram-frame-size","最大数据报帧",2],["support-x25519mlkem768","支持 X25519MLKEM768",3],["alpn","
ALPN",5,{"o":4}],["uuid","UUID",1,{"r":1,"s":1}],["password","密码",1,{"r":1,"s":1}],["password"
,"密码",1,{"s":1,"i":"JLS认证密码"}],["uniform-random-multiplier-nanoseconds","随机乘数纳秒",2],["private-
key","私钥",1,{"r":1,"s":1}],["v2ray-http-upgrade-fast-open","HTTP Upgrade Fast Open",3],["mode"
,"模式",4,{"o":9}],["mode","模式",4,{"o":8}],["version","版本",4,{"o":11,"d":2,"i":"应与服务端保持一致"}],["e
arly-data-header-name","早期数据 Header",4,{"o":12}],["method","请求方式",4,{"o":6}],["packet-encoding
","包编码",4,{"o":15,"i":"数据包的编码方式"}],["version-hint","版本提示",4,{"o":10,"i":"Restls握手使用的TLS版本，应与伪装
目标服务器一致"}],["congestion-controller","拥塞控制",4,{"o":2,"i":"拥塞控制算法"}],["bbr-profile","BBR 配置",4,{
"o":3,"d":"standard","i":"拥塞控制预设方案"}],["fingerprint","证书指纹",4,{"o":0}],["header","伪装头",4,{"o":
7,"i":"未配置时不添加伪装包头"}],["h2-opts","HTTP/2 参数",7,{"c":[["host","主机地址",5],["path","路径",0]]}],["cl
ient-fingerprint","客户端指纹",4,{"o":0}],["ech-opts","ECH 参数",7,{"c":[["enable","启用",3],["config",
"配置",0],19]}],["jls-opts","JLS 参数",7,{"c":[45,59]}],["ip-stack","IP 栈",7,{"c":[64,40]}],["ech-
opts","ECH 参数",7,{"c":[3,4,19]}],["shadow-tls-opts","ShadowTLS 参数",7,{"c":[43,65]}],["reality-
opts","Reality 参数",7,{"c":[5,11,55]}],["http-opts","HTTP 参数",7,{"c":[67,["path","路径列表",5],["he
aders","请求头",6]]}],["restls-opts","Restls 参数",7,{"c":[43,69,25]}],["grpc-opts","gRPC 参数",7,{"c
":[37,47,27,21,13,14]}],["reuse-settings","复用配置",7,{"c":[17,18,39,48,49,50]}],["ws-opts","WebS
ocket 参数",7,{"c":[["path","路径",0],["headers","请求头",6],28,66,46,62]}]]
`)) {
  SHARED_FIELDS.push(decodeField(entry, SHARED_FIELDS))
}

export const IP_VERSIONS = ['dual', 'ipv4', 'ipv6', 'ipv4-prefer', 'ipv6-prefer'] as const

export const LOCAL_NODE_COMMON_FIELDS: readonly LocalNodeField[] = parseData<EncField[]>(`
[["tfo","TCP Fast Open",3],["mptcp","MPTCP",3],["interface-name","出口网卡",0],["routing-mark","路由
标记",2],["ip-version","IP 版本",4,{"o":["dual","ipv4","ipv6","ipv4-prefer","ipv6-prefer"],"d":"du
al"}],["dialer-proxy","前置代理",0],["smux","多路复用",7,{"i":"sing-mux多路复用配置","c":[["enabled","启用多路复用
",3],["protocol","多路复用协议",4,{"o":["smux","yamux","h2mux"],"d":"h2mux"}],21,13,14,["padding","启
用填充",3],["statistic","统计信息",3],["only-tcp","仅 TCP 生效",3],["brutal-opts","Brutal 参数",7,{"i":"Br
utal拥塞控制","c":[["enabled","启用",3],["up","上行",0],["down","下行",0]]}]]}]]
`).map((entry) => decodeField(entry, SHARED_FIELDS))

export const LOCAL_NODE_PROTOCOLS: Record<string, LocalNodeType> = Object.fromEntries(
  parseData<EncProtocol[]>(`
[["ss","ss","Shadowsocks",["ss"],[22,36,34,58,["cipher","加密方式",4,{"r":1,"o":1,"i":"加密方法"}],["u
dp","UDP",3],["plugin","插件",4,{"o":["obfs","v2ray-plugin","shadow-tls","restls","jls","gost-pl
ugin","kcptun"]}],["plugin-opts","插件参数",6,{"vk":"plugin","v":{"obfs":[63,["host","主机",0]],"v2r
ay-plugin":[63,["host","主机",0],["path","路径",0],["tls","TLS",3],76,10,6,53,["headers","请求头",6],
23,24,["mux","多路复用",3],46,62],"gost-plugin":[63,["host","主机",0],["path","路径",0],["tls","TLS",3
],76,10,6,53,["headers","请求头",6],23,24,["mux","多路复用",3]],"shadow-tls":[43,["host","主机",0],10,6
,53,23,24,["version","版本",4,{"o":11}],["alpn","ALPN",5]],"restls":[43,["host","主机",0],["versio
n-hint","版本提示",0],25,10,23,24,["force-tls12","强制 TLS 1.2",3]],"jls":[["host","主机",0],1,43,["al
pn","ALPN",5]],"kcptun":[30,["crypt","加密方式",4,{"o":["aes","aes-128","aes-192","salsa20","blowf
ish","twofish","cast5","3des","tea","xtea","xor","none"]}],63,["conn","连接数",2],["autoexpire","
自动过期",2],["scavengettl","回收 TTL",2],["mtu","MTU",2],["ratelimit","限速",2],["sndwnd","发送窗口",2],[
"rcvwnd","接收窗口",2],["datashard","数据分片",2],["parityshard","校验分片",2],["dscp","DSCP",2],["nocomp"
,"禁用压缩",3],["acknodelay","ACK 无延迟",3],["nodelay","无延迟",2],["interval","间隔",2],["resend","重传",2
],["nc","无压缩",2],["sockbuf","Socket 缓冲",2],["smuxver","SMUX 版本",2],["smuxbuf","SMUX 缓冲",2],["f
ramesize","帧大小",2],["streambuf","流缓冲",2],["keepalive","保活间隔",2]]}}],["udp-over-tcp","UDP over 
TCP",3],["udp-over-tcp-version","UDP over TCP 版本",4,{"o":["1","2"],"d":1,"i":"应与服务端支持的版本一致"}],
75]],["ssr","ssr","ShadowsocksR",["ssr"],[22,36,34,58,["cipher","加密方式",4,{"r":1,"o":["aes-128-
cfb","aes-192-cfb","aes-256-cfb","aes-128-ctr","aes-192-ctr","aes-256-ctr","rc4-md5","chacha20
-ietf","xchacha20","none"],"i":"加密方法"}],["obfs","混淆",4,{"r":1,"o":5,"i":"混淆方法"}],["obfs-param"
,"混淆参数",0],["protocol","协议",4,{"r":1,"o":["origin","auth_sha1_v4","auth_aes128_md5","auth_aes1
28_sha1","auth_chain_a","auth_chain_b"],"i":"认证协议"}],["protocol-param","协议参数",0],["udp","UDP",
3]]],["socks5","socks5","SOCKS5",["socks5","socks"],[22,36,34,1,43,["tls","TLS",3],["udp","UDP
",3],23,24,72,6,53]],["http","http","HTTP",["http","https"],[22,36,34,1,43,["tls","TLS",3],["s
ni","SNI",0],23,24,72,6,53,["headers","请求头",6]]],["vmess","vmess","VMess",["vmess"],[22,36,34,
57,["alterId","AlterId",2],["cipher","加密方式",4,{"o":["auto","none","zero","aes-128-gcm","chacha
20-poly1305"],"i":"加密方法"}],["udp","UDP",3],["network","传输方式",4,{"o":[{"value":"tcp","label":"t
cp / raw"},"ws","http","h2","grpc","mkcp","kcp","mekya"],"i":"传输协议"}],["tls","TLS",3],56,23,24
,72,6,53,7,79,80,83,77,81,["tlsmirror-opts","TLSMirror 参数",7,{"c":[["primary-key","主密钥",0],["e
xplicit-nonce-ciphersuites","显式 Nonce 密码套件",5,{"i":"TLS 1.2载体使用显式nonce的加密套件"}],["defer-instanc
e-derived-write-time","延迟写入时间",7,{"c":[26,60]}],["transport-layer-padding","传输层填充",7,{"c":[["e
nabled","启用",4,{"o":["true","false"]}]]}],["connection-enrolment","连接注册",7,{"c":[["primary-ing
ress-outbound","主入口出站",0],["primary-egress-outbound","主出口出站",0]]}],["embedded-traffic-generato
r","内嵌流量生成器",7,{"c":[["steps","步骤",5,{"i":"HTTP载体流量步骤列表","c":[["name","名称",0],["host","主机",0],
["path","路径",0],["method","请求方式",0],["headers","请求头",5,{"c":[["name","名称",0],["value","值",0],[
"values","值列表",5]]}],["next-step","下一步",5,{"c":[["weight","权重",2],["goto-location","跳转位置",2]]}
],["connection-ready","连接就绪",3],["connection-recall-exit","连接回收退出",3],["wait-time","等待时间",7,{"
c":[26,60]}],["h2-do-not-wait-for-download-finish","H2 不等待下载完成",3]]}]]}],["sequence-watermarki
ng-enabled","序列水印",3]]}],["mekya-opts","Mekya 参数",7,{"c":[["url","URL",0],["h2-pool-size","HTT
P/2 连接池",2],["max-write-delay","最大写延迟",2],["max-request-size","最大请求大小",2],["polling-interval-i
nitial","初始轮询间隔",2],["max-write-size","最大写大小",2],["max-write-duration-ms","最大写耗时",2],["max-sim
ultaneous-write-connection","最大并发写连接",2],["packet-writing-buffer","写包缓冲区",2],["kcp","mKCP 参数",
7,{"c":[["mtu","MTU",2],["tti","TTI",2],20,31,9,15,12,["seed","种子",0],73]}]]}],["mkcp-opts","m
KCP 参数",7,{"c":[["mtu","MTU",2],["tti","TTI",2],20,31,9,15,12,["seed","种子",0],73]}],82,74,84,8
6,38,["xudp","XUDP",3],68,["global-padding","全局填充",3],["authenticated-length","认证长度",3],75]],[
"vless","vless","VLESS",["vless"],[22,36,34,57,["flow","Flow",4,{"o":["","xtls-rprx-vision","x
tls-rprx-origin","xtls-rprx-direct"],"i":"流量控制方式"}],["tls","TLS",3],56,["udp","UDP",3],38,["xu
dp","XUDP",3],68,["encryption","加密",0],["network","传输方式",4,{"o":[{"value":"tcp","label":"tcp /
 raw"},"ws","http","h2","grpc","xhttp"],"i":"传输协议"}],79,80,83,77,81,82,74,84,86,["xhttp-opts",
"XHTTP 参数",7,{"c":[["path","路径",0],["host","主机",0],["mode","模式",4,{"o":["auto","packet-up","st
ream-up","stream-one"],"d":"auto"}],["headers","请求头",6],["no-grpc-header","禁用 gRPC Header",3],
["x-padding-bytes","填充字节",0],["x-padding-obfs-mode","填充混淆模式",3],["x-padding-key","填充密钥",0],["x
-padding-header","填充 Header",0],["x-padding-placement","填充位置",4,{"o":["queryInHeader","cookie"
,"header","query"]}],["x-padding-method","填充方式",4,{"o":["repeat-x","tokenish"],"i":"填充方法"}],["
uplink-http-method","上行 HTTP 方法",4,{"o":6,"d":"POST","i":"上行HTTP方法"}],["session-placement","会话
位置",4,{"o":13,"d":"path","i":"会话信息承载位置"}],["session-key","会话密钥",0],["session-table","会话表",0],[
"session-length","会话长度",0],["seq-placement","序列位置",4,{"o":13,"d":"path","i":"序列号承载位置"}],["seq-
key","序列密钥",0],["uplink-data-placement","上行数据位置",4,{"o":["body","cookie","header","auto"],"d":
"body","i":"上行数据承载位置"}],["uplink-data-key","上行数据密钥",0],["uplink-chunk-size","上行分块大小",0],["sc-m
ax-each-post-bytes","单次 POST 上限",0],["sc-min-posts-interval-ms","POST 最小间隔",0],85,["download-s
ettings","下载设置",7,{"c":[["path","路径",0],["host","主机",0],["headers","请求头",0],85,["server","服务器"
,0],["port","端口",2],["tls","TLS",3],["alpn","ALPN",0],76,80,83,77,81,23,24,10,6,53,7,["client-
fingerprint","客户端指纹",4,{"o":["none","chrome","firefox","safari","ios","android","edge","360","
qq","random","chrome120","firefox120","safari16","chrome_psk","chrome_psk_shuffle","chrome_pad
ding_psk_shuffle","chrome_pq","chrome_pq_psk","randomized"]}]]}]]}],["ws-headers","WebSocket 请
求头",6,{"h":1,"i":"ws请求头"}],23,24,72,6,53,7,75]],["snell","snell","Snell",["snell"],[22,36,34,[
"psk","PSK",1,{"r":1,"s":1}],["udp","UDP",3],["version","版本",4,{"o":["1","2","3","4","5"],"d":
1}],["reuse","复用连接",3],["obfs-opts","混淆参数",6,{"i":"Snell混淆配置"}],75]],["trojan","trojan","Troja
n",["trojan"],[22,36,34,58,56,["sni","SNI",0],23,24,72,6,53,["udp","UDP",3],["network","传输方式",
4,{"o":[{"value":"tcp","label":"tcp / raw"},"ws","http","h2","grpc"],"i":"传输协议"}],79,80,83,77,
81,84,86,["ss-opts","Shadowsocks 参数",7,{"c":[["enabled","启用 Shadowsocks",3],["method","加密方法",4
,{"o":["aes-128-gcm","aes-256-gcm","chacha20-ietf-poly1305","2022-blake3-aes-128-gcm","2022-bl
ake3-aes-256-gcm","2022-blake3-chacha20-poly1305"]}],43]}],75]],["hysteria","hysteria","Hyster
ia",["hysteria"],[22,36,34,["ports","端口范围",0],["protocol","协议",4,{"o":14,"d":"udp","i":"混淆方法"}
],["obfs-protocol","混淆协议",4,{"h":1,"o":14,"d":"udp","i":"混淆方法(为兼容Stash引入,优先级高于protocol)"}],["u
p","上行",0],["up-speed","上行速率",2,{"h":1}],["down","下行",0],["down-speed","下行速率",2,{"h":1}],["aut
h","认证",0,{"h":1}],["auth-str","认证字符串",0],["obfs","混淆",4,{"o":5}],["sni","SNI",0],79,23,24,72,
6,53,56,35,16,51,29,["hop-interval","端口跳跃间隔",2]]],["hysteria2","hysteria2","Hysteria2",["hyste
ria2","hy2"],[22,36,34,["ports","端口范围",0],["hop-interval","端口跳跃间隔",0],["up","上行",0],["down","下
行",0],58,["obfs","混淆",4,{"o":["salamander","gecko"],"i":"混淆方式"}],["obfs-password","混淆密码",1,{"s
":1}],["obfs-min-packet-size","混淆最小包",2],["obfs-max-packet-size","混淆最大包",2],["sni","SNI",0],79
,23,24,72,6,53,56,0,71,["udp-mtu","UDP MTU",2],32,["realm-opts","Realm 参数",7,{"c":[["enable","
启用 Realm",3],["server-url","服务器 URL",0],44,["realm-id","Realm ID",0],["stun-servers","STUN 服务器
",5],["sni","SNI",0],23,24,10,6,53,["alpn","ALPN",5]]}],["initial-stream-receive-window","初始流接
收窗口",2,{"d":1572864,"i":"单位:bytes"}],["max-stream-receive-window","最大流接收窗口",2,{"d":15728640,"i
":"单位:bytes"}],["initial-connection-receive-window","初始连接接收窗口",2,{"d":6710886,"i":"单位:bytes"}]
,["max-connection-receive-window","最大连接接收窗口",2,{"d":67108864,"i":"单位:bytes"}]]],["wireguard","
wireguard","WireGuard",["wireguard"],[22,["ip","IP",0],["ipv6","IPv6",0],61,["workers","Worker
s",2],["mtu","MTU",2],["udp","UDP",3],["persistent-keepalive","持久保活间隔",2],78,["amnezia-wg-opti
on","AmneziaWG 参数",7,{"c":[["version","版本",2],["jc","垃圾包数量",2],["jmin","垃圾包最小长度",2],["jmax","垃
圾包最大长度",2],["s1","握手初始化填充",2],["s2","握手响应填充",2],["s3","Cookie 填充",2],["s4","数据包填充",2],["h1","握
手包 Magic Header",0],["h2","响应包 Magic Header",0],["h3","Underload 包 Magic Header",0],["h4","数据包
 Magic Header",0],["i1","I1 填充",0],["i2","I2 填充",0],["i3","I3 填充",0],["i4","I4 填充",0],["i5","I
5 填充",0],["j1","J1 受控填充",0],["j2","J2 受控填充",0],["j3","J3 受控填充",0],["itime","Itime 间隔",2],["hea
der-protection-key","头保护密钥",0],["content-padding-addition","内容填充增量",0],["rekey-after-time","重密
钥周期",0],["rekey-timeout","重密钥超时",0],["reject-after-time","拒绝周期",0],["keepalive-timeout","保活超时"
,0],["max-handshake-attempts","最大握手次数",0],["random-trailers","随机尾部填充",3],["disable-cookies","禁
用 Cookie",3]]}],["peers","对端",5,{"i":"peer配置","c":[["server","服务器",0],["port","端口",2],5,["pre-
shared-key","预共享密钥",1,{"s":1}],["reserved","Reserved",5],["allowed-ips","允许的 IP",5]]}],41,["dn
s","DNS",5],["refresh-server-ip-interval","刷新服务器 IP 间隔",2]]],["tuic","tuic","TUIC",["tuic"],[2
2,36,34,44,["uuid","UUID",1,{"s":1}],43,["ip","IP",0],["heartbeat-interval","心跳间隔",2],56,["red
uce-rtt","降低 RTT",3],["request-timeout","请求超时",2],["udp-relay-mode","UDP 中继模式",4,{"o":["native
","quic"],"d":"native","i":"UDP数据包中继模式"}],70,["disable-sni","禁用 SNI",3],["max-udp-relay-packet
-size","UDP 中继包上限",2],29,33,0,71,23,24,72,6,53,35,16,51,54,["sni","SNI",0],79,52,["udp-over-st
ream-version","UDP over Stream 版本",2]]],["shadowquic","shadowquic","ShadowQUIC",["shadowquic"]
,[22,36,34,1,43,["sni","SNI",0],56,["quic-versions","QUIC 版本",5],52,["zero-rtt","0-RTT",3],["k
eep-alive-interval","保活间隔",2],70,["up","上行",0],["down","下行",0],0,71,35,16,51,54,33]],["gost-re
lay","gost-relay","GOST Relay",["gost-relay"],[22,36,34,["forward","转发模式",3],["udp","UDP",3],[
"tls","TLS",3],["mux","多路复用",3],["sni","SNI",0],1,43,23,24,72,6,53,75]],["direct","direct","Di
rect",[],[22]],["dns","dns","DNS",[],[22]],["reject","reject","Reject",[],[22]],["rematch","re
match","Rematch",[],[22,["target-rematch-name","目标重匹配名称",0],["target-sub-rule","目标子规则",0]]],["
ssh","ssh","SSH",["ssh"],[22,36,34,42,43,53,["private-key-passphrase","私钥口令",1,{"s":1}],["host
-key","主机密钥",5],["host-key-algorithms","主机密钥算法",5,{"o":["ssh-ed25519","ecdsa-sha2-nistp256","e
cdsa-sha2-nistp384","ecdsa-sha2-nistp521","rsa-sha2-256","rsa-sha2-512","ssh-rsa","ssh-dss"]}]
]],["mieru","mieru","Mieru",["mieru"],[22,36,["port","端口",2],["port-range","端口范围",0],["transpo
rt","传输协议",4,{"o":["TCP","UDP"],"i":"传输层协议"}],["udp","UDP",3],42,58,["multiplexing","多路复用",4,{
"o":["MULTIPLEXING_DEFAULT","MULTIPLEXING_OFF","MULTIPLEXING_LOW","MULTIPLEXING_MIDDLE","MULTI
PLEXING_HIGH"],"d":"MULTIPLEXING_LOW","i":"多路复用级别"}],["handshake-mode","握手模式",4,{"o":["HANDSHA
KE_DEFAULT","HANDSHAKE_STANDARD","HANDSHAKE_NO_WAIT"],"d":"HANDSHAKE_STANDARD"}],["traffic-pat
tern","流量特征",0]]],["anytls","anytls","AnyTLS",["anytls"],[22,36,34,58,56,["sni","SNI",0],79,80
,83,77,75,23,24,72,6,53,["udp","UDP",3],["client-metadata","客户端元数据",0],["idle-session-check-in
terval","空闲检测间隔",2],["idle-session-timeout","空闲超时",2],["min-idle-session","最小空闲会话",2],["disabl
e-reuse","禁用连接复用",3]]],["sudoku","sudoku","Sudoku",["sudoku"],[22,36,34,["key","密钥",1,{"r":1,"
s":1}],["aead-method","AEAD 方式",4,{"o":["chacha20-poly1305","aes-128-gcm","none"],"d":"chacha2
0-poly1305","i":"加密算法"}],["padding-min","最小填充",2],["padding-max","最大填充",2],["table-type","码表类型
",4,{"o":["entropy","prefer_entropy","ascii","prefer_ascii","up_ascii_down_entropy","up_entrop
y_down_ascii"],"d":"prefer_entropy","i":"映射表类型"}],["enable-pure-downlink","纯下行",3],["http-mask
","HTTP 伪装",3,{"h":1}],["http-mask-mode","伪装模式",0,{"h":1}],["http-mask-tls","伪装 TLS",3,{"h":1}
],["http-mask-host","伪装 Host",0,{"h":1}],["path-root","路径前缀",0,{"h":1}],["multiplex","多路复用",4,
{"o":16,"d":"off","i":"控制 Sudoku 会话多路复用模式"}],["http-mask-multiplex","伪装多路复用",0,{"h":1}],["http
mask","HTTP 伪装参数",7,{"c":[["disable","禁用伪装",3],["mode","伪装模式",4,{"o":["legacy","stream","poll"
,"auto","ws"],"d":"legacy","i":"stream/poll/auto 支持走 CDN/反代"}],["tls","伪装 TLS",3],["host","伪装 
Host",0],["path-root","路径前缀",0],["multiplex","多路复用",4,{"o":16,"d":"off","i":"复用单条隧道并在其内多路复用多个目
标连接"}]]}],["custom-table","自定义码表",0],["custom-tables","自定义码表组",5]]],["masque","masque","MASQUE
",["masque"],[22,36,34,61,["public-key","公钥",0,{"r":1}],["ip","IP",0],["ipv6","IPv6",0],["uri"
,"URI",0],["sni","SNI",0],["mtu","MTU",2],["udp","UDP",3],32,23,24,["network","传输方式",4,{"o":["
h2","h3-l4proxy"],"i":"传输协议"}],70,0,71,78,41,["dns","DNS",5]]],["trusttunnel","trusttunnel","T
rustTunnel",["trusttunnel"],[22,36,34,1,43,56,["sni","SNI",0],79,75,23,24,72,6,53,["udp","UDP"
,3],["health-check","健康检查",3],["quic","QUIC",3],70,0,71,21,13,14]],["openvpn","openvpn","OpenV
PN",["openvpn"],[22,36,34,["proto","协议",4,{"o":["udp","udp4","tcp","tcp-client","tcp4","tcp4-c
lient"],"d":"udp","i":"传输协议"}],["dev","设备",4,{"o":["tun"],"d":"tun","i":"设备类型"}],["cipher","加密
方式",4,{"o":1}],["data-ciphers","数据加密算法",5,{"i":"向服务端通告的数据通道加密方式列表，按服务端列表顺序选择首个双方支持的值"}],["data
-ciphers-fallback","回退加密算法",0],["auth","认证",4,{"o":["MD5","SHA1","SHA256","SHA384","SHA512"],"
d":"SHA256","i":"AEAD cipher 会忽略 auth"}],["comp-lzo","LZO 压缩",4,{"o":["yes","no","adaptive"],"
d":"no","i":"Lempel-Ziv-Oberhumer 压缩策略"}],["ca","CA 证书",0],["cert","客户端证书",0],30,["tls-auth","
TLS Auth",0],["key-direction","密钥方向",4,{"o":["1","0"],"i":"仅用于 tls-auth；未配置时出站入站均使用第一组密钥（双向模式）
；配置方向时应与服务端相反"}],["tls-crypt","TLS Crypt",0],["tls-crypt-v2","TLS Crypt V2",0],1,43,["peer-inf
o","对端信息",6,{"i":"透传给服务端的 peer-info 键值对，追加在内置 peer-info 之后"}],["ping","Ping 间隔",2],["ping-rest
art","Ping 重启",2],["tran-window","传输窗口",2],32,["mtu","MTU",2],["udp","UDP",3],78,41,["dns","DN
S",5]]],["tailscale","tailscale","Tailscale",["tailscale"],[22,2,["auth-key","Auth Key",1,{"s"
:1}],["control-url","控制服务器",0],8,["ephemeral","临时节点",3,{"d":false,"i":"启用后以 ephemeral node 身份登
录，节点下线后自动从 Tailnet 中移除，适用于临时访问场景"}],["udp","UDP",3],["accept-routes","接受路由",3],["exit-node","出
口节点",0],["exit-node-allow-lan-access","出口节点允许局域网",3]]],["zerotier","zerotier","ZeroTier",["zer
otier"],[22,["network","传输方式",4,{"r":1,"o":["tcp","ws","http","h2","grpc","mkcp","kcp","mekya"
,"xhttp"]}],8,["identity-secret","身份密钥",1,{"s":1}],["planet","Planet 文件",0],["mtu","MTU",2],78
,["physical-mtu","物理 MTU",2],["udp","UDP",3],41,["dns","DNS",5],["low-bandwidth","低带宽模式",3],["
encrypted-hello","加密握手",3],["primary-port","主端口",2],["secondary-port","备用端口",2],["tcp-fallback
-mode","TCP 回退模式",4,{"o":["disabled","direct","relay"]}],["tcp-fallback-relay","TCP 回退中继",0],[
"orbit","Orbit",5,{"c":[["world","World ID",0],["seed","种子",0]]}],["remote-trace-target","远程追踪
目标",0],["remote-trace-level","远程追踪级别",4,{"o":["0","1","2"]}]]],["easytier","easytier","EasyTie
r",["easytier"],[22,["network-name","网络名称",0,{"r":1}],["network-secret","网络密钥",1,{"s":1}],2,["
ipv4","IPv4",0],["dhcp","DHCP",3],["peers","对端",5],["listeners","监听地址",5],["no-listener","禁用监听
",3],["mapped-listeners","映射监听",5],["exit-nodes","出口节点",5],["proxy-networks","代理网段",5],["insta
nce-name","实例名称",0],8,["udp","UDP",3],["accept-dns","接受 DNS",3],["enable-exit-node","启用出口节点",3
],["enable-encryption","启用加密",3],["encryption-algorithm","加密算法",4,{"o":["aes-gcm","chacha20","
aes-gcm-256"]}],["private-mode","私有模式",3],["latency-first","延迟优先",3],["disable-p2p","禁用 P2P",3
],["enable-kcp-proxy","启用 KCP 代理",3],["disable-kcp-input","禁用 KCP 入站",3],["enable-quic-proxy",
"启用 QUIC 代理",3],["disable-quic-input","禁用 QUIC 入站",3],["mtu","MTU",2],["tld-dns-zone","TLD DNS
 区域",0],["secure-mode","安全模式",3],["local-private-key","本地私钥",1,{"s":1}],["local-public-key","本
地公钥",0]]]]
`).map(([key, type, label, schemes, fields]) => [
    key,
    {
      type,
      label,
      schemes,
      fields: fields.map((entry) => decodeField(entry, SHARED_FIELDS))
    }
  ])
)
