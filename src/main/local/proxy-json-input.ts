import { LOCAL_NODE_COMMON_FIELDS } from '../../shared/local-node/common'
import { LOCAL_NODE_PROTOCOLS } from '../../shared/local-node/protocols'
import type { LocalNodeField } from '../../shared/local-node/types'
import { hasProxyEndpoint } from './proxy-catalog'

/** Validate JSON node fields before treating them as Mihomo configuration. */
export function validateNativeJsonNodes(values: unknown[]): void {
  function fail(): never {
    throw new Error('Source cannot preserve the supplied proxies')
  }
  const check = (
    value: Record<string, unknown>,
    fields: readonly LocalNodeField[],
    root = false
  ): void => {
    const definitions = new Map(fields.map((field) => [field.key, field]))
    for (const [key, child] of Object.entries(value)) {
      if (root && (key === 'type' || key.startsWith('_sub'))) continue
      const field = definitions.get(key)
      if (!field) {
        if (root && key === 'skip-cert-verify' && child === false) continue
        if (
          root &&
          value.type === 'vless' &&
          ((key === 'cipher' && child === 'auto') || (key === 'alterId' && child === 0))
        )
          continue
        if (root && value.type === 'hysteria2' && key === 'udp' && child === true) continue
        if (root && value.type === 'trojan' && key === 'tls' && child === true) continue
        fail()
      }
      const nested =
        field.children || (field.variantKey && field.variants?.[String(value[field.variantKey])])
      if (nested && child !== undefined) {
        if (!child || typeof child !== 'object' || Array.isArray(child)) fail()
        check(child as Record<string, unknown>, nested)
      } else if (field.variants && child !== undefined) fail()
    }
  }
  for (const item of values) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) fail()
    const node = item as Record<string, unknown>
    const protocol = typeof node.type === 'string' ? LOCAL_NODE_PROTOCOLS[node.type] : undefined
    if (!protocol) fail()
    check(node, [...protocol.fields, ...LOCAL_NODE_COMMON_FIELDS], true)
  }
}

/** Pass JSON proxy objects as data to the converter's native output generator. */
export function prepareJsonProxyInput(
  input: string
):
  | { content: string; process: Array<{ type: string; args: { mode: string; content: string } }> }
  | undefined {
  let value: unknown
  try {
    value = JSON.parse(input)
  } catch {
    return undefined
  }
  if (!Array.isArray(value)) return undefined
  if (
    !value.length ||
    value.some((node) => {
      if (!node || typeof node !== 'object' || Array.isArray(node)) return true
      const proxy = node as Record<string, unknown>
      return (
        Object.hasOwn(proxy, 'id') ||
        typeof proxy.name !== 'string' ||
        !proxy.name ||
        typeof proxy.type !== 'string' ||
        !proxy.type ||
        typeof proxy.server !== 'string' ||
        !proxy.server ||
        !hasProxyEndpoint(proxy) ||
        (proxy.port !== undefined &&
          proxy.port !== 0 &&
          (!Number.isInteger(proxy.port) || Number(proxy.port) < 1 || Number(proxy.port) > 65535))
      )
    })
  )
    throw new Error('Unsupported JSON proxy list')
  // The script is fixed; user data is encoded and parsed as JSON, never executed as code.
  const nodes = value.map((node: Record<string, unknown>) =>
    ['ss', 'vmess', 'vless', 'trojan', 'socks5'].includes(String(node.type)) &&
    node.udp === undefined
      ? { ...node, udp: false }
      : node
  )
  const data = Buffer.from(JSON.stringify(nodes), 'utf8').toString('base64')
  return {
    content: 'ss://YWVzLTEyOC1nY206cGxhY2Vob2xkZXI=@example.invalid:443#placeholder',
    process: [
      {
        type: 'Script Operator',
        args: {
          mode: 'script',
          content: `function operator() { return JSON.parse(Buffer.from("${data}", "base64").toString("utf8")) }`
        }
      }
    ]
  }
}
