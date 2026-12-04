import { beforeEach, describe, expect, it, vi } from 'vitest'
import { parse } from '../utils/yaml'
import { exportCurrentConfiguration } from './export-current-configuration'
import { normalizeSubscriptionInput } from './subscription-format'

const calls = vi.hoisted(() => ({ profile: vi.fn(), save: vi.fn(), write: vi.fn() }))
vi.mock('electron', () => ({
  app: { getPath: () => 'documents' },
  dialog: { showSaveDialog: calls.save }
}))
vi.mock('../core/applied-profile', () => ({ getAppliedProfile: calls.profile }))
vi.mock('../utils/safeFile', () => ({ atomicWriteFile: calls.write }))

describe('current configuration export', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    calls.save.mockResolvedValue({ canceled: false, filePath: 'chosen.yaml' })
  })
  it('exports the applied nodes, groups, rules, and other settings together', async () => {
    const profile = {
      'mixed-port': 7890,
      proxies: [{ name: 'Node', type: 'http', server: 'node.invalid', port: 80 }],
      'proxy-groups': [{ name: 'PICK', type: 'select', proxies: ['Node', 'DIRECT'] }],
      rules: ['MATCH,PICK'],
      dns: { enable: true, nameserver: ['https://dns.example/dns-query'] }
    }
    calls.profile.mockReturnValue(profile)
    await expect(exportCurrentConfiguration()).resolves.toEqual({ path: 'chosen.yaml' })
    expect(parse(calls.write.mock.calls[0][1])).toEqual(profile)
    expect(calls.write.mock.calls[0][2]).toEqual({ encoding: 'utf8', mode: 0o600 })
  })
  it('does not write when the applied configuration is unavailable or saving is cancelled', async () => {
    calls.profile.mockReturnValueOnce(undefined)
    await expect(exportCurrentConfiguration()).rejects.toThrow('runtime_unavailable')
    expect(calls.save).not.toHaveBeenCalled()
    calls.profile.mockReturnValueOnce({ proxies: [], rules: ['MATCH,DIRECT'] })
    calls.save.mockResolvedValueOnce({ canceled: true })
    await expect(exportCurrentConfiguration()).resolves.toEqual({})
    expect(calls.write).not.toHaveBeenCalled()
  })
  it('uses the configuration applied after the save dialog opens', async () => {
    calls.profile
      .mockReturnValueOnce({ rules: ['MATCH,DIRECT'] })
      .mockReturnValueOnce({ rules: ['MATCH,Proxy'] })
    await exportCurrentConfiguration()
    expect(parse(calls.write.mock.calls[0][1])).toEqual({ rules: ['MATCH,Proxy'] })
  })
  it('reimports an exported native configuration without dropping routing or settings', async () => {
    const profile = {
      proxies: [{ name: 'Node', type: 'http', server: 'node.invalid', port: 80 }],
      'proxy-groups': [{ name: 'PICK', type: 'select', proxies: ['Node'] }],
      rules: ['DOMAIN,example.test,PICK', 'MATCH,DIRECT'],
      dns: { enable: true, nameserver: ['1.1.1.1'] }
    }
    calls.profile.mockReturnValue(profile)
    await exportCurrentConfiguration()
    const convert = vi.fn()
    const result = await normalizeSubscriptionInput(calls.write.mock.calls[0][1], 100, convert)
    expect(result.converted).toBe(false)
    expect(parse(result.data)).toEqual(profile)
    expect(convert).not.toHaveBeenCalled()
  })
  it('exports and reimports a sing-box configuration with its selectors and rules', async () => {
    const profile = {
      proxies: [
        {
          name: 'Node',
          type: 'ss',
          server: 'node.invalid',
          port: 443,
          cipher: 'aes-128-gcm',
          password: 'example',
          udp: true
        }
      ],
      'proxy-groups': [
        { name: 'PICK', type: 'select', proxies: ['Node', 'DIRECT'], 'default-selected': 'Node' }
      ],
      rules: [
        'DOMAIN,example.test,DIRECT',
        'AND,((DOMAIN-SUFFIX,example.org),(NETWORK,tcp)),PICK',
        'MATCH,PICK'
      ]
    }
    calls.profile.mockReturnValue(profile)
    calls.save.mockResolvedValue({ canceled: false, filePath: 'chosen.json' })
    await exportCurrentConfiguration('sing-box')
    const exported = JSON.parse(calls.write.mock.calls[0][1])
    expect(exported.route.final).toBe('PICK')
    const restored = await normalizeSubscriptionInput(JSON.stringify(exported), 100, vi.fn())
    expect(parse(restored.data)).toEqual(profile)
  })
  it('preserves domain keyword matching across sing-box export and reimport', async () => {
    const profile = {
      proxies: [
        {
          name: 'Node',
          type: 'ss',
          server: 'node.invalid',
          port: 443,
          cipher: 'aes-128-gcm',
          password: 'example',
          udp: true
        }
      ],
      rules: ['DOMAIN-KEYWORD,shop,DIRECT', 'MATCH,Node']
    }
    calls.profile.mockReturnValue(profile)
    await exportCurrentConfiguration('sing-box')
    const restored = await normalizeSubscriptionInput(calls.write.mock.calls[0][1], 100, vi.fn())
    expect((parse(restored.data) as { rules: string[] }).rules).toEqual(profile.rules)
  })
  it('preserves IP and source-IP routing without introducing DNS resolution', async () => {
    const profile = {
      proxies: [
        {
          name: 'Node',
          type: 'ss',
          server: 'node.invalid',
          port: 443,
          cipher: 'aes-128-gcm',
          password: 'example',
          udp: true
        }
      ],
      rules: [
        'IP-CIDR,192.0.2.0/24,DIRECT,no-resolve',
        'IP-CIDR6,2001:db8::/32,Node,no-resolve',
        'AND,((IP-CIDR,198.51.100.0/24,no-resolve),(SRC-IP-CIDR,10.0.0.0/8)),Node',
        'MATCH,Node'
      ]
    }
    calls.profile.mockReturnValue(profile)
    await exportCurrentConfiguration('sing-box')
    const restored = await normalizeSubscriptionInput(calls.write.mock.calls[0][1], 100, vi.fn())
    expect((parse(restored.data) as { rules: string[] }).rules).toEqual(profile.rules)

    calls.profile.mockReturnValue({
      ...profile,
      rules: ['IP-CIDR,192.0.2.0/24,DIRECT', 'MATCH,Node']
    })
    await expect(exportCurrentConfiguration('sing-box')).rejects.toThrow('preserve')
  })
  it('rejects sing-box export when configuration settings cannot be preserved', async () => {
    calls.profile.mockReturnValue({ proxies: [], dns: { enable: true }, rules: ['MATCH,DIRECT'] })
    await expect(exportCurrentConfiguration('sing-box')).rejects.toThrow('preserve')
    expect(calls.write).not.toHaveBeenCalled()
  })
  it('rechecks the running configuration after choosing a sing-box export destination', async () => {
    const supported = {
      proxies: [
        {
          name: 'Node',
          type: 'ss',
          server: 'node.invalid',
          port: 443,
          cipher: 'aes-128-gcm',
          password: 'example',
          udp: true
        }
      ],
      rules: ['MATCH,Node']
    }
    calls.profile
      .mockReturnValueOnce(supported)
      .mockReturnValueOnce({ ...supported, dns: { enable: true } })
    await expect(exportCurrentConfiguration('sing-box')).rejects.toThrow('preserve')
    expect(calls.write).not.toHaveBeenCalled()
  })
  it('rejects a TCP-only final outbound but allows a TCP-specific route', async () => {
    const node = { name: 'HTTP', type: 'http', server: 'example.invalid', port: 8080, udp: false }
    calls.profile.mockReturnValue({ proxies: [node], rules: ['MATCH,HTTP'] })
    await expect(exportCurrentConfiguration('sing-box')).rejects.toThrow('preserve')
    expect(calls.write).not.toHaveBeenCalled()

    calls.profile.mockReturnValue({ proxies: [node], rules: ['NETWORK,tcp,HTTP', 'MATCH,DIRECT'] })
    await exportCurrentConfiguration('sing-box')
    const restored = await normalizeSubscriptionInput(calls.write.mock.calls[0][1], 100, vi.fn())
    expect((parse(restored.data) as { rules: string[] }).rules).toEqual([
      'NETWORK,tcp,HTTP',
      'MATCH,DIRECT'
    ])
  })
  it.each([
    ['MATCH,Node', 'DOMAIN,example.org,DIRECT'],
    ['AND,((DOMAIN,example.org),(DOMAIN-SUFFIX,example.net)),Node', 'MATCH,DIRECT'],
    ['GEOIP,CN,DIRECT', 'MATCH,Node'],
    ['MATCH,missing']
  ])('rejects routing that cannot be represented safely', async (...rules) => {
    calls.profile.mockReturnValue({
      proxies: [
        {
          name: 'Node',
          type: 'ss',
          server: 'node.invalid',
          port: 443,
          cipher: 'aes-128-gcm',
          password: 'example'
        }
      ],
      rules
    })
    await expect(exportCurrentConfiguration('sing-box')).rejects.toThrow('preserve')
    expect(calls.write).not.toHaveBeenCalled()
  })
})
