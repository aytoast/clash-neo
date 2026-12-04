import { mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { isLocalProfile } from '../../shared/local-config'
import type { UnifiedProxyCatalog } from '../../shared/proxy-catalog'
import { dataDir } from '../utils/dirs'
import { atomicWriteFile, WriteQueue } from '../utils/safeFile'
import { parse } from '../utils/yaml'
import {
  reconcileProxyCatalog,
  hasProxyEndpoint,
  resolveProxyDependencies,
  resolvedChainFingerprint,
  type CatalogState,
  type ProxyLocation,
  type SourceUpdate
} from './proxy-catalog'
import { groupByMeasuredLocation } from './proxy-locations'
import {
  isPlainProviderFilter,
  isPlainProviderOverride,
  readInlineProxyProviders
} from './inline-providers'

type Status = 'ready' | 'partial' | 'error'
const queue = new WriteQueue()
let cacheDirectory = ''
const lastSuccessful = new Map<string, { name: string; nodes: Record<string, unknown>[] }>()
const cacheSignatures = new Map<string, string>()
const probeTargets = new Map<
  string,
  { definition: Record<string, unknown>; dependencies?: Record<string, unknown>[] }
>()
const locationFailures = new Set<string>()

/** Build a sanitized index from existing snapshots without modifying any source or engine state. */
export async function getUnifiedProxyCatalog(): Promise<UnifiedProxyCatalog> {
  return queue.run(async () => {
    if (cacheDirectory !== dataDir()) {
      lastSuccessful.clear()
      cacheSignatures.clear()
      probeTargets.clear()
      locationFailures.clear()
      cacheDirectory = dataDir()
    }
    const [{ getLocalState }, { getProfileConfig, getProfileItem, getProfile }] = await Promise.all(
      [import('./store'), import('../config/profile')]
    )
    const local = await getLocalState()
    const config = await getProfileConfig()
    const active = await getProfileItem(config.current)
    const activeIsLocal = isLocalProfile(active)
    const sources = local.published.sources
    const updates: SourceUpdate[] = []
    const statuses: UnifiedProxyCatalog['sources'] = []
    const prefixes = new Map<string, string>()
    const identify = (id: string, signature: string): void => {
      if (cacheSignatures.get(id) !== signature) lastSuccessful.delete(id)
      cacheSignatures.set(id, signature)
    }
    identify('@base', `${config.current || ''}:${activeIsLocal ? 'local' : 'remote'}`)
    const fail = (id: string, name: string, snapshot?: Record<string, unknown>[]): void => {
      const saved =
        snapshot?.length &&
        snapshot.every((node) => node && typeof node === 'object' && !Array.isArray(node))
          ? { name, nodes: snapshot }
          : undefined
      const previous = lastSuccessful.get(id) || saved
      statuses.push({ id, name, status: 'error', ...(previous ? { usingSnapshot: true } : {}) })
      if (previous)
        updates.push({
          id,
          name: previous.name,
          status: 'success',
          nodes: structuredClone(previous.nodes)
        })
    }
    const add = (
      id: string,
      name: string,
      nodes: unknown,
      status: Status,
      snapshot?: Record<string, unknown>[]
    ): void => {
      if (!Array.isArray(nodes)) {
        fail(id, name, snapshot)
        return
      }
      if (
        (id !== '@base' && nodes.length === 0 && status !== 'partial') ||
        nodes.some((node) => !node || typeof node !== 'object' || Array.isArray(node))
      ) {
        fail(id, name, snapshot)
        return
      }
      const list = nodes.filter((node): node is Record<string, unknown> =>
        Boolean(node && typeof node === 'object' && !Array.isArray(node))
      )
      updates.push({ id, name, status: 'success', nodes: list })
      if (status === 'ready') lastSuccessful.set(id, { name, nodes: structuredClone(list) })
      statuses.push({ id, name, status })
    }
    if (activeIsLocal) {
      const nodes = parse(local.published.modules.proxies)
      const inline = readInlineProxyProviders(parse(local.published.modules['proxy-providers']))
      add(
        '@base',
        active?.name || 'Current',
        Array.isArray(nodes) ? [...nodes, ...inline.nodes] : nodes,
        inline.complete ? 'ready' : 'partial'
      )
    } else if (active && config.current) {
      try {
        const profile = await getProfile(config.current)
        const inline = readInlineProxyProviders(profile['proxy-providers'])
        add(
          '@base',
          active.name,
          [...(profile.proxies || []), ...inline.nodes],
          inline.complete ? 'ready' : 'partial'
        )
      } catch {
        fail('@base', active.name)
      }
    }
    for (const source of sources) {
      if (!source.id || source.id === '@base' || prefixes.has(source.id))
        throw new Error('Invalid source identifier')
      const unsafeOptions =
        source.mode !== 'extract' &&
        source.providerOptions &&
        Object.entries(source.providerOptions).some(([key, value]) => {
          if (['health-check', 'header', 'size-limit', 'path', 'proxy'].includes(key)) return false
          if (key === 'exclude-type')
            return typeof value !== 'string' || !/^[\x20-\x7e]*$/.test(value)
          if (key === 'filter' || key === 'exclude-filter')
            return value !== undefined && value !== null && !isPlainProviderFilter(value)
          if (key === 'override')
            return (
              value != null &&
              (!isPlainProviderOverride(value) || Object.hasOwn(value, 'additional-prefix'))
            )
          return value !== undefined && value !== null && value !== ''
        })
      identify(
        source.id,
        `${source.profileId || ''}:${source.mode}:${JSON.stringify(source.providerOptions || {})}`
      )
      prefixes.set(source.id, source.prefix || '')
      if (unsafeOptions) {
        statuses.push({ id: source.id, name: source.name, status: 'partial' })
        continue
      }
      try {
        const applySourceFilters = (
          nodes: Record<string, unknown>[]
        ): Record<string, unknown>[] => {
          if (source.mode === 'extract') return nodes
          const prefix = source.mode === 'inline' ? source.prefix : ''
          const filtered = readInlineProxyProviders({
            source: {
              type: 'inline',
              payload: nodes.map((node) =>
                typeof node?.name === 'string' ? { ...node, name: prefix + node.name } : node
              ),
              ...(source.providerOptions?.['exclude-type'] !== undefined
                ? { 'exclude-type': source.providerOptions['exclude-type'] }
                : {}),
              ...(source.providerOptions?.filter !== undefined
                ? { filter: source.providerOptions.filter }
                : {}),
              ...(source.providerOptions?.['exclude-filter'] !== undefined
                ? { 'exclude-filter': source.providerOptions['exclude-filter'] }
                : {}),
              ...(source.providerOptions?.override !== undefined
                ? { override: source.providerOptions.override }
                : {})
            }
          })
          return filtered.nodes.map((node) => ({
            ...node,
            name: typeof node.name === 'string' ? node.name.slice(prefix.length) : node.name
          }))
        }
        if (source.profileId) {
          const profile = await getProfile(source.profileId)
          const inline = readInlineProxyProviders(profile['proxy-providers'])
          const raw = [...(profile.proxies || []), ...inline.nodes]
          const excludedValue =
            source.mode !== 'extract' ? source.providerOptions?.['exclude-type'] : ''
          const excluded = new Set(
            typeof excludedValue === 'string' && excludedValue
              ? excludedValue.toLowerCase().split('|')
              : []
          )
          const names = new Map<string, Record<string, unknown>>()
          const conflicting = raw.some((node) => {
            if (!node || typeof node !== 'object' || typeof node.name !== 'string') return false
            if (
              excluded.size &&
              (typeof node.type !== 'string' || excluded.has(node.type.toLowerCase()))
            )
              return false
            const prior = names.get(node.name)
            if (!prior) names.set(node.name, node)
            return prior !== undefined && !isDeepStrictEqual(prior, node)
          })
          if (conflicting && source.mode !== 'extract') {
            statuses.push({ id: source.id, name: source.name, status: 'partial' })
            continue
          }
          add(
            source.id,
            source.name,
            applySourceFilters(raw),
            inline.complete ? 'ready' : 'partial',
            source.mode === 'extract' ? source.proxies : undefined
          )
        } else
          add(
            source.id,
            source.name,
            applySourceFilters(source.proxies),
            source.mode === 'http' ? 'partial' : 'ready'
          )
      } catch {
        fail(source.id, source.name, source.mode === 'extract' ? source.proxies : undefined)
      }
    }
    const present = new Set(statuses.map((source) => source.id))
    for (const id of cacheSignatures.keys()) {
      if (!present.has(id)) {
        lastSuccessful.delete(id)
        cacheSignatures.delete(id)
      }
    }
    const file = path.join(dataDir(), 'proxy-catalog.json')
    let metadata: Partial<CatalogState> = {}
    try {
      metadata = JSON.parse(await readFile(file, 'utf8')) as Partial<CatalogState>
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
    try {
      const sidecar = JSON.parse(
        await readFile(path.join(dataDir(), 'proxy-location-cache.json'), 'utf8')
      ) as Partial<CatalogState>
      const validKey = (key: unknown): key is string =>
        typeof key === 'string' && /^[a-f0-9]{64}$/i.test(key)
      if (!validKey(metadata.identityKey) && validKey(sidecar.identityKey))
        metadata.identityKey = sidecar.identityKey
      if (validKey(metadata.identityKey) && sidecar.identityKey === metadata.identityKey) {
        const locations = { ...(metadata.locations || {}) }
        for (const [id, location] of Object.entries(sidecar.locations || {})) {
          if (
            !/^proxy-[a-f0-9]{64}$/i.test(id) ||
            !location ||
            !/^[A-Z]{2}$/.test(location.country) ||
            !Number.isFinite(location.checkedAt) ||
            location.checkedAt <= 0
          )
            continue
          if (!locations[id] || locations[id].checkedAt < location.checkedAt)
            locations[id] = location
        }
        metadata.locations = locations
      }
    } catch {
      // A missing or invalid optional measurement cache must not prevent startup.
    }
    const catalog = reconcileProxyCatalog(
      {
        sources: {},
        locations: metadata.locations || {},
        names: metadata.names,
        identityKey: metadata.identityKey
      },
      updates
    )
    const runtimeNames = new Map<string, string[]>()
    try {
      const identityKey = catalog.state.identityKey
      if (!identityKey) throw new Error('Proxy identity unavailable')
      const { getAppliedProfile } = await import('../core/applied-profile')
      const runtime = await getAppliedProfile()
      const inlineNodes = readInlineProxyProviders(runtime?.['proxy-providers']).nodes
      const rawNodes: unknown[] = [
        ...(Array.isArray(runtime?.proxies) ? runtime.proxies : []),
        ...inlineNodes
      ]
      const runtimeNodes = rawNodes.filter((node): node is Record<string, unknown> => {
        if (!node || typeof node !== 'object' || Array.isArray(node)) return false
        const entry = node as Record<string, unknown>
        return typeof entry.name === 'string' && hasProxyEndpoint(entry)
      })
      const runtimeCatalog = reconcileProxyCatalog({ sources: {}, locations: {}, identityKey }, [
        { id: '@runtime', name: 'Runtime', status: 'success', nodes: runtimeNodes }
      ])
      for (const proxy of runtimeCatalog.proxies)
        if (!Object.hasOwn(proxy.definition, 'dialer-proxy'))
          runtimeNames.set(
            proxy.id,
            proxy.origins.map((origin) => origin.originalName)
          )
      const chains = new Map<string, string[]>()
      runtimeNodes.forEach((node, index) => {
        const fingerprint = resolvedChainFingerprint(identityKey, runtimeNodes, index)
        if (!fingerprint || typeof node.name !== 'string') return
        chains.set(fingerprint, [...(chains.get(fingerprint) || []), node.name])
      })
      for (const proxy of catalog.proxies) {
        const origin = proxy.origins[0]
        const source = catalog.state.sources[origin.sourceId]
        const fingerprint =
          source && resolvedChainFingerprint(identityKey, source.nodes, origin.sourceIndex)
        const names = fingerprint ? chains.get(fingerprint) : undefined
        if (names?.length) runtimeNames.set(proxy.id, names)
      }
    } catch {
      // The engine may not have a runtime configuration yet.
    }
    probeTargets.clear()
    for (const proxy of catalog.proxies) {
      const origin = proxy.origins[0]
      const source = catalog.state.sources[origin.sourceId]
      const dependencies = source && resolveProxyDependencies(source.nodes, origin.sourceIndex)
      probeTargets.set(proxy.id, {
        definition: structuredClone(proxy.definition),
        ...(dependencies ? { dependencies: structuredClone(dependencies) } : {})
      })
    }
    for (const id of locationFailures) if (!probeTargets.has(id)) locationFailures.delete(id)
    await mkdir(dataDir(), { recursive: true })
    const incomplete = statuses.some((source) => source.status !== 'ready')
    await atomicWriteFile(
      file,
      JSON.stringify({
        identityKey: catalog.state.identityKey,
        names: incomplete ? { ...metadata.names, ...catalog.state.names } : catalog.state.names,
        locations: incomplete
          ? { ...metadata.locations, ...catalog.state.locations }
          : catalog.state.locations
      }),
      { encoding: 'utf8', mode: 0o600 }
    )
    const proxies = catalog.proxies.map(({ id, name, origins, location }) => ({
      id,
      name,
      ...(runtimeNames.has(id) ? { runtimeNames: runtimeNames.get(id) } : {}),
      origins: origins.map(({ sourceId, sourceName, originalName }) => ({
        sourceId,
        sourceName,
        originalName,
        runtimeName: `${prefixes.get(sourceId) || ''}${originalName}`
      })),
      ...(location ? { location } : {}),
      locationStatus: locationFailures.has(id)
        ? ('failed' as const)
        : location
          ? ('ready' as const)
          : ('unknown' as const)
    }))
    return {
      usesActiveLocalConfig: activeIsLocal,
      sources: statuses,
      proxies,
      groups: groupByMeasuredLocation(proxies).map((group) => ({
        country: group.country,
        proxyIds: group.proxies.map((proxy) => proxy.id)
      }))
    }
  })
}

/** Main-process only: proxy definitions may contain credentials. */
export async function getCatalogProbeTargets(ids: readonly string[]): Promise<
  Array<{
    id: string
    definition: Record<string, unknown>
    dependencies?: Record<string, unknown>[]
  }>
> {
  return queue.run(async () =>
    ids.flatMap((id) => {
      const target = probeTargets.get(id)
      return target ? [{ id, ...structuredClone(target) }] : []
    })
  )
}

/** Apply only measurements for identities that still exist after refreshing sources. */
export async function recordMeasuredLocations(
  locations: Record<string, ProxyLocation>
): Promise<void> {
  await getUnifiedProxyCatalog()
  await queue.run(async () => {
    const file = path.join(dataDir(), 'proxy-catalog.json')
    const metadata = JSON.parse(await readFile(file, 'utf8')) as Partial<CatalogState>
    const next = { ...(metadata.locations || {}) }
    for (const [id, value] of Object.entries(locations)) {
      if (
        !probeTargets.has(id) ||
        !value ||
        !/^[A-Z]{2}$/.test(value.country) ||
        !Number.isFinite(value.checkedAt) ||
        value.checkedAt <= 0
      )
        continue
      if (!next[id] || next[id].checkedAt < value.checkedAt) next[id] = value
      locationFailures.delete(id)
    }
    await atomicWriteFile(
      file,
      JSON.stringify({ identityKey: metadata.identityKey, names: metadata.names, locations: next }),
      { encoding: 'utf8', mode: 0o600 }
    )
  })
}

export async function recordLocationFailures(ids: readonly string[]): Promise<void> {
  await getUnifiedProxyCatalog()
  await queue.run(async () => {
    for (const id of ids) if (probeTargets.has(id)) locationFailures.add(id)
  })
}
