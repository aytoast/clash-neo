import { beforeEach, describe, expect, it, vi } from 'vitest'
import { parse } from '../utils/yaml'
import { exportUnifiedProxies } from './unified-export'

const calls = vi.hoisted(() => ({
  catalog: vi.fn(),
  targets: vi.fn(),
  convert: vi.fn(),
  save: vi.fn(),
  write: vi.fn()
}))

vi.mock('electron', () => ({
  app: { getPath: () => 'documents' },
  dialog: { showSaveDialog: calls.save }
}))
vi.mock('./source-catalog', () => ({
  getUnifiedProxyCatalog: calls.catalog,
  getCatalogProbeTargets: calls.targets
}))
vi.mock('./source-conversion', () => ({ convertSourceContent: calls.convert }))
vi.mock('../utils/safeFile', () => ({ atomicWriteFile: calls.write }))

beforeEach(() => {
  vi.resetAllMocks()
  calls.catalog.mockResolvedValue({
    sources: [{ id: 'one', name: 'One', status: 'ready' }],
    proxies: [
      { id: 'first', name: 'Tokyo' },
      { id: 'second', name: 'London' }
    ]
  })
  calls.targets.mockResolvedValue([
    { id: 'second', definition: { name: 'old two', type: 'http', server: 'two', port: 80 } },
    { id: 'first', definition: { name: 'old one', type: 'http', server: 'one', port: 80 } }
  ])
  calls.convert.mockResolvedValue({ text: 'converted', omittedConfig: [] })
  calls.save.mockResolvedValue({ canceled: false, filePath: 'chosen.yaml' })
})

describe('unified proxy export', () => {
  it('preserves a DIRECT dialer when exporting a node', async () => {
    calls.catalog.mockResolvedValue({
      sources: [{ id: 'one', status: 'ready' }],
      proxies: [{ id: 'first', name: 'Node', origins: [{ sourceId: 'one', originalName: 'node' }] }]
    })
    calls.targets.mockResolvedValue([
      { id: 'first', definition: { name: 'node', 'dialer-proxy': 'DIRECT' } }
    ])
    await exportUnifiedProxies('ClashMeta')
    const parsed = parse(calls.convert.mock.calls[0][0]) as {
      proxies: Array<Record<string, unknown>>
    }
    expect(parsed.proxies[0]['dialer-proxy']).toBe('DIRECT')
  })
  it('exports each catalog entry once with its cleaned name to the chosen format', async () => {
    await expect(exportUnifiedProxies('ClashMeta')).resolves.toEqual({ path: 'chosen.yaml' })
    const [input, format] = calls.convert.mock.calls[0]
    expect(format).toBe('ClashMeta')
    expect(parse(input)).toEqual({
      proxies: [
        { name: 'Tokyo', type: 'http', server: 'one', port: 80 },
        { name: 'London', type: 'http', server: 'two', port: 80 }
      ]
    })
    expect(calls.write).toHaveBeenCalledWith('chosen.yaml', 'converted', {
      encoding: 'utf8',
      mode: 0o600
    })
  })

  it('refuses incomplete sources before exporting a misleading list', async () => {
    calls.catalog.mockResolvedValue({
      sources: [{ id: 'one', name: 'One', status: 'partial' }],
      proxies: [{ id: 'first', name: 'Tokyo' }]
    })
    await expect(exportUnifiedProxies('ClashMeta')).rejects.toThrow('incomplete')
    expect(calls.convert).not.toHaveBeenCalled()
    expect(calls.save).not.toHaveBeenCalled()
  })

  it('refuses to export if a proxy disappeared during preparation', async () => {
    calls.targets.mockResolvedValue([])
    await expect(exportUnifiedProxies('ClashMeta')).rejects.toThrow('changed')
    expect(calls.save).not.toHaveBeenCalled()
  })

  it('updates node-to-node references when cleaned names are exported', async () => {
    calls.catalog.mockResolvedValue({
      sources: [{ id: 'one', name: 'One', status: 'ready' }],
      proxies: [
        {
          id: 'first',
          name: 'Clean entry',
          origins: [{ sourceId: 'one', originalName: 'Entry', runtimeName: 'Entry' }]
        },
        {
          id: 'second',
          name: 'Clean exit',
          origins: [{ sourceId: 'one', originalName: 'Exit', runtimeName: 'Exit' }]
        }
      ]
    })
    calls.targets.mockResolvedValue([
      { id: 'first', definition: { name: 'Entry', 'dialer-proxy': 'Exit' } },
      { id: 'second', definition: { name: 'Exit' } }
    ])
    await exportUnifiedProxies('JSON')
    const [input] = calls.convert.mock.calls[0]
    const parsed = parse(input) as { proxies: Array<{ 'dialer-proxy': string }> }
    expect(parsed.proxies[0]['dialer-proxy']).toBe('Clean exit')
  })
  it('exports a chain when the same hop occurs more than once in its source', async () => {
    calls.catalog.mockResolvedValue({
      sources: [{ id: 'one', name: 'One', status: 'ready' }],
      proxies: [
        {
          id: 'exit',
          name: 'Clean exit',
          origins: [{ sourceId: 'one', originalName: 'exit', runtimeName: 'exit' }]
        },
        {
          id: 'hop',
          name: 'Clean hop',
          origins: [
            { sourceId: 'one', originalName: 'hop', runtimeName: 'hop' },
            { sourceId: 'one', originalName: 'hop', runtimeName: 'hop' }
          ]
        }
      ]
    })
    calls.targets.mockResolvedValue([
      { id: 'exit', definition: { name: 'exit', 'dialer-proxy': 'hop' } },
      { id: 'hop', definition: { name: 'hop' } }
    ])
    await exportUnifiedProxies('JSON')
    const parsed = parse(calls.convert.mock.calls[0][0]) as {
      proxies: Array<Record<string, unknown>>
    }
    expect(parsed.proxies[0]['dialer-proxy']).toBe('Clean hop')
    expect(parsed.proxies).toHaveLength(2)
  })
  it('rejects a chain if one source has different nodes with the same hop name', async () => {
    calls.catalog.mockResolvedValue({
      sources: [{ id: 'one', name: 'One', status: 'ready' }],
      proxies: [
        { id: 'exit', name: 'Exit', origins: [{ sourceId: 'one', originalName: 'exit' }] },
        { id: 'hop-one', name: 'Hop one', origins: [{ sourceId: 'one', originalName: 'hop' }] },
        { id: 'hop-two', name: 'Hop two', origins: [{ sourceId: 'one', originalName: 'hop' }] }
      ]
    })
    calls.targets.mockResolvedValue([
      { id: 'exit', definition: { name: 'exit', 'dialer-proxy': 'hop' } },
      { id: 'hop-one', definition: { name: 'hop' } },
      { id: 'hop-two', definition: { name: 'hop' } }
    ])
    await expect(exportUnifiedProxies('JSON')).rejects.toThrow('reference')
    expect(calls.convert).not.toHaveBeenCalled()
  })

  it('refuses node-only export when a chained proxy points outside the exported list', async () => {
    calls.targets.mockResolvedValue([
      { id: 'first', definition: { name: 'old one', 'dialer-proxy': 'missing' } },
      { id: 'second', definition: { name: 'old two' } }
    ])
    await expect(exportUnifiedProxies('JSON')).rejects.toThrow('reference')
    expect(calls.convert).not.toHaveBeenCalled()
    expect(calls.save).not.toHaveBeenCalled()
  })

  it('does not silently export a chain through a similarly named node from another source', async () => {
    calls.catalog.mockResolvedValue({
      sources: [
        { id: 'one', status: 'ready' },
        { id: 'two', status: 'ready' }
      ],
      proxies: [
        {
          id: 'first',
          name: 'Exit',
          origins: [{ sourceId: 'one', originalName: 'exit', runtimeName: 'exit' }]
        },
        {
          id: 'second',
          name: 'Other hop',
          origins: [{ sourceId: 'two', originalName: 'hop', runtimeName: 'hop' }]
        }
      ]
    })
    calls.targets.mockResolvedValue([
      { id: 'first', definition: { name: 'exit', 'dialer-proxy': 'hop' } },
      { id: 'second', definition: { name: 'hop' } }
    ])
    await expect(exportUnifiedProxies('JSON')).rejects.toThrow('reference')
    expect(calls.convert).not.toHaveBeenCalled()
    expect(calls.save).not.toHaveBeenCalled()
  })

  it('does not write if the save dialog is cancelled or conversion fails', async () => {
    calls.save.mockResolvedValueOnce({ canceled: true })
    await expect(exportUnifiedProxies('URI')).resolves.toEqual({})
    expect(calls.write).not.toHaveBeenCalled()
    calls.convert.mockRejectedValueOnce(new Error('Target cannot preserve the source proxies'))
    await expect(exportUnifiedProxies('URI')).rejects.toThrow('cannot preserve')
    expect(calls.write).not.toHaveBeenCalled()
  })

  it('rejects invalid formats and empty catalogs', async () => {
    await expect(exportUnifiedProxies('invalid' as never)).rejects.toThrow('Unsupported')
    calls.catalog.mockResolvedValue({ sources: [], proxies: [] })
    await expect(exportUnifiedProxies('URI')).rejects.toThrow('no proxies')
    expect(calls.save).not.toHaveBeenCalled()
  })
})
