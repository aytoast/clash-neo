import { beforeEach, describe, expect, it, vi } from 'vitest'
import { applyLinkedSourcesToProfile } from './runtime-source-adapter'

const calls = vi.hoisted(() => ({ catalog: vi.fn(), targets: vi.fn() }))
vi.mock('./source-catalog', () => ({
  getUnifiedProxyCatalog: calls.catalog,
  getCatalogProbeTargets: calls.targets
}))
const base = {
  proxies: [{ name: 'Old', type: 'http', server: 'old.invalid', port: 8080 }],
  'proxy-groups': [{ name: 'Select', type: 'select', proxies: ['Old'] }],
  rules: ['MATCH,Select']
}
beforeEach(() => {
  vi.resetAllMocks()
  calls.catalog.mockResolvedValue({
    sources: [
      { id: '@base', status: 'ready' },
      { id: 'source', status: 'ready' }
    ],
    proxies: [
      { id: 'old', name: 'Old', origins: [{ sourceId: '@base', originalName: 'Old' }] },
      {
        id: 'new',
        name: 'New',
        origins: [{ sourceId: 'source', originalName: 'New', runtimeName: '[source] New' }]
      }
    ]
  })
  calls.targets.mockResolvedValue([
    { id: 'new', definition: { name: 'New', type: 'http', server: 'new.invalid', port: 8080 } }
  ])
})

describe('applying linked sources', () => {
  it('preserves a DIRECT dialer in a merged source node', async () => {
    calls.targets.mockResolvedValue([
      {
        id: 'new',
        definition: {
          name: 'New',
          type: 'http',
          server: 'new.invalid',
          port: 8080,
          'dialer-proxy': 'DIRECT'
        },
        dependencies: []
      }
    ])
    const result = await applyLinkedSourcesToProfile(base)
    expect(result.profile.proxies.find((node) => node.name === 'New')?.['dialer-proxy']).toBe(
      'DIRECT'
    )
  })
  it('merges source identities into the active profile', async () => {
    const result = await applyLinkedSourcesToProfile(base)
    expect(result.incomplete).toBe(false)
    expect(result.profile.proxies.map((node) => node.name)).toEqual(['Old', 'New'])
    expect(result.profile['proxy-groups'][0].proxies).toEqual(['Old', 'New'])
    expect(result.profile.rules).toEqual(base.rules)
  })

  it('preserves the active profile if source data is incomplete', async () => {
    calls.catalog.mockResolvedValue({
      sources: [{ id: 'source', status: 'partial' }],
      proxies: []
    })
    const result = await applyLinkedSourcesToProfile(base)
    expect(result).toEqual({ profile: base, incomplete: true, usable: false })
    expect(calls.targets).not.toHaveBeenCalled()
  })

  it('refuses to apply a changing source catalog', async () => {
    calls.targets.mockResolvedValue([])
    await expect(applyLinkedSourcesToProfile(base)).rejects.toThrow('changed')
  })

  it('resolves reused dialer names against the node’s own source', async () => {
    const origin = (sourceId: string, originalName: string) => ({
      sourceId,
      originalName,
      runtimeName: originalName
    })
    calls.catalog.mockResolvedValue({
      sources: ['@base', 'a', 'b'].map((id) => ({ id, status: 'ready' })),
      proxies: [
        { id: 'a-hop', name: 'Hop A', origins: [origin('a', 'hop')] },
        { id: 'a-exit', name: 'Exit A', origins: [origin('a', 'exit')] },
        { id: 'b-hop', name: 'Hop B', origins: [origin('b', 'hop')] },
        { id: 'b-exit', name: 'Exit B', origins: [origin('b', 'exit')] }
      ]
    })
    const node = (name: string, server: string) => ({ name, type: 'http', server, port: 8080 })
    const hopA = node('hop', 'a-hop.invalid')
    const hopB = node('hop', 'b-hop.invalid')
    calls.targets.mockResolvedValue([
      { id: 'a-hop', definition: hopA },
      {
        id: 'a-exit',
        definition: { ...node('exit', 'a-exit.invalid'), 'dialer-proxy': 'hop' },
        dependencies: [hopA]
      },
      { id: 'b-hop', definition: hopB },
      {
        id: 'b-exit',
        definition: { ...node('exit', 'b-exit.invalid'), 'dialer-proxy': 'hop' },
        dependencies: [hopB]
      }
    ])
    const result = await applyLinkedSourcesToProfile(base)
    expect(result.profile.proxies.find((proxy) => proxy.name === 'Exit A')?.['dialer-proxy']).toBe(
      'Hop A'
    )
    expect(result.profile.proxies.find((proxy) => proxy.name === 'Exit B')?.['dialer-proxy']).toBe(
      'Hop B'
    )
  })

  it('does not use a similarly named node from a different source when a dialer is missing', async () => {
    calls.catalog.mockResolvedValue({
      sources: ['@base', 'a', 'b'].map((id) => ({ id, status: 'ready' })),
      proxies: [
        {
          id: 'a-exit',
          name: 'Exit A',
          origins: [{ sourceId: 'a', originalName: 'exit', runtimeName: 'exit' }]
        },
        {
          id: 'b-hop',
          name: 'Hop B',
          origins: [{ sourceId: 'b', originalName: 'hop', runtimeName: 'hop' }]
        }
      ]
    })
    calls.targets.mockResolvedValue([
      {
        id: 'a-exit',
        definition: {
          name: 'exit',
          type: 'http',
          server: 'exit.invalid',
          port: 8080,
          'dialer-proxy': 'hop'
        }
      },
      { id: 'b-hop', definition: { name: 'hop', type: 'http', server: 'hop.invalid', port: 8080 } }
    ])
    await expect(applyLinkedSourcesToProfile(base)).rejects.toThrow('reference')
  })
})
