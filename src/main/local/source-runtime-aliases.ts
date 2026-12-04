import { isDeepStrictEqual } from 'node:util'
import {
  LOCAL_BUILTIN_OUTBOUNDS,
  type LocalDraft,
  type LocalObject
} from '../../shared/local-config'
import { parse, stringify } from '../utils/yaml'
import { canonicalProxyDefinition, reconcileProxyCatalog } from './proxy-catalog'

const previousRuntime = Symbol('previous local runtime')
type RuntimeDraft = LocalDraft & { [previousRuntime]?: LocalObject }

export function withPreviousLocalRuntime(draft: LocalDraft, previous: LocalObject): LocalDraft {
  Object.defineProperty(draft, previousRuntime, { value: previous, enumerable: false })
  return draft
}

function references(value: unknown, names: Set<string>): boolean {
  if (typeof value === 'string')
    return names.has(value) || value.split(',').some((part) => names.has(part.trim()))
  if (Array.isArray(value)) return value.some((item) => references(item, names))
  if (value && typeof value === 'object')
    return Object.entries(value).some(([key, item]) => names.has(key) || references(item, names))
  return false
}

/** Collapse source aliases only when existing runtime choices and other references remain intact. */
export function reconcileLocalRuntimeAliases(input: LocalDraft): LocalDraft {
  const previous = (input as RuntimeDraft)[previousRuntime]
  if (!previous || !Array.isArray(previous.proxies)) return input
  const sources = input.sources.filter((source) => source.mode === 'extract')
  if (
    !sources.length ||
    sources.some(
      (source) =>
        source.id === '@previous' ||
        typeof source.prefix !== 'string' ||
        !Array.isArray(source.proxies)
    ) ||
    new Set(sources.map((source) => source.id)).size !== sources.length ||
    sources.some((source) => source.proxies.some((node) => !node || typeof node.name !== 'string'))
  )
    return input
  let groups: LocalObject[]
  try {
    const parsed = parse(input.modules['proxy-groups'])
    if (!Array.isArray(parsed)) return input
    groups = parsed
    if (groups.some((group) => group?.filter || group?.['exclude-filter'])) return input
  } catch {
    return input
  }
  const runtimeNodes = (source: (typeof sources)[number]): LocalObject[] => {
    const ownNames = new Set(source.proxies.map((node) => node.name))
    return source.proxies.map((node) => {
      const dialer = node['dialer-proxy']
      return {
        ...node,
        name: `${source.prefix}${node.name}`,
        ...(typeof dialer === 'string' && ownNames.has(dialer)
          ? { 'dialer-proxy': `${source.prefix}${dialer}` }
          : {})
      }
    })
  }
  const updates = sources.map((source) => ({
    id: source.id,
    name: source.name,
    status: 'success' as const,
    nodes: runtimeNodes(source)
  }))
  const catalog = reconcileProxyCatalog(
    { sources: {}, locations: {}, identityKey: '0'.repeat(64) },
    [
      {
        id: '@previous',
        name: 'previous',
        status: 'success',
        nodes: previous.proxies as LocalObject[]
      },
      ...updates
    ]
  )
  const ownerByName = new Map<string, Set<string>>()
  for (const proxy of catalog.proxies)
    for (const origin of proxy.origins) {
      const owners = ownerByName.get(origin.originalName) || new Set<string>()
      owners.add(proxy.id)
      ownerByName.set(origin.originalName, owners)
    }
  const reserved = new Set<string>([...LOCAL_BUILTIN_OUTBOUNDS, 'GLOBAL'])
  for (const group of groups) if (typeof group?.name === 'string') reserved.add(group.name)
  let otherModules: unknown[]
  let otherGroupFields: unknown[]
  try {
    const base = parse(input.modules.proxies)
    if (!Array.isArray(base)) return input
    for (const node of base) if (typeof node?.name === 'string') reserved.add(node.name)
    otherModules = Object.entries(input.modules)
      .filter(([key]) => key !== 'proxy-groups')
      .map(([, value]) => parse(value))
    otherGroupFields = groups.map((group) =>
      Object.fromEntries(Object.entries(group).filter(([key]) => key !== 'proxies'))
    )
  } catch {
    return input
  }
  const aliases = new Map<string, string>()
  for (const proxy of catalog.proxies) {
    const origins = proxy.origins.filter((origin) => origin.sourceId !== '@previous')
    if (!origins.length) continue
    const prior = [
      ...new Set(
        proxy.origins
          .filter((origin) => origin.sourceId === '@previous')
          .map((origin) => origin.originalName)
      )
    ]
    if (prior.length > 1) continue
    const canonical = prior[0] || origins[0].originalName
    const names = new Set(origins.map((origin) => origin.originalName))
    if (!canonical || [...names].every((name) => name === canonical)) continue
    if (
      [canonical, ...names].some(
        (name) => reserved.has(name) || (ownerByName.get(name)?.size || 0) > 1
      )
    )
      continue
    const removedNames = new Set([...names].filter((name) => name !== canonical))
    if (
      references(input.preserved, removedNames) ||
      input.sources.some(
        (source) => source.mode !== 'extract' && references(source.proxies, removedNames)
      ) ||
      sources.some((source) =>
        source.proxies.some((node) =>
          references(
            Object.fromEntries(
              Object.entries(node).filter(
                ([key, value]) =>
                  key !== 'name' && !(key === 'dialer-proxy' && typeof value === 'string')
              )
            ),
            removedNames
          )
        )
      ) ||
      otherModules.some((value) => references(value, removedNames)) ||
      otherGroupFields.some((value) => references(value, removedNames))
    )
      continue
    for (const name of removedNames) aliases.set(name, canonical)
  }
  // A chain can collapse only if its dialer aliases also produce identical definitions.
  // Recheck until removing one unsafe alias no longer affects dependent chains.
  let changed = true
  while (changed) {
    changed = false
    const definitions = new Map<string, LocalObject>()
    const conflicts = new Set<string>()
    for (const source of sources) {
      for (const node of runtimeNodes(source)) {
        const name = aliases.get(String(node.name)) || String(node.name)
        const dialer = node['dialer-proxy']
        const rewritten = {
          ...node,
          name,
          ...(typeof dialer === 'string' && aliases.has(dialer)
            ? { 'dialer-proxy': aliases.get(dialer) }
            : {})
        }
        const existing = definitions.get(name)
        if (
          existing &&
          !isDeepStrictEqual(
            canonicalProxyDefinition(existing),
            canonicalProxyDefinition(rewritten)
          )
        )
          conflicts.add(name)
        else definitions.set(name, rewritten)
      }
    }
    for (const [alias, canonical] of aliases) {
      if (conflicts.has(canonical)) {
        aliases.delete(alias)
        changed = true
      }
    }
  }
  if (!aliases.size) return input
  const nextSources = input.sources.map((source) => {
    if (source.mode !== 'extract') return source
    const nodes = runtimeNodes(source)
    if (
      !nodes.some(
        (node) => aliases.has(String(node.name)) || aliases.has(String(node['dialer-proxy']))
      )
    )
      return source
    return {
      ...source,
      prefix: '',
      proxies: nodes.map((node) => {
        const name = String(node.name)
        const dialer = node['dialer-proxy']
        return {
          ...node,
          name: aliases.get(name) || name,
          ...(typeof dialer === 'string' && aliases.has(dialer)
            ? { 'dialer-proxy': aliases.get(dialer) }
            : {})
        }
      })
    }
  })
  for (const group of groups)
    if (Array.isArray(group.proxies))
      group.proxies = [
        ...new Set(
          group.proxies.map((name) => (typeof name === 'string' ? aliases.get(name) || name : name))
        )
      ]
  return {
    ...input,
    sources: nextSources,
    modules: { ...input.modules, 'proxy-groups': stringify(groups) }
  }
}
