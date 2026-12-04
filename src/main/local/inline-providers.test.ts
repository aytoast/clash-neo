import { describe, expect, it } from 'vitest'
import { isPlainProviderFilter, readInlineProxyProviders } from './inline-providers'

describe('inline provider contents', () => {
  it('applies the DIRECT dialer override', () => {
    const node = { name: 'one', type: 'http', server: 'one.invalid', port: 8080 }
    expect(
      readInlineProxyProviders({
        source: { type: 'inline', payload: [node], override: { 'dialer-proxy': 'DIRECT' } }
      })
    ).toEqual({
      complete: true,
      nodes: [{ ...node, 'dialer-proxy': 'DIRECT' }]
    })
  })
  it('applies supported provider overrides after filtering without modifying the source', () => {
    const node = { name: 'HK-one', type: 'http', server: 'one.invalid', port: 8080, udp: true }
    const result = readInlineProxyProviders({
      source: {
        type: 'inline',
        filter: 'HK-',
        payload: [node],
        override: { udp: false, 'skip-cert-verify': true, 'additional-suffix': '-new' }
      }
    })
    expect(result).toEqual({
      complete: true,
      nodes: [{ ...node, name: 'HK-one-new', udp: false, 'skip-cert-verify': true }]
    })
    expect(node).toEqual({
      name: 'HK-one',
      type: 'http',
      server: 'one.invalid',
      port: 8080,
      udp: true
    })
  })
  it('marks unknown or ill-typed provider overrides incomplete', () => {
    const payload = [{ name: 'one', type: 'http', server: 'one.invalid', port: 8080 }]
    for (const override of [
      { udp: 'false' },
      { 'override-expr': ['unknown'] },
      { 'dialer-proxy': 'group' }
    ]) {
      expect(
        readInlineProxyProviders({ source: { type: 'inline', payload, override } }).complete
      ).toBe(false)
    }
  })
  it('filters the original name before applying prefix and suffix overrides', () => {
    const payload = [{ name: 'node', type: 'http', server: 'one.invalid', port: 8080 }]
    const result = readInlineProxyProviders({
      source: {
        type: 'inline',
        payload,
        filter: 'node',
        override: { 'additional-prefix': 'HK-', 'additional-suffix': '-fast' }
      }
    })
    expect(result.nodes[0].name).toBe('HK-node-fast')
    expect(result.complete).toBe(true)
    expect(
      readInlineProxyProviders({
        source: { type: 'inline', payload, filter: 'HK-', override: { 'additional-prefix': 'HK-' } }
      }).complete
    ).toBe(false)
  })
  it('treats a null override as no override', () => {
    const node = { name: 'one', type: 'http', server: 'one.invalid', port: 8080 }
    expect(
      readInlineProxyProviders({ source: { type: 'inline', payload: [node], override: null } })
    ).toEqual({ complete: true, nodes: [node] })
  })
  it('rejects each regular-expression metacharacter', () => {
    for (const character of ['\\', '^', '$', '.', '*', '+', '?', '(', ')', '[', ']', '{', '}', '|'])
      expect(isPlainProviderFilter(`a${character}b`), character).toBe(false)
    expect(isPlainProviderFilter('HK`JP-01')).toBe(true)
  })
  it('matches provider type exclusions and duplicate-name handling', () => {
    const first = { name: 'one', type: 'http', server: 'first.invalid', port: 8080 }
    const result = readInlineProxyProviders({
      source: {
        type: 'inline',
        'exclude-type': 'SS|socks5',
        payload: [
          first,
          { ...first, server: 'different.invalid' },
          { name: 'excluded', type: 'ss', server: 'ss.invalid', port: 443 },
          { name: 'two', type: 'http', server: 'second.invalid', port: 8080 }
        ]
      }
    })
    expect(result.complete).toBe(true)
    expect(result.nodes).toEqual([
      first,
      { name: 'two', type: 'http', server: 'second.invalid', port: 8080 }
    ])
  })
  it('matches plain-text filters in the same order as provider expressions', () => {
    const nodes = ['JP 01', 'HK slow', 'US', 'HK 02'].map((name) => ({
      name,
      type: 'http',
      server: 'example.invalid',
      port: 8080
    }))
    expect(
      readInlineProxyProviders({
        source: { type: 'inline', filter: 'HK`JP', 'exclude-filter': 'slow', payload: nodes }
      })
    ).toEqual({ nodes: [nodes[3], nodes[0]], complete: true })
  })
  it('keeps regular expressions outside the supported subset incomplete', () => {
    expect(
      readInlineProxyProviders({
        source: {
          type: 'inline',
          filter: '^first',
          payload: [{ name: 'first', type: 'http', server: 'first.invalid', port: 8080 }]
        }
      }).complete
    ).toBe(false)
  })
})
