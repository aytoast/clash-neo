export type NotionTextOperator =
  'contains' | 'not_contains' | 'is' | 'is_not' | 'is_empty' | 'is_not_empty'

export type NotionSelectOperator = 'is' | 'is_not'

export type NotionFilterOperator = NotionTextOperator | NotionSelectOperator

export type NotionPropertyKind = 'text' | 'select'

export interface NotionFilterRule {
  id: string
  propertyId: string
  operator: NotionFilterOperator
  value: string
}

export interface NotionSortRule {
  propertyId: string
  direction: 'asc' | 'desc'
}

export const TEXT_FILTER_OPERATORS: readonly { value: NotionTextOperator; label: string }[] = [
  { value: 'contains', label: 'contains' },
  { value: 'not_contains', label: 'does not contain' },
  { value: 'is', label: 'is' },
  { value: 'is_not', label: 'is not' },
  { value: 'is_empty', label: 'is empty' },
  { value: 'is_not_empty', label: 'is not empty' }
] as const

export const SELECT_FILTER_OPERATORS: readonly { value: NotionSelectOperator; label: string }[] = [
  { value: 'is', label: 'is' },
  { value: 'is_not', label: 'is not' }
] as const

export function getOperatorsForKind(kind: NotionPropertyKind) {
  return kind === 'text' ? TEXT_FILTER_OPERATORS : SELECT_FILTER_OPERATORS
}

export function getDefaultOperatorForKind(kind: NotionPropertyKind): NotionFilterOperator {
  return kind === 'text' ? 'contains' : 'is'
}

export function formatNotionOperatorLabel(operator: NotionFilterOperator): string {
  switch (operator) {
    case 'contains':
      return 'contains'
    case 'not_contains':
      return 'does not contain'
    case 'is':
      return 'is'
    case 'is_not':
      return 'is not'
    case 'is_empty':
      return 'is empty'
    case 'is_not_empty':
      return 'is not empty'
  }
}

export function isNotionRuleActive(rule: NotionFilterRule): boolean {
  if (rule.operator === 'is_empty' || rule.operator === 'is_not_empty') return true
  return rule.value.trim() !== ''
}

export function formatNotionFilterSummary(
  rule: NotionFilterRule,
  valueLabel?: string
): string | null {
  if (!isNotionRuleActive(rule)) return null
  if (rule.operator === 'is_empty') return 'Is empty'
  if (rule.operator === 'is_not_empty') return 'Is not empty'
  const raw = (valueLabel ?? rule.value).trim()
  switch (rule.operator) {
    case 'contains':
      return `Contains ${raw}`
    case 'not_contains':
      return `Excludes ${raw}`
    case 'is':
      return raw
    case 'is_not':
      return `Is not ${raw}`
  }
}

export function matchesNotionValue(
  actual: string | string[] | null | undefined,
  kind: NotionPropertyKind,
  rule: NotionFilterRule
): boolean {
  if (!isNotionRuleActive(rule)) return true

  const query = rule.value.trim().toLowerCase()
  const values = Array.isArray(actual)
    ? actual.map((v) => v.trim()).filter(Boolean)
    : actual != null && actual.trim() !== ''
      ? [actual.trim()]
      : []

  if (kind === 'text') {
    const joined = values.join(' ')
    const lower = joined.toLowerCase()
    switch (rule.operator) {
      case 'contains':
        return lower.includes(query)
      case 'not_contains':
        return !lower.includes(query)
      case 'is':
        return (
          values.some((v) => v.toLowerCase() === query) || (values.length === 0 && query === '')
        )
      case 'is_not':
        return values.every((v) => v.toLowerCase() !== query)
      case 'is_empty':
        return values.length === 0
      case 'is_not_empty':
        return values.length > 0
    }
  }

  // Select property: exact case-insensitive value comparison
  const matched = values.some((v) => v.toLowerCase() === query)
  return rule.operator === 'is_not' ? !matched : matched
}

export function createNotionFilterRule(
  propertyId: string,
  kind: NotionPropertyKind
): NotionFilterRule {
  const id = `${propertyId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
  return {
    id,
    propertyId,
    operator: getDefaultOperatorForKind(kind),
    value: ''
  }
}

export interface NotionToolbarState {
  isBarOpen: boolean
  hasFilterPills: boolean
  hasActiveFilters: boolean
  hasActiveSort: boolean
}

export type NotionToolbarAction =
  | { type: 'close-bar' }
  | { type: 'open-bar' }
  | { type: 'open-filter-picker' }
  | { type: 'open-sort-picker'; ensureBarOpen: boolean }
  | { type: 'open-bar-and-sort-rule' }

export function resolveNotionFilterTriggerAction(state: NotionToolbarState): NotionToolbarAction {
  if (state.isBarOpen) return { type: 'close-bar' }
  if (state.hasFilterPills) return { type: 'open-bar' }
  return { type: 'open-filter-picker' }
}

export function resolveNotionSortTriggerAction(state: NotionToolbarState): NotionToolbarAction {
  if (state.isBarOpen) {
    return state.hasActiveSort
      ? { type: 'close-bar' }
      : { type: 'open-sort-picker', ensureBarOpen: false }
  }
  if (state.hasActiveSort) {
    return { type: 'open-bar-and-sort-rule' }
  }
  return {
    type: 'open-sort-picker',
    ensureBarOpen: state.hasFilterPills || state.hasActiveFilters
  }
}

export function matchesAllNotionRules<T>(
  item: T,
  rules: readonly NotionFilterRule[],
  kindByPropertyId: ReadonlyMap<string, NotionPropertyKind>,
  readField: (item: T, propertyId: string) => string | string[] | null | undefined
): boolean {
  for (const rule of rules) {
    if (!isNotionRuleActive(rule)) continue
    const kind = kindByPropertyId.get(rule.propertyId) ?? 'text'
    if (!matchesNotionValue(readField(item, rule.propertyId), kind, rule)) {
      return false
    }
  }
  return true
}
