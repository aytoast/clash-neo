import { parse, stringify } from '../utils/yaml'
import { importSingBoxNodes } from './sing-box-format'
import { importSingBoxConfiguration } from './sing-box-config'

type Convert = (
  input: string,
  target: 'ClashMeta'
) => Promise<{ text: string; omittedConfig: string[] }>
const supportedLink =
  /^(?:ss|ssr|vmess|vless|trojan|hysteria|hysteria2|hy2|tuic|wireguard|socks|socks5|http|https):\/\//i
const namedNodeLine =
  /^[^=\r\n[\]]{1,256}=\s*(?:ss|shadowsocks|ssr|vmess|vless|trojan|hysteria2?|hy2|tuic|wireguard|socks5?|https?)\s*,\s*[^,\r\n]+,\s*\d+\s*,/i
const taggedNodeLine =
  /^(?:shadowsocks|ss|ssr|vmess|vless|trojan|hysteria2?|hy2|tuic|socks5?|https?)\s*=\s*[^,\s]+,(?=.*(?:^|,)\s*tag\s*=).+$/i

function isStandaloneNodeList(value: string): boolean {
  const lines = value
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  return (
    lines.length > 0 && lines.every((line) => namedNodeLine.test(line) || taggedNodeLine.test(line))
  )
}

function readEgernConfig(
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

function convertEgernConfig(config: Record<string, unknown>): string {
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

function isShareList(value: string): boolean {
  const lines = value
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  return lines.length > 0 && lines.every((line) => supportedLink.test(line))
}
function isEncodedShareList(value: string): boolean {
  const text = value.trim().replace(/\s+/g, '')
  if (!text || text.length % 4 === 1 || !/^[A-Za-z0-9+/_=-]+$/.test(text)) return false
  try {
    return isShareList(Buffer.from(text, 'base64url').toString('utf8'))
  } catch {
    return false
  }
}

export function isNodeSubscription(input: string, maxAliasCount?: number): boolean {
  const text = input.replace(/^\uFEFF/, '').trim()
  if (
    isShareList(text) ||
    isEncodedShareList(text) ||
    isStandaloneNodeList(text) ||
    readEgernConfig(text, maxAliasCount)
  )
    return true
  try {
    const value: unknown = JSON.parse(text)
    if (Array.isArray(value))
      return (
        value.length > 0 &&
        value.every((node) => node && typeof node === 'object' && !Array.isArray(node))
      )
    return Boolean(
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      !['proxies', 'proxy-providers', 'proxy-groups'].some((key) => key in value) &&
      Array.isArray((value as Record<string, unknown>).outbounds)
    )
  } catch {
    return false
  }
}

/** Preserve full native configurations; convert only recognized node-list formats. */
export async function normalizeSubscriptionInput(
  input: string,
  maxAliasCount: number | undefined,
  convert: Convert
): Promise<{ data: string; converted: boolean }> {
  const text = input.replace(/^\uFEFF/, '').trim()
  if (!text || Buffer.byteLength(input, 'utf8') > 8 * 1024 * 1024)
    throw new Error('Invalid subscription content')
  if (/^(?:<!doctype|<html|<style)/i.test(text)) throw new Error('Subscription contains HTML')
  const egern = readEgernConfig(text, maxAliasCount)
  if (egern) return { data: convertEgernConfig(egern), converted: true }
  if (isNodeSubscription(text, maxAliasCount)) {
    if (text.startsWith('{')) {
      const value = JSON.parse(text) as Record<string, unknown>
      if (
        Object.hasOwn(value, 'route') ||
        (Array.isArray(value.outbounds) &&
          value.outbounds.some((entry: unknown) =>
            Boolean(
              entry &&
              typeof entry === 'object' &&
              ['selector', 'direct'].includes(String((entry as Record<string, unknown>).type))
            )
          ))
      )
        return { data: stringify(importSingBoxConfiguration(value)), converted: true }
      const nodes = importSingBoxNodes(value)
      return { data: stringify({ proxies: nodes }), converted: true }
    }
    const result = await convert(input, 'ClashMeta')
    if (result.omittedConfig.length) throw new Error('Conversion would discard configuration')
    const parsed: unknown = parse(result.text, { maxAliasCount })
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      Array.isArray(parsed) ||
      !Array.isArray((parsed as Record<string, unknown>).proxies) ||
      !(parsed as { proxies: unknown[] }).proxies.length
    )
      throw new Error('Subscription contains no proxies')
    return { data: result.text, converted: true }
  }
  const parsed: unknown = parse(input, { maxAliasCount })
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
    throw new Error('Subscription is not a supported configuration')
  const obj = parsed as Record<string, unknown>
  if (
    !obj.proxies &&
    !obj['proxy-providers'] &&
    !(Array.isArray(obj['proxy-groups']) && obj['proxy-groups'].length)
  )
    throw new Error('Subscription is missing proxies, providers or proxy groups')
  return { data: input, converted: false }
}
