import { parse, stringify } from '../utils/yaml'
import { LOCAL_BUILTIN_OUTBOUNDS } from '../../shared/local-config'
import { reconcileProxyCatalog } from './proxy-catalog'

type NameState = {
  key: string
  names: Record<string, string>
  sticky?: string[]
  deduplicateAliases?: boolean
}

/** Give node-only source entries stable, distinct runtime names without editing the source. */
export function normalizeSourceNodeNames(
  content: string,
  state: NameState,
  maxAliasCount?: number
): { content: string; state: NameState } {
  let parsed: unknown
  try {
    parsed = parse(content, { maxAliasCount })
  } catch {
    return { content, state }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { content, state }
  const config = parsed as Record<string, unknown>
  if (!Array.isArray(config.proxies)) return { content, state }
  const nodes = config.proxies as unknown[]
  if (
    nodes.some(
      (node) =>
        !node ||
        typeof node !== 'object' ||
        Array.isArray(node) ||
        typeof (node as Record<string, unknown>).name !== 'string'
    )
  )
    return { content, state }
  const raw = nodes as Array<Record<string, unknown>>
  const catalog = reconcileProxyCatalog({ sources: {}, locations: {}, identityKey: state.key }, [
    { id: 'source', name: 'source', status: 'success', nodes: raw }
  ])
  const ids = new Map<number, string>()
  const identityCounts = new Map<string, number>()
  for (const proxy of catalog.proxies) {
    const labels = new Set(proxy.origins.map((origin) => origin.originalName))
    identityCounts.set(proxy.id, labels.size)
    for (const origin of proxy.origins) ids.set(origin.sourceIndex, proxy.id)
  }
  if (ids.size !== raw.length) return { content, state }
  const deduplicateAliases =
    state.deduplicateAliases === true && Object.keys(config).every((key) => key === 'proxies')
  const nextState = { ...state, deduplicateAliases }
  const entries = raw.map((node, index) => {
    const id = ids.get(index) as string
    const label = String(node.name)
    return {
      node,
      label,
      id: deduplicateAliases || identityCounts.get(id) === 1 ? id : `${id}\u0000${label}`
    }
  })
  const unique = new Map<string, (typeof entries)[number]>()
  for (const entry of entries) if (!unique.has(entry.id)) unique.set(entry.id, entry)
  const identitiesByLabel = new Map<string, Set<string>>()
  for (const entry of entries) {
    const identities = identitiesByLabel.get(entry.label) || new Set<string>()
    identities.add(entry.id)
    identitiesByLabel.set(entry.label, identities)
  }
  const duplicates = new Set(
    [...identitiesByLabel].filter(([, identities]) => identities.size > 1).map(([label]) => label)
  )
  const previousSticky = new Set(state.sticky || [])
  const reserved = new Set<string>([...LOCAL_BUILTIN_OUTBOUNDS, 'GLOBAL'])
  if (Array.isArray(config['proxy-groups']))
    for (const group of config['proxy-groups'])
      if (group && typeof group === 'object' && typeof group.name === 'string')
        reserved.add(group.name)
  if (
    config['proxy-providers'] &&
    typeof config['proxy-providers'] === 'object' &&
    !Array.isArray(config['proxy-providers'])
  )
    for (const provider of Object.values(config['proxy-providers']))
      if (
        provider &&
        typeof provider === 'object' &&
        !Array.isArray(provider) &&
        Array.isArray(provider.payload)
      )
        for (const node of provider.payload)
          if (node && typeof node === 'object' && typeof node.name === 'string')
            reserved.add(node.name)
  const stickyIds = new Set(
    [...unique.values()]
      .filter(
        (entry) =>
          previousSticky.has(entry.id) ||
          duplicates.has(entry.label) ||
          (deduplicateAliases && (identityCounts.get(entry.id) || 0) > 1)
      )
      .map((entry) => entry.id)
  )
  const used = new Set<string>()
  const names: Record<string, string> = {}
  for (const entry of unique.values()) {
    const previous = state.names[entry.id]
    if (stickyIds.has(entry.id) && previous && previous !== entry.label && reserved.has(previous))
      throw new Error('ambiguous proxy names cannot be renamed without changing references')
    if (
      stickyIds.has(entry.id) &&
      typeof previous === 'string' &&
      previous &&
      !used.has(previous)
    ) {
      names[entry.id] = previous
      used.add(previous)
    }
  }
  for (const entry of unique.values()) {
    if (!names[entry.id] && !duplicates.has(entry.label) && !used.has(entry.label)) {
      names[entry.id] = entry.label
      used.add(entry.label)
    }
  }
  for (const entry of unique.values()) {
    if (names[entry.id]) continue
    let name = entry.label
    for (let suffix = 2; used.has(name) || (name !== entry.label && reserved.has(name)); suffix++)
      name = `${entry.label} (${suffix})`
    names[entry.id] = name
    used.add(name)
    if (name !== entry.label) stickyIds.add(entry.id)
  }
  const sticky = [...stickyIds]
  const renamed = [...unique.values()].map((entry) => ({ ...entry.node, name: names[entry.id] }))
  let referencesChanged = false
  for (const node of renamed) {
    const reference = node['dialer-proxy']
    if (typeof reference !== 'string') continue
    const identities = identitiesByLabel.get(reference)
    if (!identities) continue
    if (identities.size !== 1)
      throw new Error('ambiguous proxy names cannot be renamed without changing references')
    const id = [...identities][0]
    if (names[id] !== reference) {
      node['dialer-proxy'] = names[id]
      referencesChanged = true
    }
  }
  const changed =
    referencesChanged ||
    renamed.length !== raw.length ||
    renamed.some((node, index) => node.name !== raw[index].name)
  if (!changed) return { content, state: { ...nextState, names, sticky } }
  const lostOriginalNames = [...identitiesByLabel].some(
    ([label, identities]) => ![...identities].some((id) => names[id] === label)
  )
  if (
    (lostOriginalNames && Object.keys(config).some((key) => key !== 'proxies')) ||
    raw.some(
      (node) => typeof node['dialer-proxy'] === 'string' && duplicates.has(node['dialer-proxy'])
    )
  )
    throw new Error('ambiguous proxy names cannot be renamed without changing references')
  return {
    content: stringify({ ...config, proxies: renamed }),
    state: { ...nextState, names, sticky }
  }
}
