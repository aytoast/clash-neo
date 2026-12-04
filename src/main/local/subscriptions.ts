import { readFile } from 'node:fs/promises'
import {
  isLocalProfile,
  type LocalDraft,
  type LocalObject,
  type LocalSource
} from '../../shared/local-config'
import { parse, stringify } from '../utils/yaml'
import { readLocalGroups } from './groups'
import { readInlineProxyProviders } from './inline-providers'
import { withPreviousLocalRuntime } from './source-runtime-aliases'

export interface LocalProfileSnapshot {
  item: IProfileItem
  config: IMihomoConfig
}

function otherLocalNodeNames(draft: LocalDraft, excludedSourceId: string): Set<string> {
  const names = new Set<string>()
  const baseNodes = parse(draft.modules.proxies)
  if (Array.isArray(baseNodes)) {
    for (const node of baseNodes) if (node && typeof node.name === 'string') names.add(node.name)
  }
  for (const source of draft.sources) {
    if (source.id === excludedSourceId || source.mode !== 'extract') continue
    for (const node of source.proxies) {
      if (typeof node.name === 'string') names.add(`${source.prefix}${node.name}`)
    }
  }
  return names
}

// Resolve linked subscriptions at compile time; profile files remain the only node store.
export async function resolveLocalDraft(
  draft: LocalDraft,
  candidate?: LocalProfileSnapshot,
  removedSources: ReadonlySet<string> = new Set()
): Promise<LocalDraft> {
  const { getProfileConfig, getProfile } = await import('../config/profile')
  const { items, current } = await getProfileConfig()
  const snapshots = new Map<string, Promise<IMihomoConfig>>()
  const sources: LocalSource[] = []
  for (const source of draft.sources) {
    if (!source.profileId) {
      sources.push(source)
      continue
    }
    const item =
      candidate?.item.id === source.profileId
        ? candidate.item
        : items.find((item) => item.id === source.profileId)
    if (!item) {
      if (!removedSources.has(source.id))
        throw new Error(`订阅来源 ${source.name} 不可用，已保留上次配置`)
      sources.push(source)
      continue
    }
    const mode = source.mode === 'http' && item.type !== 'remote' ? 'inline' : source.mode
    let proxies: LocalObject[] = []
    if (mode !== 'http') {
      const snapshot =
        snapshots.get(item.id) ??
        (candidate?.item.id === item.id ? Promise.resolve(candidate.config) : getProfile(item.id))
      snapshots.set(item.id, snapshot)
      let profile: IMihomoConfig
      try {
        profile = await snapshot
        const inline = readInlineProxyProviders(profile?.['proxy-providers'])
        if (!inline.complete) throw new Error(`订阅 ${item.name}: 无法完整读取代理集合`)
        if (profile?.proxies !== undefined && !Array.isArray(profile.proxies))
          throw new Error(`订阅 ${item.name}: proxies 必须是列表`)
        const nodes = [...(profile?.proxies || []), ...inline.nodes]
        if (nodes.length === 0) throw new Error(`订阅 ${item.name}: 没有可导入的 proxies 节点`)
        proxies = structuredClone(nodes) as LocalObject[]
      } catch (error) {
        if (!removedSources.has(source.id)) throw error
        sources.push(source)
        continue
      }
      for (const node of proxies) {
        if (
          typeof node['dialer-proxy'] === 'string' &&
          source.removedDialerProxies?.[String(node.name)]?.includes(node['dialer-proxy'])
        )
          delete node['dialer-proxy']
      }
    }
    const minutes = Number(item.interval)
    sources.push({
      ...source,
      mode,
      url: item.url,
      interval:
        item.autoUpdate === false
          ? 0
          : Number.isFinite(minutes) && minutes > 0
            ? Math.ceil(minutes * 60)
            : 3600,
      userAgent: item.userAgent,
      authorization: item.authToken,
      ageSecretKey: item.ageSecretKey,
      extra: item.extra,
      updated: item.updated,
      proxies
    })
  }
  const resolved = { ...draft, sources }
  const currentItem = items.find((item) => item.id === current)
  const localId = isLocalProfile(currentItem) && current ? current : 'local'
  try {
    const { profilePath } = await import('../utils/dirs')
    const previous = parse(await readFile(profilePath(localId), 'utf8'))
    if (previous && typeof previous === 'object' && !Array.isArray(previous))
      withPreviousLocalRuntime(resolved, previous as LocalObject)
  } catch {
    // The first local configuration has no previous runtime snapshot.
  }
  return resolved
}

export function replaceLocalSource(
  draft: LocalDraft,
  previous: LocalSource | undefined,
  source: LocalSource
): LocalDraft {
  const sources = previous
    ? draft.sources.map((item) => (item.id === previous.id ? source : item))
    : [...draft.sources, source]
  if (!previous) return { ...draft, sources }
  const groups = parse(draft.modules['proxy-groups']) as LocalObject[]
  if (!Array.isArray(groups)) throw new Error('策略组应为 YAML 列表')
  const newNames = new Set(source.proxies.map((node) => String(node.name)))
  const oldNodes = new Map(
    previous.proxies.map((node) => [
      `${previous.prefix}${node.name}`,
      newNames.has(String(node.name)) ? `${source.prefix}${node.name}` : undefined
    ])
  )
  const otherNames = otherLocalNodeNames(draft, previous.id)
  for (const group of groups) {
    if (group.source === previous.name) group.source = source.name
    if (Array.isArray(group.use) && group.use.includes(previous.name)) {
      group.use = group.use.filter((name) => name !== previous.name)
      if (source.mode === 'extract') {
        group.proxies = [
          ...new Set([
            ...(Array.isArray(group.proxies) ? group.proxies : []),
            ...source.proxies.map((node) => `${source.prefix}${node.name}`)
          ])
        ]
      } else group.use = [...new Set([...(group.use as string[]), source.name])]
    }
    if (previous.mode === 'extract' && Array.isArray(group.proxies)) {
      if (source.mode === 'extract') {
        const includesAll =
          oldNodes.size > 0 &&
          [...oldNodes.keys()].every((name) => (group.proxies as unknown[]).includes(name))
        const members = group.proxies.flatMap((name) => {
          if (typeof name !== 'string' || !oldNodes.has(name)) return [name]
          const updated = oldNodes.get(name)
          const retained = otherNames.has(name) ? [name] : []
          return updated === undefined ? retained : [...retained, updated]
        })
        if (includesAll)
          members.push(...source.proxies.map((node) => `${source.prefix}${node.name}`))
        group.proxies = [...new Set(members)]
      } else if (group.proxies.some((name) => oldNodes.has(name))) {
        group.proxies = group.proxies.filter((name) => !oldNodes.has(name))
        group.use = [...new Set([...(Array.isArray(group.use) ? group.use : []), source.name])]
      }
    }
  }
  return {
    ...draft,
    sources,
    modules: { ...draft.modules, 'proxy-groups': stringify(groups) }
  }
}

export function setLocalSourceGroups(
  draft: LocalDraft,
  previous: LocalSource,
  source: LocalSource,
  targetGroups: string[]
): LocalDraft {
  const groups = readLocalGroups(draft)
  const selected = new Set(targetGroups)
  const missing = targetGroups.filter((name) => !groups.some((group) => group.name === name))
  if (missing.length) throw new Error(`代理组不存在: ${missing.join('、')}`)
  const previousEntries = new Set(
    previous.mode === 'extract'
      ? previous.proxies.map((node) => `${previous.prefix}${node.name}`)
      : []
  )
  const sourceEntries = new Set(
    source.mode === 'extract' ? source.proxies.map((node) => `${source.prefix}${node.name}`) : []
  )
  const otherNames = otherLocalNodeNames(draft, source.id)
  for (const group of groups) {
    if (Array.isArray(group.use))
      group.use = group.use.filter((name) => name !== previous.name && name !== source.name)
    if (Array.isArray(group.proxies)) {
      group.proxies = group.proxies.filter(
        (name) => otherNames.has(name) || (!previousEntries.has(name) && !sourceEntries.has(name))
      )
    }
  }
  const entries = source.mode === 'extract' ? [...sourceEntries] : [source.name]
  for (const group of groups) {
    if (!selected.has(String(group.name))) continue
    if (source.mode === 'extract') {
      group.proxies = [
        ...new Set([...(Array.isArray(group.proxies) ? group.proxies : []), ...entries])
      ]
    } else {
      group.use = [...new Set([...(Array.isArray(group.use) ? group.use : []), ...entries])]
    }
  }
  return { ...draft, modules: { ...draft.modules, 'proxy-groups': stringify(groups) } }
}
