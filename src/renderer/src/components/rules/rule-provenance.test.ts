import { describe, expect, it } from 'vitest'
import { normalizeRuleType } from '../../../../shared/local-rules'
import {
  classifyRuleOrigin,
  isCustomRulesFile,
  ruleMatchKey,
  sameRule,
  withoutCustomOccurrences
} from './rule-provenance'

describe('rule provenance', () => {
  it('recognizes local custom rules and quick-route override files', () => {
    expect(
      isCustomRulesFile({ id: 'custom-rules', name: 'Custom Rules', type: 'local', ext: 'yaml' })
    ).toBe(true)
    expect(
      isCustomRulesFile({
        id: '1a246529e88',
        name: 'Route: taobao.com',
        type: 'local',
        ext: 'yaml'
      })
    ).toBe(true)
    expect(
      isCustomRulesFile({ id: 'remote', name: 'Custom Rules', type: 'remote', ext: 'yaml' })
    ).toBe(false)
    expect(isCustomRulesFile({ id: 'other', name: 'Imported', type: 'local', ext: 'yaml' })).toBe(
      false
    )
  })
  it('prioritizes an identified source when rule content is ambiguous', () => {
    expect(classifyRuleOrigin(true, false)).toBe('override')
    expect(classifyRuleOrigin(true, true)).toBe('source')
    expect(classifyRuleOrigin(false, true)).toBe('source')
  })
  it('matches the target when editing or deleting a custom rule', () => {
    const entry = { type: 'DOMAIN-SUFFIX', payload: 'example.com', target: 'DIRECT' }
    expect(
      sameRule(entry, { type: 'domain-suffix', payload: 'EXAMPLE.COM', proxy: 'direct' })
    ).toBe(true)
    expect(sameRule(entry, { type: 'DOMAIN-SUFFIX', payload: 'example.com', proxy: 'PROXY' })).toBe(
      false
    )
    expect(
      sameRule(
        { type: 'MATCH', payload: '', target: 'DIRECT' },
        { type: 'MATCH', payload: 'FINAL', proxy: 'DIRECT' }
      )
    ).toBe(true)
    expect(sameRule(entry, { type: 'DomainSuffix', payload: 'example.com', proxy: 'DIRECT' })).toBe(
      true
    )
    expect(
      sameRule(
        { type: 'MATCH', payload: '', target: 'DIRECT' },
        { type: 'Match', payload: 'FINAL', proxy: 'DIRECT' }
      )
    ).toBe(true)
  })
  it('normalizes Mihomo runtime rule types to canonical YAML rule types', () => {
    expect(normalizeRuleType('DomainSuffix')).toBe('DOMAIN-SUFFIX')
    expect(normalizeRuleType('DomainKeyword')).toBe('DOMAIN-KEYWORD')
    expect(normalizeRuleType('IPCIDR')).toBe('IP-CIDR')
    expect(normalizeRuleType('ProcessName')).toBe('PROCESS-NAME')
    expect(normalizeRuleType('Match')).toBe('MATCH')
    expect(ruleMatchKey('DomainSuffix', 'Bilibili.com', 'DIRECT')).toBe(
      ruleMatchKey('DOMAIN-SUFFIX', 'bilibili.com', 'direct')
    )
  })
  it('keeps a matching source rule when a custom rule has identical content', () => {
    const item = { type: 'DOMAIN-SUFFIX', payload: 'openai.com', proxy: 'JP' }
    const other = { type: 'DOMAIN-SUFFIX', payload: 'other.com', proxy: 'DIRECT' }
    expect(withoutCustomOccurrences([item, { ...item }, other], [item])).toEqual([item, other])
    expect(withoutCustomOccurrences([item, other], [])).toEqual([item, other])
  })
})
