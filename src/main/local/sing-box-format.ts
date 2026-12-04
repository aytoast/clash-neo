type Node = Record<string, unknown>

function object(value: unknown, message: string): Node {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(message)
  return value as Node
}

function only(value: Node, keys: readonly string[], message: string): void {
  if (Object.keys(value).some((key) => !keys.includes(key))) throw new Error(message)
}

function text(value: unknown, message: string): string {
  if (typeof value !== 'string' || !value) throw new Error(message)
  return value
}

function port(value: unknown, message: string): number {
  if (!Number.isInteger(value) || Number(value) < 1 || Number(value) > 65535)
    throw new Error(message)
  return Number(value)
}

function optionalBoolean(value: unknown, message: string): boolean | undefined {
  if (value !== undefined && typeof value !== 'boolean') throw new Error(message)
  return value as boolean | undefined
}

function socksCredentials(value: Node, message: string): Node {
  const credentials: Node = {}
  for (const key of ['username', 'password']) {
    if (value[key] !== undefined) {
      if (typeof value[key] !== 'string' || Buffer.byteLength(value[key] as string, 'utf8') > 255)
        throw new Error(message)
      credentials[key] = value[key]
    }
  }
  return credentials
}

function exportSocks(proxy: Node, message: string): Node {
  only(
    proxy,
    ['name', 'type', 'server', 'port', 'udp', 'username', 'password', 'tls', 'skip-cert-verify'],
    message
  )
  if (
    optionalBoolean(proxy.udp, message) ||
    optionalBoolean(proxy.tls, message) ||
    optionalBoolean(proxy['skip-cert-verify'], message)
  )
    throw new Error(message)
  return {
    tag: text(proxy.name, message),
    type: 'socks',
    version: '5',
    server: text(proxy.server, message),
    server_port: port(proxy.port, message),
    network: 'tcp',
    ...socksCredentials(proxy, message)
  }
}

function importSocks(proxy: Node, message: string): Node {
  only(
    proxy,
    [
      'tag',
      'type',
      'server',
      'server_port',
      'version',
      'username',
      'password',
      'network',
      'udp_over_tcp'
    ],
    message
  )
  if (
    (proxy.version !== undefined && proxy.version !== '' && proxy.version !== '5') ||
    !(
      proxy.network === 'tcp' ||
      (Array.isArray(proxy.network) && proxy.network.length === 1 && proxy.network[0] === 'tcp')
    ) ||
    (proxy.udp_over_tcp !== undefined && proxy.udp_over_tcp !== false)
  )
    throw new Error(message)
  return {
    name: text(proxy.tag, message),
    type: 'socks5',
    server: text(proxy.server, message),
    port: port(proxy.server_port, message),
    udp: false,
    ...socksCredentials(proxy, message)
  }
}

function encodeObfs(proxy: Node, message: string): Node {
  if (proxy.plugin === undefined && proxy['plugin-opts'] === undefined) return {}
  if (proxy.plugin !== 'obfs') throw new Error(message)
  const options = object(proxy['plugin-opts'], message)
  only(options, ['mode', 'host'], message)
  if (options.mode !== 'tls' && options.mode !== 'http') throw new Error(message)
  const host = options.host === undefined ? 'bing.com' : options.host
  if (typeof host !== 'string' || /\p{Cc}/u.test(host)) throw new Error(message)
  const escaped = host.replace(/[\\;=]/g, (character) => `\\${character}`)
  return { plugin: 'obfs-local', plugin_opts: `obfs=${options.mode};obfs-host=${escaped}` }
}

function decodeObfs(proxy: Node, message: string): Node {
  if (
    (proxy.plugin === undefined || proxy.plugin === '') &&
    (proxy.plugin_opts === undefined || proxy.plugin_opts === '')
  )
    return {}
  if (
    proxy.plugin !== 'obfs-local' ||
    (proxy.plugin_opts !== undefined && typeof proxy.plugin_opts !== 'string')
  )
    throw new Error(message)
  const text = (proxy.plugin_opts || '') as string
  const options: Record<string, string> = {}
  let position = 0
  const read = (term: string): string => {
    let result = ''
    while (position < text.length && !term.includes(text[position])) {
      if (text[position] === '\\') {
        position++
        if (position === text.length) throw new Error(message)
      }
      result += text[position++]
    }
    return result
  }
  while (position < text.length) {
    const key = read('=;')
    if (!key || Object.hasOwn(options, key) || !['obfs', 'obfs-host'].includes(key))
      throw new Error(message)
    if (text[position] === '=') {
      position++
      options[key] = read(';')
    } else options[key] = '1'
    if (text[position] === ';') position++
  }
  const mode = options.obfs ?? 'http'
  const host = options['obfs-host'] ?? ''
  if ((mode !== 'http' && mode !== 'tls') || /\p{Cc}/u.test(host)) throw new Error(message)
  return { plugin: 'obfs', 'plugin-opts': { mode, host } }
}

function headers(value: unknown, message: string): Record<string, string> {
  const input = object(value, message)
  const result: Record<string, string> = {}
  const names = new Set<string>()
  for (const [name, raw] of Object.entries(input)) {
    if (!name || names.has(name.toLowerCase())) throw new Error(message)
    names.add(name.toLowerCase())
    const item = Array.isArray(raw) && raw.length === 1 ? raw[0] : raw
    if (typeof item !== 'string' || /[\r\n]/.test(name + item)) throw new Error(message)
    result[name] = item
  }
  return result
}

function safeWsPath(value: unknown, message: string): string {
  if (typeof value !== 'string') throw new Error(message)
  try {
    const url = new URL(value, 'http://clash-neo.invalid')
    if (url.origin !== 'http://clash-neo.invalid' || url.hash || url.searchParams.has('ed'))
      throw new Error(message)
  } catch {
    throw new Error(message)
  }
  return value
}

function wsHost(value: unknown): string | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const entry = Object.entries(value).find(([key]) => key.toLowerCase() === 'host')
  return typeof entry?.[1] === 'string' && entry[1] ? entry[1] : undefined
}

function withHost(value: unknown, host: string): Record<string, string> {
  const previous =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, string>)
      : {}
  return {
    ...Object.fromEntries(Object.entries(previous).filter(([key]) => key.toLowerCase() !== 'host')),
    Host: host
  }
}

function ensureDefaultTransportAlpn(value: unknown, expected: string, message: string): void {
  if (value === undefined) return
  if (
    !Array.isArray(value) ||
    (value.length !== 0 && (value.length !== 1 || value[0] !== expected))
  )
    throw new Error(message)
}

function exportTransport(proxy: Node, message: string): Node | undefined {
  const network = proxy.network ?? 'tcp'
  if (network === 'tcp') {
    if (proxy['ws-opts'] !== undefined || proxy['grpc-opts'] !== undefined) throw new Error(message)
    return undefined
  }
  if (network === 'grpc') {
    if (proxy['ws-opts'] !== undefined) throw new Error(message)
    const opts = proxy['grpc-opts'] === undefined ? {} : object(proxy['grpc-opts'], message)
    only(opts, ['grpc-service-name'], message)
    if (opts['grpc-service-name'] !== undefined && typeof opts['grpc-service-name'] !== 'string')
      throw new Error(message)
    return {
      type: 'grpc',
      ...(opts['grpc-service-name'] !== undefined
        ? { service_name: opts['grpc-service-name'] }
        : {})
    }
  }
  if (network !== 'ws' || proxy['grpc-opts'] !== undefined) throw new Error(message)
  const opts = proxy['ws-opts'] === undefined ? {} : object(proxy['ws-opts'], message)
  only(
    opts,
    [
      'path',
      'headers',
      'max-early-data',
      'early-data-header-name',
      'v2ray-http-upgrade',
      'v2ray-http-upgrade-fast-open'
    ],
    message
  )
  if (opts['v2ray-http-upgrade'] !== undefined && opts['v2ray-http-upgrade'] !== false)
    throw new Error(message)
  if (
    opts['v2ray-http-upgrade-fast-open'] !== undefined &&
    opts['v2ray-http-upgrade-fast-open'] !== false
  )
    throw new Error(message)
  const result: Node = { type: 'ws' }
  if (opts.path !== undefined) result.path = safeWsPath(opts.path, message)
  if (opts.headers !== undefined) result.headers = headers(opts.headers, message)
  if (opts['max-early-data'] !== undefined) {
    if (
      !Number.isInteger(opts['max-early-data']) ||
      Number(opts['max-early-data']) < 0 ||
      Number(opts['max-early-data']) > 0xffffffff
    )
      throw new Error(message)
    result.max_early_data = opts['max-early-data']
  }
  if (opts['early-data-header-name'] !== undefined) {
    if (typeof opts['early-data-header-name'] !== 'string') throw new Error(message)
    result.early_data_header_name = opts['early-data-header-name']
  }
  if (proxy.type === 'vless' && !proxy.tls && !wsHost(result.headers)) throw new Error(message)
  return result
}

function importTransport(value: unknown, message: string): Node {
  if (value === undefined) return {}
  const transport = object(value, message)
  if (transport.type === 'grpc') {
    only(transport, ['type', 'service_name'], message)
    if (transport.service_name !== undefined && typeof transport.service_name !== 'string')
      throw new Error(message)
    return {
      network: 'grpc',
      'grpc-opts':
        transport.service_name === undefined ? {} : { 'grpc-service-name': transport.service_name }
    }
  }
  if (transport.type !== 'ws') throw new Error(message)
  only(transport, ['type', 'path', 'headers', 'max_early_data', 'early_data_header_name'], message)
  const opts: Node = {}
  if (transport.path !== undefined) opts.path = safeWsPath(transport.path, message)
  if (transport.headers !== undefined) opts.headers = headers(transport.headers, message)
  if (transport.max_early_data !== undefined) {
    if (
      !Number.isInteger(transport.max_early_data) ||
      Number(transport.max_early_data) < 0 ||
      Number(transport.max_early_data) > 0xffffffff
    )
      throw new Error(message)
    opts['max-early-data'] = transport.max_early_data
  }
  if (transport.early_data_header_name !== undefined) {
    if (typeof transport.early_data_header_name !== 'string') throw new Error(message)
    opts['early-data-header-name'] = transport.early_data_header_name
  }
  return { network: 'ws', 'ws-opts': opts }
}

function exportTls(proxy: Node, message: string): Node | undefined {
  const enabled = optionalBoolean(proxy.tls, message) ?? false
  const extras = [
    'servername',
    'sni',
    'skip-cert-verify',
    'client-fingerprint',
    'reality-opts',
    'alpn'
  ]
  if (!enabled) {
    if (extras.some((key) => proxy[key] !== undefined)) throw new Error(message)
    return undefined
  }
  if (proxy.servername && proxy.sni && proxy.servername !== proxy.sni) throw new Error(message)
  const tls: Node = { enabled: true }
  const sni = proxy.servername ?? proxy.sni
  if (sni !== undefined) tls.server_name = text(sni, message)
  const insecure = optionalBoolean(proxy['skip-cert-verify'], message)
  if (insecure !== undefined) tls.insecure = insecure
  if (proxy.alpn !== undefined) {
    if (!Array.isArray(proxy.alpn) || proxy.alpn.some((item) => typeof item !== 'string'))
      throw new Error(message)
    tls.alpn = proxy.alpn
  }
  if (proxy['client-fingerprint'] !== undefined)
    tls.utls = { enabled: true, fingerprint: text(proxy['client-fingerprint'], message) }
  if (proxy['reality-opts'] !== undefined) {
    const reality = object(proxy['reality-opts'], message)
    only(reality, ['public-key', 'short-id'], message)
    tls.reality = {
      enabled: true,
      public_key: text(reality['public-key'], message),
      ...(reality['short-id'] !== undefined ? { short_id: text(reality['short-id'], message) } : {})
    }
  }
  return tls
}

function importTls(value: unknown, message: string): Node {
  if (value === undefined) return {}
  const tls = object(value, message)
  only(tls, ['enabled', 'server_name', 'insecure', 'alpn', 'utls', 'reality'], message)
  const enabled = optionalBoolean(tls.enabled, message) ?? false
  if (!enabled) {
    if (Object.keys(tls).some((key) => key !== 'enabled')) throw new Error(message)
    return {}
  }
  const result: Node = { tls: true }
  if (tls.server_name !== undefined) result.servername = text(tls.server_name, message)
  const insecure = optionalBoolean(tls.insecure, message)
  if (insecure !== undefined) result['skip-cert-verify'] = insecure
  if (tls.alpn !== undefined) {
    if (!Array.isArray(tls.alpn) || tls.alpn.some((item) => typeof item !== 'string'))
      throw new Error(message)
    result.alpn = tls.alpn
  }
  if (tls.utls !== undefined) {
    const utls = object(tls.utls, message)
    only(utls, ['enabled', 'fingerprint'], message)
    if (utls.enabled !== true) throw new Error(message)
    result['client-fingerprint'] = text(utls.fingerprint, message)
  }
  if (tls.reality !== undefined) {
    const reality = object(tls.reality, message)
    only(reality, ['enabled', 'public_key', 'short_id'], message)
    if (reality.enabled !== true) throw new Error(message)
    result['reality-opts'] = {
      'public-key': text(reality.public_key, message),
      ...(reality.short_id !== undefined ? { 'short-id': text(reality.short_id, message) } : {})
    }
  }
  return result
}

function hy2MihomoPorts(value: unknown, message: string): string[] {
  if (typeof value !== 'string') throw new Error(message)
  const segments = value.split(/[,/]/)
  if (segments.length > 28) throw new Error(message)
  const result: string[] = []
  for (const segment of segments) {
    if (!segment.trim()) continue
    const match = /^\s*(\d+)(?:\s*-\s*(\d+))?\s*$/.exec(segment)
    if (!match) throw new Error(message)
    const first = port(Number(match[1]), message)
    const second = port(Number(match[2] ?? match[1]), message)
    result.push(`${Math.min(first, second)}:${Math.max(first, second)}`)
  }
  if (!result.length) throw new Error(message)
  return result
}

function hy2SingBoxPorts(value: unknown, message: string): string {
  const entries = Array.isArray(value) ? value : [value]
  if (!entries.length || entries.length > 28) throw new Error(message)
  const ports = entries.map((entry) => {
    if (typeof entry !== 'string') throw new Error(message)
    const match = /^(\d+):(\d*)$/.exec(entry)
    if (!match) throw new Error(message)
    const start = port(Number(match[1]), message)
    const end = port(match[2] ? Number(match[2]) : 65535, message)
    if (start > end) throw new Error(message)
    return start === end ? String(start) : `${start}-${end}`
  })
  return ports.join('/')
}

function hy2MihomoInterval(value: unknown, message: string): [number, number] {
  if (value !== undefined && typeof value !== 'string' && typeof value !== 'number')
    throw new Error(message)
  const raw = value === undefined ? '0' : String(value)
  const match = /^\s*(\d+)(?:\s*-\s*(\d+))?\s*$/.exec(raw)
  if (!match) throw new Error(message)
  const first = Number(match[1]),
    second = Number(match[2] ?? match[1])
  if (![first, second].every((n) => Number.isSafeInteger(n) && n <= 1_000_000))
    throw new Error(message)
  const minimum = Math.min(first, second),
    maximum = Math.max(first, second)
  const start = minimum === 0 ? 30 : Math.max(5, minimum)
  return [start, Math.max(start, maximum)]
}

function hy2Duration(value: unknown, message: string): number {
  if (typeof value !== 'string') throw new Error(message)
  if (value === '0') return 0
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value)
  if (!match || !match.slice(1).some(Boolean)) throw new Error(message)
  const seconds = Number(match[1] || 0) * 3600 + Number(match[2] || 0) * 60 + Number(match[3] || 0)
  if (!Number.isSafeInteger(seconds) || seconds > 1_000_000) throw new Error(message)
  return seconds
}

function hy2Bandwidth(value: unknown, message: string): number {
  const match = typeof value === 'string' ? /^(\d+)(?:\s*Mbps)?$/.exec(value) : null
  const amount = match ? Number(match[1]) : value
  if (!Number.isSafeInteger(amount) || Number(amount) < 0 || Number(amount) > 1_000_000)
    throw new Error(message)
  return Number(amount)
}

function exportHy2(proxy: Node, message: string): Node {
  only(
    proxy,
    [
      'name',
      'type',
      'server',
      'port',
      'udp',
      'ports',
      'hop-interval',
      'up',
      'down',
      'password',
      'obfs',
      'obfs-password',
      'sni',
      'skip-cert-verify',
      'alpn'
    ],
    message
  )
  if (proxy.udp !== undefined && optionalBoolean(proxy.udp, message) !== true)
    throw new Error(message)
  const result: Node = {
    tag: text(proxy.name, message),
    type: 'hysteria2',
    server: text(proxy.server, message),
    password: text(proxy.password, message),
    tls: exportTls({ ...proxy, tls: true }, message)
  }
  if (proxy.port !== undefined && proxy.port !== 0) port(proxy.port, message)
  if (proxy.ports !== undefined) {
    result.server_ports = hy2MihomoPorts(proxy.ports, message)
    const [minimum, maximum] = hy2MihomoInterval(proxy['hop-interval'], message)
    result.hop_interval = `${minimum}s`
    if (maximum > minimum) result.hop_interval_max = `${maximum}s`
  } else {
    if (proxy['hop-interval'] !== undefined) throw new Error(message)
    result.server_port = port(proxy.port, message)
  }
  if (proxy.up !== undefined) result.up_mbps = hy2Bandwidth(proxy.up, message)
  if (proxy.down !== undefined) result.down_mbps = hy2Bandwidth(proxy.down, message)
  if (proxy.obfs !== undefined || proxy['obfs-password'] !== undefined) {
    if (proxy.obfs !== 'salamander') throw new Error(message)
    result.obfs = { type: 'salamander', password: text(proxy['obfs-password'], message) }
  }
  return result
}

function importHy2(proxy: Node, message: string): Node {
  only(
    proxy,
    [
      'tag',
      'type',
      'server',
      'server_port',
      'server_ports',
      'hop_interval',
      'hop_interval_max',
      'up_mbps',
      'down_mbps',
      'password',
      'network',
      'obfs',
      'tls'
    ],
    message
  )
  if (proxy.network !== undefined) throw new Error(message)
  const tls = importTls(proxy.tls, message)
  if (
    tls.tls !== true ||
    tls['client-fingerprint'] !== undefined ||
    tls['reality-opts'] !== undefined
  )
    throw new Error(message)
  delete tls.tls
  if (tls.servername !== undefined) {
    tls.sni = tls.servername
    delete tls.servername
  }
  const result: Node = {
    name: text(proxy.tag, message),
    type: 'hysteria2',
    server: text(proxy.server, message),
    udp: true,
    password: text(proxy.password, message),
    ...tls
  }
  if (proxy.server_ports !== undefined) {
    result.ports = hy2SingBoxPorts(proxy.server_ports, message)
    if (proxy.server_port !== undefined && proxy.server_port !== 0)
      result.port = port(proxy.server_port, message)
    let minimum = proxy.hop_interval === undefined ? 0 : hy2Duration(proxy.hop_interval, message)
    let maximum =
      proxy.hop_interval_max === undefined ? 0 : hy2Duration(proxy.hop_interval_max, message)
    if (minimum === 0 && maximum === 0) minimum = maximum = 30
    else if (maximum === 0) maximum = minimum
    if (minimum < 5 || minimum > maximum) throw new Error(message)
    result['hop-interval'] = maximum === minimum ? minimum : `${minimum}-${maximum}`
  } else {
    if (proxy.hop_interval !== undefined || proxy.hop_interval_max !== undefined)
      throw new Error(message)
    result.port = port(proxy.server_port, message)
  }
  if (proxy.up_mbps !== undefined) result.up = hy2Bandwidth(proxy.up_mbps, message)
  if (proxy.down_mbps !== undefined) result.down = hy2Bandwidth(proxy.down_mbps, message)
  if (proxy.obfs !== undefined) {
    const obfs = object(proxy.obfs, message)
    only(obfs, ['type', 'password'], message)
    if (obfs.type !== 'salamander') throw new Error(message)
    result.obfs = 'salamander'
    result['obfs-password'] = text(obfs.password, message)
  }
  return result
}

const vmessCiphers = ['auto', 'none', 'zero', 'aes-128-cfb', 'aes-128-gcm', 'chacha20-poly1305']

function vmessUuid(value: unknown, message: string): string {
  const uuid = text(value, message)
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uuid) ||
    /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(uuid)
  )
    throw new Error(message)
  return uuid
}

function vmessAlterId(value: unknown, message: string): number {
  const id = value ?? 0
  if (!Number.isInteger(id) || Number(id) < 0 || Number(id) > 65535) throw new Error(message)
  return Number(id)
}

function exportVMess(proxy: Node, message: string): Node {
  only(
    proxy,
    [
      'name',
      'type',
      'server',
      'port',
      'udp',
      'uuid',
      'cipher',
      'alterId',
      'tls',
      'servername',
      'skip-cert-verify',
      'client-fingerprint',
      'alpn',
      'packet-encoding',
      'packet-addr',
      'xudp',
      'global-padding',
      'authenticated-length',
      'network',
      'ws-opts'
    ],
    message
  )
  if (proxy.network !== undefined && proxy.network !== 'tcp' && proxy.network !== 'ws')
    throw new Error(message)
  const cipher = text(proxy.cipher, message).toLowerCase()
  if (!vmessCiphers.includes(cipher)) throw new Error(message)
  const tls = exportTls(proxy, message)
  // sing-box changes auto to zero under TLS, while Mihomo keeps automatic encryption.
  if (tls && cipher === 'auto') throw new Error(message)
  let encoding = proxy['packet-encoding'] ?? ''
  if (typeof encoding !== 'string' || !['', 'packet', 'packetaddr', 'xudp'].includes(encoding))
    throw new Error(message)
  const packetAddr = optionalBoolean(proxy['packet-addr'], message) ?? false
  const xudp = optionalBoolean(proxy.xudp, message) ?? false
  encoding =
    xudp || encoding === 'xudp'
      ? 'xudp'
      : packetAddr || encoding === 'packet' || encoding === 'packetaddr'
        ? 'packetaddr'
        : ''
  const padding = optionalBoolean(proxy['global-padding'], message)
  const authenticated = optionalBoolean(proxy['authenticated-length'], message)
  const transport = exportTransport(proxy, message)
  if (transport?.type === 'ws') {
    const host = wsHost(transport.headers)
    if (tls) {
      ensureDefaultTransportAlpn(proxy.alpn, 'http/1.1', message)
      tls.alpn = ['http/1.1']
      if (host && !proxy.servername) tls.server_name = host
    }
    if (!host) transport.headers = withHost(transport.headers, text(proxy.server, message))
  }
  return {
    type: 'vmess',
    tag: text(proxy.name, message),
    server: text(proxy.server, message),
    server_port: port(proxy.port, message),
    uuid: vmessUuid(proxy.uuid, message),
    security: cipher,
    alter_id: vmessAlterId(proxy.alterId, message),
    packet_encoding: encoding,
    ...(optionalBoolean(proxy.udp, message) ? {} : { network: 'tcp' }),
    ...(tls ? { tls } : {}),
    ...(transport ? { transport } : {}),
    ...(padding !== undefined ? { global_padding: padding } : {}),
    ...(authenticated !== undefined ? { authenticated_length: authenticated } : {})
  }
}

function importVMess(proxy: Node, message: string): Node {
  only(
    proxy,
    [
      'type',
      'tag',
      'server',
      'server_port',
      'uuid',
      'security',
      'alter_id',
      'network',
      'tls',
      'packet_encoding',
      'global_padding',
      'authenticated_length',
      'transport'
    ],
    message
  )
  if (proxy.network !== undefined && proxy.network !== 'tcp') throw new Error(message)
  const tls = importTls(proxy.tls, message)
  if (tls['reality-opts'] !== undefined) throw new Error(message)
  const security =
    proxy.security === undefined || proxy.security === '' ? 'auto' : text(proxy.security, message)
  if (!vmessCiphers.includes(security)) throw new Error(message)
  const encoding = proxy.packet_encoding ?? ''
  if (typeof encoding !== 'string' || !['', 'packetaddr', 'xudp'].includes(encoding))
    throw new Error(message)
  const padding = optionalBoolean(proxy.global_padding, message)
  const authenticated = optionalBoolean(proxy.authenticated_length, message)
  const transport = importTransport(proxy.transport, message)
  if (transport.network !== undefined && transport.network !== 'ws') throw new Error(message)
  if (transport.network === 'ws') {
    const opts = object(transport['ws-opts'], message)
    if (!wsHost(opts.headers)) {
      const server = text(proxy.server, message)
      opts.headers = withHost(
        opts.headers,
        `${server.includes(':') ? `[${server}]` : server}:${port(proxy.server_port, message)}`
      )
    }
    if (tls.tls === true) {
      ensureDefaultTransportAlpn(tls.alpn, 'http/1.1', message)
      if (!tls.servername) tls.servername = text(proxy.server, message)
    }
  }
  return {
    type: 'vmess',
    name: text(proxy.tag, message),
    server: text(proxy.server, message),
    port: port(proxy.server_port, message),
    uuid: vmessUuid(proxy.uuid, message),
    cipher: security === 'auto' && tls.tls === true ? 'zero' : security,
    alterId: vmessAlterId(proxy.alter_id, message),
    udp: proxy.network !== 'tcp',
    'packet-encoding': encoding,
    ...tls,
    ...transport,
    ...(padding !== undefined ? { 'global-padding': padding } : {}),
    ...(authenticated !== undefined ? { 'authenticated-length': authenticated } : {})
  }
}

export function exportSingBoxNodes(values: readonly unknown[]): {
  outbounds: Node[]
  endpoints: []
} {
  const message = 'Target cannot preserve the source proxies'
  if (!values.length) throw new Error(message)
  const outbounds = values.map((value) => {
    const proxy = object(value, message)
    const common = ['name', 'type', 'server', 'port', 'udp']
    if (proxy.type === 'socks5') return exportSocks(proxy, message)
    if (proxy.type === 'hysteria2') return exportHy2(proxy, message)
    if (proxy.type === 'vmess') return exportVMess(proxy, message)
    if (proxy.type === 'http') {
      only(proxy, [...common, 'username', 'password'], message)
      if (optionalBoolean(proxy.udp, message)) throw new Error(message)
      const hasCredentials = proxy.username !== undefined || proxy.password !== undefined
      return {
        tag: text(proxy.name, message),
        type: 'http',
        server: text(proxy.server, message),
        server_port: port(proxy.port, message),
        ...(hasCredentials
          ? { username: text(proxy.username, message), password: text(proxy.password, message) }
          : {})
      }
    }
    const tlsKeys = [
      'tls',
      'servername',
      'sni',
      'skip-cert-verify',
      'client-fingerprint',
      'reality-opts',
      'alpn'
    ]
    if (proxy.type === 'ss')
      only(proxy, [...common, 'cipher', 'password', 'plugin', 'plugin-opts'], message)
    else if (proxy.type === 'trojan')
      only(proxy, [...common, 'password', 'network', 'ws-opts', 'grpc-opts', ...tlsKeys], message)
    else if (proxy.type === 'vless')
      only(
        proxy,
        [
          ...common,
          'uuid',
          'tls',
          'servername',
          'sni',
          'skip-cert-verify',
          'client-fingerprint',
          'reality-opts',
          'alpn',
          'network',
          'ws-opts',
          'grpc-opts',
          'flow',
          'packet-encoding',
          'cipher',
          'alterId'
        ],
        message
      )
    else throw new Error(message)
    const udp = optionalBoolean(proxy.udp, message) ?? false
    const output: Node = {
      tag: text(proxy.name, message),
      type: proxy.type === 'ss' ? 'shadowsocks' : proxy.type,
      server: text(proxy.server, message),
      server_port: port(proxy.port, message),
      ...(!udp ? { network: 'tcp' } : {})
    }
    if (proxy.type === 'ss') {
      output.method = text(proxy.cipher, message)
      output.password = text(proxy.password, message)
      Object.assign(output, encodeObfs(proxy, message))
    } else if (proxy.type === 'trojan') {
      if (proxy.tls !== undefined && proxy.tls !== true) throw new Error(message)
      if (proxy.servername !== undefined) throw new Error(message)
      output.password = text(proxy.password, message)
      output.tls = exportTls({ ...proxy, tls: true }, message)
    } else {
      if (proxy.sni !== undefined) throw new Error(message)
      if (
        (proxy.cipher !== undefined && proxy.cipher !== 'auto') ||
        (proxy.alterId !== undefined && proxy.alterId !== 0)
      )
        throw new Error(message)
      output.uuid = text(proxy.uuid, message)
      if (proxy.flow !== undefined) output.flow = text(proxy.flow, message)
      const encoding = proxy['packet-encoding'] ?? ''
      if (typeof encoding !== 'string' || !['', 'xudp', 'packetaddr', 'packet'].includes(encoding))
        throw new Error(message)
      // Mihomo 1.19 defaults VLESS to XUDP even when packet-encoding is empty.
      output.packet_encoding =
        encoding === 'packetaddr' || encoding === 'packet' ? 'packetaddr' : 'xudp'
      const tls = exportTls(proxy, message)
      if (tls) output.tls = tls
    }
    if (proxy.type !== 'ss') {
      const transport = exportTransport(proxy, message)
      if (transport) output.transport = transport
      if (transport?.type === 'ws' && proxy['reality-opts'] !== undefined) throw new Error(message)
      const host = transport?.type === 'ws' ? wsHost(transport.headers) : undefined
      if (proxy.type === 'vless' && host && output.tls && !proxy.servername && !proxy.sni)
        (output.tls as Node).server_name = host
      if (transport?.type === 'ws' && !host)
        transport.headers = withHost(
          transport.headers,
          text(proxy.type === 'trojan' ? proxy.sni || proxy.server : proxy.server, message)
        )
      if (output.tls && transport?.type === 'grpc') {
        ensureDefaultTransportAlpn(proxy.alpn, 'h2', message)
        ;(output.tls as Node).alpn = ['h2']
      } else if (output.tls && transport?.type === 'ws' && proxy.type === 'vless') {
        ensureDefaultTransportAlpn(proxy.alpn, 'http/1.1', message)
        ;(output.tls as Node).alpn = ['http/1.1']
      } else if (output.tls && transport?.type === 'ws' && proxy.type === 'trojan') {
        if (Array.isArray(proxy.alpn) && proxy.alpn.length === 0) throw new Error(message)
      } else if (output.tls && proxy.type === 'trojan' && proxy.alpn === undefined) {
        ;(output.tls as Node).alpn = ['h2', 'http/1.1']
      }
    }
    return output
  })
  return { outbounds, endpoints: [] }
}

export function importSingBoxNodes(value: unknown): Node[] {
  const message = 'Unsupported sing-box proxy'
  const input = object(value, message)
  only(input, ['outbounds', 'endpoints'], 'Conversion would discard configuration')
  if (input.endpoints !== undefined && (!Array.isArray(input.endpoints) || input.endpoints.length))
    throw new Error('Unsupported sing-box endpoint')
  if (!Array.isArray(input.outbounds) || !input.outbounds.length)
    throw new Error('Subscription contains no proxies')
  return input.outbounds.map((entry) => {
    const proxy = object(entry, message)
    const common = ['tag', 'type', 'server', 'server_port', 'network']
    if (proxy.type === 'socks') return importSocks(proxy, message)
    if (proxy.type === 'hysteria2') return importHy2(proxy, message)
    if (proxy.type === 'vmess') return importVMess(proxy, message)
    if (proxy.type === 'http') {
      only(proxy, ['tag', 'type', 'server', 'server_port', 'username', 'password'], message)
      const hasCredentials = proxy.username !== undefined || proxy.password !== undefined
      return {
        name: text(proxy.tag, message),
        type: 'http',
        server: text(proxy.server, message),
        port: port(proxy.server_port, message),
        udp: false,
        ...(hasCredentials
          ? { username: text(proxy.username, message), password: text(proxy.password, message) }
          : {})
      }
    }
    if (proxy.type === 'shadowsocks')
      only(proxy, [...common, 'method', 'password', 'plugin', 'plugin_opts'], message)
    else if (proxy.type === 'trojan')
      only(proxy, [...common, 'password', 'tls', 'transport'], message)
    else if (proxy.type === 'vless')
      only(proxy, [...common, 'uuid', 'flow', 'packet_encoding', 'tls', 'transport'], message)
    else throw new Error(message)
    if (proxy.network !== undefined && proxy.network !== 'tcp') throw new Error(message)
    const result: Node = {
      name: text(proxy.tag, message),
      type: proxy.type === 'shadowsocks' ? 'ss' : proxy.type,
      server: text(proxy.server, message),
      port: port(proxy.server_port, message),
      udp: proxy.network !== 'tcp'
    }
    if (proxy.type === 'shadowsocks') {
      result.cipher = text(proxy.method, message)
      result.password = text(proxy.password, message)
      Object.assign(result, decodeObfs(proxy, message))
    } else if (proxy.type === 'trojan') {
      const tls = importTls(proxy.tls, message)
      if (tls.tls !== true) throw new Error(message)
      if (tls.servername !== undefined) {
        tls.sni = tls.servername
        delete tls.servername
      }
      result.password = text(proxy.password, message)
      Object.assign(result, tls)
    } else {
      result.uuid = text(proxy.uuid, message)
      if (proxy.flow !== undefined) result.flow = text(proxy.flow, message)
      const encoding = proxy.packet_encoding ?? 'xudp'
      if (typeof encoding !== 'string' || !['xudp', 'packetaddr'].includes(encoding))
        throw new Error(message)
      result['packet-encoding'] = encoding
      Object.assign(result, importTls(proxy.tls, message))
    }
    if (proxy.type !== 'shadowsocks') {
      const transport = importTransport(proxy.transport, message)
      Object.assign(result, transport)
      const opts = transport['ws-opts'] as Node | undefined
      if (transport.network === 'ws' && result['reality-opts'] !== undefined)
        throw new Error(message)
      let host = wsHost(opts?.headers)
      if (transport.network === 'ws' && opts && !host) {
        const server = text(result.server, message)
        host = `${server.includes(':') ? `[${server}]` : server}:${result.port}`
        opts.headers = withHost(opts.headers, host)
      }
      if (result.tls && transport.network === 'grpc')
        ensureDefaultTransportAlpn(result.alpn, 'h2', message)
      if (result.tls && transport.network === 'ws' && proxy.type === 'vless')
        ensureDefaultTransportAlpn(result.alpn, 'http/1.1', message)
      if (
        proxy.type === 'trojan' &&
        transport.network === 'ws' &&
        Array.isArray(result.alpn) &&
        result.alpn.length === 0
      )
        result.alpn = ['http/1.1']
      if (proxy.type === 'trojan' && !transport.network && result.alpn === undefined)
        result.alpn = []
      if (proxy.type === 'vless' && transport.network === 'ws') {
        if (!result.tls && !host) throw new Error(message)
        if (result.tls && host && !result.servername) result.servername = result.server
      }
    }
    return result
  })
}
