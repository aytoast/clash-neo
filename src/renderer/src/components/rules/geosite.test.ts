import { describe, expect, it, vi } from 'vitest'
import { parse } from 'yaml'
import { saveGeoSiteRoute } from './geosite-override'

function mockStorage(raw?: string) {
  const files = new Map<string, string>()
  if (raw !== undefined) files.set('custom-rules', raw)
  const storage = {
    getOverrideConfig: async () => ({
      items: Array.from(files.keys(), (id): IOverrideItem => ({
        id,
        global: true,
        type: 'local',
        ext: 'yaml',
        name: 'Custom Rules',
        updated: 1
      }))
    }),
    getOverride: async (id: string) => files.get(id) ?? '',
    setOverride: vi.fn(async (id: string, _ext: string, value: string) => {
      files.set(id, value)
    }),
    addOverrideItem: async (item: Partial<IOverrideItem>) => {
      if (!item.id || !item.file) throw new Error('Expected an ID and file')
      files.set(item.id, item.file)
    },
    removeOverrideItem: async (id: string) => {
      files.delete(id)
    },
    mihomoHotReloadConfig: vi.fn(async () => {}),
    mihomoRules: vi.fn(async (): Promise<IMihomoRulesInfo> => ({
      rules: [{ type: 'GeoSite', payload: 'openai', proxy: 'Group', index: 0, size: 7 }]
    }))
  }
  return { files, storage }
}

describe('GeoSite routing', () => {
  it('creates a single route for a !CN category and keeps a node name intact', async () => {
    const { files, storage } = mockStorage()
    storage.mihomoRules.mockResolvedValueOnce({
      rules: [
        { type: 'GeoSite', payload: 'category-ai-!cn', proxy: 'Tokyo 01', index: 0, size: 15 }
      ]
    })
    await saveGeoSiteRoute(storage, 'CATEGORY-AI-!CN', 'Tokyo 01', undefined)
    expect(files.size).toBe(1)
    expect(parse([...files.values()][0])).toEqual({
      '+rules': ['GEOSITE,category-ai-!cn,Tokyo 01']
    })
  })
  it.each([
    ['OPENAI,Other', 'Group'],
    ['OPENAI', 'Group\nMATCH,DIRECT']
  ])('rejects extra fields in %j %j', async (name, target) => {
    const { files, storage } = mockStorage()
    await expect(saveGeoSiteRoute(storage, name, target, undefined)).rejects.toThrow(
      'Invalid GeoSite'
    )
    expect(files.size).toBe(0)
  })
  const original =
    '# retain\n+rules:\n  - DOMAIN,example.org,DIRECT\n  - GEOSITE,OPENAI,Old\n  - GEOSITE,openai@cn,DIRECT\n  - GEOSITE,openai,Older\nhosts:\n  test.local: 127.0.0.1\n'
  it('replaces duplicates in place and removes only the full category', async () => {
    const { files, storage } = mockStorage(original)
    await saveGeoSiteRoute(storage, 'OPENAI', 'Group', 'Old')
    const raw = files.get('custom-rules') ?? ''
    expect(raw).toContain('# retain')
    expect(parse(raw)).toEqual({
      '+rules': ['DOMAIN,example.org,DIRECT', 'GEOSITE,openai,Group', 'GEOSITE,openai@cn,DIRECT'],
      hosts: { 'test.local': '127.0.0.1' }
    })
    await saveGeoSiteRoute(storage, 'OPENAI', undefined, 'Group')
    expect(parse(files.get('custom-rules') ?? '')['+rules']).toEqual([
      'DOMAIN,example.org,DIRECT',
      'GEOSITE,openai@cn,DIRECT'
    ])
  })
  it('can prepend a rule to a file containing only unrelated keys', async () => {
    const { files, storage } = mockStorage('hosts:\n  example.org: 127.0.0.1\n')
    await saveGeoSiteRoute(storage, 'OPENAI', 'Group', undefined)
    expect(parse(files.get('custom-rules') ?? '')).toEqual({
      hosts: { 'example.org': '127.0.0.1' },
      '+rules': ['GEOSITE,openai,Group']
    })
  })
  it.each(['', '+rules: [', '+rules: invalid', '+rules: [123]'])(
    'does not overwrite invalid Custom Rules %j',
    async (raw) => {
      const { storage } = mockStorage(raw)
      await expect(saveGeoSiteRoute(storage, 'OPENAI', 'Group', undefined)).rejects.toThrow()
      expect(storage.setOverride).not.toHaveBeenCalled()
    }
  )
  it('restores the original file and reloads it when removal fails', async () => {
    const { files, storage } = mockStorage(original)
    storage.mihomoHotReloadConfig.mockRejectedValueOnce(new Error('invalid config'))
    await expect(saveGeoSiteRoute(storage, 'OPENAI', undefined, 'Old')).rejects.toThrow(
      'invalid config'
    )
    expect(files.get('custom-rules')).toBe(original)
    expect(storage.mihomoHotReloadConfig).toHaveBeenCalledTimes(2)
  })
  it('removes a newly-created file when the requested rule is absent in the core', async () => {
    const { files, storage } = mockStorage()
    storage.mihomoRules.mockResolvedValueOnce({ rules: [] })
    await expect(saveGeoSiteRoute(storage, 'OPENAI', 'Group', undefined)).rejects.toThrow(
      'not loaded'
    )
    expect(files.size).toBe(0)
  })
  it('preserves newer edits during rollback', async () => {
    const { files, storage } = mockStorage(original)
    storage.mihomoHotReloadConfig.mockImplementationOnce(async () => {
      files.set('custom-rules', 'newer')
      throw new Error('invalid config')
    })
    await expect(saveGeoSiteRoute(storage, 'OPENAI', 'Group', 'Old')).rejects.toThrow(
      'Check Custom Rules'
    )
    expect(files.get('custom-rules')).toBe('newer')
  })
})
