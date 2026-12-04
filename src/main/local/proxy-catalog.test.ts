import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { reconcileProxyCatalog, resolvedChainFingerprint, type CatalogState } from './proxy-catalog'

const node = (name: string, extra: Record<string, unknown> = {}) => ({
  name,
  type: 'ss',
  server: 'host.example',
  port: 443,
  cipher: 'aes-128-gcm',
  password: 'example-secret',
  ...extra
})
const empty: CatalogState = { sources: {}, locations: {} }
const success = (id: string, nodes: Record<string, unknown>[]) => ({
  id,
  name: id,
  status: 'success' as const,
  nodes
})

describe('resolved chain matching', () => {
  const key = '0'.repeat(64)
  it('matches renamed multi-hop chains while distinguishing different credentials', () => {
    const first = [
      node('entry'),
      node('middle', { 'dialer-proxy': 'entry' }),
      node('exit', { 'dialer-proxy': 'middle' })
    ]
    const renamed = [
      node('a'),
      node('b', { 'dialer-proxy': 'a' }),
      node('c', { 'dialer-proxy': 'b' })
    ]
    const changed = [
      node('a', { password: 'other' }),
      node('b', { 'dialer-proxy': 'a' }),
      node('c', { 'dialer-proxy': 'b' })
    ]
    expect(resolvedChainFingerprint(key, first, 2)).toBe(resolvedChainFingerprint(key, renamed, 2))
    expect(resolvedChainFingerprint(key, first, 2)).not.toBe(
      resolvedChainFingerprint(key, changed, 2)
    )
    expect(resolvedChainFingerprint(key, first, 2)).not.toContain('example-secret')
  })
  it('rejects missing, ambiguous and circular dialer references', () => {
    expect(
      resolvedChainFingerprint(key, [node('exit', { 'dialer-proxy': 'missing' })], 0)
    ).toBeUndefined()
    expect(
      resolvedChainFingerprint(
        key,
        [node('hop'), node('hop'), node('exit', { 'dialer-proxy': 'hop' })],
        2
      )
    ).toBeUndefined()
    expect(
      resolvedChainFingerprint(
        key,
        [node('a', { 'dialer-proxy': 'b' }), node('b', { 'dialer-proxy': 'a' })],
        0
      )
    ).toBeUndefined()
  })
  it('matches chains containing a Hysteria2 hop that uses only port ranges', () => {
    const hop = (name: string) => ({
      name,
      type: 'hysteria2',
      server: 'host.example',
      ports: '10000-10100',
      password: 'secret'
    })
    const first = [hop('hop-a'), node('exit-a', { 'dialer-proxy': 'hop-a' })]
    const second = [hop('hop-b'), node('exit-b', { 'dialer-proxy': 'hop-b' })]
    expect(resolvedChainFingerprint(key, first, 1)).toBeDefined()
    expect(resolvedChainFingerprint(key, first, 1)).toBe(resolvedChainFingerprint(key, second, 1))
  })
})

describe('proxy catalog reconciliation', () => {
  it.each([
    [{ type: 'ss', udp: false }, { type: 'ss' }],
    [
      { type: 'vless', cipher: 'auto', alterId: 0 },
      { type: 'vless', 'packet-encoding': 'xudp' }
    ],
    [{ type: 'vmess' }, { type: 'vmess', 'packet-encoding': '' }],
    [{ type: 'trojan' }, { type: 'trojan', tls: true }],
    [{ type: 'socks5' }, { type: 'socks5', udp: false, tls: false, 'skip-cert-verify': false }]
  ])('recognizes equivalent protocol defaults %# after reimport', (a, b) => {
    const result = reconcileProxyCatalog(empty, [
      success('one', [{ name: 'Original', server: 'host.example', port: 443, ...a }]),
      success('two', [{ name: 'Imported', server: 'host.example', port: 443, ...b }])
    ])
    expect(result.proxies).toHaveLength(1)
    expect(result.proxies[0].origins).toHaveLength(2)
  })
  it('keeps protocol options that change behavior distinct', () => {
    const result = reconcileProxyCatalog(empty, [
      success('one', [
        node('tcp', { udp: false }),
        node('udp', { udp: true }),
        node('vmess-normal', { type: 'vmess', 'packet-encoding': '' }),
        node('vmess-xudp', { type: 'vmess', 'packet-encoding': 'xudp' }),
        node('vless-default', { type: 'vless' }),
        node('vless-packetaddr', { type: 'vless', 'packet-encoding': 'packetaddr' })
      ])
    ])
    expect(result.proxies).toHaveLength(6)
  })
  it('deduplicates Hysteria2 nodes that use port ranges without a separate port', () => {
    const hy2 = (name: string, password = 'secret') => ({
      name,
      type: 'hysteria2',
      server: 'host.example',
      ports: '10000-10100',
      password
    })
    const result = reconcileProxyCatalog(empty, [
      success('one', [hy2('first')]),
      success('two', [hy2('second')]),
      success('three', [hy2('third', 'different')])
    ])
    expect(result.proxies).toHaveLength(2)
    expect(
      result.proxies.find((item) => item.definition.password === 'secret')?.origins
    ).toHaveLength(2)
  })
  it('deduplicates an exported and reimported Hysteria2 node without changing its connection', () => {
    const original = {
      name: 'Original',
      type: 'hysteria2',
      server: 'host.example',
      port: 443,
      ports: '443,5000-5002',
      password: 'secret'
    }
    const reimported = {
      name: 'Imported',
      type: 'hysteria2',
      server: 'host.example',
      ports: '443/5000-5002',
      'hop-interval': 30,
      udp: true,
      password: 'secret'
    }
    const result = reconcileProxyCatalog(empty, [
      success('one', [original]),
      success('two', [reimported])
    ])
    expect(result.proxies).toHaveLength(1)
    expect(result.proxies[0].origins).toHaveLength(2)
  })
  it('matches equivalent Hysteria2 interval ranges and bandwidth units', () => {
    const shared = {
      type: 'hysteria2',
      server: 'host.example',
      ports: '5000-5002',
      password: 'secret'
    }
    const result = reconcileProxyCatalog(empty, [
      success('one', [{ name: 'A', ...shared, 'hop-interval': '20-10', up: '300 Mbps' }]),
      success('two', [{ name: 'B', ...shared, 'hop-interval': '10-20', up: 300 }])
    ])
    expect(result.proxies).toHaveLength(1)
  })
  it('preserves a prior Hysteria2 identity name and location when its ignored single port is normalized', () => {
    const key = '4'.repeat(64)
    const connection = {
      password: 'secret',
      port: 443,
      ports: '10000-10100',
      server: 'host.example',
      type: 'hysteria2'
    }
    const oldId =
      'proxy-' +
      createHmac('sha256', Buffer.from(key, 'hex'))
        .update('connection:' + JSON.stringify(connection))
        .digest('hex')
    const result = reconcileProxyCatalog(
      {
        sources: {},
        identityKey: key,
        names: { [oldId]: 'Saved' },
        locations: { [oldId]: { country: 'JP', checkedAt: 100 } }
      },
      [success('one', [{ name: 'Original', ...connection }])]
    )
    expect(result.proxies[0]).toMatchObject({
      name: 'Saved',
      location: { country: 'JP', checkedAt: 100 }
    })
    expect(result.proxies[0].id).not.toBe(oldId)
  })
  it('retains a chained selection when its Hysteria2 hop is normalized', () => {
    const key = '5'.repeat(64)
    const hop = {
      name: 'Hop',
      type: 'hysteria2',
      server: 'host.example',
      port: 443,
      ports: '10000-10100',
      password: 'secret'
    }
    const exit = node('Exit', { 'dialer-proxy': 'Hop' })
    const oldExit = {
      cipher: 'aes-128-gcm',
      password: 'example-secret',
      port: 443,
      server: 'host.example',
      type: 'ss'
    }
    const oldHop = {
      password: 'secret',
      port: 443,
      ports: '10000-10100',
      server: 'host.example',
      type: 'hysteria2'
    }
    const oldId =
      'proxy-' +
      createHmac('sha256', Buffer.from(key, 'hex'))
        .update('resolved-chain:' + JSON.stringify([oldExit, oldHop]))
        .digest('hex')
    const result = reconcileProxyCatalog(
      {
        sources: {},
        identityKey: key,
        names: { [oldId]: 'Selected exit' },
        locations: { [oldId]: { country: 'US', checkedAt: 200 } }
      },
      [success('one', [hop, exit])]
    )
    expect(result.proxies.find((item) => item.definition.name === 'Exit')).toMatchObject({
      name: 'Selected exit',
      location: { country: 'US', checkedAt: 200 }
    })
  })
  it('keeps invalid or empty Hysteria2 port ranges separate', () => {
    for (const ports of ['', '*', '0', '65536', '100-abc']) {
      const entry = { type: 'hysteria2', server: 'host.example', ports, password: 'secret' }
      const result = reconcileProxyCatalog(empty, [
        success('one', [{ name: 'A', ...entry }]),
        success('two', [{ name: 'B', ...entry }])
      ])
      expect(result.proxies).toHaveLength(2)
    }
  })
  it('migrates prior names and the latest location when range-only nodes are deduplicated', () => {
    const key = '1'.repeat(64)
    const connection = {
      password: 'secret',
      ports: '10000-10100',
      server: 'host.example',
      type: 'hysteria2'
    }
    const legacyId = (source: string) =>
      'proxy-' +
      createHmac('sha256', Buffer.from(key, 'hex'))
        .update('incomplete:' + JSON.stringify([source, 0, connection, []]))
        .digest('hex')
    const first = legacyId('one'),
      second = legacyId('two')
    const previous: CatalogState = {
      sources: {},
      identityKey: key,
      names: { [first]: 'Saved name', [second]: 'Other name' },
      locations: {
        [first]: { country: 'JP', checkedAt: 100 },
        [second]: { country: 'SG', checkedAt: 200 }
      }
    }
    const result = reconcileProxyCatalog(previous, [
      success('one', [{ name: 'first', ...connection }]),
      success('two', [{ name: 'second', ...connection }])
    ])
    expect(result.proxies).toHaveLength(1)
    expect(result.proxies[0]).toMatchObject({
      name: 'Saved name',
      location: { country: 'SG', checkedAt: 200 }
    })
    expect(result.state.locations[result.proxies[0].id]).toEqual({ country: 'SG', checkedAt: 200 })
    expect(result.state.locations[first]).toBeUndefined()
  })
  it('keeps existing canonical names ahead of migrated names', () => {
    const key = '1'.repeat(64)
    const connection = {
      password: 'secret',
      ports: '10000-10100',
      server: 'host.example',
      type: 'hysteria2'
    }
    const previous = reconcileProxyCatalog({ ...empty, identityKey: key }, [
      success('other', [node('Current')])
    ])
    const oldId =
      'proxy-' +
      createHmac('sha256', Buffer.from(key, 'hex'))
        .update('incomplete:' + JSON.stringify(['one', 0, connection, []]))
        .digest('hex')
    previous.state.names = { [previous.proxies[0].id]: 'Reserved', [oldId]: 'Reserved' }
    const next = reconcileProxyCatalog(previous.state, [
      success('one', [{ name: 'New', ...connection }])
    ])
    expect(next.proxies.find((item) => item.definition.type === 'ss')?.name).toBe('Reserved')
    expect(next.proxies.find((item) => item.definition.type === 'hysteria2')?.name).toBe('New')
  })
  it('migrates a prior chain name and location when its hopping port is on a dependency', () => {
    const key = '3'.repeat(64)
    const hop = {
      name: 'Hop',
      password: 'secret',
      ports: '10000-10100',
      server: 'host.example',
      type: 'hysteria2'
    }
    const exit = {
      name: 'Exit',
      type: 'ss',
      server: 'host.example',
      port: 443,
      cipher: 'aes-128-gcm',
      password: 'example-secret',
      'dialer-proxy': 'Hop'
    }
    const legacyConnection = {
      cipher: 'aes-128-gcm',
      'dialer-proxy': 'Hop',
      password: 'example-secret',
      port: 443,
      server: 'host.example',
      type: 'ss'
    }
    const oldId =
      'proxy-' +
      createHmac('sha256', Buffer.from(key, 'hex'))
        .update('incomplete:' + JSON.stringify(['one', 1, legacyConnection, [hop]]))
        .digest('hex')
    const result = reconcileProxyCatalog(
      {
        sources: {},
        identityKey: key,
        names: { [oldId]: 'Saved exit' },
        locations: { [oldId]: { country: 'SG', checkedAt: 300 } }
      },
      [success('one', [hop, exit])]
    )
    expect(result.proxies.find((item) => item.definition.name === 'Exit')).toMatchObject({
      name: 'Saved exit',
      location: { country: 'SG', checkedAt: 300 }
    })
  })
  it('deduplicates nodes with a DIRECT dialer and distinguishes them from nodes without one', () => {
    const result = reconcileProxyCatalog(empty, [
      success('one', [node('A', { 'dialer-proxy': 'DIRECT' })]),
      success('two', [node('B', { 'dialer-proxy': 'DIRECT' })]),
      success('three', [node('C')])
    ])
    expect(result.proxies).toHaveLength(2)
    expect(
      result.proxies.find((proxy) => proxy.definition['dialer-proxy'] === 'DIRECT')?.origins
    ).toHaveLength(2)
  })
  it('distinguishes a chain ending in DIRECT from a chain without that dialer', () => {
    const result = reconcileProxyCatalog(empty, [
      success('one', [
        node('hop-a', { 'dialer-proxy': 'DIRECT' }),
        node('exit-a', { 'dialer-proxy': 'hop-a' })
      ]),
      success('two', [node('hop-b'), node('exit-b', { 'dialer-proxy': 'hop-b' })])
    ])
    expect(result.proxies).toHaveLength(4)
  })
  it('deduplicates equivalent renamed chains ending in DIRECT', () => {
    const result = reconcileProxyCatalog(empty, [
      success('one', [
        node('hop-a', { 'dialer-proxy': 'DIRECT' }),
        node('exit-a', { 'dialer-proxy': 'hop-a' })
      ]),
      success('two', [
        node('hop-b', { 'dialer-proxy': 'DIRECT' }),
        node('exit-b', { 'dialer-proxy': 'hop-b' })
      ])
    ])
    expect(result.proxies).toHaveLength(2)
  })
  it('deduplicates equivalent chains with different node names across sources', () => {
    const result = reconcileProxyCatalog(empty, [
      success('one', [node('hop-a'), node('exit-a', { 'dialer-proxy': 'hop-a' })]),
      success('two', [node('hop-b'), node('exit-b', { 'dialer-proxy': 'hop-b' })])
    ])
    expect(result.proxies).toHaveLength(2)
    const chain = result.proxies.find((proxy) => 'dialer-proxy' in proxy.definition)
    expect(chain?.origins.map((origin) => origin.sourceId)).toEqual(['one', 'two'])
  })
  it('keeps chains separate when an intermediate node has different credentials', () => {
    const result = reconcileProxyCatalog(empty, [
      success('one', [node('hop-a'), node('exit-a', { 'dialer-proxy': 'hop-a' })]),
      success('two', [
        node('hop-b', { password: 'different' }),
        node('exit-b', { 'dialer-proxy': 'hop-b' })
      ])
    ])
    expect(result.proxies).toHaveLength(4)
  })
  it('deduplicates complete connection definitions and retains every origin', () => {
    const result = reconcileProxyCatalog(empty, [
      success('one', [node('HK A')]),
      success('two', [node('HK B')])
    ])
    expect(result.proxies).toHaveLength(1)
    expect(result.proxies[0].origins.map((x) => x.sourceId)).toEqual(['one', 'two'])
    expect(result.proxies[0].id).not.toContain('example-secret')
  })
  it('keeps credentials, transport options, array order, and dialers distinct', () => {
    const result = reconcileProxyCatalog(empty, [
      success('one', [
        node('A'),
        node('B', { password: 'other' }),
        node('C', { 'dialer-proxy': 'hop' }),
        node('D', { alpn: ['h2', 'http/1.1'] }),
        node('E', { alpn: ['http/1.1', 'h2'] })
      ])
    ])
    expect(result.proxies).toHaveLength(5)
  })
  it('does not merge matching dialer names from different sources', () => {
    const result = reconcileProxyCatalog(empty, [
      success('one', [node('A', { 'dialer-proxy': 'hop' })]),
      success('two', [node('B', { 'dialer-proxy': 'hop' })])
    ])
    expect(result.proxies).toHaveLength(2)
  })
  it('is stable across ordering and display-name changes', () => {
    const first = reconcileProxyCatalog(empty, [
      success('one', [node('A'), node('B', { server: 'other.example' })])
    ])
    const second = reconcileProxyCatalog(first.state, [
      success('one', [node('Renamed B', { server: 'other.example' }), node('Renamed A')])
    ])
    expect(first.proxies.map((x) => x.id).sort()).toEqual(second.proxies.map((x) => x.id).sort())
  })
  it('keeps the last successful source snapshot after a failed update', () => {
    const first = reconcileProxyCatalog(empty, [success('one', [node('A')])])
    const next = reconcileProxyCatalog(first.state, [
      { id: 'one', name: 'one', status: 'failure', error: 'offline' }
    ])
    expect(next.proxies.map((x) => x.id)).toEqual(first.proxies.map((x) => x.id))
    expect(next.state.sources.one.error).toBe('offline')
  })
  it('removes a node only after its last supplying source is removed', () => {
    const first = reconcileProxyCatalog(empty, [
      success('one', [node('A')]),
      success('two', [node('B')])
    ])
    const next = reconcileProxyCatalog(first.state, [{ id: 'one', status: 'removed' }])
    expect(next.proxies).toHaveLength(1)
    expect(next.proxies[0].origins.map((x) => x.sourceId)).toEqual(['two'])
    expect(
      reconcileProxyCatalog(next.state, [{ id: 'two', status: 'removed' }]).proxies
    ).toHaveLength(0)
  })
  it('does not merge incomplete nodes or different unknown connection options', () => {
    const result = reconcileProxyCatalog(empty, [
      success('one', [
        { name: 'A', type: 'ss' },
        { name: 'B', type: 'ss' },
        node('C', { extraOption: 'one' }),
        node('D', { extraOption: 'two' })
      ])
    ])
    expect(result.proxies).toHaveLength(4)
  })
  it('reuses a measured location only for the same connection', () => {
    const first = reconcileProxyCatalog(empty, [success('one', [node('A')])])
    const id = first.proxies[0].id
    const state = { ...first.state, locations: { [id]: { country: 'JP', checkedAt: 123 } } }
    const same = reconcileProxyCatalog(state, [success('one', [node('Renamed')])])
    expect(same.proxies[0].location).toEqual({ country: 'JP', checkedAt: 123 })
    const changed = reconcileProxyCatalog(state, [
      success('one', [node('A', { password: 'different' })])
    ])
    expect(changed.proxies[0].location).toBeUndefined()
  })
})

it('uses per-installation keyed identities rather than guessable hashes', () => {
  const a = reconcileProxyCatalog(empty, [success('one', [node('A')])])
  const b = reconcileProxyCatalog(empty, [success('one', [node('A')])])
  expect(a.state.identityKey).toMatch(/^[a-f0-9]{64}$/)
  expect(a.proxies[0].id).not.toBe(b.proxies[0].id)
  expect(reconcileProxyCatalog(a.state, []).proxies[0].id).toBe(a.proxies[0].id)
})
it('cleans promotional tags while keeping meaningful location labels', () => {
  const result = reconcileProxyCatalog(empty, [success('one', [node('  [推广] 🇯🇵 Tokyo   01  ')])])
  expect(result.proxies[0].name).toBe('🇯🇵 Tokyo 01')
})
it('keeps both node variants when a duplicate source changes its connection', () => {
  const first = reconcileProxyCatalog(empty, [
    success('a', [node('One')]),
    success('b', [node('Two')])
  ])
  const next = reconcileProxyCatalog(first.state, [
    success('a', [node('One', { password: 'changed' })])
  ])
  expect(next.proxies).toHaveLength(2)
  expect(next.proxies.flatMap((p) => p.origins.map((o) => o.sourceId)).sort()).toEqual(['a', 'b'])
})

it('keeps exact source names for restoring configuration references', () => {
  const original = ' [推广] 🇯🇵 Tokyo   01 '
  const result = reconcileProxyCatalog(empty, [success('one', [node(original)])])
  expect(result.proxies[0].origins[0].originalName).toBe(original)
  expect(result.proxies[0].name).toBe('🇯🇵 Tokyo 01')
})
