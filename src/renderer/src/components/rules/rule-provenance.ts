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

export function sameRule(
  entry: { type: string; payload: string; target: string },
  rule: { type: string; payload: string; proxy: string }
): boolean {
  const normalize = (value: string): string => value.trim().toLowerCase()
  return (
    normalize(entry.type) === normalize(rule.type) &&
    (normalize(rule.type) === 'match' || normalize(entry.payload) === normalize(rule.payload)) &&
    normalize(entry.target) === normalize(rule.proxy)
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
