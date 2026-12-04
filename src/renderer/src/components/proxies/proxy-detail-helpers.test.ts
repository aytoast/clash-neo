import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { ProxyHealthInfo } from '../../../../shared/proxy-health'
import {
  resolveHealthBreakdown,
  resolveProtocolLabel,
  resolveProxyAddressPresentation,
  resolveProxyAliveLabel,
  writeClipboardText
} from './proxy-detail-helpers'
import { ProxyDetailDialog } from './proxy-detail-dialog'

vi.mock('@renderer/components/ui/badge', () => ({
  Badge: ({ children }: { children?: React.ReactNode }) =>
    React.createElement('span', null, children)
}))
vi.mock('@renderer/components/ui/dialog', () => ({
  Dialog: ({ open, children }: { open?: boolean; children?: React.ReactNode }) =>
    open ? React.createElement('div', null, children) : null,
  DialogContent: ({ children }: { children?: React.ReactNode }) =>
    React.createElement('div', null, children),
  DialogDescription: ({ children }: { children?: React.ReactNode }) =>
    React.createElement('div', null, children),
  DialogHeader: ({ children }: { children?: React.ReactNode }) =>
    React.createElement('div', null, children),
  DialogTitle: ({ children }: { children?: React.ReactNode }) =>
    React.createElement('div', null, children)
}))
vi.mock('@renderer/utils/dayjs', () => ({
  default: () => ({ fromNow: () => 'just now' })
}))

function makeHealth(ip: string): ProxyHealthInfo {
  return {
    ip,
    country: 'JP',
    isAbuser: false,
    isDatacenter: true,
    isTor: false,
    isProxy: false,
    isVpn: false,
    score: 50,
    checkedAt: 1000,
    source: 'ipapi.is'
  }
}

describe('resolveProxyAddressPresentation', () => {
  it('labels server-only details as Server address instead of Exit or IP address', () => {
    const res = resolveProxyAddressPresentation({
      server: 'hk-ingress.example.com'
    })
    expect(res.primarySectionTitle).toBe('Address')
    expect(res.primaryRowLabel).toBe('Server address')
    expect(res.primaryAddress).toBe('hk-ingress.example.com')
  })

  it('never falls back to server address for Exit address when egress/health has no ip', () => {
    const res = resolveProxyAddressPresentation({
      server: 'hk-ingress.example.com',
      health: makeHealth(''),
      proxy: { type: 'Shadowsocks' }
    })
    expect(res.primarySectionTitle).toBe('Exit details')
    expect(res.primaryRowLabel).toBe('Exit address')
    expect(res.primaryAddress).toBe('')
    expect(res.showServerInNodeInfo).toBe(true)
  })

  it('keeps distinct exit ip and server address separated', () => {
    const res = resolveProxyAddressPresentation({
      server: 'hk-ingress.example.com',
      egress: { ip: '203.0.113.42' },
      proxy: { type: 'VMess' }
    })
    expect(res.primaryRowLabel).toBe('Exit address')
    expect(res.primaryAddress).toBe('203.0.113.42')
    expect(res.showServerInNodeInfo).toBe(true)
  })
})

describe('writeClipboardText', () => {
  it('returns true only after clipboard writeText resolves', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    await expect(writeClipboardText('203.0.113.42', { writeText })).resolves.toBe(true)
    expect(writeText).toHaveBeenCalledWith('203.0.113.42')
  })

  it('returns false when clipboard writeText rejects or clipboard is unavailable', async () => {
    const failing = vi.fn().mockRejectedValue(new Error('denied'))
    await expect(writeClipboardText('203.0.113.42', { writeText: failing })).resolves.toBe(false)
    await expect(writeClipboardText('203.0.113.42', undefined)).resolves.toBe(false)
    await expect(writeClipboardText('', { writeText: vi.fn() })).resolves.toBe(false)
  })
})

describe('ProxyDetailDialog rendering', () => {
  it('renders Server address rather than Exit address when only server is provided', () => {
    const html = renderToStaticMarkup(
      React.createElement(ProxyDetailDialog, {
        detail: {
          name: 'HK 01',
          server: 'hk-ingress.example.com'
        },
        onClose: () => {}
      })
    )
    expect(html).toContain('Server address')
    expect(html).toContain('hk-ingress.example.com')
    expect(html).not.toContain('Exit address')
    expect(html).not.toContain('IP address')
  })

  it('renders Exit address as Unavailable and keeps server separate when health lacks ip', () => {
    const html = renderToStaticMarkup(
      React.createElement(ProxyDetailDialog, {
        detail: {
          name: 'JP 01',
          server: 'jp-ingress.example.com',
          health: makeHealth('')
        },
        onClose: () => {}
      })
    )
    expect(html).toContain('Exit address')
    expect(html).toContain('Unavailable')
    expect(html).toContain('Server')
    expect(html).toContain('jp-ingress.example.com')
  })

  it('shows Unknown status when proxy.alive is missing instead of inventing Offline', () => {
    expect(resolveProxyAliveLabel({ alive: true })).toBe('Alive')
    expect(resolveProxyAliveLabel({ alive: false })).toBe('Offline')
    expect(resolveProxyAliveLabel({})).toBe('Unknown')

    const missingAliveHtml = renderToStaticMarkup(
      React.createElement(ProxyDetailDialog, {
        detail: {
          name: 'SG 01',
          proxy: { type: 'VLESS' } as unknown as IMihomoProxy
        },
        onClose: () => {}
      })
    )
    expect(missingAliveHtml).toContain('Status')
    expect(missingAliveHtml).toContain('Unknown')
    expect(missingAliveHtml).not.toContain('Offline')
  })

  it('separates IP Classification breakdown and intuitively formats clean conclusion', () => {
    expect(resolveProtocolLabel('ss')).toBe('Shadowsocks')
    expect(resolveProtocolLabel('vless')).toBe('VLESS')

    const cleanHealth: ProxyHealthInfo = {
      ip: '203.198.23.41',
      country: 'HK',
      isAbuser: false,
      isDatacenter: false,
      isTor: false,
      isProxy: false,
      isVpn: false,
      companyType: 'isp',
      score: 100,
      checkedAt: 1000,
      source: 'ipapi.is'
    }
    const cleanBreakdown = resolveHealthBreakdown(cleanHealth)
    expect(cleanBreakdown.verdictLabel).toBe('Clean')
    expect(cleanBreakdown.networkTypeLabel).toBe('Residential ISP')
    expect(cleanBreakdown.checks.every((c) => c.passed && c.statusText === 'Clear')).toBe(true)

    const html = renderToStaticMarkup(
      React.createElement(ProxyDetailDialog, {
        detail: {
          name: 'HK 01',
          server: 'hk.relay.example.com',
          health: cleanHealth,
          proxy: { type: 'ss', alive: true } as unknown as IMihomoProxy
        },
        onClose: () => {}
      })
    )
    expect(html).toContain('IP Classification')
    expect(html).toContain('100/100')
    expect(html).toContain('Residential ISP')
    expect(html).toContain('Connection Details')
    expect(html).toContain('Shadowsocks')
    expect(html).toContain('Relay Server')
  })
})
