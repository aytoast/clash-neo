import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { PROXY_EXPORT_FORMATS } from '../../shared/proxy-export'
import { parse } from '../utils/yaml'
import { convertSourceContent } from './source-conversion'
import { normalizeSubscriptionInput } from './subscription-format'
import { prepareUnifiedProxyExport } from './unified-export-core'

vi.mock('../utils/dirs', () => ({
  mihomoWorkDir: () => path.dirname(process.env.SUBSTORE_BUNDLE || '')
}))

const suite = process.env.SUBSTORE_BUNDLE ? describe : describe.skip
suite('application source conversion entry point', () => {
  it('exports a node with an explicit DIRECT dialer', async () => {
    const input =
      'proxies:\n  - {name: demo, type: ss, server: example.invalid, port: 443, cipher: aes-128-gcm, password: example, dialer-proxy: DIRECT}\n'
    const result = await convertSourceContent(input, 'ClashMeta')
    const nodes = (parse(result.text) as { proxies: Array<Record<string, unknown>> }).proxies
    expect(nodes[0]['dialer-proxy']).toBe('DIRECT')
  }, 20000)
  it('exports a deduplicated chain without losing its hop', async () => {
    const origin = (originalName: string) => ({
      sourceId: 'one',
      sourceName: 'One',
      originalName,
      runtimeName: originalName
    })
    const catalog = {
      sources: [{ id: 'one', name: 'One', status: 'ready' as const }],
      proxies: [
        { id: 'exit', name: 'Exit', origins: [origin('exit')], locationStatus: 'unknown' as const },
        {
          id: 'hop',
          name: 'Hop',
          origins: [origin('hop'), origin('hop')],
          locationStatus: 'unknown' as const
        }
      ]
    }
    const targets = [
      {
        id: 'exit',
        definition: {
          name: 'exit',
          type: 'ss',
          server: 'exit.invalid',
          port: 443,
          cipher: 'aes-128-gcm',
          password: 'example',
          'dialer-proxy': 'hop'
        }
      },
      {
        id: 'hop',
        definition: {
          name: 'hop',
          type: 'ss',
          server: 'hop.invalid',
          port: 443,
          cipher: 'aes-128-gcm',
          password: 'example'
        }
      }
    ]
    const result = await prepareUnifiedProxyExport(
      'ClashMeta',
      catalog,
      targets,
      convertSourceContent
    )
    const nodes = (parse(result.text) as { proxies: Array<Record<string, unknown>> }).proxies
    expect(nodes).toHaveLength(2)
    expect(nodes.find((node) => node.name === 'Exit')?.['dialer-proxy']).toBe('Hop')
  }, 20000)
  it('preserves chained proxy settings when exporting to Clash format', async () => {
    const input = `proxies:
  - {name: hop, type: ss, server: hop.invalid, port: 443, cipher: aes-128-gcm, password: example}
  - {name: exit, type: ss, server: exit.invalid, port: 443, cipher: aes-128-gcm, password: example, dialer-proxy: hop}
`
    const result = await convertSourceContent(input, 'ClashMeta')
    const config = parse(result.text) as {
      proxies: Array<{ name: string; 'dialer-proxy'?: string }>
    }
    expect(config.proxies.find((node) => node.name === 'exit')?.['dialer-proxy']).toBe('hop')
  }, 20000)
  it('preserves Mihomo-specific node options when exporting to Clash format', async () => {
    const input = `proxies:
  - {name: node, type: ss, server: example.invalid, port: 443, cipher: aes-128-gcm, password: example, routing-mark: 123, interface-name: custom0}
`
    const result = await convertSourceContent(input, 'ClashMeta')
    const config = parse(result.text) as { proxies: Array<Record<string, unknown>> }
    expect(config.proxies[0]).toMatchObject({ 'routing-mark': 123, 'interface-name': 'custom0' })
  }, 20000)
  it('uses the installed converter to preserve a test node in Clash format', async () => {
    const input = 'ss://YWVzLTEyOC1nY206ZXhhbXBsZQ==@example.invalid:443#demo'
    const result = await convertSourceContent(input, 'ClashMeta')
    expect(result.text).toContain('proxies:')
    expect(result.text).toContain('demo')
  }, 20000)
  it('detects and converts a base64 subscription using the installed converter', async () => {
    const uri = 'ss://YWVzLTEyOC1nY206ZXhhbXBsZQ==@example.invalid:443#demo'
    const result = await normalizeSubscriptionInput(
      Buffer.from(uri).toString('base64'),
      100,
      convertSourceContent
    )
    const config = parse(result.data) as { proxies: Array<{ name: string; server: string }> }
    expect(result.converted).toBe(true)
    expect(config.proxies).toEqual([
      expect.objectContaining({ name: 'demo', server: 'example.invalid' })
    ])
  }, 20000)
  it('detects and converts a node-only sing-box subscription', async () => {
    const input = JSON.stringify({
      outbounds: [
        {
          type: 'shadowsocks',
          tag: 'demo',
          server: 'example.invalid',
          server_port: 443,
          method: 'aes-128-gcm',
          password: 'example'
        }
      ]
    })
    const result = await normalizeSubscriptionInput(input, 100, convertSourceContent)
    const config = parse(result.data) as { proxies: Array<{ name: string; server: string }> }
    expect(config.proxies).toEqual([
      expect.objectContaining({ name: 'demo', server: 'example.invalid' })
    ])
  }, 20000)
  it('exports and reimports VLESS REALITY without changing UDP encoding', async () => {
    const input = `proxies:
  - name: demo
    type: vless
    server: example.invalid
    port: 443
    uuid: 00000000-0000-4000-8000-000000000000
    udp: true
    tls: true
    servername: tls.example.invalid
    client-fingerprint: chrome
    reality-opts: {public-key: example, short-id: '0123'}
`
    const exported = await convertSourceContent(input, 'sing-box')
    expect(JSON.parse(exported.text).outbounds[0]).toMatchObject({
      packet_encoding: 'xudp',
      tls: { reality: { short_id: '0123' } }
    })
    const restored = await normalizeSubscriptionInput(exported.text, 100, convertSourceContent)
    const config = parse(restored.data) as { proxies: Array<Record<string, unknown>> }
    expect(config.proxies[0]).toMatchObject({
      type: 'vless',
      udp: true,
      servername: 'tls.example.invalid',
      'client-fingerprint': 'chrome',
      'reality-opts': { 'public-key': 'example', 'short-id': '0123' }
    })
  }, 30000)
  it('exports and reimports Trojan with its TLS name and TCP-only setting', async () => {
    const input = `proxies:
  - {name: demo, type: trojan, server: example.invalid, port: 443, password: example, udp: false, sni: tls.example.invalid}
`
    const exported = await convertSourceContent(input, 'sing-box')
    const output = JSON.parse(exported.text)
    expect(output.outbounds[0]).toMatchObject({
      type: 'trojan',
      network: 'tcp',
      tls: { enabled: true, server_name: 'tls.example.invalid' }
    })
    const restored = await normalizeSubscriptionInput(exported.text, 100, convertSourceContent)
    expect((parse(restored.data) as { proxies: unknown[] }).proxies[0]).toMatchObject({
      type: 'trojan',
      udp: false,
      sni: 'tls.example.invalid'
    })
  }, 30000)
  it('exports and reimports WebSocket and gRPC transport settings', async () => {
    const input = `proxies:
  - name: ws
    type: vless
    server: example.invalid
    port: 443
    uuid: 00000000-0000-4000-8000-000000000000
    tls: true
    network: ws
    ws-opts: {path: /proxy, headers: {Host: edge.example.invalid, X-Token: test}}
  - name: grpc
    type: trojan
    server: example.invalid
    port: 443
    password: example
    network: grpc
    grpc-opts: {grpc-service-name: my-service}
`
    const exported = await convertSourceContent(input, 'sing-box')
    const outbound = JSON.parse(exported.text).outbounds
    expect(outbound[0]).toMatchObject({
      tls: { server_name: 'edge.example.invalid' },
      transport: {
        type: 'ws',
        path: '/proxy',
        headers: { Host: 'edge.example.invalid', 'X-Token': 'test' }
      }
    })
    expect(outbound[1]).toMatchObject({ transport: { type: 'grpc', service_name: 'my-service' } })
    const restored = await normalizeSubscriptionInput(exported.text, 100, convertSourceContent)
    const config = parse(restored.data) as { proxies: Array<Record<string, unknown>> }
    expect(config.proxies[0]).toMatchObject({
      network: 'ws',
      'ws-opts': { path: '/proxy', headers: { Host: 'edge.example.invalid', 'X-Token': 'test' } }
    })
    expect(config.proxies[1]).toMatchObject({
      network: 'grpc',
      'grpc-opts': { 'grpc-service-name': 'my-service' }
    })
  }, 30000)
  it('imports a JSON export and preserves the VLESS TLS server name', async () => {
    const input =
      'proxies:\n  - {name: demo, type: vless, server: example.invalid, port: 443, uuid: 00000000-0000-4000-8000-000000000000, tls: true, servername: tls.example.invalid}\n'
    const exported = await convertSourceContent(input, 'JSON')
    const imported = await normalizeSubscriptionInput(exported.text, 100, convertSourceContent)
    const parsed = parse(imported.data) as { proxies: Array<{ servername?: string }> }
    expect(parsed.proxies[0].servername).toBe('tls.example.invalid')
  }, 30000)
  it('round-trips mixed proxy protocols through JSON', async () => {
    const input = `proxies:
  - {name: ss, type: ss, server: ss.invalid, port: 443, cipher: aes-128-gcm, password: example}
  - {name: vmess, type: vmess, server: vmess.invalid, port: 443, uuid: 00000000-0000-4000-8000-000000000000, alterId: 0, cipher: auto, tls: true, servername: tls.vmess.invalid}
  - {name: trojan, type: trojan, server: trojan.invalid, port: 443, password: example, sni: tls.trojan.invalid}
  - {name: hy2, type: hysteria2, server: hy2.invalid, port: 443, password: example, sni: tls.hy2.invalid}
  - {name: vless, type: vless, server: vless.invalid, port: 443, uuid: 00000000-0000-4000-8000-000000000000, tls: true, servername: tls.vless.invalid}
`
    const exported = await convertSourceContent(input, 'JSON')
    const imported = await normalizeSubscriptionInput(exported.text, 100, convertSourceContent)
    const parsed = parse(imported.data) as { proxies: Array<Record<string, unknown>> }
    expect(parsed.proxies).toHaveLength(5)
    for (const [name, field, value] of [
      ['ss', 'cipher', 'aes-128-gcm'],
      ['vmess', 'servername', 'tls.vmess.invalid'],
      ['trojan', 'sni', 'tls.trojan.invalid'],
      ['hy2', 'sni', 'tls.hy2.invalid'],
      ['vless', 'servername', 'tls.vless.invalid']
    ]) {
      expect(parsed.proxies.find((proxy) => proxy.name === name)?.[field]).toBe(value)
    }
  }, 30000)
  it.each(PROXY_EXPORT_FORMATS)(
    'imports a %s proxy export',
    async (target) => {
      const input = 'ss://YWVzLTEyOC1nY206ZXhhbXBsZQ==@example.invalid:443#demo'
      const exported = await convertSourceContent(input, target)
      const imported = await normalizeSubscriptionInput(exported.text, 100, convertSourceContent)
      const config = parse(imported.data) as { proxies: Array<Record<string, unknown>> }
      if (target === 'Egern' || target === 'sing-box') {
        expect(config.proxies[0].udp).toBe(false)
      }
      expect(config.proxies).toEqual([
        expect.objectContaining({
          name: 'demo',
          type: 'ss',
          server: 'example.invalid',
          port: 443,
          cipher: 'aes-128-gcm',
          password: 'example'
        })
      ])
    },
    30000
  )
})
