import { describe, expect, it } from 'vitest'
import { hasRenderableGroupMembers, resolveProxiesEmptyState } from './proxy-list-helpers'

describe('resolveProxiesEmptyState', () => {
  it('returns no-sources state when no profiles exist', () => {
    const state = resolveProxiesEmptyState({
      hasProfiles: false,
      selectedSourceLabel: null,
      searchValue: '',
      groupCount: 0,
      visibleRowCounts: []
    })
    expect(state?.kind).toBe('no-sources')
    expect(state?.showClearSearch).toBe(false)
    expect(state?.showClearSource).toBe(false)
  })

  it('returns empty-source state with source reset action when filtered source has no groups', () => {
    const state = resolveProxiesEmptyState({
      hasProfiles: true,
      selectedSourceLabel: 'GLaDOS',
      searchValue: '',
      groupCount: 0,
      visibleRowCounts: []
    })
    expect(state?.kind).toBe('empty-source')
    expect(state?.title).toContain('GLaDOS')
    expect(state?.showClearSource).toBe(true)
    expect(state?.showClearSearch).toBe(false)
  })

  it('returns no-search-results state when search matches zero proxies across groups', () => {
    const state = resolveProxiesEmptyState({
      hasProfiles: true,
      selectedSourceLabel: 'CokeCloud',
      searchValue: 'nonexistent-node',
      groupCount: 3,
      visibleRowCounts: [0, 0, 0]
    })
    expect(state?.kind).toBe('no-search-results')
    expect(state?.description).toContain('nonexistent-node')
    expect(state?.description).toContain('CokeCloud')
    expect(state?.showClearSearch).toBe(true)
    expect(state?.showClearSource).toBe(true)
  })

  it('returns null when groups are collapsed without search or when search has results', () => {
    expect(
      resolveProxiesEmptyState({
        hasProfiles: true,
        selectedSourceLabel: null,
        searchValue: '',
        groupCount: 2,
        visibleRowCounts: [0, 0]
      })
    ).toBeNull()

    expect(
      resolveProxiesEmptyState({
        hasProfiles: true,
        selectedSourceLabel: null,
        searchValue: 'HK',
        groupCount: 2,
        visibleRowCounts: [0, 2]
      })
    ).toBeNull()
  })
})

describe('hasRenderableGroupMembers', () => {
  it('excludes groups whose only entries are info banners or empty nested groups', () => {
    const otherGroup = {
      name: 'Other',
      all: [{ name: '导航页：www.可乐云.net' }]
    } as Pick<IMihomoMixedGroup, 'name' | 'all'>
    const wrapperOnlyEmpty = {
      name: 'EmptyWrapper',
      all: [{ name: 'Other' }]
    } as Pick<IMihomoMixedGroup, 'name' | 'all'>
    const hkGroup = {
      name: 'HK',
      all: [{ name: '导航页：www.可乐云.net' }, { name: '🇭🇰 香港A[BGP]' }]
    } as Pick<IMihomoMixedGroup, 'name' | 'all'>
    const cyclicA = { name: 'CycleA', all: [{ name: 'CycleB' }] } as Pick<
      IMihomoMixedGroup,
      'name' | 'all'
    >
    const cyclicB = { name: 'CycleB', all: [{ name: 'CycleA' }] } as Pick<
      IMihomoMixedGroup,
      'name' | 'all'
    >
    const map = new Map([
      ['Other', otherGroup],
      ['EmptyWrapper', wrapperOnlyEmpty],
      ['HK', hkGroup],
      ['CycleA', cyclicA],
      ['CycleB', cyclicB]
    ])

    expect(hasRenderableGroupMembers(otherGroup, map)).toBe(false)
    expect(hasRenderableGroupMembers(wrapperOnlyEmpty, map)).toBe(false)
    expect(hasRenderableGroupMembers(cyclicA, map)).toBe(false)
    expect(hasRenderableGroupMembers(hkGroup, map)).toBe(true)
  })
})
