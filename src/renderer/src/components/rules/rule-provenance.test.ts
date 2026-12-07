import { describe, expect, it } from 'vitest'
import {
  classifyRuleOrigin,
  isCustomRulesFile,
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
  })
  it('keeps a matching source rule when a custom rule has identical content', () => {
    const item = { type: 'DOMAIN-SUFFIX', payload: 'openai.com', proxy: 'JP' }
    const other = { type: 'DOMAIN-SUFFIX', payload: 'other.com', proxy: 'DIRECT' }
    expect(withoutCustomOccurrences([item, { ...item }, other], [item])).toEqual([item, other])
    expect(withoutCustomOccurrences([item, other], [])).toEqual([item, other])
  })
})
