import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultLocalDraft } from '../../shared/local-config'
const mocks = vi.hoisted(() => ({
  state: vi.fn(),
  commit: vi.fn(),
  item: vi.fn(),
  replace: vi.fn()
}))
vi.mock('electron', () => ({ app: {}, dialog: {}, BrowserWindow: {} }))
vi.mock('../config/app', () => ({ getAppConfig: vi.fn() }))
vi.mock('../utils/safeFile', () => ({ atomicWriteFile: vi.fn() }))
vi.mock('./store', () => ({
  getLocalState: mocks.state,
  commitLocalState: mocks.commit,
  localWriteQueue: { run: (fn: () => unknown) => fn() }
}))
vi.mock('../config/profile', () => ({ getProfileItem: mocks.item }))
vi.mock('./subscriptions', () => ({
  resolveLocalDraft: vi.fn(async (draft) => structuredClone(draft)),
  replaceLocalSource: mocks.replace,
  setLocalSourceGroups: vi.fn()
}))
import { configureLocalSource } from './service'

describe('adding multiple local sources', () => {
  beforeEach(() => vi.clearAllMocks())
  it('uses the newly added source rather than the first existing source', async () => {
    const draft = defaultLocalDraft()
    draft.sources = [
      {
        id: 'old',
        profileId: 'old-profile',
        name: 'Old',
        mode: 'extract',
        prefix: '',
        interval: 0,
        proxies: []
      }
    ]
    mocks.state.mockResolvedValue({ revision: 1, draft, published: structuredClone(draft) })
    mocks.item.mockResolvedValue({ id: 'new-profile', type: 'local', name: 'New' })
    mocks.commit.mockResolvedValue({ errors: [] })
    mocks.replace.mockImplementation((base) => base)
    await configureLocalSource('new-profile', { mode: 'nodes' })
    expect(mocks.replace).toHaveBeenCalledTimes(2)
    for (const call of mocks.replace.mock.calls) expect(call[2].profileId).toBe('new-profile')
  })
  it.each([
    ['proxy', 'Some group'],
    ['path', './provider.yaml']
  ])('preserves HTTP provider behavior when %s is configured', async (key, value) => {
    const draft = defaultLocalDraft()
    mocks.state.mockResolvedValue({ revision: 1, draft, published: structuredClone(draft) })
    mocks.item.mockResolvedValue({ id: 'new-profile', type: 'remote', name: 'New' })
    mocks.commit.mockResolvedValue({ errors: [] })
    mocks.replace.mockImplementation((base) => base)
    await configureLocalSource('new-profile', {
      mode: 'group',
      providerOptions: { [key]: value }
    })
    for (const call of mocks.replace.mock.calls) expect(call[2].mode).toBe('http')
    expect(mocks.replace).toHaveBeenCalledTimes(2)
  })
  it('uses converted snapshots when the download size is limited', async () => {
    const draft = defaultLocalDraft()
    mocks.state.mockResolvedValue({ revision: 1, draft, published: structuredClone(draft) })
    mocks.item.mockResolvedValue({ id: 'new-profile', type: 'remote', name: 'New' })
    mocks.commit.mockResolvedValue({ errors: [] })
    mocks.replace.mockImplementation((base) => base)
    await configureLocalSource('new-profile', {
      mode: 'group',
      providerOptions: { 'size-limit': 4096 }
    })
    expect(mocks.replace).toHaveBeenCalledTimes(2)
    for (const call of mocks.replace.mock.calls) expect(call[2].mode).toBe('inline')
  })
})
