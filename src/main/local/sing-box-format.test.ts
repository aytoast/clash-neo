import { describe, expect, it } from 'vitest'
import { exportSingBoxNodes, importSingBoxNodes } from './sing-box-format'

describe('sing-box node conversion', () => {
  it.each([{}, { username: 'user', password: 'secret' }, { username: 'user', password: '' }])(
    'round-trips a TCP-only SOCKS5 node with credentials %j',
    (credentials) => {
      const source = {
        name: 'socks',
        type: 'socks5',
        server: 'example.invalid',
        port: 1080,
        ...credentials
      }
      const output = exportSingBoxNodes([source])
      expect(output.outbounds[0]).toEqual({
        tag: 'socks',
        type: 'socks',
        version: '5',
        server: 'example.invalid',
        server_port: 1080,
        network: 'tcp',
        ...credentials
      })
      expect(importSingBoxNodes(output)).toEqual([{ ...source, udp: false }])
    }
  )
  it('rejects SOCKS modes whose routing or transport differs', () => {
    const source = { name: 'socks', type: 'socks5', server: 'example.invalid', port: 1080 }
    expect(() => exportSingBoxNodes([{ ...source, udp: true }])).toThrow()
    expect(() => exportSingBoxNodes([{ ...source, tls: true }])).toThrow()
    expect(() => exportSingBoxNodes([{ ...source, username: 'x'.repeat(256) }])).toThrow()
    const target = {
      tag: 'socks',
      type: 'socks',
      server: 'example.invalid',
      server_port: 1080,
      network: 'tcp'
    }
    expect(() => importSingBoxNodes({ outbounds: [{ ...target, version: '4' }] })).toThrow()
    expect(() => importSingBoxNodes({ outbounds: [{ ...target, network: 'udp' }] })).toThrow()
    expect(() => importSingBoxNodes({ outbounds: [{ ...target, network: undefined }] })).toThrow()
    expect(() => importSingBoxNodes({ outbounds: [{ ...target, udp_over_tcp: true }] })).toThrow()
  })
  it.each(['', 'packetaddr', 'xudp'])('round-trips VMess with UDP encoding %s', (encoding) => {
    const node = {
      name: 'vmess',
      type: 'vmess',
      server: 'example.invalid',
      port: 443,
      uuid: '00000000-0000-4000-8000-000000000000',
      cipher: 'auto',
      alterId: 0,
      udp: true,
      'packet-encoding': encoding
    }
    const output = exportSingBoxNodes([node])
    expect(output.outbounds[0]).toMatchObject({
      type: 'vmess',
      security: 'auto',
      alter_id: 0,
      packet_encoding: encoding
    })
    expect(importSingBoxNodes(output)[0]).toMatchObject(node)
  })
  it('preserves VMess TLS, explicit cipher and header options', () => {
    const node = {
      name: 'vmess',
      type: 'vmess',
      server: 'example.invalid',
      port: 443,
      uuid: '00000000-0000-4000-8000-000000000000',
      cipher: 'aes-128-gcm',
      alterId: 0,
      udp: false,
      tls: true,
      servername: 'front.example',
      'global-padding': true,
      'authenticated-length': true,
      'packet-encoding': 'packetaddr'
    }
    const output = exportSingBoxNodes([node])
    expect(output.outbounds[0]).toMatchObject({
      security: 'aes-128-gcm',
      network: 'tcp',
      global_padding: true,
      authenticated_length: true,
      tls: { enabled: true, server_name: 'front.example' }
    })
    expect(importSingBoxNodes(output)[0]).toMatchObject(node)
  })
  it('handles the difference between VMess auto security with TLS', () => {
    const node = {
      name: 'vmess',
      type: 'vmess',
      server: 'example.invalid',
      port: 443,
      uuid: '00000000-0000-4000-8000-000000000000',
      cipher: 'auto',
      udp: true,
      tls: true
    }
    expect(() => exportSingBoxNodes([node])).toThrow()
    const imported = importSingBoxNodes({
      outbounds: [
        {
          type: 'vmess',
          tag: 'node',
          server: 'example.invalid',
          server_port: 443,
          uuid: node.uuid,
          security: 'auto',
          tls: { enabled: true }
        }
      ]
    })
    expect(imported[0]).toMatchObject({ cipher: 'zero', tls: true })
  })
  it('rejects unsupported VMess options without discarding them', () => {
    const node = {
      name: 'vmess',
      type: 'vmess',
      server: 'example.invalid',
      port: 443,
      uuid: '00000000-0000-4000-8000-000000000000',
      cipher: 'auto',
      udp: true
    }
    expect(() => exportSingBoxNodes([{ ...node, cipher: 'unsupported' }])).toThrow()
    expect(() => exportSingBoxNodes([{ ...node, alterId: -1 }])).toThrow()
    expect(() => exportSingBoxNodes([{ ...node, 'packet-encoding': 'unknown' }])).toThrow()
    expect(() => exportSingBoxNodes([{ ...node, network: 'kcp' }])).toThrow()
  })
  it('preserves VMess WebSocket host and TLS server name', () => {
    const node = {
      name: 'vmess',
      type: 'vmess',
      server: 'example.invalid',
      port: 443,
      uuid: '00000000-0000-4000-8000-000000000000',
      cipher: 'aes-128-gcm',
      udp: true,
      tls: true,
      network: 'ws',
      'ws-opts': { path: '/vpn', headers: { Host: 'front.example' } }
    }
    const output = exportSingBoxNodes([node])
    expect(output.outbounds[0]).toMatchObject({
      tls: { enabled: true, server_name: 'front.example', alpn: ['http/1.1'] },
      transport: { type: 'ws', path: '/vpn', headers: { Host: 'front.example' } }
    })
    expect(importSingBoxNodes(output)[0]).toMatchObject({
      ...node,
      servername: 'front.example',
      alpn: ['http/1.1']
    })
  })
  it('preserves sing-box WebSocket defaults when importing VMess', () => {
    const result = importSingBoxNodes({
      outbounds: [
        {
          type: 'vmess',
          tag: 'node',
          server: 'example.invalid',
          server_port: 443,
          uuid: '00000000-0000-4000-8000-000000000000',
          security: 'aes-128-gcm',
          tls: { enabled: true },
          transport: { type: 'ws' }
        }
      ]
    })
    expect(result[0]).toMatchObject({
      network: 'ws',
      servername: 'example.invalid',
      'ws-opts': { headers: { Host: 'example.invalid:443' } }
    })
  })
  it('round-trips Hysteria2 port hopping, bandwidth, obfuscation and TLS', () => {
    const node = {
      name: 'hy2',
      type: 'hysteria2',
      server: 'example.invalid',
      port: 443,
      ports: '10000-10100',
      up: 300,
      down: 300,
      password: 'secret',
      obfs: 'salamander',
      'obfs-password': 'obfs-secret',
      sni: 'front.example',
      'skip-cert-verify': true
    }
    const output = exportSingBoxNodes([node])
    expect(output.outbounds[0]).toMatchObject({
      type: 'hysteria2',
      server_ports: ['10000:10100'],
      hop_interval: '30s',
      up_mbps: 300,
      down_mbps: 300,
      obfs: { type: 'salamander', password: 'obfs-secret' },
      tls: { enabled: true, server_name: 'front.example', insecure: true }
    })
    expect(output.outbounds[0]).not.toHaveProperty('server_port')
    const { port: _ignoredPort, ...usedOptions } = node
    expect(importSingBoxNodes(output)[0]).toMatchObject({
      ...usedOptions,
      udp: true,
      'hop-interval': 30
    })
  })
  it('imports Hysteria2 port ranges without a separate server port', () => {
    const input = {
      outbounds: [
        {
          tag: 'hy2',
          type: 'hysteria2',
          server: 'example.invalid',
          server_ports: ['20000:20100'],
          hop_interval: '10s',
          password: 'secret',
          tls: { enabled: true }
        }
      ]
    }
    expect(importSingBoxNodes(input)[0]).toMatchObject({
      ports: '20000-20100',
      'hop-interval': 10,
      udp: true
    })
  })
  it('preserves ordered Hysteria2 port lists and a randomized hop interval', () => {
    const node = {
      name: 'hy2',
      type: 'hysteria2',
      server: 'example.invalid',
      ports: '443/5000-5002,8443',
      'hop-interval': '10-20',
      password: 'secret'
    }
    const output = exportSingBoxNodes([node])
    expect(output.outbounds[0]).toMatchObject({
      server_ports: ['443:443', '5000:5002', '8443:8443'],
      hop_interval: '10s',
      hop_interval_max: '20s'
    })
    expect(importSingBoxNodes(output)[0]).toMatchObject({
      ports: '443/5000-5002/8443',
      'hop-interval': '10-20',
      udp: true
    })
  })
  it('imports listable Hysteria2 ranges and duration units without inventing a port', () => {
    const input = {
      outbounds: [
        {
          tag: 'hy2',
          type: 'hysteria2',
          server: 'example.invalid',
          server_ports: '20000:20010',
          hop_interval: '1m30s',
          hop_interval_max: '2m',
          password: 'secret',
          tls: { enabled: true }
        }
      ]
    }
    const node = importSingBoxNodes(input)[0]
    expect(node).toMatchObject({ ports: '20000-20010', 'hop-interval': '90-120' })
    expect(node).not.toHaveProperty('port')
  })
  it('uses Mihomo range ordering and minimum/default hopping intervals', () => {
    const node = {
      name: 'hy2',
      type: 'hysteria2',
      server: 'example.invalid',
      ports: '101-100/443',
      'hop-interval': '2-4',
      password: 'secret'
    }
    expect(exportSingBoxNodes([node]).outbounds[0]).toMatchObject({
      server_ports: ['100:101', '443:443'],
      hop_interval: '5s'
    })
    expect(exportSingBoxNodes([{ ...node, 'hop-interval': '0-60' }]).outbounds[0]).toMatchObject({
      hop_interval: '30s',
      hop_interval_max: '60s'
    })
  })
  it('rejects Hysteria2 ranges or durations that cannot be represented', () => {
    const node = {
      name: 'hy2',
      type: 'hysteria2',
      server: 'example.invalid',
      ports: '100-200',
      password: 'secret'
    }
    expect(() =>
      exportSingBoxNodes([{ ...node, ports: Array(29).fill('443').join('/') }])
    ).toThrow()
    expect(() => exportSingBoxNodes([{ ...node, 'hop-interval': [10] }])).toThrow()
    const outbound = {
      tag: 'hy2',
      type: 'hysteria2',
      server: 'example.invalid',
      server_ports: ['100:200'],
      password: 'secret',
      tls: { enabled: true }
    }
    expect(() =>
      importSingBoxNodes({ outbounds: [{ ...outbound, hop_interval: '5.5s' }] })
    ).toThrow()
    expect(() =>
      importSingBoxNodes({ outbounds: [{ ...outbound, server_ports: [':200'] }] })
    ).toThrow()
  })
  it('rejects Hysteria2 options that cannot preserve connection behavior', () => {
    const node = {
      name: 'hy2',
      type: 'hysteria2',
      server: 'example.invalid',
      port: 443,
      password: 'secret'
    }
    expect(() => exportSingBoxNodes([{ ...node, ports: '100-99999' }])).toThrow()
    expect(() => exportSingBoxNodes([{ ...node, obfs: 'salamander' }])).toThrow()
    expect(() => exportSingBoxNodes([{ ...node, 'obfs-password': 'secret' }])).toThrow()
    expect(() => exportSingBoxNodes([{ ...node, 'bbr-profile': 'aggressive' }])).toThrow()
    const outbound = {
      tag: 'hy2',
      type: 'hysteria2',
      server: 'example.invalid',
      server_port: 443,
      password: 'secret',
      tls: { enabled: true }
    }
    expect(() => importSingBoxNodes({ outbounds: [{ ...outbound, network: 'tcp' }] })).toThrow()
    expect(() =>
      importSingBoxNodes({ outbounds: [{ ...outbound, tls: { enabled: false } }] })
    ).toThrow()
    expect(() =>
      importSingBoxNodes({
        outbounds: [{ ...outbound, server_ports: ['1:3'], hop_interval: '4s' }]
      })
    ).toThrow()
    expect(() =>
      importSingBoxNodes({
        outbounds: [
          { ...outbound, server_ports: ['1:3'], hop_interval: '20s', hop_interval_max: '10s' }
        ]
      })
    ).toThrow()
  })
  it.each(['tls', 'http'])('round-trips Shadowsocks obfs %s and its host', (mode) => {
    const input = {
      name: 'obfs',
      type: 'ss',
      server: 'example.invalid',
      port: 443,
      cipher: 'chacha20-ietf-poly1305',
      password: 'secret',
      udp: true,
      plugin: 'obfs',
      'plugin-opts': { mode, host: 'front.example' }
    }
    const result = exportSingBoxNodes([input])
    expect(result.outbounds[0]).toMatchObject({
      plugin: 'obfs-local',
      plugin_opts: `obfs=${mode};obfs-host=front.example`
    })
    expect(importSingBoxNodes(result)).toEqual([input])
  })
  it('preserves the different default obfs hosts and rejects unknown plugin options', () => {
    const source = {
      outbounds: [
        {
          type: 'shadowsocks',
          tag: 'obfs',
          server: 'example.invalid',
          server_port: 443,
          method: 'aes-128-gcm',
          password: 'secret',
          plugin: 'obfs-local'
        }
      ]
    }
    expect(importSingBoxNodes(source)[0]).toMatchObject({
      plugin: 'obfs',
      'plugin-opts': { mode: 'http', host: '' }
    })
    const proxy = {
      name: 'obfs',
      type: 'ss',
      server: 'example.invalid',
      port: 443,
      cipher: 'aes-128-gcm',
      password: 'secret',
      plugin: 'obfs',
      'plugin-opts': { mode: 'tls' }
    }
    expect(exportSingBoxNodes([proxy]).outbounds[0].plugin_opts).toBe('obfs=tls;obfs-host=bing.com')
    expect(() =>
      exportSingBoxNodes([{ ...proxy, 'plugin-opts': { mode: 'tls', unknown: true } }])
    ).toThrow()
    expect(() =>
      importSingBoxNodes({
        outbounds: [{ ...source.outbounds[0], plugin_opts: 'obfs=tls;unknown=value' }]
      })
    ).toThrow()
    expect(() =>
      importSingBoxNodes({
        outbounds: [{ ...source.outbounds[0], plugin_opts: 'obfs=tls;obfs=http' }]
      })
    ).toThrow()
  })
  it('round-trips escaped plugin-option delimiters without changing the host', () => {
    const node = {
      name: 'node',
      type: 'ss',
      server: 'example.invalid',
      port: 443,
      cipher: 'aes-128-gcm',
      password: 'secret',
      udp: true,
      plugin: 'obfs',
      'plugin-opts': { mode: 'tls', host: 'edge\\test;foo=bar' }
    }
    const exported = exportSingBoxNodes([node])
    expect(importSingBoxNodes(exported)).toEqual([node])
  })
  it('round-trips HTTP CONNECT proxies without changing authentication', () => {
    for (const credentials of [{}, { username: 'user', password: 'secret' }]) {
      const proxy = {
        name: 'http',
        type: 'http',
        server: 'example.invalid',
        port: 8080,
        ...credentials
      }
      const output = exportSingBoxNodes([proxy])
      expect(output.outbounds[0]).toEqual({
        tag: 'http',
        type: 'http',
        server: 'example.invalid',
        server_port: 8080,
        ...credentials
      })
      expect(importSingBoxNodes(output)).toEqual([{ ...proxy, udp: false }])
    }
  })
  it('rejects HTTP settings that cannot be preserved', () => {
    const proxy = { name: 'http', type: 'http', server: 'example.invalid', port: 8080 }
    expect(() => exportSingBoxNodes([{ ...proxy, udp: true }])).toThrow('preserve')
    expect(() => exportSingBoxNodes([{ ...proxy, username: 'user' }])).toThrow('preserve')
    expect(() => exportSingBoxNodes([{ ...proxy, headers: { Host: 'other' } }])).toThrow('preserve')
  })
  it('round-trips VLESS transport and REALITY settings without changing UDP behavior', () => {
    const nodes = [
      {
        name: 'reality',
        type: 'vless',
        server: 'example.invalid',
        port: 443,
        uuid: '00000000-0000-4000-8000-000000000000',
        udp: true,
        tls: true,
        servername: 'tls.example.invalid',
        'client-fingerprint': 'chrome',
        'reality-opts': { 'public-key': 'example', 'short-id': '0123' }
      }
    ]
    const output = exportSingBoxNodes(nodes)
    expect(output.outbounds[0]).toMatchObject({
      type: 'vless',
      packet_encoding: 'xudp',
      tls: {
        enabled: true,
        server_name: 'tls.example.invalid',
        utls: { enabled: true, fingerprint: 'chrome' },
        reality: { enabled: true, public_key: 'example', short_id: '0123' }
      }
    })
    expect(importSingBoxNodes(output)).toEqual([{ ...nodes[0], 'packet-encoding': 'xudp' }])
  })
  it('converts VLESS nodes carrying unused legacy VMess defaults', () => {
    const node = {
      name: 'vless',
      type: 'vless',
      server: 'example.invalid',
      port: 443,
      uuid: '00000000-0000-4000-8000-000000000000',
      udp: true,
      cipher: 'auto',
      alterId: 0
    }
    const exported = exportSingBoxNodes([node])
    expect(exported.outbounds[0]).toMatchObject({ type: 'vless', packet_encoding: 'xudp' })
    expect(importSingBoxNodes(exported)[0]).toMatchObject({
      name: node.name,
      type: node.type,
      server: node.server,
      port: node.port,
      uuid: node.uuid,
      udp: true
    })
    expect(() => exportSingBoxNodes([{ ...node, alterId: 1 }])).toThrow()
    expect(() => exportSingBoxNodes([{ ...node, cipher: 'aes-128-gcm' }])).toThrow()
  })

  it('preserves defaults when UDP is disabled and sing-box defaults to XUDP', () => {
    const proxy = {
      name: 'vless',
      type: 'vless',
      server: 'example.invalid',
      port: 443,
      uuid: '00000000-0000-4000-8000-000000000000'
    }
    expect(exportSingBoxNodes([proxy]).outbounds[0]).toMatchObject({
      network: 'tcp',
      packet_encoding: 'xudp'
    })
    const input = {
      outbounds: [
        {
          tag: 'vless',
          type: 'vless',
          server: 'example.invalid',
          server_port: 443,
          uuid: proxy.uuid
        }
      ]
    }
    expect(importSingBoxNodes(input)[0]).toMatchObject({ udp: true, 'packet-encoding': 'xudp' })
  })

  it('rejects sing-box raw VLESS UDP because Mihomo defaults to XUDP', () => {
    const proxy = {
      tag: 'vless',
      type: 'vless',
      server: 'example.invalid',
      server_port: 443,
      uuid: '00000000-0000-4000-8000-000000000000',
      packet_encoding: ''
    }
    expect(() => importSingBoxNodes({ outbounds: [proxy] })).toThrow('Unsupported')
    expect(() =>
      importSingBoxNodes({ outbounds: [{ ...proxy, packet_encoding: ['xudp'] }] })
    ).toThrow('Unsupported')
  })

  it('round-trips Trojan TLS settings and preserves a TCP-only source', () => {
    const input = {
      name: 'trojan',
      type: 'trojan',
      server: 'example.invalid',
      port: 443,
      password: 'example',
      udp: false,
      sni: 'tls.example.invalid',
      'skip-cert-verify': true,
      alpn: ['h2']
    }
    const exported = exportSingBoxNodes([input])
    expect(exported.outbounds[0]).toMatchObject({
      type: 'trojan',
      network: 'tcp',
      tls: { enabled: true, server_name: 'tls.example.invalid', insecure: true, alpn: ['h2'] }
    })
    expect(importSingBoxNodes(exported)[0]).toMatchObject(input)
  })

  it('preserves different default Trojan TLS protocols in both directions', () => {
    const input = {
      name: 'trojan',
      type: 'trojan',
      server: 'example.invalid',
      port: 443,
      password: 'secret'
    }
    expect(exportSingBoxNodes([input]).outbounds[0]).toMatchObject({
      tls: { enabled: true, alpn: ['h2', 'http/1.1'] }
    })
    const source = {
      outbounds: [
        {
          tag: 'trojan',
          type: 'trojan',
          server: 'example.invalid',
          server_port: 443,
          password: 'secret',
          tls: { enabled: true }
        }
      ]
    }
    expect(importSingBoxNodes(source)[0]).toMatchObject({ alpn: [] })
  })

  it('rejects WebSocket and gRPC TLS protocols that Mihomo would override', () => {
    const input = {
      name: 'vless',
      type: 'vless',
      server: 'example.invalid',
      port: 443,
      uuid: 'id',
      tls: true,
      network: 'ws',
      alpn: ['h2']
    }
    expect(() => exportSingBoxNodes([input])).toThrow('preserve')
    const source = {
      outbounds: [
        {
          tag: 'vless',
          type: 'vless',
          server: 'example.invalid',
          server_port: 443,
          uuid: 'id',
          tls: { enabled: true, alpn: ['http/1.1'] },
          transport: { type: 'grpc' }
        }
      ]
    }
    expect(() => importSingBoxNodes(source)).toThrow('Unsupported')
  })

  it('preserves WebSocket path, headers, early data and implicit TLS server name', () => {
    const input = {
      name: 'ws',
      type: 'vless',
      server: 'example.invalid',
      port: 443,
      uuid: '00000000-0000-4000-8000-000000000000',
      udp: true,
      tls: true,
      network: 'ws',
      'ws-opts': {
        path: '/proxy',
        headers: { Host: 'edge.example.invalid', 'X-Token': 'test' },
        'max-early-data': 1024,
        'early-data-header-name': 'Sec-WebSocket-Protocol'
      }
    }
    const exported = exportSingBoxNodes([input])
    expect(exported.outbounds[0]).toMatchObject({
      tls: { enabled: true, server_name: 'edge.example.invalid' },
      transport: {
        type: 'ws',
        path: '/proxy',
        headers: { Host: 'edge.example.invalid', 'X-Token': 'test' },
        max_early_data: 1024,
        early_data_header_name: 'Sec-WebSocket-Protocol'
      }
    })
    expect(importSingBoxNodes(exported)[0]).toMatchObject({
      ...input,
      servername: 'edge.example.invalid'
    })
  })

  it('keeps sing-box TLS server name independent of WebSocket Host', () => {
    const input = {
      outbounds: [
        {
          tag: 'ws',
          type: 'vless',
          server: 'example.invalid',
          server_port: 443,
          uuid: 'id',
          tls: { enabled: true },
          transport: { type: 'ws', path: '/proxy', headers: { Host: 'other.invalid' } }
        }
      ]
    }
    expect(importSingBoxNodes(input)[0]).toMatchObject({
      servername: 'example.invalid',
      network: 'ws',
      'ws-opts': { path: '/proxy', headers: { Host: 'other.invalid' } }
    })
  })

  it('preserves the default WebSocket Host when no explicit header is supplied', () => {
    const trojan = {
      name: 'ws',
      type: 'trojan',
      server: 'example.invalid',
      port: 443,
      password: 'secret',
      sni: 'edge.example.invalid',
      network: 'ws'
    }
    expect(exportSingBoxNodes([trojan]).outbounds[0]).toMatchObject({
      transport: { headers: { Host: 'edge.example.invalid' } }
    })
    const input = {
      outbounds: [
        {
          tag: 'ws',
          type: 'vless',
          server: 'example.invalid',
          server_port: 8443,
          uuid: 'id',
          tls: { enabled: true },
          transport: { type: 'ws' }
        }
      ]
    }
    expect(importSingBoxNodes(input)[0]).toMatchObject({
      servername: 'example.invalid',
      'ws-opts': { headers: { Host: 'example.invalid:8443' } }
    })
  })

  it('rejects WebSocket REALITY because Mihomo cannot apply it to that transport', () => {
    const proxy = {
      name: 'ws',
      type: 'vless',
      server: 'example.invalid',
      port: 443,
      uuid: 'id',
      tls: true,
      network: 'ws',
      'reality-opts': { 'public-key': 'example' }
    }
    expect(() => exportSingBoxNodes([proxy])).toThrow('preserve')
    const input = {
      outbounds: [
        {
          tag: 'ws',
          type: 'vless',
          server: 'example.invalid',
          server_port: 443,
          uuid: 'id',
          tls: { enabled: true, reality: { enabled: true, public_key: 'example' } },
          transport: { type: 'ws' }
        }
      ]
    }
    expect(() => importSingBoxNodes(input)).toThrow('Unsupported')
  })

  it('round-trips gRPC service names', () => {
    const input = {
      name: 'grpc',
      type: 'trojan',
      server: 'example.invalid',
      port: 443,
      password: 'secret',
      udp: true,
      network: 'grpc',
      sni: 'tls.example.invalid',
      'grpc-opts': { 'grpc-service-name': 'service' }
    }
    const exported = exportSingBoxNodes([input])
    expect(exported.outbounds[0]).toMatchObject({
      transport: { type: 'grpc', service_name: 'service' }
    })
    expect(importSingBoxNodes(exported)[0]).toMatchObject(input)
  })

  it('rejects transport options with different meanings or lost data', () => {
    const base = {
      name: 'ws',
      type: 'vless',
      server: 'example.invalid',
      port: 443,
      uuid: 'id',
      tls: true,
      network: 'ws'
    }
    expect(() => exportSingBoxNodes([{ ...base, 'ws-opts': { path: '/path?ed=2048' } }])).toThrow(
      'preserve'
    )
    expect(() =>
      exportSingBoxNodes([{ ...base, 'ws-opts': { 'v2ray-http-upgrade': true } }])
    ).toThrow('preserve')
    expect(() =>
      importSingBoxNodes({
        outbounds: [
          {
            tag: 'grpc',
            type: 'vless',
            server: 'example.invalid',
            server_port: 443,
            uuid: 'id',
            transport: { type: 'grpc', service_name: 'service', idle_timeout: '10s' }
          }
        ]
      })
    ).toThrow('Unsupported')
    expect(() =>
      importSingBoxNodes({
        outbounds: [
          {
            tag: 'ws',
            type: 'vless',
            server: 'example.invalid',
            server_port: 443,
            uuid: 'id',
            transport: { type: 'ws', headers: { 'X-Token': ['one', 'two'] } }
          }
        ]
      })
    ).toThrow('Unsupported')
  })

  it('rejects options that would be lost in either direction', () => {
    const proxy = { name: 'vless', type: 'vless', server: 'example.invalid', port: 443, uuid: 'id' }
    expect(() => exportSingBoxNodes([{ ...proxy, 'routing-mark': 42 }])).toThrow('preserve')
    expect(() => exportSingBoxNodes([{ ...proxy, tls: true, sni: 'wrong-field.invalid' }])).toThrow(
      'preserve'
    )
    expect(() =>
      importSingBoxNodes({
        outbounds: [
          {
            tag: 'vless',
            type: 'vless',
            server: 'example.invalid',
            server_port: 443,
            uuid: 'id',
            detour: 'other'
          }
        ]
      })
    ).toThrow('Unsupported')
  })
})
