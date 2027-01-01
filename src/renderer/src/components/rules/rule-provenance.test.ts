import { describe, expect, it } from 'vitest'
import { normalizeRuleType } from '../../../../shared/local-rules'
import {
  activeOverridesByPriority,
  classifyRuleOrigin,
  isCustomRulesFile,
  orderWithRuntimeFallback,
  ruleMatchKey,
  rulesByOrigin,
  sameRule,
  withoutCustomOccurrences,
  withOriginalRuleOptions
} from './rule-provenance'

describe('rule provenance', () => {
  it('shows the effective fallback below custom and profile rules', () => {
    const fallback = { rule: { type: 'MATCH', proxy: 'Proxy' }, forceOverride: true }
    const app = { rule: { type: 'PROCESS-NAME', proxy: 'DIRECT' }, forceOverride: true }
    const source = { rule: { type: 'Domain', proxy: 'Proxy' } }
    const entries = [fallback, app, source]
    const last = { type: 'Match', proxy: 'Proxy' }
    expect(orderWithRuntimeFallback(entries, last)).toEqual([app, source, fallback])
    expect(orderWithRuntimeFallback(entries, source.rule)).toEqual([fallback, app, source])
    expect(entries[0]).toBe(fallback)
  })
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
  it('shows renamed mobile routing overrides in prepend order without mutating the index', () => {
    const mobile: IOverrideItem = {
      id: 'neo-cli-Android-Routing',
      name: 'My phone',
      type: 'local',
      ext: 'yaml',
      global: true,
      updated: 0
    }
    const custom = { ...mobile, id: 'custom-rules', name: 'Custom Rules' }
    const files = [mobile, { ...mobile, id: 'disabled', global: false }, custom]
    expect(activeOverridesByPriority(files).filter(isCustomRulesFile)).toEqual([custom, mobile])
    expect(files[0]).toBe(mobile)
    expect(isCustomRulesFile({ ...mobile, type: 'remote' })).toBe(false)
    expect(isCustomRulesFile({ ...mobile, ext: 'js' })).toBe(false)
  })
  it('keeps only one displayed occurrence of each migrated GEOIP and MATCH rule', () => {
    const custom = [
      { type: 'GEOIP', payload: 'private', proxy: 'DIRECT' },
      { type: 'MATCH', payload: 'MATCH', proxy: 'Proxy' }
    ]
    const runtime = [
      { type: 'GeoIP', payload: 'private', proxy: 'DIRECT' },
      { type: 'Match', payload: '', proxy: 'Proxy' }
    ]
    expect(withoutCustomOccurrences(runtime, custom)).toEqual([])
  })
  it('preserves flags on same-type edits, clears them on type changes and accepts MATCH', () => {
    const original = 'GEOIP,private,DIRECT,no-resolve'
    expect(withOriginalRuleOptions(original, 'GEOIP,CN,Proxy')).toBe('GEOIP,CN,Proxy,no-resolve')
    expect(withOriginalRuleOptions('GEOIP,CN,DIRECT,src', 'GEOIP,CN,Proxy')).toBe(
      'GEOIP,CN,Proxy,src'
    )
    expect(withOriginalRuleOptions(original, 'MATCH,Proxy')).toBe('MATCH,Proxy')
    expect(withOriginalRuleOptions('MATCH,DIRECT', 'MATCH,Proxy')).toBe('MATCH,Proxy')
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
  it('filters manual rules without mistaking an identical profile rule for an override', () => {
    const manual = { type: 'GEOIP', payload: 'cn', proxy: 'DIRECT' }
    const profile = { type: 'GeoIP', payload: 'cn', proxy: 'DIRECT' }
    const runtime = [manual, profile]
    const all = rulesByOrigin(runtime, [manual], 'all')
    expect(all).toEqual({ sourceRules: [profile], manualRules: [manual] })
    expect(rulesByOrigin(runtime, [manual], 'overrides')).toEqual({
      sourceRules: [],
      manualRules: [manual]
    })
    for (const source of ['profile:example', 'override:subscription']) {
      expect(rulesByOrigin(runtime, [manual], source)).toEqual({
        sourceRules: [profile],
        manualRules: []
      })
    }
    expect(rulesByOrigin(runtime, [], 'overrides')).toEqual({ sourceRules: [], manualRules: [] })
  })
  it('keeps a matching source rule when a custom rule has identical content', () => {
    const item = { type: 'DOMAIN-SUFFIX', payload: 'openai.com', proxy: 'JP' }
    const other = { type: 'DOMAIN-SUFFIX', payload: 'other.com', proxy: 'DIRECT' }
    expect(withoutCustomOccurrences([item, { ...item }, other], [item])).toEqual([item, other])
    expect(withoutCustomOccurrences([item, other], [])).toEqual([item, other])
  })
})
