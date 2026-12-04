import { describe, expect, it } from 'vitest'
import {
  formatNotionFilterSummary,
  isNotionRuleActive,
  matchesAllNotionRules,
  matchesNotionValue,
  resolveNotionFilterTriggerAction,
  resolveNotionSortTriggerAction,
  type NotionFilterRule,
  type NotionPropertyKind
} from './notion-filter-helpers'

describe('notion-filter-helpers', () => {
  it('treats empty value as draft unless operator is is_empty or is_not_empty', () => {
    expect(
      isNotionRuleActive({ id: '1', propertyId: 'name', operator: 'contains', value: '' })
    ).toBe(false)
    expect(
      isNotionRuleActive({ id: '2', propertyId: 'name', operator: 'contains', value: '  ' })
    ).toBe(false)
    expect(
      isNotionRuleActive({ id: '3', propertyId: 'name', operator: 'contains', value: 'hey' })
    ).toBe(true)
    expect(
      isNotionRuleActive({ id: '4', propertyId: 'name', operator: 'is_empty', value: '' })
    ).toBe(true)
    expect(
      isNotionRuleActive({ id: '5', propertyId: 'name', operator: 'is_not_empty', value: '' })
    ).toBe(true)
  })

  it('formats active pill summaries matching Notion wording', () => {
    expect(
      formatNotionFilterSummary({ id: '1', propertyId: 'name', operator: 'contains', value: '' })
    ).toBeNull()
    expect(
      formatNotionFilterSummary({ id: '1', propertyId: 'name', operator: 'contains', value: 'hey' })
    ).toBe('Contains hey')
    expect(
      formatNotionFilterSummary(
        {
          id: '2',
          propertyId: 'route',
          operator: 'is',
          value: 'direct'
        },
        'Direct'
      )
    ).toBe('Direct')
    expect(
      formatNotionFilterSummary(
        {
          id: '3',
          propertyId: 'route',
          operator: 'is_not',
          value: 'direct'
        },
        'Direct'
      )
    ).toBe('Is not Direct')
  })

  it('evaluates text operators case-insensitively and array select fields accurately', () => {
    expect(
      matchesNotionValue('api.github.com', 'text', {
        id: '1',
        propertyId: 'host',
        operator: 'contains',
        value: 'GITHUB'
      })
    ).toBe(true)
    expect(
      matchesNotionValue('api.github.com', 'text', {
        id: '2',
        propertyId: 'host',
        operator: 'not_contains',
        value: 'google'
      })
    ).toBe(true)
    expect(
      matchesNotionValue('', 'text', {
        id: '3',
        propertyId: 'host',
        operator: 'is_empty',
        value: ''
      })
    ).toBe(true)
    expect(
      matchesNotionValue(['HK', 'Proxy'], 'select', {
        id: '4',
        propertyId: 'provider',
        operator: 'is',
        value: 'Proxy'
      })
    ).toBe(true)
    expect(
      matchesNotionValue(['HK', 'Proxy'], 'select', {
        id: '5',
        propertyId: 'provider',
        operator: 'is_not',
        value: 'Direct'
      })
    ).toBe(true)
  })

  it('combines multiple active rules with AND semantics while ignoring drafts', () => {
    const kinds = new Map<string, NotionPropertyKind>([
      ['host', 'text'],
      ['route', 'select'],
      ['app', 'text']
    ])
    const rules: NotionFilterRule[] = [
      { id: '1', propertyId: 'host', operator: 'contains', value: 'notion' },
      { id: '2', propertyId: 'route', operator: 'is', value: 'proxy' },
      { id: '3', propertyId: 'app', operator: 'contains', value: '' } // unconfigured draft ignored
    ]
    const items = [
      { host: 'msgstore.app.notion.so', route: 'proxy', app: 'Notion' },
      { host: 'msgstore.app.notion.so', route: 'direct', app: 'Notion' },
      { host: 'chatgpt.com', route: 'proxy', app: 'Chrome' }
    ]

    const matched = items.filter((item) =>
      matchesAllNotionRules(item, rules, kinds, (entry, propId) => {
        if (propId === 'host') return entry.host
        if (propId === 'route') return entry.route
        return entry.app
      })
    )
    expect(matched).toEqual([items[0]])
  })

  it('matches Notion filter and sort trigger visibility transitions across all states', () => {
    expect(
      resolveNotionFilterTriggerAction({
        isBarOpen: false,
        hasFilterPills: false,
        hasActiveFilters: false,
        hasActiveSort: false
      })
    ).toEqual({ type: 'open-filter-picker' })

    expect(
      resolveNotionFilterTriggerAction({
        isBarOpen: true,
        hasFilterPills: false,
        hasActiveFilters: false,
        hasActiveSort: true
      })
    ).toEqual({ type: 'close-bar' })

    expect(
      resolveNotionFilterTriggerAction({
        isBarOpen: false,
        hasFilterPills: true,
        hasActiveFilters: true,
        hasActiveSort: false
      })
    ).toEqual({ type: 'open-bar' })

    expect(
      resolveNotionSortTriggerAction({
        isBarOpen: false,
        hasFilterPills: false,
        hasActiveFilters: false,
        hasActiveSort: false
      })
    ).toEqual({ type: 'open-sort-picker', ensureBarOpen: false })

    expect(
      resolveNotionSortTriggerAction({
        isBarOpen: true,
        hasFilterPills: true,
        hasActiveFilters: true,
        hasActiveSort: false
      })
    ).toEqual({ type: 'open-sort-picker', ensureBarOpen: false })

    expect(
      resolveNotionSortTriggerAction({
        isBarOpen: false,
        hasFilterPills: true,
        hasActiveFilters: true,
        hasActiveSort: false
      })
    ).toEqual({ type: 'open-sort-picker', ensureBarOpen: true })

    expect(
      resolveNotionSortTriggerAction({
        isBarOpen: true,
        hasFilterPills: false,
        hasActiveFilters: false,
        hasActiveSort: true
      })
    ).toEqual({ type: 'close-bar' })

    expect(
      resolveNotionSortTriggerAction({
        isBarOpen: false,
        hasFilterPills: false,
        hasActiveFilters: false,
        hasActiveSort: true
      })
    ).toEqual({ type: 'open-bar-and-sort-rule' })
  })
})
