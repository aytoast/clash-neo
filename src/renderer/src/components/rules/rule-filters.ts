import { isInfoNodeName } from '../../utils/clean-nodes'

type FilterableRule = { type: string; proxy: string }

export interface RoutingTargetOptions {
  builtIn: string[]
  groups: string[]
  nodes: string[]
}

interface ProxyGroupLike {
  name?: string
  all?: Array<{ name?: string; all?: unknown[] }>
}

interface ProxyNodeLike {
  name?: string
}

const BUILTIN_ROUTING_TARGETS = ['DIRECT', 'REJECT'] as const

export function buildRoutingTargets(
  groups: readonly ProxyGroupLike[] | undefined,
  profileProxies: readonly ProxyNodeLike[] | undefined
): RoutingTargetOptions {
  const builtIn = [...BUILTIN_ROUTING_TARGETS]
  const builtInSet = new Set<string>(builtIn)
  const groupNames = new Set<string>()
  const nodeNames = new Set<string>()

  for (const g of groups ?? []) {
    if (g.name && !builtInSet.has(g.name)) {
      groupNames.add(g.name)
    }
  }

  for (const g of groups ?? []) {
    for (const item of g.all ?? []) {
      if (!item?.name || 'all' in item) continue
      if (builtInSet.has(item.name) || groupNames.has(item.name) || isInfoNodeName(item.name)) {
        continue
      }
      nodeNames.add(item.name)
    }
  }

  for (const p of profileProxies ?? []) {
    if (!p?.name || builtInSet.has(p.name) || groupNames.has(p.name) || isInfoNodeName(p.name)) {
      continue
    }
    nodeNames.add(p.name)
  }

  return {
    builtIn,
    groups: Array.from(groupNames),
    nodes: Array.from(nodeNames)
  }
}

export function getRuleFilterChoices(rules: readonly FilterableRule[]): {
  types: string[]
  targets: string[]
} {
  const types = new Set<string>()
  const targets = new Set<string>()
  for (const rule of rules) {
    if (rule.type) types.add(rule.type)
    if (rule.proxy) targets.add(rule.proxy)
  }
  const byName = (a: string, b: string): number =>
    a.localeCompare(b, undefined, { sensitivity: 'base' })
  return { types: [...types].sort(byName), targets: [...targets].sort(byName) }
}

export function matchesRuleFilters(rule: FilterableRule, type: string, target: string): boolean {
  return (!type || rule.type === type) && (!target || rule.proxy === target)
}

export type RuleSortField = 'current' | 'payload' | 'type' | 'proxy'
export type RuleSortDirection = 'asc' | 'desc'

export function getRuleFilterCounts(
  rules: readonly FilterableRule[],
  selectedType: string,
  selectedTarget: string
): { types: Map<string, number>; targets: Map<string, number> } {
  const types = new Map<string, number>()
  const targets = new Map<string, number>()
  for (const rule of rules) {
    if ((!selectedTarget || rule.proxy === selectedTarget) && rule.type)
      types.set(rule.type, (types.get(rule.type) ?? 0) + 1)
    if ((!selectedType || rule.type === selectedType) && rule.proxy)
      targets.set(rule.proxy, (targets.get(rule.proxy) ?? 0) + 1)
  }
  return { types, targets }
}

export function sortRuleEntriesForDisplay<T extends { rule: FilterableRule & { payload: string } }>(
  entries: readonly T[],
  field: RuleSortField,
  direction: RuleSortDirection
): T[] {
  if (field === 'current') return [...entries]
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => {
      const result = a.entry.rule[field].localeCompare(b.entry.rule[field], undefined, {
        sensitivity: 'base'
      })
      return (direction === 'asc' ? result : -result) || a.index - b.index
    })
    .map(({ entry }) => entry)
}
