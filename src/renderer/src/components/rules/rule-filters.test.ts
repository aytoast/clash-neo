import { describe, expect, it } from 'vitest'
import {
  buildRoutingTargets,
  getRuleFilterChoices,
  matchesRuleFilters,
  getRuleFilterCounts,
  sortRuleEntriesForDisplay
} from './rule-filters'

describe('rule filters', () => {
  const rules = [
    { type: 'DOMAIN-SUFFIX', proxy: 'Custom group' },
    { type: 'PROCESS-NAME', proxy: 'DIRECT' },
    { type: 'DOMAIN-SUFFIX', proxy: 'DIRECT' },
    { type: 'FUTURE-CUSTOM-TYPE', proxy: 'Custom group' }
  ]
  it('discovers arbitrary rule types and targets without changing the rules', () => {
    const choices = getRuleFilterChoices(rules)
    expect(choices.types).toEqual(['DOMAIN-SUFFIX', 'FUTURE-CUSTOM-TYPE', 'PROCESS-NAME'])
    expect(choices.targets).toEqual(['Custom group', 'DIRECT'])
    expect(rules[0].proxy).toBe('Custom group')
  })
  it('intersects type and destination filters without reordering', () => {
    expect(rules.filter((rule) => matchesRuleFilters(rule, 'DOMAIN-SUFFIX', 'DIRECT'))).toEqual([
      rules[2]
    ])
    expect(rules.filter((rule) => matchesRuleFilters(rule, '', 'Custom group'))).toEqual([
      rules[0],
      rules[3]
    ])
    expect(rules.filter((rule) => matchesRuleFilters(rule, '', ''))).toEqual(rules)
  })
  it('filters a 9,000-rule list while retaining input order', () => {
    const large = Array.from({ length: 9000 }, (_, index) => ({
      type: index % 2 ? 'DOMAIN-SUFFIX' : 'CUSTOM',
      proxy: index % 3 ? 'DIRECT' : 'Custom group',
      index
    }))
    const matches = large.filter((rule) => matchesRuleFilters(rule, 'CUSTOM', 'Custom group'))
    expect(matches).toHaveLength(1500)
    expect(matches[0].index).toBe(0)
    expect(matches.at(-1)?.index).toBe(8994)
  })
  it('counts each filter against the other selected dimension', () => {
    const counts = getRuleFilterCounts(rules, 'DOMAIN-SUFFIX', 'DIRECT')
    expect(counts.types.get('DOMAIN-SUFFIX')).toBe(1)
    expect(counts.types.get('PROCESS-NAME')).toBe(1)
    expect(counts.targets.get('DIRECT')).toBe(1)
    expect(counts.targets.get('Custom group')).toBe(1)
  })
  it('sorts only the displayed copy, preserving equal items and the original order', () => {
    const entries = [
      { rule: { payload: 'z', type: 'DOMAIN', proxy: 'B' }, id: 1 },
      { rule: { payload: 'a', type: 'DOMAIN', proxy: 'A' }, id: 2 },
      { rule: { payload: 'a', type: 'DOMAIN', proxy: 'A' }, id: 3 }
    ]
    expect(sortRuleEntriesForDisplay(entries, 'payload', 'asc').map((entry) => entry.id)).toEqual([
      2, 3, 1
    ])
    expect(sortRuleEntriesForDisplay(entries, 'payload', 'desc').map((entry) => entry.id)).toEqual([
      1, 2, 3
    ])
    expect(sortRuleEntriesForDisplay(entries, 'current', 'desc').map((entry) => entry.id)).toEqual([
      1, 2, 3
    ])
    expect(entries.map((entry) => entry.id)).toEqual([1, 2, 3])
  })
})

describe('buildRoutingTargets', () => {
  it('separates built-in, proxy groups, and leaf nodes even when selector groups appear first', () => {
    const groups = [
      {
        name: 'Proxy',
        all: [
          { name: 'Auto' },
          { name: 'HK' },
          { name: 'DIRECT' },
          { name: '🇭🇰 香港01 [IPLC]' },
          { name: '剩余流量：99 GB' }
        ]
      },
      {
        name: 'Auto',
        all: [{ name: '🇭🇰 香港01 [IPLC]' }, { name: '🇸🇬 新加坡01' }]
      },
      {
        name: 'HK',
        all: [{ name: '🇭🇰 香港01 [IPLC]' }]
      }
    ]
    const profileProxies = [
      { name: 'Auto' },
      { name: '🇯🇵 日本01' },
      { name: 'REJECT' },
      { name: '套餐到期：2027-01-01' }
    ]

    expect(buildRoutingTargets(groups, profileProxies)).toEqual({
      builtIn: ['DIRECT', 'REJECT'],
      groups: ['Proxy', 'Auto', 'HK'],
      nodes: ['🇭🇰 香港01 [IPLC]', '🇸🇬 新加坡01', '🇯🇵 日本01']
    })
  })
})
