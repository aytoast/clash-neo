import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultLocalDraft } from '../../shared/local-config'

const mocks = vi.hoisted(() => ({
  getLocalState: vi.fn(),
  saveLocalState: vi.fn(),
  commitLocalState: vi.fn(),
  getProfile: vi.fn(),
  getControledMihomoConfig: vi.fn()
}))
vi.mock('electron', () => ({ app: {}, dialog: {}, BrowserWindow: {} }))
vi.mock('../config/app', () => ({ getAppConfig: vi.fn() }))
vi.mock('../utils/safeFile', () => ({ atomicWriteFile: vi.fn() }))
vi.mock('./store', () => ({
  getLocalState: mocks.getLocalState,
  saveLocalState: mocks.saveLocalState,
  commitLocalState: mocks.commitLocalState,
  localWriteQueue: { run: (fn: () => unknown) => fn() }
}))
vi.mock('../config/profile', () => ({
  getProfile: mocks.getProfile,
  getProfileConfig: vi.fn(async () => ({ items: [] }))
}))
vi.mock('../config/controledMihomo', () => ({
  getControledMihomoConfig: mocks.getControledMihomoConfig
}))
import { refreshLocalSource } from './service'

describe('refresh local source', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    const draft = defaultLocalDraft()
    draft.sources = [
      {
        id: 'source',
        profileId: 'profile',
        name: 'Source',
        mode: 'extract',
        prefix: '',
        interval: 0,
        proxies: [{ name: 'old' }]
      }
    ]
    mocks.getLocalState.mockResolvedValue({ revision: 3, draft, published: structuredClone(draft) })
    mocks.getProfile.mockResolvedValue({
      proxies: [{ name: 'new', type: 'ss', server: 'example.invalid', port: 443 }]
    })
    mocks.getControledMihomoConfig.mockResolvedValue({})
  })
  it('validates and commits the candidate before making it current', async () => {
    mocks.commitLocalState.mockResolvedValue({ yaml: '', errors: [] })
    await refreshLocalSource('source')
    expect(mocks.commitLocalState).toHaveBeenCalledOnce()
    expect(mocks.saveLocalState).not.toHaveBeenCalled()
    const [before, next] = mocks.commitLocalState.mock.calls[0]
    expect(before.published.sources[0].proxies[0].name).toBe('old')
    expect(next.published.sources[0].proxies[0].name).toBe('new')
    expect(next.revision).toBe(4)
  })
  it('keeps unrelated unpublished draft changes out of the published state', async () => {
    const state = await mocks.getLocalState()
    state.draft.modules.rules = 'draft rules'
    state.published.modules.rules = 'published rules'
    mocks.commitLocalState.mockResolvedValue({ yaml: '', errors: [] })
    await refreshLocalSource('source')
    const [, next] = mocks.commitLocalState.mock.calls[0]
    expect(next.draft.modules.rules).toBe('draft rules')
    expect(next.published.modules.rules).toBe('published rules')
  })
  it('rejects an empty source without committing', async () => {
    mocks.getProfile.mockResolvedValue({ proxies: [] })
    await expect(refreshLocalSource('source')).rejects.toThrow()
    expect(mocks.commitLocalState).not.toHaveBeenCalled()
  })
  it('reports validation errors and retains the prior state', async () => {
    mocks.commitLocalState.mockResolvedValue({ yaml: '', errors: ['invalid candidate'] })
    await expect(refreshLocalSource('source')).rejects.toThrow('invalid candidate')
    expect(mocks.saveLocalState).not.toHaveBeenCalled()
  })
})
