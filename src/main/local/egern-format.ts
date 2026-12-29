import { parse, stringify } from '../utils/yaml'

export function readEgernConfig(
  input: string,
  maxAliasCount?: number
): Record<string, unknown> | undefined {
  if (!/shadowsocks/i.test(input) || !/proxies/i.test(input)) return undefined
  try {
    const parsed = parse(input, { maxAliasCount })
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined
    const config = parsed as Record<string, unknown>
    if (!Array.isArray(config.proxies)) return undefined
    return config.proxies.some(
      (node) =>
        node &&
        typeof node === 'object' &&
        !Array.isArray(node) &&
        'shadowsocks' in node &&
        !('type' in node)
    )
      ? config
      : undefined
  } catch {
    return undefined
  }
}

export function convertEgernConfig(config: Record<string, unknown>): string {
  if (Object.keys(config).some((key) => key !== 'proxies'))
    throw new Error('Conversion would discard configuration')
  const allowed = new Set(['name', 'method', 'server', 'port', 'password', 'tfo', 'udp_relay'])
  const nodes = (config.proxies as unknown[]).map((entry) => {
    if (
      !entry ||
      typeof entry !== 'object' ||
      Array.isArray(entry) ||
      Object.keys(entry).length !== 1
    )
      throw new Error('Unsupported Egern proxy')
    const node = (entry as Record<string, unknown>).shadowsocks
    if (!node || typeof node !== 'object' || Array.isArray(node))
      throw new Error('Unsupported Egern proxy')
    const proxy = node as Record<string, unknown>
    if (
      Object.keys(proxy).some((key) => !allowed.has(key)) ||
      typeof proxy.name !== 'string' ||
      !proxy.name ||
      typeof proxy.server !== 'string' ||
      !proxy.server ||
      !Number.isInteger(proxy.port) ||
      Number(proxy.port) < 1 ||
      Number(proxy.port) > 65535 ||
      typeof proxy.method !== 'string' ||
      typeof proxy.password !== 'string' ||
      (proxy.tfo !== undefined && typeof proxy.tfo !== 'boolean') ||
      (proxy.udp_relay !== undefined && typeof proxy.udp_relay !== 'boolean')
    )
      throw new Error('Unsupported Egern proxy')
    return {
      name: proxy.name,
      type: 'ss',
      server: proxy.server,
      port: proxy.port,
      cipher: proxy.method,
      password: proxy.password,
      ...(proxy.tfo !== undefined ? { tfo: proxy.tfo } : {}),
      ...(proxy.udp_relay !== undefined ? { udp: proxy.udp_relay } : {})
    }
  })
  if (!nodes.length) throw new Error('Subscription contains no proxies')
  return stringify({ proxies: nodes })
}

const supported = new Set(['name', 'type', 'server', 'port', 'cipher', 'password', 'udp', 'tfo'])

export function exportEgernNodes(nodes: readonly unknown[]): string {
  const message = 'Target cannot preserve the source proxies'
  if (!nodes.length) throw new Error(message)
  const proxies = nodes.map((value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(message)
    const node = value as Record<string, unknown>
    if (
      node.type !== 'ss' ||
      Object.keys(node).some((key) => !supported.has(key)) ||
      typeof node.name !== 'string' ||
      !node.name ||
      typeof node.server !== 'string' ||
      !node.server ||
      typeof node.port !== 'number' ||
      !Number.isInteger(node.port) ||
      node.port < 1 ||
      node.port > 65535 ||
      typeof node.cipher !== 'string' ||
      !node.cipher ||
      typeof node.password !== 'string' ||
      (node.udp !== undefined && typeof node.udp !== 'boolean') ||
      (node.tfo !== undefined && typeof node.tfo !== 'boolean')
    )
      throw new Error(message)
    return {
      shadowsocks: {
        name: node.name,
        server: node.server,
        port: node.port,
        method: node.cipher,
        password: node.password,
        udp_relay: node.udp ?? false,
        ...(node.tfo !== undefined ? { tfo: node.tfo } : {})
      }
    }
  })
  return stringify({ proxies })
}
