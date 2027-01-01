import { normalizeRuleType, parseLocalRule } from '../../../../shared/local-rules'

export function activeOverridesByPriority(items: readonly IOverrideItem[]): IOverrideItem[] {
  // Each +rules block is prepended, so the last enabled file takes priority.
  return items.filter((item) => item.global && item.ext === 'yaml').reverse()
}

// The core applies a fallback override after the profile's specific rules.
export function orderWithRuntimeFallback<
  T extends { rule: { type: string; proxy: string }; forceOverride?: boolean }
>(entries: T[], last: { type: string; proxy: string } | undefined): T[] {
  if (!last || normalizeRuleType(last.type) !== 'MATCH') return entries
  const index = entries.findIndex(
    ({ rule, forceOverride }) =>
      forceOverride && normalizeRuleType(rule.type) === 'MATCH' && rule.proxy === last.proxy
  )
  if (index < 0 || index === entries.length - 1) return entries
  return [...entries.slice(0, index), ...entries.slice(index + 1), entries[index]]
}

export function withOriginalRuleOptions(original: string, replacement: string): string {
  const { type, options } = parseLocalRule(original)
  if (
    !options.length ||
    normalizeRuleType(type) !== normalizeRuleType(parseLocalRule(replacement).type)
  ) {
    return replacement
  }
  return [replacement, ...options].join(',')
}

export function isCustomRulesFile(item: {
  id: string
  name: string
  type: string
  ext: string
}): boolean {
  return (
    item.type === 'local' &&
    item.ext === 'yaml' &&
    (item.id === 'custom-rules' ||
      item.id.startsWith('neo-cli-') ||
      item.name === 'Custom Rules' ||
      item.name.startsWith('Route: '))
  )
}

export function classifyRuleOrigin(isCustom: boolean, hasSource: boolean): 'override' | 'source' {
  return isCustom && !hasSource ? 'override' : 'source'
}

export function ruleMatchKey(
  type: string,
  payload: string | undefined,
  target: string | undefined
): string {
  const normType = normalizeRuleType(type)
  const normPayload = normType === 'MATCH' ? '' : (payload ?? '').trim().toLowerCase()
  const normTarget = (target ?? '').trim().toLowerCase()
  return `${normType.toLowerCase()}|${normPayload}|${normTarget}`
}

export function sameRule(
  entry: { type: string; payload: string; target: string },
  rule: { type: string; payload: string; proxy: string }
): boolean {
  return (
    ruleMatchKey(entry.type, entry.payload, entry.target) ===
    ruleMatchKey(rule.type, rule.payload, rule.proxy)
  )
}

export function withoutCustomOccurrences<
  T extends { type: string; payload: string; proxy: string }
>(runtime: T[], custom: Array<{ type: string; payload: string; proxy: string }>): T[] {
  const remaining = [...custom]
  return runtime.filter((rule) => {
    const index = remaining.findIndex((entry) =>
      sameRule({ type: entry.type, payload: entry.payload, target: entry.proxy }, rule)
    )
    if (index < 0) return true
    remaining.splice(index, 1)
    return false
  })
}

export function rulesByOrigin<T extends { type: string; payload: string; proxy: string }>(
  runtime: T[],
  custom: T[],
  origin: string
): { sourceRules: T[]; manualRules: T[] } {
  if (origin === 'overrides') return { sourceRules: [], manualRules: custom }
  return {
    sourceRules: withoutCustomOccurrences(runtime, custom),
    manualRules: origin === 'all' ? custom : []
  }
}
