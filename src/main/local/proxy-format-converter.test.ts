import { describe, expect, it } from 'vitest'
import { convertProxySource, comparableProxy, sameProxyList } from './proxy-format-converter'

describe('proxy comparison', () => {
  it('accepts reordered keys and nodes but checks the count of each duplicate', () => {
    const first = { name: 'a', type: 'ss', udp: false }
    const second = { name: 'b', type: 'ss' }
    expect(sameProxyList([first, second], [second, { type: 'ss', name: 'a' }])).toBe(true)
    expect(sameProxyList([first, first, second], [first, second, second])).toBe(false)
  })
  it('ignores converter metadata only at the proxy root', () => {
    expect(
      comparableProxy({ id: 1, _subName: 'x', 'ws-opts': { headers: { id: 'required' } } })
    ).toEqual({
      'ws-opts': { headers: { id: 'required' } }
    })
  })
})

const bundle = process.env.SUBSTORE_BUNDLE
const suite = bundle ? describe : describe.skip
suite('isolated source format conversion', () => {
  it('converts a supported node URL to Mihomo and a selected output format', async () => {
    const input = 'ss://YWVzLTEyOC1nY206ZXhhbXBsZQ==@example.invalid:443#demo'
    const mihomo = await convertProxySource({ bundle: bundle || '', input, target: 'ClashMeta' })
    expect(mihomo.text).toContain('proxies:')
    expect(mihomo.text).toContain('demo')
    const uri = await convertProxySource({ bundle: bundle || '', input, target: 'URI' })
    expect(uri.text).toContain('ss://')
  }, 20000)
  it('warns when a node-only output does not include rules or groups', async () => {
    const input =
      'proxies:\n  - {name: demo, type: ss, server: example.invalid, port: 443, cipher: aes-128-gcm, password: example}\nproxy-groups:\n  - {name: PICK, type: select, proxies: [demo]}\nrules:\n  - MATCH,PICK\n'
    const output = await convertProxySource({ bundle: bundle || '', input, target: 'URI' })
    expect(output.text).toContain('ss://')
    expect(output.omittedConfig).toContain('proxy-groups')
    expect(output.omittedConfig).toContain('rules')
  }, 20000)
  it('rejects targets outside the supported list before starting a worker', async () => {
    await expect(
      convertProxySource({ bundle: bundle || '', input: 'x', target: 'unknown' as never })
    ).rejects.toThrow('Unsupported')
  })
})

suite('verified proxy export formats', () => {
  it.each([
    'ClashMeta',
    'Stash',
    'Egern',
    'Surfboard',
    'Surge',
    'SurgeMac',
    'Loon',
    'ShadowRocket',
    'QX',
    'sing-box',
    'V2Ray',
    'URI',
    'JSON'
  ] as const)(
    'exports a supported local test node as %s',
    async (target) => {
      const input = 'ss://YWVzLTEyOC1nY206ZXhhbXBsZQ==@example.invalid:443#demo'
      const result = await convertProxySource({ bundle: bundle || '', input, target })
      expect(result.text.trim().length).toBeGreaterThan(0)
    },
    20000
  )
})

suite('conversion safety', () => {
  it('does not enable UDP when exporting a native Shadowsocks node without UDP', async () => {
    const input =
      'proxies:\n  - {name: node, type: ss, server: example.invalid, port: 443, cipher: aes-128-gcm, password: example}\n'
    const output = await convertProxySource({ bundle: bundle || '', input, target: 'JSON' })
    const nodes = JSON.parse(output.text)
    expect(nodes).toHaveLength(1)
    expect(nodes[0].udp).not.toBe(true)
  }, 20000)
  it('does not discard unknown nodes from a native YAML export', async () => {
    const input =
      'proxies:\n  - {name: ok, type: ss, server: example.invalid, port: 443, cipher: aes-128-gcm, password: example}\n  - {name: unsupported, type: madeup, server: example.invalid, port: 443}\n'
    const output = await convertProxySource({ bundle: bundle || '', input, target: 'ClashMeta' })
    const { parse } = await import('../utils/yaml')
    expect((parse(output.text) as { proxies: unknown[] }).proxies).toHaveLength(2)
  }, 20000)
  it('round-trips native nodes to ClashMeta without changing their original fields', async () => {
    const input =
      'proxies:\n  - {name: one, type: ss, server: example.invalid, port: 443, cipher: aes-128-gcm, password: example}\n  - {name: two, type: hysteria2, server: example.invalid, ports: 10000-10100, password: example}\n'
    const output = await convertProxySource({ bundle: bundle || '', input, target: 'ClashMeta' })
    const { parse } = await import('../utils/yaml')
    expect(parse(output.text)).toEqual(parse(input))
  }, 20000)
  it('preserves a native port represented as a string in a ClashMeta export', async () => {
    const input =
      'proxies:\n  - {name: node, type: ss, server: example.invalid, port: "443", cipher: aes-128-gcm, password: example}\n'
    const output = await convertProxySource({ bundle: bundle || '', input, target: 'ClashMeta' })
    const { parse } = await import('../utils/yaml')
    expect(parse(output.text)).toEqual(parse(input))
  }, 20000)
  it('preserves a native Hysteria2 node that uses only a port range in JSON export', async () => {
    const input =
      'proxies:\n  - {name: hy2, type: hysteria2, server: example.invalid, ports: 10000-10100, password: example}\n'
    const output = await convertProxySource({ bundle: bundle || '', input, target: 'JSON' })
    expect(JSON.parse(output.text)[0]).toMatchObject({ type: 'hysteria2', ports: '10000-10100' })
  }, 20000)
  it('preserves TLS server name when JSON export is imported again', async () => {
    const input =
      'proxies:\n  - {name: demo, type: vless, server: example.invalid, port: 443, uuid: 00000000-0000-4000-8000-000000000000, tls: true, servername: tls.example.invalid}\n'
    const exported = await convertProxySource({ bundle: bundle || '', input, target: 'JSON' })
    const restored = await convertProxySource({
      bundle: bundle || '',
      input: exported.text,
      target: 'ClashMeta'
    })
    const { parse } = await import('../utils/yaml')
    const parsed = parse(restored.text) as { proxies: Array<{ servername: string }> }
    expect(parsed.proxies[0].servername).toBe('tls.example.invalid')
  }, 30000)
  it('rejects unknown JSON proxy fields instead of dropping them', async () => {
    const input = JSON.stringify([
      {
        name: 'demo',
        type: 'vless',
        server: 'example.invalid',
        port: 443,
        uuid: 'x',
        detour: 'other'
      }
    ])
    await expect(
      convertProxySource({ bundle: bundle || '', input, target: 'ClashMeta' })
    ).rejects.toThrow('cannot preserve')
  }, 20000)
  it('rejects unknown nested JSON transport options instead of silently ignoring them', async () => {
    const input = JSON.stringify([
      {
        name: 'demo',
        type: 'vless',
        server: 'example.invalid',
        port: 443,
        uuid: '00000000-0000-4000-8000-000000000000',
        network: 'ws',
        'ws-opts': { path: '/proxy', detour: 'other' }
      }
    ])
    await expect(
      convertProxySource({ bundle: bundle || '', input, target: 'ClashMeta' })
    ).rejects.toThrow('cannot preserve')
  }, 20000)
  it('treats JSON proxy names as data when converting', async () => {
    const name = '"); throw new Error("not executable"); //'
    const input = JSON.stringify([
      {
        name,
        type: 'ss',
        server: 'example.invalid',
        port: 443,
        cipher: 'aes-128-gcm',
        password: 'example',
        udp: true
      }
    ])
    const output = await convertProxySource({ bundle: bundle || '', input, target: 'ClashMeta' })
    const { parse } = await import('../utils/yaml')
    const parsed = parse(output.text) as { proxies: Array<{ name: string }> }
    expect(parsed.proxies[0].name).toBe(name)
  }, 20000)
  it('preserves routing options when exporting JSON', async () => {
    const input =
      'proxies:\n  - {name: demo, type: ss, server: example.invalid, port: 443, cipher: aes-128-gcm, password: example, routing-mark: 123}\n'
    const output = await convertProxySource({ bundle: bundle || '', input, target: 'JSON' })
    expect(JSON.parse(output.text)[0]['routing-mark']).toBe(123)
  }, 20000)
  it('rejects conversion when a source option would be silently lost', async () => {
    const input =
      'proxies:\n  - {name: demo, type: ss, server: example.invalid, port: 443, cipher: aes-128-gcm, password: example, routing-mark: 123}\n'
    await expect(
      convertProxySource({ bundle: bundle || '', input, target: 'URI' })
    ).rejects.toThrow('cannot preserve')
  }, 20000)
  it.each(['sing-box', 'Egern'] as const)(
    'rejects loss of source routing options in %s',
    async (target) => {
      const input =
        'proxies:\n  - {name: demo, type: ss, server: example.invalid, port: 443, cipher: aes-128-gcm, password: example, routing-mark: 123}\n'
      await expect(convertProxySource({ bundle: bundle || '', input, target })).rejects.toThrow(
        'cannot preserve'
      )
    },
    20000
  )
  it('rejects export when the target cannot represent a proxy', async () => {
    const input =
      'proxies:\n  - {name: good, type: ss, server: example.invalid, port: 443, cipher: aes-128-gcm, password: example}\n  - {name: demo, type: tuic, server: example.invalid, port: 443, uuid: 00000000-0000-4000-8000-000000000000, password: example}\n'
    await expect(convertProxySource({ bundle: bundle || '', input, target: 'QX' })).rejects.toThrow(
      'cannot preserve'
    )
  }, 20000)
})
