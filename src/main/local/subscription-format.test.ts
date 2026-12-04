import { describe, expect, it, vi } from 'vitest'
import { normalizeSubscriptionInput } from './subscription-format'

describe('subscription format detection', () => {
  const convert = vi.fn(async () => ({
    text: 'proxies:\n  - {name: test, type: ss}\n',
    omittedConfig: []
  }))
  it('preserves native configurations, including rules and other fields', async () => {
    const source =
      'proxies: []\nproxy-groups: [{name: PICK, type: select, proxies: [DIRECT]}]\nrules: [MATCH,PICK]\n'
    expect(await normalizeSubscriptionInput(source, 100, convert)).toEqual({
      data: source,
      converted: false
    })
    expect(convert).not.toHaveBeenCalled()
  })
  it('converts recognized share links and base64 subscriptions', async () => {
    const uri = 'ss://YWVzLTEyOC1nY206ZXhhbXBsZQ==@example.invalid:443#demo'
    expect((await normalizeSubscriptionInput(uri, 100, convert)).converted).toBe(true)
    expect(
      (await normalizeSubscriptionInput(Buffer.from(uri).toString('base64'), 100, convert))
        .converted
    ).toBe(true)
  })
  it('rejects HTML and malformed or unrecognized documents', async () => {
    await expect(normalizeSubscriptionInput('<html>bad</html>', 100, convert)).rejects.toThrow()
    await expect(normalizeSubscriptionInput('proxies: [', 100, convert)).rejects.toThrow()
    await expect(normalizeSubscriptionInput('message: invalid', 100, convert)).rejects.toThrow()
  })
  it('does not discard non-node configuration when converting', async () => {
    const lossy = vi.fn(async () => ({ text: 'proxies: []', omittedConfig: ['rules'] }))
    await expect(normalizeSubscriptionInput('ss://example', 100, lossy)).rejects.toThrow(
      'configuration'
    )
  })
  it('does not accept empty converter output as a subscription', async () => {
    const empty = vi.fn(async () => ({ text: 'proxies: []', omittedConfig: [] }))
    await expect(normalizeSubscriptionInput('ss://example', 100, empty)).rejects.toThrow('proxies')
  })
  it('rejects sing-box settings or options that cannot yet be preserved', async () => {
    const node = {
      type: 'shadowsocks',
      tag: 'demo',
      server: 'example.invalid',
      server_port: 443,
      method: 'aes-128-gcm',
      password: 'example'
    }
    await expect(
      normalizeSubscriptionInput(
        JSON.stringify({
          outbounds: [node],
          route: { final: 'demo', auto_detect_interface: true }
        }),
        100,
        convert
      )
    ).rejects.toThrow('discard configuration')
    await expect(
      normalizeSubscriptionInput(
        JSON.stringify({ outbounds: [{ ...node, detour: 'other' }] }),
        100,
        convert
      )
    ).rejects.toThrow('Unsupported')
    await expect(
      normalizeSubscriptionInput(
        JSON.stringify({ outbounds: [node], endpoints: { unexpected: true } }),
        100,
        convert
      )
    ).rejects.toThrow('Unsupported')
  })
  it('imports sing-box selectors and routing without dropping rule conditions', async () => {
    const input = {
      outbounds: [
        { type: 'selector', tag: 'pick', outbounds: ['direct', 'demo'], default: 'demo' },
        {
          type: 'shadowsocks',
          tag: 'demo',
          server: 'example.invalid',
          server_port: 443,
          method: 'aes-128-gcm',
          password: 'example'
        },
        { type: 'direct', tag: 'direct' }
      ],
      route: {
        rules: [
          { domain: ['one.example', 'two.example'], port: [80, 443], outbound: 'direct' },
          { domain_suffix: 'example.org', network: 'tcp', outbound: 'pick' }
        ],
        final: 'pick'
      }
    }
    const result = await normalizeSubscriptionInput(JSON.stringify(input), 100, convert)
    const { parse } = await import('../utils/yaml')
    const config = parse(result.data) as Record<string, unknown>
    expect(config.proxies).toEqual([
      {
        name: 'demo',
        type: 'ss',
        server: 'example.invalid',
        port: 443,
        cipher: 'aes-128-gcm',
        password: 'example',
        udp: true
      }
    ])
    expect(config['proxy-groups']).toEqual([
      { name: 'pick', type: 'select', proxies: ['DIRECT', 'demo'], 'default-selected': 'demo' }
    ])
    expect(config.rules).toEqual([
      'AND,((DOMAIN,one.example),(DST-PORT,80)),DIRECT',
      'AND,((DOMAIN,one.example),(DST-PORT,443)),DIRECT',
      'AND,((DOMAIN,two.example),(DST-PORT,80)),DIRECT',
      'AND,((DOMAIN,two.example),(DST-PORT,443)),DIRECT',
      'AND,((DOMAIN-SUFFIX,example.org),(NETWORK,tcp)),pick',
      'MATCH,pick'
    ])
  })
  it('converts standalone client node lines without accepting full configuration files', async () => {
    const node = 'demo=ss,example.invalid,443,encrypt-method=aes-128-gcm,password="example"'
    const convertLine = vi.fn(async () => ({
      text: 'proxies:\n  - {name: demo, type: ss}\n',
      omittedConfig: []
    }))
    expect((await normalizeSubscriptionInput(node, 100, convertLine)).converted).toBe(true)
    await expect(
      normalizeSubscriptionInput(`[Proxy]\n${node}\n[Rule]\nFINAL,demo`, 100, convertLine)
    ).rejects.toThrow()
    expect(convertLine).toHaveBeenCalledOnce()
  })
  it('imports node-only Egern Shadowsocks without dropping other configuration', async () => {
    const node = {
      name: 'demo',
      method: 'aes-128-gcm',
      server: 'example.invalid',
      port: 443,
      password: 'example',
      udp_relay: true
    }
    const input = JSON.stringify({ proxies: [{ shadowsocks: node }] })
    const result = await normalizeSubscriptionInput(input, 100, convert)
    expect(result.converted).toBe(true)
    const { parse } = await import('../utils/yaml')
    expect(parse(result.data)).toEqual({
      proxies: [
        {
          name: 'demo',
          type: 'ss',
          server: 'example.invalid',
          port: 443,
          cipher: 'aes-128-gcm',
          password: 'example',
          udp: true
        }
      ]
    })
    await expect(
      normalizeSubscriptionInput(
        JSON.stringify({ proxies: [{ shadowsocks: node }], rules: ['FINAL,demo'] }),
        100,
        convert
      )
    ).rejects.toThrow('discard')
    await expect(
      normalizeSubscriptionInput(
        JSON.stringify({ proxies: [{ shadowsocks: { ...node, detour: 'other' } }] }),
        100,
        convert
      )
    ).rejects.toThrow('Unsupported')
  })
  it('respects the configured YAML alias limit when detecting Egern input', async () => {
    const input = `proxies:
  - shadowsocks: &node {name: demo, method: aes-128-gcm, server: example.invalid, port: 443, password: example}
  - shadowsocks: *node
`
    await expect(normalizeSubscriptionInput(input, 0, convert)).rejects.toThrow()
  })
})
