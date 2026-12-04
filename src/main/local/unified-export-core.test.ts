import { describe, expect, it, vi } from 'vitest'
import type { ProxyExportFormat } from '../../shared/proxy-export'
import { parse } from '../utils/yaml'
import { prepareUnifiedProxyExport } from './unified-export-core'

const catalog = {
  sources: [{ id: 'one', name: 'One', status: 'ready' as const }],
  proxies: [
    {
      id: 'one',
      name: 'Clean',
      locationStatus: 'unknown' as const,
      origins: [{ sourceId: 'one', sourceName: 'One', originalName: 'Old', runtimeName: 'Old' }]
    }
  ]
}
const targets = [{ id: 'one', definition: { name: 'Old', type: 'http', server: 'test', port: 80 } }]

describe('preparing a unified proxy export', () => {
  it('passes real unified definitions to the chosen converter', async () => {
    const convert = vi.fn(async (_input: string, _target: ProxyExportFormat) => ({
      text: 'converted',
      omittedConfig: []
    }))
    await expect(prepareUnifiedProxyExport('JSON', catalog, targets, convert)).resolves.toEqual({
      text: 'converted',
      extension: 'json'
    })
    expect(parse(convert.mock.calls[0][0])).toEqual({
      proxies: [{ name: 'Clean', type: 'http', server: 'test', port: 80 }]
    })
    expect(convert.mock.calls[0][1]).toBe('JSON')
  })
  it('rejects incomplete sources before calling the converter', async () => {
    const convert = vi.fn()
    await expect(
      prepareUnifiedProxyExport(
        'JSON',
        { ...catalog, sources: [{ id: 'one', name: 'One', status: 'partial' }] },
        targets,
        convert
      )
    ).rejects.toThrow('incomplete')
    expect(convert).not.toHaveBeenCalled()
  })
  it('exports the last complete snapshot when a source is temporarily unavailable', async () => {
    const convert = vi.fn(async () => ({ text: 'last good snapshot', omittedConfig: [] }))
    const sources = [{ id: 'one', name: 'One', status: 'error' as const, usingSnapshot: true }]
    await expect(
      prepareUnifiedProxyExport('JSON', { ...catalog, sources }, targets, convert)
    ).resolves.toEqual({ text: 'last good snapshot', extension: 'json', usedSavedSnapshot: true })
    expect(convert).toHaveBeenCalledOnce()
  })
  it('rejects an unavailable source without a complete snapshot', async () => {
    const convert = vi.fn()
    const sources = [{ id: 'one', name: 'One', status: 'error' as const }]
    await expect(
      prepareUnifiedProxyExport('JSON', { ...catalog, sources }, targets, convert)
    ).rejects.toThrow('incomplete')
    expect(convert).not.toHaveBeenCalled()
  })
})
