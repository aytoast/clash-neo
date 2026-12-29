import { describe, expect, it } from 'vitest'
import { formatGroupSelectionLabel, resolveExitTarget, shouldUseDashboardEgress } from './egress'

function makeGroup(name: string, type: MihomoGroupType, now: string): IMihomoMixedGroup {
  return {
    name,
    type,
    now,
    all: [],
    alive: true,
    history: [],
    hidden: false,
    tfo: false,
    udp: true,
    xudp: false,
    extra: {},
    icon: ''
  }
}

describe('formatGroupSelectionLabel', () => {
  it('formats a direct leaf node with promotional tags stripped', () => {
    const autoGroup = makeGroup('Auto', 'URLTest', '🇸🇬 新加坡01[直连]')
    const groups = [autoGroup]
    const groupMap = new Map(groups.map((g) => [g.name, g]))

    expect(formatGroupSelectionLabel(groups, groupMap, autoGroup)).toBe('🇸🇬 新加坡01')
  })

  it('formats a nested proxy group together with its active leaf node', () => {
    const sgNode = {
      id: 'sg-1',
      name: '🇸🇬 新加坡01[直连]',
      type: 'Shadowsocks' as const,
      alive: true,
      history: [{ time: '', delay: 38 }],
      tfo: false,
      udp: true,
      xudp: false,
      uot: false,
      mptcp: false,
      smux: false,
      extra: {}
    }
    const sgGroup: IMihomoMixedGroup = {
      ...makeGroup('SG', 'URLTest', '🇸🇬 新加坡01[直连]'),
      all: [sgNode]
    }
    const autoGroup: IMihomoMixedGroup = {
      ...makeGroup('Auto', 'URLTest', 'SG'),
      all: [{ ...sgGroup, all: ['🇸🇬 新加坡01[直连]'] }]
    }
    const groups = [autoGroup, sgGroup]
    const groupMap = new Map(groups.map((g) => [g.name, g]))

    expect(formatGroupSelectionLabel(groups, groupMap, autoGroup)).toBe('SG · 🇸🇬 新加坡01')
  })

  it('handles nested group with no leaf, builtin targets, and empty selection', () => {
    const hkGroup = makeGroup('HK', 'URLTest', '')
    const directAuto = makeGroup('Auto', 'URLTest', 'DIRECT')
    const nestedDirectGroup = makeGroup('SG', 'Selector', 'REJECT')
    const nestedAuto = makeGroup('Auto', 'URLTest', 'HK')
    const emptyAuto = makeGroup('Auto', 'URLTest', '')
    const groups = [hkGroup, nestedDirectGroup]
    const groupMap = new Map(groups.map((g) => [g.name, g]))

    expect(formatGroupSelectionLabel(groups, groupMap, nestedAuto)).toBe('HK')
    expect(formatGroupSelectionLabel(groups, groupMap, directAuto)).toBe('Direct')
    expect(formatGroupSelectionLabel(groups, groupMap, makeGroup('Auto', 'URLTest', 'SG'))).toBe(
      'SG · Blocked'
    )
    expect(formatGroupSelectionLabel(groups, groupMap, emptyAuto)).toBeNull()
  })

  it('ignores local CN or disconnected egress geo when a non-CN node is selected', () => {
    expect(shouldUseDashboardEgress({ countryCode: 'CN' }, 'SG', false)).toBe(false)
    expect(shouldUseDashboardEgress({ countryCode: 'CN' }, 'SG', true)).toBe(false)
    expect(shouldUseDashboardEgress({ countryCode: 'HK' }, 'SG', true)).toBe(false)
    expect(shouldUseDashboardEgress({ countryCode: 'SG' }, 'SG', true)).toBe(true)
    expect(shouldUseDashboardEgress({ countryCode: 'SG' }, 'SG', false)).toBe(false)
    expect(shouldUseDashboardEgress({ countryCode: 'CN' }, 'DIRECT', true)).toBe(false)
  })

  it('displays member latency as soon as any node in a group has latency', () => {
    const untestedNode = {
      id: 'sg-1',
      name: '🇸🇬 新加坡01',
      type: 'Shadowsocks' as const,
      alive: true,
      history: [],
      tfo: false,
      udp: true,
      xudp: false,
      uot: false,
      mptcp: false,
      smux: false,
      extra: {}
    }
    const testedNode = {
      ...untestedNode,
      id: 'sg-2',
      name: '🇸🇬 新加坡02',
      history: [{ time: '', delay: 42 }]
    }
    const sgGroup: IMihomoMixedGroup = {
      ...makeGroup('SG', 'URLTest', '🇸🇬 新加坡01'),
      all: [untestedNode, testedNode]
    }
    const groups = [sgGroup]
    const groupMap = new Map(groups.map((g) => [g.name, g]))

    expect(resolveExitTarget(groups, groupMap, 'SG').delay).toBe(42)
  })
})
