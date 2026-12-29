import { useSyncExternalStore } from 'react'
import { cleanNodeName } from '../utils/clean-nodes'
import { classifyRouteKind } from '../utils/route-colors'

export interface ActiveProxyNodeUsage {
  name: string
  cleanName: string
  count: number
}

export interface LiveProxyUsage {
  /** Active socket count keyed by raw node name and cleaned node name. */
  nodeCounts: Record<string, number>
  /** Active socket count keyed by every group hop in `conn.chains`. */
  groupCounts: Record<string, number>
  /** Distinct proxied leaf nodes currently carrying >= 1 open socket. */
  activeProxyNodes: ActiveProxyNodeUsage[]
  /** Total open proxied connections (excludes DIRECT and REJECT). */
  totalProxiedConnections: number
}

export const EMPTY_LIVE_PROXY_USAGE: LiveProxyUsage = {
  nodeCounts: Object.create(null),
  groupCounts: Object.create(null),
  activeProxyNodes: [],
  totalProxiedConnections: 0
}

export function aggregateLiveProxyUsage(
  connections: readonly { chains?: readonly string[] }[] | undefined
): LiveProxyUsage {
  if (!connections || connections.length === 0) return EMPTY_LIVE_PROXY_USAGE

  const rawLeafCounts = new Map<string, number>()
  const groupCounts: Record<string, number> = Object.create(null)
  let totalProxiedConnections = 0

  for (const conn of connections) {
    const chains = Array.isArray(conn.chains) ? conn.chains : []
    const leaf = chains[0] || 'DIRECT'
    if (classifyRouteKind(leaf) !== 'proxied') continue

    totalProxiedConnections += 1
    rawLeafCounts.set(leaf, (rawLeafCounts.get(leaf) ?? 0) + 1)

    for (let i = 1; i < chains.length; i += 1) {
      const hop = chains[i]
      if (!hop) continue
      groupCounts[hop] = (groupCounts[hop] ?? 0) + 1
    }
  }

  if (totalProxiedConnections === 0) return EMPTY_LIVE_PROXY_USAGE

  const nodeCounts: Record<string, number> = Object.create(null)
  const activeProxyNodes: ActiveProxyNodeUsage[] = []

  for (const [name, count] of rawLeafCounts.entries()) {
    const clean = cleanNodeName(name) || name
    nodeCounts[name] = (nodeCounts[name] ?? 0) + count
    if (clean !== name) {
      nodeCounts[clean] = (nodeCounts[clean] ?? 0) + count
    }
    activeProxyNodes.push({ name, cleanName: clean, count })
  }

  activeProxyNodes.sort((a, b) => b.count - a.count || a.cleanName.localeCompare(b.cleanName))

  return {
    nodeCounts,
    groupCounts,
    activeProxyNodes,
    totalProxiedConnections
  }
}

function sameUsage(a: LiveProxyUsage, b: LiveProxyUsage): boolean {
  if (a === b) return true
  if (
    a.totalProxiedConnections !== b.totalProxiedConnections ||
    a.activeProxyNodes.length !== b.activeProxyNodes.length
  )
    return false
  for (const [i, node] of a.activeProxyNodes.entries()) {
    const other = b.activeProxyNodes[i]
    if (node.name !== other.name || node.count !== other.count) return false
  }
  const groups = Object.keys(a.groupCounts)
  return (
    groups.length === Object.keys(b.groupCounts).length &&
    groups.every((name) => a.groupCounts[name] === b.groupCounts[name])
  )
}

// The sidebar and Proxies page consume the same stream. Subscribe and
// aggregate once, and release the snapshot when the last consumer leaves.
export function createLiveProxyUsageStore(
  listen: (onSnapshot: (info: IMihomoConnectionsInfo) => void) => () => void
) {
  const listeners = new Set<() => void>()
  let usage = EMPTY_LIVE_PROXY_USAGE
  let unsubscribe: (() => void) | undefined

  function onSnapshot(info: IMihomoConnectionsInfo): void {
    const next = aggregateLiveProxyUsage(info.connections)
    if (sameUsage(next, usage)) return
    usage = next
    for (const listener of listeners) listener()
  }

  return {
    getSnapshot: () => usage,
    subscribe(listener: () => void) {
      listeners.add(listener)
      unsubscribe ??= listen(onSnapshot)
      return () => {
        listeners.delete(listener)
        if (listeners.size === 0) {
          unsubscribe?.()
          unsubscribe = undefined
          usage = EMPTY_LIVE_PROXY_USAGE
        }
      }
    }
  }
}

const store = createLiveProxyUsageStore((onSnapshot) =>
  window.electron.ipcRenderer.on('mihomoConnections', (_event, ...args) => {
    const info = args[0] as IMihomoConnectionsInfo | undefined
    if (info) onSnapshot(info)
  })
)

export function useLiveProxyUsage(): LiveProxyUsage {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot)
}
