import { describe, expect, it } from 'vitest'
import {
  buildUnifiedSources,
  filterProxySources,
  filterRuleSources,
  getGeoSourceForRuleType,
  inspectProfileCapabilities,
  matchesGeoSourceRule
} from './sources'

describe('unified source classification', () => {
  it('classifies profiles that provide both proxies and rules', () => {
    const caps = inspectProfileCapabilities(`
proxies:
  - { name: HK-01, type: ss, server: 1.1.1.1, port: 443 }
rules:
  - DOMAIN-SUFFIX,openai.com,Proxy
  - MATCH,DIRECT
`)
    expect(caps.providesProxies).toBe(true)
    expect(caps.providesRules).toBe(true)
    expect(caps.proxyCount).toBe(1)
    expect(caps.ruleCount).toBe(2)
    expect(caps.ruleKeys.has('DOMAINSUFFIX:openai.com')).toBe(true)
    expect(caps.ruleKeys.has('MATCH')).toBe(true)
  })

  it('classifies rule-only profiles as routing sources without proxy capability', () => {
    const caps = inspectProfileCapabilities(`
rules:
  - DOMAIN-SUFFIX,taobao.com,DIRECT
  - GEOSITE,cn,DIRECT
`)
    expect(caps.providesProxies).toBe(false)
    expect(caps.providesRules).toBe(true)
    expect(caps.proxyCount).toBe(0)
    expect(caps.ruleCount).toBe(2)
  })

  it('classifies proxy-only profiles as proxy sources without routing rule capability', () => {
    const caps = inspectProfileCapabilities(`
proxies:
  - { name: JP-01, type: vmess, server: 2.2.2.2, port: 443 }
`)
    expect(caps.providesProxies).toBe(true)
    expect(caps.providesRules).toBe(false)
    expect(caps.proxyCount).toBe(1)
    expect(caps.ruleCount).toBe(0)
  })

  it('unifies profiles, rule overrides, and geo sources under one source model', () => {
    const fullProfile: IProfileItem = {
      id: 'sub-full',
      name: 'CokeCloud',
      type: 'remote',
      url: 'https://example.com/sub.yaml'
    }
    const rulesOnlyProfile: IProfileItem = {
      id: 'rules-only',
      name: 'CN Rules',
      type: 'local'
    }
    const proxyOnlyProfile: IProfileItem = {
      id: 'proxies-only',
      name: 'JP Nodes',
      type: 'remote',
      url: 'https://example.com/nodes.yaml'
    }
    const overrideRuleSource: IOverrideItem = {
      id: 'ovr-ads',
      name: 'AdBlock',
      type: 'remote',
      url: 'https://example.com/ads.yaml',
      ext: 'yaml',
      global: true,
      updated: 0
    }
    const customRulesFile: IOverrideItem = {
      id: 'custom-rules',
      name: 'Custom Rules',
      type: 'local',
      ext: 'yaml',
      global: true,
      updated: 0
    }

    const sources = buildUnifiedSources({
      profileItems: [fullProfile, rulesOnlyProfile, proxyOnlyProfile],
      profileCapabilities: {
        'sub-full': {
          proxyCount: 10,
          ruleCount: 50,
          providesProxies: true,
          providesRules: true,
          ruleKeys: new Set()
        },
        'rules-only': {
          proxyCount: 0,
          ruleCount: 25,
          providesProxies: false,
          providesRules: true,
          ruleKeys: new Set()
        },
        'proxies-only': {
          proxyCount: 8,
          ruleCount: 0,
          providesProxies: true,
          providesRules: false,
          ruleKeys: new Set()
        }
      },
      overrideItems: [overrideRuleSource, customRulesFile]
    })

    const proxyIds = filterProxySources(sources).map((s) => s.id)
    expect(proxyIds).toEqual(['profile:sub-full', 'profile:proxies-only'])

    const ruleIds = filterRuleSources(sources).map((s) => s.id)
    expect(ruleIds).toEqual([
      'profile:sub-full',
      'profile:rules-only',
      'override:ovr-ads',
      'geo:geoip',
      'geo:geosite',
      'geo:mmdb',
      'geo:asn'
    ])
  })

  it('matches geo rule types to normalized geo sources', () => {
    expect(matchesGeoSourceRule('GEOSITE', 'geosite')).toBe(true)
    expect(matchesGeoSourceRule('GEOIP', 'geoip')).toBe(true)
    expect(matchesGeoSourceRule('IP-ASN', 'asn')).toBe(true)
    expect(getGeoSourceForRuleType('GEOSITE')?.label).toBe('GeoSite')
    expect(getGeoSourceForRuleType('SRC-GEOIP')?.label).toBe('GeoIP')
    expect(getGeoSourceForRuleType('DOMAIN-SUFFIX')).toBeNull()
  })
})
