import { normalizeRuleType } from '../../../../shared/local-rules'

export function isCustomRulesFile(item: {
  id: string
  name: string
  type: string
  ext: string
}): boolean {
  return (
    item.type === 'local' &&
    item.ext === 'yaml' &&
    (item.id === 'custom-rules' || item.name === 'Custom Rules' || item.name.startsWith('Route: '))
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
