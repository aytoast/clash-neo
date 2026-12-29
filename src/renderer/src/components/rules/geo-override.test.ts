import { describe, expect, it, vi } from 'vitest'
import { parse, stringify } from 'yaml'
import { geoEntryKey, geoRuleKey, type GeoRuleType } from './geo-rule-key'
import { saveGeoRule } from './geosite-override'

function fixture(initial: string[] = []) {
  let raw = stringify({ '+rules': initial })
  const item: IOverrideItem = {
    id: 'custom-rules',
    global: true,
    type: 'local',
    ext: 'yaml',
    name: 'Custom Rules',
    updated: 1
  }
  const storage = {
    getOverrideConfig: async () => ({ items: [item] }),
    getOverride: vi.fn(async () => raw),
    setOverride: vi.fn(async (_id: string, _ext: string, value: string) => {
      raw = value
    }),
    addOverrideItem: async () => {
      throw new Error('Unexpected new override')
    },
    removeOverrideItem: async () => {
      throw new Error('Unexpected file removal')
    },
    mihomoHotReloadConfig: vi.fn(async () => {}),
    mihomoRules: vi.fn(async (): Promise<IMihomoRulesInfo> => ({ rules: [] }))
  }
  return {
    storage,
    routes: (): string[] => parse(raw)['+rules'],
    runtime: (type: string, payload: string) =>
      storage.mihomoRules.mockResolvedValue({
        rules: [{ type, payload, proxy: 'Sample', index: 0, size: -1 }]
      })
  }
}

describe('Database rule identity', () => {
  it('matches normalized types and payloads including IPv6 CIDR aliases', () => {
    expect(geoRuleKey('IP-CIDR6', '2001:0DB8::/32')).toBe(geoRuleKey('IPCIDR', '2001:db8::/32'))
    expect(geoEntryKey('IP-CIDR6', '2001:db8::/32')).toBe(geoRuleKey('IPCIDR', '2001:db8::/32'))
    expect(geoEntryKey('DOMAIN-REGEX', '^A$')).toBe(geoRuleKey('DomainRegex', '^A$'))
    expect(geoEntryKey('DOMAIN-SUFFIX', 'A.com')).toBe(geoRuleKey('DomainSuffix', 'a.com'))
    expect(geoRuleKey('GeoIP', 'cn')).toBe(geoRuleKey('GEOIP', 'CN', ['no-resolve']))
    expect(geoRuleKey('IPASN', '13335')).toBe(geoRuleKey('IP-ASN', '13335'))
    expect(geoRuleKey('DomainRegex', 'A')).not.toBe(geoRuleKey('DOMAIN-REGEX', 'a'))
    expect(geoRuleKey('GEOIP', 'CN', ['src'])).toBe(geoRuleKey('SrcGeoIP', 'cn'))
    expect(geoRuleKey('SrcIPASN', '13335')).not.toBe(geoRuleKey('IP-ASN', '13335'))
  })
})

describe('Database rule overrides', () => {
  it.each([
    ['GEOSITE', 'CATEGORY-AI-!CN', 'GeoSite', 'category-ai-!cn', 'GEOSITE,category-ai-!cn,Sample'],
    ['GEOIP', '!CN', 'GeoIP', '!cn', 'GEOIP,!CN,Sample'],
    ['IP-ASN', '13335', 'IPASN', '13335', 'IP-ASN,13335,Sample'],
    ['DOMAIN', 'Upper.Example', 'Domain', 'upper.example', 'DOMAIN,Upper.Example,Sample'],
    ['DOMAIN-SUFFIX', 'A.COM', 'DomainSuffix', 'a.com', 'DOMAIN-SUFFIX,A.COM,Sample'],
    ['DOMAIN-KEYWORD', 'Case', 'DomainKeyword', 'case', 'DOMAIN-KEYWORD,Case,Sample'],
    ['DOMAIN-REGEX', '^A{1,3}$', 'DomainRegex', '^A{1,3}$', 'DOMAIN-REGEX,^A{1,3}$,Sample'],
    ['IP-CIDR', '192.0.2.0/24', 'IPCIDR', '192.0.2.0/24', 'IP-CIDR,192.0.2.0/24,Sample,no-resolve'],
    [
      'IP-CIDR6',
      '2001:db8::/32',
      'IPCIDR',
      '2001:db8::/32',
      'IP-CIDR6,2001:db8::/32,Sample,no-resolve'
    ]
  ] as const)(
    'adds and removes %s without dropping unrelated rules',
    async (type, name, actual, payload, expected) => {
      const previous = ['DOMAIN,other.test,DIRECT']
      const { storage, runtime, routes } = fixture(previous)
      runtime(actual, payload)
      await saveGeoRule(storage, type, name, 'Sample', undefined)
      expect(routes()).toEqual([expected, ...previous])
      await saveGeoRule(storage, type, name, undefined, 'Sample')
      expect(routes()).toEqual(previous)
    }
  )

  it('preserves both src syntax variants and no-resolve on edited destination rules', async () => {
    const keep = ['SRC-GEOIP,CN,DIRECT', 'GEOIP,CN,Group,src,no-resolve', 'GEOIP,CN,Later']
    const { storage, runtime, routes } = fixture([
      keep[0],
      keep[1],
      'GEOIP,CN,Old,no-resolve',
      keep[2]
    ])
    runtime('GeoIP', 'cn')
    await saveGeoRule(storage, 'GEOIP', 'CN', 'Sample', 'Old')
    expect(routes()).toEqual([keep[0], keep[1], 'GEOIP,CN,Sample,no-resolve', keep[2]])
    await saveGeoRule(storage, 'GEOIP', 'CN', undefined, 'Sample')
    expect(routes()).toEqual(keep)
  })

  it('never uses a src rule as evidence of a loaded destination rule', async () => {
    const before = ['IP-ASN,13335,Sample,src']
    const { storage, runtime, routes } = fixture(before)
    runtime('SrcIPASN', '13335')
    await expect(saveGeoRule(storage, 'IP-ASN', '13335', 'Sample', undefined)).rejects.toThrow(
      'not loaded'
    )
    expect(routes()).toEqual(before)
    expect(storage.mihomoHotReloadConfig).toHaveBeenCalledTimes(2)
  })

  it('rejects concurrent saves on the same store and releases its lock on failure', async () => {
    const { storage, runtime } = fixture()
    const first = saveGeoRule(storage, 'IP-ASN', '13335', 'Sample', 'stale')
    await expect(saveGeoRule(storage, 'GEOIP', 'CN', 'Sample', undefined)).rejects.toThrow(
      'being saved'
    )
    await expect(first).rejects.toThrow('Route changed')
    runtime('GeoIP', 'cn')
    await saveGeoRule(storage, 'GEOIP', 'CN', 'Sample', undefined)
    expect(storage.setOverride).toHaveBeenCalledTimes(1)
  })

  it('does not overwrite another edit that lands before the write', async () => {
    const { storage } = fixture()
    storage.getOverride.mockResolvedValueOnce('+rules: []').mockResolvedValueOnce('newer')
    await expect(saveGeoRule(storage, 'GEOIP', 'CN', 'Sample', undefined)).rejects.toThrow(
      'Custom Rules changed'
    )
    expect(storage.setOverride).not.toHaveBeenCalled()
  })

  it.each([
    ['GEOIP', 'CN,evil'],
    ['IP-ASN', '-1'],
    ['IP-ASN', '4294967296'],
    ['IP-CIDR', '999.0.0.1/32'],
    ['IP-CIDR6', '192.0.2.0/24'],
    ['IP-CIDR6', '::/129'],
    ['IP-CIDR6', ':::/64'],
    ['DOMAIN-REGEX', '^A{1,3}$,DIRECT'],
    ['DOMAIN', 'a.com\nMATCH,DIRECT'],
    ['DOMAIN-SUFFIX', 'test.com,src'],
    ['IP-ASN,13335' as GeoRuleType, '1']
  ] as const)('rejects unsafe fields %s %s before touching storage', async (type, name) => {
    const { storage } = fixture()
    await expect(saveGeoRule(storage, type, name, 'Sample', undefined)).rejects.toThrow('Invalid')
    expect(storage.getOverride).not.toHaveBeenCalled()
  })
})
