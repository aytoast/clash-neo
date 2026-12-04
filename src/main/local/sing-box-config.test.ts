import { describe, expect, it } from 'vitest'
import { exportSingBoxConfiguration, importSingBoxConfiguration } from './sing-box-config'

const proxy = {
  type: 'shadowsocks',
  tag: 'node',
  server: 'example.invalid',
  server_port: 443,
  method: 'aes-128-gcm',
  password: 'example'
}
const direct = { type: 'direct', tag: 'direct' }

describe('sing-box configuration import', () => {
  it('preserves TCP rules for a SOCKS5 outbound while leaving UDP on direct routing', () => {
    const input = {
      outbounds: [
        {
          type: 'socks',
          tag: 'node',
          server: 'example.invalid',
          server_port: 1080,
          network: 'tcp'
        },
        direct
      ],
      route: { rules: [{ network: 'tcp', outbound: 'node' }], final: 'direct' }
    }
    const imported = importSingBoxConfiguration(input)
    expect(imported.rules).toEqual(['NETWORK,tcp,node', 'MATCH,DIRECT'])
    expect((imported.proxies as unknown[])[0]).toMatchObject({ type: 'socks5', udp: false })
    const output = exportSingBoxConfiguration(imported)
    expect((output.outbounds as unknown[])[0]).toMatchObject({ type: 'socks', network: 'tcp' })
  })
  it('keeps UDP routing through an imported Hysteria2 node', () => {
    const output = importSingBoxConfiguration({
      outbounds: [
        {
          type: 'hysteria2',
          tag: 'node',
          server: 'example.invalid',
          server_port: 443,
          server_ports: ['10000:10100'],
          password: 'example',
          tls: { enabled: true }
        }
      ],
      route: { final: 'node', rules: [{ network: 'udp', outbound: 'node' }] }
    })
    expect((output.proxies as unknown[])[0]).toMatchObject({
      type: 'hysteria2',
      udp: true,
      ports: '10000-10100'
    })
    expect(output.rules).toEqual(['NETWORK,udp,node', 'MATCH,node'])
    const exported = exportSingBoxConfiguration(output)
    expect((exported.outbounds as unknown[])[0]).toMatchObject({
      type: 'hysteria2',
      server_ports: ['10000:10100']
    })
  })
  it('uses the first outbound when no final route is specified', () => {
    const output = importSingBoxConfiguration({ outbounds: [direct, proxy] })
    expect(output.rules).toEqual(['MATCH,DIRECT'])
  })
  it('preserves rule order and OR across destination conditions', () => {
    const output = importSingBoxConfiguration({
      outbounds: [proxy, direct],
      route: {
        final: 'node',
        rules: [
          { domain: 'example.org', domain_suffix: 'example.net', outbound: 'direct' },
          { network: ['tcp', 'udp'], outbound: 'node' }
        ]
      }
    })
    expect(output.rules).toEqual([
      'DOMAIN,example.org,DIRECT',
      'DOMAIN-SUFFIX,example.net,DIRECT',
      'NETWORK,tcp,node',
      'NETWORK,udp,node',
      'MATCH,node'
    ])
  })
  it('preserves destination and source port ranges and their OR relationships', () => {
    const output = importSingBoxConfiguration({
      outbounds: [proxy, direct],
      route: {
        rules: [
          {
            port: 80,
            port_range: ['1000:2000', ':3000', '4000:'],
            source_port: 42,
            source_port_range: '500:600',
            outbound: 'direct'
          }
        ],
        final: 'node'
      }
    })
    expect(output.rules).toEqual([
      'AND,((DST-PORT,80),(SRC-PORT,42)),DIRECT',
      'AND,((DST-PORT,80),(SRC-PORT,500-600)),DIRECT',
      'AND,((DST-PORT,1000-2000),(SRC-PORT,42)),DIRECT',
      'AND,((DST-PORT,1000-2000),(SRC-PORT,500-600)),DIRECT',
      'AND,((DST-PORT,0-3000),(SRC-PORT,42)),DIRECT',
      'AND,((DST-PORT,0-3000),(SRC-PORT,500-600)),DIRECT',
      'AND,((DST-PORT,4000-65535),(SRC-PORT,42)),DIRECT',
      'AND,((DST-PORT,4000-65535),(SRC-PORT,500-600)),DIRECT',
      'MATCH,node'
    ])
  })
  it('preserves domain keyword rules and their OR relationship with domains', () => {
    const output = importSingBoxConfiguration({
      outbounds: [proxy, direct],
      route: {
        rules: [{ domain: 'example.org', domain_keyword: ['shop', 'video'], outbound: 'direct' }],
        final: 'node'
      }
    })
    expect(output.rules).toEqual([
      'DOMAIN,example.org,DIRECT',
      'DOMAIN-KEYWORD,shop,DIRECT',
      'DOMAIN-KEYWORD,video,DIRECT',
      'MATCH,node'
    ])
    expect(() =>
      importSingBoxConfiguration({
        outbounds: [proxy],
        route: { rules: [{ domain_keyword: 'UPPERCASE', outbound: 'node' }] }
      })
    ).toThrow()
  })
  it('preserves IP and source-IP conditions without initiating DNS resolution', () => {
    const output = importSingBoxConfiguration({
      outbounds: [proxy, direct],
      route: {
        rules: [
          {
            domain: 'shop.test',
            ip_cidr: ['192.0.2.0/24', '2001:db8::/32'],
            source_ip_cidr: '10.0.0.0/8',
            network: 'udp',
            outbound: 'direct'
          }
        ],
        final: 'node'
      }
    })
    expect(output.rules).toEqual([
      'AND,((DOMAIN,shop.test),(SRC-IP-CIDR,10.0.0.0/8),(NETWORK,udp)),DIRECT',
      'AND,((IP-CIDR,192.0.2.0/24,no-resolve),(SRC-IP-CIDR,10.0.0.0/8),(NETWORK,udp)),DIRECT',
      'AND,((IP-CIDR6,2001:db8::/32,no-resolve),(SRC-IP-CIDR,10.0.0.0/8),(NETWORK,udp)),DIRECT',
      'MATCH,node'
    ])
  })
  it.each(['192.0.2.1/33', '2001:db8::/129', 'not-an-ip/24', '192.0.2.1/', 'fe80::1%3/64'])(
    'rejects an invalid IP range %s',
    (range) => {
      expect(() =>
        importSingBoxConfiguration({
          outbounds: [proxy],
          route: { rules: [{ ip_cidr: range, outbound: 'node' }] }
        })
      ).toThrow('IP range')
    }
  )
  it('preserves a large ordered list of domain and IP rules through both conversions', () => {
    const rules = [
      ...Array.from({ length: 7000 }, (_, i) => `DOMAIN-SUFFIX,site${i}.example,DIRECT`),
      ...Array.from(
        { length: 1500 },
        (_, i) => `IP-CIDR,10.${Math.floor(i / 256)}.${i % 256}.0/24,DIRECT,no-resolve`
      ),
      'MATCH,node'
    ]
    const input = {
      proxies: [
        {
          name: 'node',
          type: 'ss',
          server: 'example.invalid',
          port: 443,
          cipher: 'aes-128-gcm',
          password: 'example',
          udp: true
        }
      ],
      rules
    }
    expect(importSingBoxConfiguration(exportSingBoxConfiguration(input)).rules).toEqual(rules)
  })
  it.each([
    { outbounds: [proxy], dns: { final: 'dns' } },
    { outbounds: [proxy], inbounds: [{ type: 'tun' }] },
    { outbounds: [proxy], route: { auto_detect_interface: true } },
    { outbounds: [proxy], route: { rules: [{ rule_set: 'x', outbound: 'node' }] } },
    { outbounds: [proxy], route: { rules: [{ domain_suffix: '.example.org', outbound: 'node' }] } },
    { outbounds: [proxy], route: { rules: [{ domain: 'x', port: 443, action: 'reject' }] } },
    { outbounds: [proxy], route: { rules: [{ network: 'icmp', outbound: 'node' }] } },
    { outbounds: [proxy, { type: 'direct', tag: 'direct', detour: 'node' }] },
    {
      outbounds: [
        proxy,
        { type: 'selector', tag: 'pick', outbounds: ['node'], interrupt_exist_connections: true }
      ]
    }
  ])('rejects unsupported settings instead of discarding them', (input) => {
    expect(() => importSingBoxConfiguration(input)).toThrow()
  })
  it('rejects cyclic selectors and ambiguous defaults', () => {
    expect(() =>
      importSingBoxConfiguration({
        outbounds: [
          proxy,
          { type: 'selector', tag: 'a', outbounds: ['b'] },
          { type: 'selector', tag: 'b', outbounds: ['a'] }
        ]
      })
    ).toThrow('Cyclic')
    expect(() =>
      importSingBoxConfiguration({
        outbounds: [
          proxy,
          direct,
          { type: 'direct', tag: 'other' },
          { type: 'selector', tag: 'pick', outbounds: ['direct'], default: 'other' }
        ]
      })
    ).toThrow('default')
  })
  it('rejects oversized rule expansion', () => {
    expect(() =>
      importSingBoxConfiguration({
        outbounds: [proxy],
        route: {
          rules: [
            {
              domain: Array.from({ length: 30 }, (_, i) => `n${i}.example`),
              port: Array.from({ length: 30 }, (_, i) => i + 1),
              outbound: 'node'
            }
          ]
        }
      })
    ).toThrow('Too many')
  })
  it('does not convert UDP routing through a TCP-only outbound into a direct fallback', () => {
    const tcp = { type: 'http', tag: 'tcp-only', server: 'example.invalid', server_port: 8080 }
    expect(() =>
      importSingBoxConfiguration({ outbounds: [tcp, direct], route: { final: 'tcp-only' } })
    ).toThrow('UDP')
    expect(() =>
      importSingBoxConfiguration({
        outbounds: [
          tcp,
          direct,
          { type: 'selector', tag: 'pick', outbounds: ['direct', 'tcp-only'] }
        ],
        route: { final: 'pick' }
      })
    ).toThrow('UDP')
    expect(() =>
      importSingBoxConfiguration({
        outbounds: [tcp, direct],
        route: { rules: [{ network: 'udp', outbound: 'tcp-only' }], final: 'direct' }
      })
    ).toThrow('UDP')
    expect(
      importSingBoxConfiguration({
        outbounds: [tcp, direct],
        route: { rules: [{ network: 'tcp', outbound: 'tcp-only' }], final: 'direct' }
      }).rules
    ).toEqual(['NETWORK,tcp,tcp-only', 'MATCH,DIRECT'])
  })
})
