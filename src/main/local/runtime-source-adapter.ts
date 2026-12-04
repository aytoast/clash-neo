import { getCatalogProbeTargets, getUnifiedProxyCatalog } from './source-catalog'
import { mergeAdditionalProxySources } from './runtime-source-merge'

/** Resolve the linked source snapshot without exposing connection details to the renderer. */
export async function applyLinkedSourcesToProfile<T extends Record<string, unknown>>(
  profile: T
): Promise<{ profile: T; incomplete: boolean; usable: boolean }> {
  const catalog = await getUnifiedProxyCatalog()
  const incomplete = catalog.sources.some((source) => source.status !== 'ready')
  const canUseSnapshots = catalog.sources.every(
    (source) =>
      source.status === 'ready' ||
      (source.id !== '@base' &&
        source.status === 'error' &&
        catalog.proxies.some((proxy) =>
          proxy.origins.some((origin) => origin.sourceId === source.id)
        ))
  )
  if (!canUseSnapshots) return { profile, incomplete: true, usable: false }
  const entries = catalog.proxies.filter((proxy) =>
    proxy.origins.some((origin) => origin.sourceId !== '@base')
  )
  if (!entries.length) return { profile, incomplete, usable: true }
  const targets = new Map(
    (await getCatalogProbeTargets(entries.map((entry) => entry.id))).map((target) => [
      target.id,
      target
    ])
  )
  const sources = entries.map((entry) => {
    const target = targets.get(entry.id)
    if (!target) throw new Error('Proxy list changed while applying sources')
    const { definition, dependencies } = target
    if (
      definition['dialer-proxy'] !== undefined &&
      definition['dialer-proxy'] !== 'DIRECT' &&
      !dependencies?.length
    )
      throw new Error('A proxy reference cannot be preserved')
    const sourceId = entry.origins[0]?.sourceId
    const dialerName = dependencies?.[0]?.name
    const matches =
      typeof dialerName === 'string'
        ? entries.filter((candidate) =>
            candidate.origins.some(
              (origin) => origin.sourceId === sourceId && origin.originalName === dialerName
            )
          )
        : []
    if (typeof dialerName === 'string' && matches.length !== 1)
      throw new Error('A proxy reference cannot be preserved')
    return {
      id: entry.id,
      name: entry.name,
      definition,
      aliases: entry.origins.flatMap((origin) => [origin.originalName, origin.runtimeName]),
      ...(dependencies?.length ? { dependencies } : {}),
      ...(matches.length ? { dialerId: matches[0].id } : {})
    }
  })
  return { profile: mergeAdditionalProxySources(profile, sources), incomplete, usable: true }
}
