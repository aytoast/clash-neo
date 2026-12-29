import { createHmac, randomBytes } from 'crypto'

type Node = Record<string, unknown>
export type ProxyLocation = { country: string; checkedAt: number }
export type CatalogSource = { name: string; nodes: Node[]; error?: string }
export type CatalogState = {
  sources: Record<string, CatalogSource>
  locations: Record<string, ProxyLocation>
  names?: Record<string, string>
  identityKey?: string
}
export type SourceUpdate =
  | { id: string; name: string; status: 'success'; nodes: Node[] }
  | { id: string; name: string; status: 'failure'; error: string }
  | { id: string; status: 'removed' }
export type CatalogProxy = {
  id: string
  name: string
  definition: Node
  origins: Array<{
    sourceId: string
    sourceName: string
    originalName: string
    sourceIndex: number
  }>
  location?: ProxyLocation
}

export { stable as stableProxyKey }

function stable(value: unknown): string {
  if (value === null || typeof value === 'string' || typeof value === 'boolean')
    return JSON.stringify(value)
  if (typeof value === 'number' && Number.isFinite(value)) return JSON.stringify(value)
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']'
  if (
    value &&
    typeof value === 'object' &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
  ) {
    const object = value as Record<string, unknown>
    return (
      '{' +
      Object.keys(object)
        .sort()
        .map((key) => JSON.stringify(key) + ':' + stable(object[key]))
        .join(',') +
      '}'
    )
  }
  throw new Error('Unsupported proxy value')
}

function idFor(key: string, value: string): string {
  return 'proxy-' + createHmac('sha256', Buffer.from(key, 'hex')).update(value).digest('hex')
}
function displayName(value: unknown): string {
  const cleaned =
    typeof value === 'string'
      ? value
          .replace(/(?:\[|【)\s*(?:推广|广告|优惠|促销|promo|advertisement)\s*(?:\]|】)/gi, ' ')
          .replace(/\p{Cc}/gu, ' ')
          .replace(/\s+/g, ' ')
          .trim()
      : ''
  return cleaned || 'Unnamed proxy'
}

function hoppingPorts(node: Node): string | undefined {
  if (node.type !== 'hysteria2' || typeof node.ports !== 'string') return undefined
  const segments = node.ports.split(/[,/]/)
  if (!segments.length || segments.length > 28) return undefined
  const normalized: string[] = []
  for (const segment of segments) {
    const match = /^\s*(\d+)(?:\s*-\s*(\d+))?\s*$/.exec(segment)
    if (!match) return undefined
    const values = [Number(match[1]), Number(match[2] ?? match[1])]
    if (values.some((port) => !Number.isInteger(port) || port < 1 || port > 65535)) return undefined
    const first = Math.min(...values),
      last = Math.max(...values)
    normalized.push(first === last ? String(first) : `${first}-${last}`)
  }
  return normalized.join('/')
}

/** Hysteria2 accepts hopping ports without a separate port field. */
export function hasProxyEndpoint(node: Node): boolean {
  if (
    typeof node.type !== 'string' ||
    !node.type ||
    typeof node.server !== 'string' ||
    !node.server
  )
    return false
  return (['string', 'number'].includes(typeof node.port) && !!node.port) || !!hoppingPorts(node)
}

export function canonicalProxyDefinition(connection: Node): Node {
  const result = { ...connection }
  if (
    ['ss', 'vmess', 'vless', 'trojan', 'socks5'].includes(String(result.type)) &&
    result.udp === false
  )
    delete result.udp
  if (result.type === 'vless') {
    if (result.cipher === 'auto') delete result.cipher
    if (result.alterId === 0) delete result.alterId
    if (result['packet-encoding'] === 'xudp' || result['packet-encoding'] === '')
      delete result['packet-encoding']
  }
  if (result.type === 'vmess') {
    if (result.alterId === 0) delete result.alterId
    if (result['packet-encoding'] === '') delete result['packet-encoding']
  }
  if (result.type === 'trojan' && result.tls === true) delete result.tls
  if (result.type === 'socks5') {
    if (result.tls === false) delete result.tls
    if (result['skip-cert-verify'] === false) delete result['skip-cert-verify']
  }
  if (result.type === 'hysteria2') {
    if (result.udp === true) delete result.udp
    if (result['skip-cert-verify'] === false) delete result['skip-cert-verify']
    for (const field of ['up', 'down']) {
      const value = result[field]
      const match = typeof value === 'string' ? /^(\d+)(?:\s*Mbps)?$/.exec(value) : null
      if (match && Number.isSafeInteger(Number(match[1])) && Number(match[1]) <= 1_000_000)
        result[field] = Number(match[1])
    }
  }
  const ports = hoppingPorts(connection)
  if (!ports) return result
  const rawPort = connection.port
  if (
    rawPort !== undefined &&
    rawPort !== 0 &&
    !(
      typeof rawPort === 'number' &&
      Number.isInteger(rawPort) &&
      rawPort > 0 &&
      rawPort <= 65535
    ) &&
    !(typeof rawPort === 'string' && /^\d+$/.test(rawPort) && Number(rawPort) <= 65535)
  )
    return result
  result.ports = ports
  delete result.port
  const interval = result['hop-interval']
  if (interval !== undefined && (typeof interval === 'string' || typeof interval === 'number')) {
    const match = /^\s*(\d+)(?:\s*-\s*(\d+))?\s*$/.exec(String(interval))
    if (match) {
      const values = [Number(match[1]), Number(match[2] ?? match[1])]
      if (values.every((value) => Number.isSafeInteger(value) && value <= 1_000_000)) {
        const lowest = Math.min(...values),
          highest = Math.max(...values)
        const minimum = lowest === 0 ? 30 : Math.max(5, lowest)
        const maximum = Math.max(minimum, highest)
        if (minimum === 30 && maximum === 30) delete result['hop-interval']
        else result['hop-interval'] = minimum === maximum ? minimum : `${minimum}-${maximum}`
      }
    }
  }
  return result
}

/** Resolve only unambiguous node-to-node dialer references in the original source. */
export function resolveProxyDependencies(
  nodes: readonly Node[],
  index: number
): Node[] | undefined {
  const seen = new Set<number>([index])
  const dependencies: Node[] = []
  let current = nodes[index]
  while (current?.['dialer-proxy'] !== undefined) {
    const name = current['dialer-proxy']
    if (typeof name !== 'string' || !name) return undefined
    if (name === 'DIRECT') break
    const matches = nodes.flatMap((node, nodeIndex) => (node?.name === name ? [nodeIndex] : []))
    if (matches.length !== 1 || seen.has(matches[0])) return undefined
    seen.add(matches[0])
    current = nodes[matches[0]]
    dependencies.push(current)
  }
  return dependencies
}

/** Compare complete connection chains without depending on their display names. */
function chainFingerprint(
  key: string,
  nodes: readonly Node[],
  index: number,
  canonical: boolean
): string | undefined {
  const dependencies = resolveProxyDependencies(nodes, index)
  if (!dependencies) return undefined
  const chain = [nodes[index], ...dependencies]
  const directTerminal = chain[chain.length - 1]?.['dialer-proxy'] === 'DIRECT'
  if (!dependencies.length && !directTerminal) return undefined
  if (chain.some((node) => !node || !hasProxyEndpoint(node))) return undefined
  try {
    return idFor(
      key,
      'resolved-chain:' +
        stable(
          directTerminal
            ? {
                chain: chain.map(({ name: _name, 'dialer-proxy': _dialer, ...connection }) =>
                  canonical ? canonicalProxyDefinition(connection) : connection
                ),
                terminal: 'DIRECT'
              }
            : chain.map(({ name: _name, 'dialer-proxy': _dialer, ...connection }) =>
                canonical ? canonicalProxyDefinition(connection) : connection
              )
        )
    )
  } catch {
    return undefined
  }
}

export function resolvedChainFingerprint(
  key: string,
  nodes: readonly Node[],
  index: number
): string | undefined {
  return chainFingerprint(key, nodes, index, true)
}

/** Reconcile source snapshots without treating errors as deletions or exposing credentials in names. */
export function reconcileProxyCatalog(
  previous: CatalogState,
  updates: readonly SourceUpdate[]
): { state: CatalogState; proxies: CatalogProxy[] } {
  const identityKey =
    typeof previous.identityKey === 'string' && /^[a-f0-9]{64}$/i.test(previous.identityKey)
      ? previous.identityKey
      : randomBytes(32).toString('hex')
  const sources = structuredClone(previous.sources)
  for (const update of updates) {
    if (update.status === 'removed') delete sources[update.id]
    else if (update.status === 'failure') {
      const prior = sources[update.id]
      sources[update.id] = {
        name: prior?.name || update.name,
        nodes: prior?.nodes || [],
        error: update.error
      }
    } else sources[update.id] = { name: update.name, nodes: structuredClone(update.nodes) }
  }
  const proxies = new Map<string, CatalogProxy>()
  const legacyIds = new Map<string, string[]>()
  for (const [sourceId, source] of Object.entries(sources).sort(([a], [b]) => a.localeCompare(b))) {
    source.nodes.forEach((node, index) => {
      if (!node || typeof node !== 'object' || Array.isArray(node)) return
      const { name, ...connection } = node
      let id: string
      let candidateIds: string[] = []
      try {
        const dependencies = resolveProxyDependencies(source.nodes, index)
        const hasEndpoint = hasProxyEndpoint(connection)
        const fallbackId = idFor(
          identityKey,
          'incomplete:' + stable([sourceId, index, connection, dependencies ?? null])
        )
        const chained = hasEndpoint && resolvedChainFingerprint(identityKey, source.nodes, index)
        const oldId =
          hasEndpoint && !('dialer-proxy' in connection)
            ? idFor(identityKey, 'connection:' + stable(connection))
            : hasEndpoint
              ? chainFingerprint(identityKey, source.nodes, index, false)
              : undefined
        candidateIds = [fallbackId, ...(oldId ? [oldId] : [])]
        id =
          hasEndpoint && !('dialer-proxy' in connection)
            ? idFor(identityKey, 'connection:' + stable(canonicalProxyDefinition(connection)))
            : chained
              ? chained
              : fallbackId
      } catch {
        id = idFor(identityKey, 'unsupported:' + stable([sourceId, index]))
      }
      const origin = {
        sourceId,
        sourceName: source.name,
        originalName: typeof name === 'string' ? name : '',
        sourceIndex: index
      }
      const existing = proxies.get(id)
      for (const candidate of candidateIds) {
        if (candidate !== id && (previous.names?.[candidate] || previous.locations[candidate]))
          legacyIds.set(id, [...(legacyIds.get(id) || []), candidate])
      }
      const measured = candidateIds
        .map((candidate) => previous.locations[candidate])
        .filter((location): location is ProxyLocation => !!location)
        .sort((a, b) => b.checkedAt - a.checkedAt)[0]
      if (existing) {
        existing.origins.push(origin)
        if (measured && (!existing.location || measured.checkedAt > existing.location.checkedAt))
          existing.location = measured
      } else {
        const current = previous.locations[id]
        proxies.set(id, {
          id,
          name: '',
          definition: structuredClone(node),
          origins: [origin],
          location:
            measured && (!current || measured.checkedAt > current.checkedAt) ? measured : current
        })
      }
    })
  }
  const names: Record<string, string> = {}
  const used = new Set<string>()
  const entries = [...proxies.values()].sort((a, b) => a.id.localeCompare(b.id))
  for (const proxy of entries) {
    const old = previous.names?.[proxy.id]
    if (old && !used.has(old)) {
      names[proxy.id] = old
      used.add(old)
    }
  }
  for (const proxy of entries) {
    if (names[proxy.id]) continue
    const migrated = legacyIds
      .get(proxy.id)
      ?.map((id) => previous.names?.[id])
      .find((name) => name && !used.has(name))
    if (migrated) {
      names[proxy.id] = migrated
      used.add(migrated)
    }
  }
  for (const proxy of entries) {
    if (!names[proxy.id]) {
      const base = displayName(proxy.origins[0].originalName)
      let candidate = base,
        suffix = 2
      while (used.has(candidate)) candidate = `${base} (${suffix++})`
      names[proxy.id] = candidate
      used.add(candidate)
    }
    proxy.name = names[proxy.id]
  }
  const locations = Object.fromEntries(
    entries.flatMap((proxy) => (proxy.location ? [[proxy.id, proxy.location]] : []))
  )
  return { state: { sources, names, locations, identityKey }, proxies: entries }
}
