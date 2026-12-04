import { describe, expect, it } from 'vitest'
import { mergeAdditionalProxySources } from './runtime-source-merge'

const node = (name: string, server: string) => ({ name, type: 'http', server, port: 8080 })
const base = () => ({
  proxies: [node('Original', 'same.invalid')],
  'proxy-groups': [
    { name: 'Select', type: 'select', proxies: ['Original', 'DIRECT'] },
    { name: 'Auto', type: 'url-test', proxies: ['Original'] }
  ],
  rules: ['MATCH,Select']
})

describe('merging sources into a running configuration', () => {
  it('keeps the selected Hysteria2 node when a source has the same hopping ports', () => {
    const definition = {
      type: 'hysteria2',
      server: 'example.invalid',
      ports: '10000-10100',
      password: 'secret'
    }
    const original = {
      proxies: [{ name: 'Selected', ...definition }],
      'proxy-groups': [{ name: 'Select', type: 'select', proxies: ['Selected', 'DIRECT'] }],
      rules: ['MATCH,Select']
    }
    const merged = mergeAdditionalProxySources(original, [
      {
        id: 'source',
        name: 'New label',
        definition: { name: 'New label', ...definition }
      }
    ])
    expect(merged.proxies).toEqual(original.proxies)
    expect(merged['proxy-groups'][0].proxies).toEqual(['Selected', 'DIRECT'])
  })
  it('adds unique source nodes to selectors while preserving existing nodes and routing', () => {
    const original = base()
    const merged = mergeAdditionalProxySources(original, [
      { id: 'duplicate', name: 'Copy', definition: node('Copy', 'same.invalid') },
      { id: 'unique', name: 'New', definition: node('New', 'new.invalid') },
      { id: 'unique-copy', name: 'Another', definition: node('Another', 'new.invalid') }
    ])
    expect(merged.proxies).toEqual([node('Original', 'same.invalid'), node('New', 'new.invalid')])
    expect(merged['proxy-groups'][0].proxies).toEqual(['Original', 'DIRECT', 'New'])
    expect(merged['proxy-groups'][1]).toEqual(original['proxy-groups'][1])
    expect(merged.rules).toEqual(original.rules)
    expect(original.proxies).toHaveLength(1)
  })

  it('avoids collisions with existing node or group names deterministically', () => {
    const extra = [
      { id: 'proxy-123456789', name: 'Original', definition: node('x', 'new.invalid') }
    ]
    const first = mergeAdditionalProxySources(base(), extra)
    const second = mergeAdditionalProxySources(base(), extra)
    expect(first).toEqual(second)
    expect(first.proxies[1].name).not.toBe('Original')
    expect(first['proxy-groups'][0].proxies).toContain(first.proxies[1].name)
  })

  it('rejects unresolved chained proxies instead of changing their behavior', () => {
    expect(() =>
      mergeAdditionalProxySources(base(), [
        {
          id: 'chained',
          name: 'Chained',
          definition: { ...node('Chained', 'new.invalid'), 'dialer-proxy': 'Missing' }
        }
      ])
    ).toThrow('reference')
  })

  it('preserves source-specific chains when different sources reuse a node name', () => {
    const merged = mergeAdditionalProxySources(base(), [
      { id: 'a-hop', name: 'Hop A', definition: node('hop', 'a-hop.invalid') },
      {
        id: 'a-exit',
        name: 'Exit A',
        definition: { ...node('exit', 'a-exit.invalid'), 'dialer-proxy': 'hop' },
        dialerId: 'a-hop'
      },
      { id: 'b-hop', name: 'Hop B', definition: node('hop', 'b-hop.invalid') },
      {
        id: 'b-exit',
        name: 'Exit B',
        definition: { ...node('exit', 'b-exit.invalid'), 'dialer-proxy': 'hop' },
        dialerId: 'b-hop'
      }
    ])
    expect(merged.proxies.find((proxy) => proxy.name === 'Exit A')?.['dialer-proxy']).toBe('Hop A')
    expect(merged.proxies.find((proxy) => proxy.name === 'Exit B')?.['dialer-proxy']).toBe('Hop B')
  })
  it('reuses an equivalent chain already present in the active configuration', () => {
    const existing = {
      proxies: [
        node('Original hop', 'hop.invalid'),
        { ...node('Original exit', 'exit.invalid'), 'dialer-proxy': 'Original hop' }
      ],
      'proxy-groups': [{ name: 'Select', type: 'select', proxies: ['Original exit'] }],
      rules: ['MATCH,Select']
    }
    const hop = node('New hop', 'hop.invalid')
    const merged = mergeAdditionalProxySources(existing, [
      { id: 'hop', name: 'New hop', definition: hop },
      {
        id: 'exit',
        name: 'New exit',
        definition: { ...node('New exit', 'exit.invalid'), 'dialer-proxy': 'New hop' },
        dialerId: 'hop',
        dependencies: [hop]
      }
    ])
    expect(merged.proxies.map((proxy) => proxy.name)).toEqual(['Original hop', 'Original exit'])
    expect(merged['proxy-groups'][0].proxies).toEqual(['Original exit', 'Original hop'])
  })
})
