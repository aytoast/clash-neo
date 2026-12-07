import { useEffect, useState } from 'react'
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
  nodeCounts: {},
  groupCounts: {},
  activeProxyNodes: [],
  totalProxiedConnections: 0
}

export function aggregateLiveProxyUsage(
  connections: readonly { chains?: readonly string[] }[] | undefined
): LiveProxyUsage {
  if (!connections || connections.length === 0) return EMPTY_LIVE_PROXY_USAGE

  const rawLeafCounts = new Map<string, number>()
  const groupCounts: Record<string, number> = {}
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

  const nodeCounts: Record<string, number> = {}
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

function usageSignature(u: LiveProxyUsage): string {
  if (u.totalProxiedConnections === 0) return '0'
  const nodes = u.activeProxyNodes.map((n) => `${n.name}:${n.count}`).join('|')
  const groups = Object.entries(u.groupCounts)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}:${v}`)
    .join('|')
  return `${u.totalProxiedConnections};${nodes};${groups}`
}

export function useLiveProxyUsage(): LiveProxyUsage {
  const [usage, setUsage] = useState<LiveProxyUsage>(EMPTY_LIVE_PROXY_USAGE)

  useEffect(() => {
    let lastSig = '0'
    const onConns = (_e: unknown, ...args: unknown[]): void => {
      const info = args[0] as IMihomoConnectionsInfo | undefined
      const next = aggregateLiveProxyUsage(info?.connections)
      const sig = usageSignature(next)
      if (sig === lastSig) return
      lastSig = sig
      setUsage(next)
    }
    return window.electron.ipcRenderer.on('mihomoConnections', onConns)
  }, [])

  return usage
}
