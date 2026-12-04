import { beforeEach, describe, expect, it, vi } from 'vitest'
import { exportSubStoreFile, subStoreCollections, subStoreFiles, subStoreSubs } from './subStoreApi'

const mocks = vi.hoisted(() => ({ get: vi.fn(), config: vi.fn(), save: vi.fn(), write: vi.fn() }))
vi.mock('../utils/chromeRequest', () => ({ get: mocks.get }))
vi.mock('../config', () => ({ getAppConfig: mocks.config }))
vi.mock('../resolve/server', () => ({ subStorePort: 38324 }))
vi.mock('../utils/safeFile', () => ({ atomicWriteFile: mocks.write }))
vi.mock('electron', () => ({
  app: { getPath: () => 'documents' },
  dialog: { showSaveDialog: mocks.save }
}))

describe('existing Sub-Store file export', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.config.mockResolvedValue({ useCustomSubStore: false })
    mocks.save.mockResolvedValue({ canceled: false, filePath: 'chosen.yaml' })
    mocks.write.mockResolvedValue(undefined)
  })

  it('lists existing files through the original Sub-Store API', async () => {
    const files = [{ name: 'profile.yaml', displayName: 'Profile' }]
    mocks.get.mockResolvedValue({ status: 200, data: { data: files } })
    await expect(subStoreFiles()).resolves.toEqual(files)
    expect(mocks.get).toHaveBeenCalledWith('http://127.0.0.1:38324/api/files', {
      responseType: 'json'
    })
  })

  it('keeps existing subscription and collection access on the configured server', async () => {
    mocks.config.mockResolvedValue({
      useCustomSubStore: true,
      customSubStoreUrl: 'https://example.test/prefix'
    })
    mocks.get.mockResolvedValue({ status: 200, data: { data: [{ name: 'existing' }] } })
    await expect(subStoreSubs()).resolves.toEqual([{ name: 'existing' }])
    await expect(subStoreCollections()).resolves.toEqual([{ name: 'existing' }])
    expect(mocks.get).toHaveBeenNthCalledWith(1, 'https://example.test/prefix/api/subs', {
      responseType: 'json'
    })
    expect(mocks.get).toHaveBeenNthCalledWith(2, 'https://example.test/prefix/api/collections', {
      responseType: 'json'
    })
  })

  it('saves the original processed file without rebuilding its configuration', async () => {
    const data = Buffer.from('dns: {enable: true}\nrules: [MATCH,DIRECT]\n')
    mocks.get.mockResolvedValue({ status: 200, data })
    await expect(exportSubStoreFile('folder/test.yaml')).resolves.toEqual({ path: 'chosen.yaml' })
    expect(mocks.get).toHaveBeenCalledWith('http://127.0.0.1:38324/api/file/folder%2Ftest.yaml', {
      responseType: 'arraybuffer'
    })
    expect(mocks.write).toHaveBeenCalledWith('chosen.yaml', data, { mode: 0o600 })
  })

  it('uses the configured Sub-Store and does not save an error response', async () => {
    mocks.config.mockResolvedValue({
      useCustomSubStore: true,
      customSubStoreUrl: 'https://example.test/prefix'
    })
    mocks.get.mockResolvedValue({ status: 404, data: Buffer.from('error') })
    await expect(exportSubStoreFile('missing.yaml')).rejects.toThrow()
    expect(mocks.get).toHaveBeenCalledWith('https://example.test/prefix/api/file/missing.yaml', {
      responseType: 'arraybuffer'
    })
    expect(mocks.write).not.toHaveBeenCalled()
  })

  it('does not fetch or write a file when the save dialog is cancelled', async () => {
    mocks.save.mockResolvedValue({ canceled: true })
    await expect(exportSubStoreFile('profile.yaml')).resolves.toEqual({})
    expect(mocks.get).not.toHaveBeenCalled()
    expect(mocks.write).not.toHaveBeenCalled()
  })
})
