import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  readFile: vi.fn(),
  writeFile: vi.fn(),
  rm: vi.fn(),
  copyFile: vi.fn(),
  spawn: vi.fn(),
  openPath: vi.fn(),
  openExternal: vi.fn(),
  quit: vi.fn(),
  portable: vi.fn(),
  getVersion: vi.fn()
}))

vi.mock('electron', () => ({
  app: { quit: mocks.quit, getVersion: mocks.getVersion },
  shell: { openPath: mocks.openPath, openExternal: mocks.openExternal }
}))
vi.mock('fs/promises', () => ({
  readFile: mocks.readFile,
  writeFile: mocks.writeFile,
  rm: mocks.rm,
  copyFile: mocks.copyFile
}))
vi.mock('child_process', () => ({ spawn: mocks.spawn, exec: vi.fn() }))
vi.mock('os', () => ({ default: { release: () => '10.0.26100' } }))
vi.mock('../utils/dirs', () => ({
  dataDir: () => '/fixture',
  isPortable: mocks.portable,
  exeDir: () => '/fixture/app',
  exePath: () => '/fixture/app/Clash Neo.exe',
  resourcesFilesDir: () => '/fixture/resources'
}))
vi.mock('../utils/chromeRequest', () => ({ get: mocks.get }))
vi.mock('../config', () => ({ getControledMihomoConfig: async () => ({ 'mixed-port': 0 }) }))
vi.mock('../core/manager', () => ({ checkAdminPrivileges: async () => true }))
vi.mock('../window', () => ({ mainWindow: undefined }))
vi.mock('../utils/logger', () => ({ appLogger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }))

const github = 'https://github.com/aytoast/clash-neo/releases'
const api = 'https://api.github.com/repos/aytoast/clash-neo/releases/latest'
const index =
  'https://raw.githubusercontent.com/aytoast/clash-neo/stable-updates/updates/windows.json'
const file = 'clash-neo-windows-2.0.6-x64-setup.exe'
const bytes = Buffer.from('sample update bytes')
const sha = createHash('sha256').update(bytes).digest('hex')
const url = github + '/download/v2.0.6/' + file
function release() {
  return {
    status: 200,
    data: {
      html_url: github + '/tag/v2.0.6',
      tag_name: 'v2.0.6',
      draft: false,
      prerelease: false,
      body: 'Release notes',
      assets: [
        { name: file, state: 'uploaded', digest: 'sha256:' + sha, browser_download_url: url }
      ]
    }
  }
}

beforeEach(() => {
  vi.resetModules()
  vi.resetAllMocks()
  vi.stubGlobal('__NEO_BUILD_TIMESTAMP__', Date.parse('2026-12-21T00:00:00Z'))
  vi.stubGlobal(
    'process',
    Object.create(process, { platform: { value: 'win32' }, arch: { value: 'x64' } })
  )
  mocks.getVersion.mockReturnValue('2.0.5')
  mocks.portable.mockReturnValue(false)
  mocks.spawn.mockReturnValue({ unref: vi.fn() })
  mocks.rm.mockResolvedValue(undefined)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('isolated Neo update flow', () => {
  it('uses the local application channel for manual and automatic checks and handles no release', async () => {
    const { checkUpdate } = await import('./autoUpdater')
    mocks.get.mockResolvedValueOnce({ status: 404, data: {} }).mockResolvedValueOnce(release())
    expect(await checkUpdate()).toBeUndefined()
    expect(await checkUpdate()).toEqual({ version: '2.0.6', changelog: 'Release notes' })
    expect(mocks.get.mock.calls.map((c) => c[0])).toEqual([api, api])
    expect(mocks.get.mock.calls[0][1].proxy).toBe(false)
  })
  it('keeps Windows portable on newer stable Neo archives after missing or offline checks', async () => {
    const { checkUpdate, downloadAndInstallUpdate } = await import('./autoUpdater')
    mocks.portable.mockReturnValue(true)
    const archive = 'clash-neo-windows-2.0.6-x64-portable.7z'
    const entry = release()
    const asset = entry.data.assets[0]
    asset.name = archive
    asset.browser_download_url = github + '/download/v2.0.6/' + archive
    const prerelease = { ...entry, data: { ...entry.data, prerelease: true } }
    mocks.get
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ status: 404, data: {} })
      .mockResolvedValueOnce(prerelease)
      .mockResolvedValueOnce(release())
      .mockResolvedValueOnce(entry)
      .mockResolvedValueOnce(prerelease)

    await expect(checkUpdate()).rejects.toThrow('offline')
    expect(await checkUpdate()).toBeUndefined()
    expect(await checkUpdate()).toBeUndefined()
    expect(await checkUpdate()).toBeUndefined()
    expect(await checkUpdate()).toEqual({ version: '2.0.6', changelog: 'Release notes' })
    await expect(downloadAndInstallUpdate('2.0.6')).rejects.toThrow('release changed')
    expect(mocks.get.mock.calls.map((call) => call[0])).toEqual([api, index, ...Array(5).fill(api)])
    expect(mocks.readFile).not.toHaveBeenCalled()
    expect(mocks.spawn).not.toHaveBeenCalled()
    expect(mocks.quit).not.toHaveBeenCalled()
  })
  it('keeps Linux notifications manual and opens only the Neo release page', async () => {
    vi.stubGlobal('process', Object.create(process, { platform: { value: 'linux' } }))
    const { checkUpdate, downloadAndInstallUpdate } = await import('./autoUpdater')
    const entry = release()
    const asset = entry.data.assets[0]
    asset.name = 'clash-party-linux-2.0.6-x64.tar.gz'
    asset.browser_download_url = github + '/download/v2.0.6/' + asset.name
    mocks.get.mockResolvedValue(entry)
    expect(await checkUpdate()).toEqual({ version: '2.0.6', changelog: 'Release notes' })
    await downloadAndInstallUpdate('2.0.6')
    expect(mocks.openExternal).toHaveBeenCalledWith(github + '/tag/v2.0.6')
    expect(mocks.writeFile).not.toHaveBeenCalled()
    expect(mocks.spawn).not.toHaveBeenCalled()
  })
  it('does not use arbitrary IPC versions, stale metadata or cached installers from another project', async () => {
    const { downloadAndInstallUpdate } = await import('./autoUpdater')
    mocks.get.mockResolvedValue(release())
    await expect(downloadAndInstallUpdate('3.0.0')).rejects.toThrow('release changed')
    await expect(downloadAndInstallUpdate('../clash-party.exe')).rejects.toThrow('release changed')
    expect(mocks.readFile).not.toHaveBeenCalled()
    expect(mocks.spawn).not.toHaveBeenCalled()
    expect(mocks.openPath).not.toHaveBeenCalled()
  })
  it.each([403, 429, 503])(
    'uses the stable mirror after HTTP %i and revalidates it before installing',
    async (status) => {
      const { checkUpdate, downloadAndInstallUpdate } = await import('./autoUpdater')
      mocks.portable.mockReturnValue(true)
      const entry = release()
      const asset = entry.data.assets[0]
      asset.name = 'clash-neo-windows-2.0.6-x64-portable.7z'
      asset.browser_download_url = github + '/download/v2.0.6/' + asset.name
      mocks.get.mockResolvedValueOnce({ status }).mockResolvedValueOnce(entry)
      expect(await checkUpdate()).toEqual({ version: '2.0.6', changelog: 'Release notes' })
      expect(mocks.get.mock.calls.map((c) => c[0])).toEqual([api, index])
      asset.browser_download_url = 'https://example.org/changed.7z'
      mocks.get.mockResolvedValueOnce({ status }).mockResolvedValueOnce(entry)
      await expect(downloadAndInstallUpdate('2.0.6')).rejects.toThrow('release changed')
      expect(mocks.spawn).not.toHaveBeenCalled()
    }
  )
  it('verifies a cached installer and uses the verified file without fetching it again', async () => {
    const { downloadAndInstallUpdate } = await import('./autoUpdater')
    mocks.get.mockResolvedValueOnce(release())
    mocks.readFile.mockResolvedValueOnce(bytes)
    await downloadAndInstallUpdate('2.0.6')
    expect(mocks.get).toHaveBeenCalledTimes(1)
    expect(mocks.spawn).toHaveBeenCalledTimes(1)
    expect(mocks.spawn.mock.calls[0][0]).toMatch(/clash-neo-windows-2[.]0[.]6-x64-setup[.]exe$/)
  })
  it('discards a wrong cache entry and checks fresh bytes against the GitHub digest before launch', async () => {
    const { downloadAndInstallUpdate } = await import('./autoUpdater')
    mocks.get.mockResolvedValueOnce(release()).mockResolvedValueOnce({ status: 200, data: bytes })
    mocks.readFile.mockResolvedValueOnce(Buffer.from('another package'))
    await downloadAndInstallUpdate('2.0.6')
    expect(mocks.get.mock.calls.map((c) => c[0])).toEqual([api, url])
    expect(mocks.rm).toHaveBeenCalledTimes(1)
    expect(mocks.writeFile).toHaveBeenCalledWith(expect.stringContaining(file), bytes, {
      flag: 'wx'
    })
    expect(mocks.spawn).toHaveBeenCalledTimes(1)
  })
  it('fails closed when downloaded bytes are wrong', async () => {
    const { downloadAndInstallUpdate } = await import('./autoUpdater')
    mocks.get
      .mockResolvedValueOnce(release())
      .mockResolvedValueOnce({ status: 200, data: Buffer.from('corrupted download') })
    mocks.readFile.mockRejectedValueOnce(Object.assign(new Error('missing'), { code: 'ENOENT' }))
    await expect(downloadAndInstallUpdate('2.0.6')).rejects.toThrow('SHA-256')
    expect(mocks.writeFile).not.toHaveBeenCalled()
    expect(mocks.spawn).not.toHaveBeenCalled()
    expect(mocks.quit).not.toHaveBeenCalled()
    expect(mocks.openPath).not.toHaveBeenCalled()
  })
})
