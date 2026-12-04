import { createHash } from 'node:crypto'
import { LOCAL_BUILTIN_OUTBOUNDS } from '../../shared/local-config'
import { reconcileProxyCatalog, resolvedChainFingerprint } from './proxy-catalog'
import { readInlineProxyProviders } from './inline-providers'

type Node = Record<string, unknown>
export type RuntimeSourceProxy = {
  id: string
  name: string
  definition: Node
  aliases?: string[]
  dialerId?: string
  dependencies?: Node[]
}

/** Add source nodes without changing existing routes, choices, or automatic groups. */
export function mergeAdditionalProxySources<T extends Record<string, unknown>>(
  input: T,
  additional: readonly RuntimeSourceProxy[]
): T {
  const result = structuredClone(input)
  const existing = Array.isArray(result.proxies) ? (result.proxies as Node[]) : []
  const rawProviders = result['proxy-providers']
  const providerEntries =
    rawProviders && typeof rawProviders === 'object' && !Array.isArray(rawProviders)
      ? Object.entries(rawProviders).flatMap(([name, provider]) =>
          readInlineProxyProviders({ [name]: provider }).nodes.map((node) => ({ name, node }))
        )
      : []
  const nameCounts = new Map<string, number>()
  for (const node of [...existing, ...providerEntries.map((entry) => entry.node)])
    if (typeof node.name === 'string')
      nameCounts.set(node.name, (nameCounts.get(node.name) || 0) + 1)
  const uniqueProviders = providerEntries.filter(
    ({ node }) => typeof node.name === 'string' && nameCounts.get(node.name) === 1
  )
  const providerByNode = new Map(uniqueProviders.map(({ name, node }) => [String(node.name), name]))
  const existingNodes = [...existing, ...uniqueProviders.map((entry) => entry.node)]
  const groups = Array.isArray(result['proxy-groups']) ? (result['proxy-groups'] as Node[]) : []
  const ids = new Set<string>()
  for (const proxy of additional) {
    if (!proxy.id || ids.has(proxy.id)) throw new Error('Duplicate source proxy identity')
    ids.add(proxy.id)
  }
  const reconciled = reconcileProxyCatalog(
    { sources: {}, locations: {}, identityKey: '0'.repeat(64) },
    [
      { id: 'base', name: 'base', status: 'success', nodes: existingNodes },
      {
        id: 'extra',
        name: 'extra',
        status: 'success',
        nodes: additional.map((proxy) => ({ ...proxy.definition, name: proxy.id }))
      }
    ]
  )
  const identityByExtra = new Map<string, (typeof reconciled.proxies)[number]>()
  for (const proxy of reconciled.proxies)
    for (const origin of proxy.origins)
      if (origin.sourceId === 'extra') identityByExtra.set(origin.originalName, proxy)
  const staticDependencies = new Set(
    additional.flatMap((entry) => {
      const identity = entry.dialerId ? identityByExtra.get(entry.dialerId) : undefined
      return identity ? [identity.id] : []
    })
  )

  const identityKey = '0'.repeat(64)
  const baseChains = new Map<string, string>()
  existingNodes.forEach((node, index) => {
    const fingerprint = resolvedChainFingerprint(identityKey, existingNodes, index)
    if (fingerprint && typeof node.name === 'string' && !baseChains.has(fingerprint))
      baseChains.set(fingerprint, node.name)
  })

  const occupied = new Set<string>([...LOCAL_BUILTIN_OUTBOUNDS, 'GLOBAL'])
  for (const value of [...existing, ...providerEntries.map((entry) => entry.node), ...groups])
    if (typeof value?.name === 'string') occupied.add(value.name)
  const chosenByIdentity = new Map<string, string>()
  const chosenByExtra = new Map<string, string>()
  const added: Node[] = []
  const addedEntries = new Map<Node, RuntimeSourceProxy>()
  const references = new Map<string, Set<string>>()
  const addReference = (name: string, target: string): void => {
    const matches = references.get(name) || new Set<string>()
    matches.add(target)
    references.set(name, matches)
  }
  for (const value of [...existingNodes, ...groups])
    if (typeof value?.name === 'string') addReference(value.name, value.name)
  for (const builtin of LOCAL_BUILTIN_OUTBOUNDS) addReference(builtin, builtin)

  for (const entry of additional) {
    const identity = identityByExtra.get(entry.id)
    if (!identity) throw new Error('Proxy identity changed during source merge')
    let name = chosenByIdentity.get(identity.id)
    if (!name) {
      const chain = entry.dependencies?.length
        ? resolvedChainFingerprint(identityKey, [entry.definition, ...entry.dependencies], 0)
        : undefined
      name =
        (chain && baseChains.get(chain)) ||
        identity.origins.find((origin) => origin.sourceId === 'base')?.originalName
      if (name && providerByNode.has(name) && staticDependencies.has(identity.id)) name = undefined
      if (!name) {
        const preferred = entry.name.trim() || 'Unnamed proxy'
        name = preferred
        if (occupied.has(name)) {
          const suffix = createHash('sha256').update(entry.id).digest('hex').slice(0, 8)
          name = `${preferred} (${suffix})`
          let number = 2
          while (occupied.has(name)) name = `${preferred} (${suffix}-${number++})`
        }
        occupied.add(name)
        const node = { ...entry.definition, name }
        added.push(node)
        addedEntries.set(node, entry)
      }
      chosenByIdentity.set(identity.id, name)
    }
    chosenByExtra.set(entry.id, name)
    if (typeof entry.definition.name === 'string') addReference(entry.definition.name, name)
    for (const alias of entry.aliases || []) addReference(alias, name)
  }
  for (const proxy of added) {
    const dialer = proxy['dialer-proxy']
    if (typeof dialer !== 'string' || !dialer) continue
    const dialerId = addedEntries.get(proxy)?.dialerId
    if (dialerId) {
      const chosen = chosenByExtra.get(dialerId)
      if (!chosen) throw new Error('A proxy reference cannot be preserved')
      proxy['dialer-proxy'] = chosen
      continue
    }
    const targets = references.get(dialer)
    if (!targets || targets.size !== 1) throw new Error('A proxy reference cannot be preserved')
    proxy['dialer-proxy'] = [...targets][0]
  }
  const choices = [
    ...new Set(
      additional.map((entry) => {
        const name = chosenByExtra.get(entry.id)
        if (!name) throw new Error('Proxy identity changed during source merge')
        return name
      })
    )
  ]
  for (const group of groups) {
    if (group.type !== 'select') continue
    if (group.proxies !== undefined && !Array.isArray(group.proxies))
      throw new Error('Invalid proxy group members')
    const providers = choices.flatMap((name) => {
      const provider = providerByNode.get(name)
      return provider ? [provider] : []
    })
    if (providers.length) {
      if (group.use !== undefined && !Array.isArray(group.use))
        throw new Error('Invalid proxy group providers')
      group.use = [...new Set([...(group.use || []), ...providers])]
    }
    group.proxies = [
      ...new Set([...(group.proxies || []), ...choices.filter((name) => !providerByNode.has(name))])
    ]
  }
  if (added.length) (result as Record<string, unknown>).proxies = [...existing, ...added]
  return result
}
