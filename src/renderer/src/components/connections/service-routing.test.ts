import { describe, expect, it, vi } from 'vitest'
import { parse, stringify } from 'yaml'
import { parseLocalRule } from '../../../../shared/local-rules'
import { saveServiceRoute } from './service-routing'

const hosts = ['chatgpt.com', 'ws.chatgpt.com', 'cdn.oaistatic.com']
const original =
  '# retained\n+rules:\n  - DOMAIN-SUFFIX,chatgpt.com,US\n  - DOMAIN,ChatGPT.com,HK\n  - DOMAIN,other.test,DIRECT # note\n  - DOMAIN,chatgpt.com,SG\nhosts:\n  test.local: 127.0.0.1\n'

function fixture(raw?: string) {
  const files = new Map<string, string>()
  if (raw !== undefined) files.set('custom-rules', raw)
  const storage = {
    getOverrideConfig: vi.fn(async () => ({
      items: Array.from(files.keys(), (id): IOverrideItem => ({
        id,
        global: id !== 'inactive',
        type: id === 'remote' ? 'remote' : 'local',
        ext: 'yaml',
        name: id === 'legacy' ? 'Route: legacy' : 'Custom Rules',
        updated: 1
      }))
    })),
    getOverride: vi.fn(async (id: string) => files.get(id) ?? ''),
    addOverrideItem: vi.fn(async (item: Partial<IOverrideItem>) => {
      if (!item.id || !item.file || !item.global) throw new Error('Invalid item')
      files.set(item.id, item.file)
    }),
    removeOverrideItem: vi.fn(async (id: string) => {
      files.delete(id)
    }),
    setOverride: vi.fn(async (id: string, _ext: string, data: string) => {
      files.set(id, data)
    }),
    mihomoHotReloadConfig: vi.fn(async () => {}),
    mihomoRules: vi.fn(async (): Promise<IMihomoRulesInfo> => {
      const rules = [...files.values()].flatMap((data) => parse(data)['+rules'] || [])
      return {
        rules: rules.map((value, index) => {
          const { type, payload, target } = parseLocalRule(value)
          return {
            type: type === 'DOMAIN' ? 'Domain' : type,
            payload,
            proxy: target,
            index,
            size: 1
          }
        })
      }
    })
  }
  return { storage, files }
}

describe('Service routing in Activity', () => {
  it('prioritizes unique exact hosts over broader rules, preserves unrelated data and undoes in one reload', async () => {
    const { storage, files } = fixture(original)
    const change = await saveServiceRoute(storage, [...hosts, '  CHATGPT.COM.  '], 'Tokyo 01')
    expect(change.hosts).toEqual(hosts)
    expect(change.target).toBe('Tokyo 01')
    expect(storage.setOverride).toHaveBeenCalledTimes(1)
    expect(storage.mihomoHotReloadConfig).toHaveBeenCalledTimes(1)
    const written = files.get('custom-rules') || ''
    expect(written).toContain('# retained')
    expect(written).toContain('# note')
    expect(parse(written)).toEqual({
      '+rules': [
        ...hosts.map((host) => 'DOMAIN,' + host + ',Tokyo 01'),
        'DOMAIN-SUFFIX,chatgpt.com,US',
        'DOMAIN,other.test,DIRECT'
      ],
      hosts: { 'test.local': '127.0.0.1' }
    })
    await change.undo()
    expect(files.get('custom-rules')).toBe(original)
    expect(storage.mihomoHotReloadConfig).toHaveBeenCalledTimes(2)
    await expect(change.undo()).rejects.toThrow('changed')
  })

  it('creates one custom file and removes it on Undo', async () => {
    const { storage, files } = fixture()
    const change = await saveServiceRoute(storage, hosts, 'JP')
    expect(storage.addOverrideItem).toHaveBeenCalledTimes(1)
    expect(files.size).toBe(1)
    await change.undo()
    expect(files.size).toBe(0)
  })

  it('clears legacy duplicates only in active local files and restores them on undo', async () => {
    const { storage, files } = fixture(original)
    const keep = ['DOMAIN,other.test,US', 'DOMAIN,chatgpt.com,DIRECT,src']
    const legacy = stringify({ '+rules': ['DOMAIN,chatgpt.com,CA', ...keep] })
    for (const id of ['legacy', 'inactive', 'remote']) files.set(id, legacy)
    const change = await saveServiceRoute(storage, hosts, 'JP')
    expect(parse(files.get('legacy') || '')['+rules']).toEqual(keep)
    for (const id of ['inactive', 'remote']) expect(files.get(id)).toBe(legacy)
    await change.undo()
    expect(files.get('legacy')).toBe(legacy)
  })

  it('rejects stale Undo without overwriting a newer edit', async () => {
    const { storage, files } = fixture(original)
    const change = await saveServiceRoute(storage, hosts, 'JP')
    files.set('custom-rules', 'newer')
    await expect(change.undo()).rejects.toThrow('changed')
    expect(files.get('custom-rules')).toBe('newer')
    expect(storage.setOverride).toHaveBeenCalledTimes(1)
  })

  it('restores all edited files after a partial write fails', async () => {
    const { storage, files } = fixture(original)
    const legacy = stringify({ '+rules': ['DOMAIN,ws.chatgpt.com,HK'] })
    files.set('legacy', legacy)
    storage.setOverride
      .mockImplementationOnce(async (id, _ext, data) => {
        files.set(id, data)
      })
      .mockRejectedValueOnce(new Error('Write failed'))
    await expect(saveServiceRoute(storage, hosts, 'DIRECT')).rejects.toThrow('Write failed')
    expect(files.get('custom-rules')).toBe(original)
    expect(files.get('legacy')).toBe(legacy)
  })

  it('restores the last working state on a failed undo and permits a retry', async () => {
    const { storage, files } = fixture()
    const change = await saveServiceRoute(storage, hosts, 'JP')
    const saved = new Map(files)
    storage.mihomoHotReloadConfig.mockRejectedValueOnce(new Error('Rejected'))
    await expect(change.undo()).rejects.toThrow('Rejected')
    expect(files).toEqual(saved)
    await change.undo()
    expect(files.size).toBe(0)
  })

  it('rejects a shadowed route even if the intended rule exists in the runtime', async () => {
    const { storage, files } = fixture(original)
    storage.mihomoRules.mockResolvedValueOnce({
      rules: [
        { type: 'DomainSuffix', payload: 'chatgpt.com', proxy: 'US', index: 0, size: 1 },
        { type: 'Domain', payload: 'chatgpt.com', proxy: 'JP', index: 1, size: 1 }
      ]
    })
    await expect(saveServiceRoute(storage, ['chatgpt.com'], 'JP')).rejects.toThrow('priority')
    expect(files.get('custom-rules')).toBe(original)
    expect(storage.mihomoHotReloadConfig).toHaveBeenCalledTimes(2)
  })

  it('blocks concurrent requests and avoids overwriting a concurrent file edit', async () => {
    const { storage } = fixture(original)
    storage.getOverride.mockResolvedValueOnce(original).mockResolvedValueOnce('newer')
    const first = saveServiceRoute(storage, hosts, 'JP')
    await expect(saveServiceRoute(storage, hosts, 'US')).rejects.toThrow('being saved')
    await expect(first).rejects.toThrow('changed')
    expect(storage.setOverride).not.toHaveBeenCalled()
    await expect(saveServiceRoute(storage, hosts, 'JP')).resolves.toMatchObject({ target: 'JP' })
  })

  it.each(['+rules: []\n+rules: invalid', '+rules: [', '+rules: [2]', ''])(
    'leaves malformed custom YAML untouched (%j)',
    async (raw) => {
      const { storage } = fixture(raw)
      await expect(saveServiceRoute(storage, hosts, 'JP')).rejects.toThrow()
      expect(storage.setOverride).not.toHaveBeenCalled()
    }
  )

  it.each([
    '',
    'localhost',
    '*.test',
    'a.test,JP',
    'a.test\nMATCH',
    '192.0.2.1',
    '::1',
    'https://example.test'
  ])('rejects the entire batch before writing if it includes %j', async (host) => {
    const { storage } = fixture()
    await expect(saveServiceRoute(storage, [...hosts, host], 'JP')).rejects.toThrow('Invalid')
    expect(storage.getOverrideConfig).not.toHaveBeenCalled()
  })

  it('rejects empty batches and invalid targets', async () => {
    const { storage } = fixture()
    await expect(saveServiceRoute(storage, [], 'JP')).rejects.toThrow()
    for (const target of ['', '  ', 'US,src', 'JP\nMATCH,US']) {
      await expect(saveServiceRoute(storage, hosts, target)).rejects.toThrow()
    }
    expect(storage.getOverrideConfig).not.toHaveBeenCalled()
  })
})
