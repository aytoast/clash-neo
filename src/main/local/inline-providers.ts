type Node = Record<string, unknown>

export function isPlainProviderFilter(value: unknown): value is string {
  return typeof value === 'string' && !/[\\^$.*+?()[\]{}|]/.test(value)
}

const overrideTypes: Record<string, 'boolean' | 'string' | 'integer'> = {
  tfo: 'boolean',
  mptcp: 'boolean',
  udp: 'boolean',
  'udp-over-tcp': 'boolean',
  'skip-cert-verify': 'boolean',
  up: 'string',
  down: 'string',
  'name-cert-verify': 'string',
  'interface-name': 'string',
  'ip-version': 'string',
  'additional-prefix': 'string',
  'additional-suffix': 'string',
  'routing-mark': 'integer'
}

export function isPlainProviderOverride(value: unknown): value is Node {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  return Object.entries(value).every(([key, item]) => {
    if (key === 'dialer-proxy') return item == null || item === 'DIRECT'
    const expected = overrideTypes[key]
    if (!expected) return false
    if (item === undefined || item === null) return true
    return expected === 'integer' ? Number.isSafeInteger(item) : typeof item === expected
  })
}

/** Resolve inline provider payloads when their settings can be applied without guessing. */
export function readInlineProxyProviders(value: unknown): { nodes: Node[]; complete: boolean } {
  if (value === undefined) return { nodes: [], complete: true }
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return { nodes: [], complete: false }
  const nodes: Node[] = []
  let complete = true
  for (const candidate of Object.values(value)) {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
      complete = false
      continue
    }
    const provider = candidate as Node
    const safe = Object.entries(provider).every(([key, option]) => {
      if (key === 'exclude-type') return typeof option === 'string' && /^[\x20-\x7e]*$/.test(option)
      if (key === 'filter' || key === 'exclude-filter') return isPlainProviderFilter(option)
      if (
        ['type', 'payload', 'health-check', 'header', 'size-limit', 'path', 'proxy'].includes(key)
      )
        return true
      return key === 'override' && (option == null || isPlainProviderOverride(option))
    })
    if (
      provider.type !== 'inline' ||
      !safe ||
      !Array.isArray(provider.payload) ||
      provider.payload.some((node) => !node || typeof node !== 'object' || Array.isArray(node))
    ) {
      complete = false
      continue
    }
    const excluded = new Set(
      typeof provider['exclude-type'] === 'string' && provider['exclude-type']
        ? provider['exclude-type'].toLowerCase().split('|')
        : []
    )
    const names = new Set<string>()
    const countBefore = nodes.length
    const filters = typeof provider.filter === 'string' ? provider.filter.split('`') : ['']
    const excludeFilters =
      typeof provider['exclude-filter'] === 'string' && provider['exclude-filter']
        ? provider['exclude-filter'].split('`')
        : []
    for (const filter of filters) {
      for (const node of provider.payload as Node[]) {
        if (typeof node.name !== 'string' || names.has(node.name)) continue
        if (
          excluded.size &&
          (typeof node.type !== 'string' || excluded.has(node.type.toLowerCase()))
        )
          continue
        if (excludeFilters.some((pattern) => (node.name as string).includes(pattern))) continue
        if (!(node.name as string).includes(filter)) continue
        names.add(node.name)
        if (provider.override && isPlainProviderOverride(provider.override)) {
          const transformed = { ...node }
          for (const [key, value] of Object.entries(provider.override)) {
            if (key === 'additional-prefix' || key === 'additional-suffix' || value == null)
              continue
            transformed[key] = value
          }
          transformed.name = `${provider.override['additional-prefix'] ?? ''}${node.name}${provider.override['additional-suffix'] ?? ''}`
          nodes.push(transformed)
        } else nodes.push(node)
      }
    }
    if (nodes.length === countBefore) complete = false
  }
  return { nodes, complete }
}
