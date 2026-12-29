import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { checkAutoRun, disableAutoRun, enableAutoRun } from './autoRun'

const mocks = vi.hoisted(() => ({
  admin: vi.fn(),
  task: vi.fn(),
  registry: vi.fn(),
  writeFile: vi.fn(),
  exe: 'C:\\Program Files\\Clash Neo\\Clash Neo.exe'
}))

// Match the asynchronous interfaces returned by promisify(exec) and promisify(execFile).
vi.mock('child_process', () => {
  const custom = Symbol.for('nodejs.util.promisify.custom')
  return {
    exec: Object.assign(vi.fn(), { [custom]: mocks.task }),
    execFile: Object.assign(vi.fn(), { [custom]: mocks.registry })
  }
})
vi.mock('fs/promises', () => ({ writeFile: mocks.writeFile }))
vi.mock('electron', () => ({ app: {} }))
vi.mock('../utils/dirs', () => ({ exePath: () => mocks.exe, homeDir: '' }))
vi.mock('../core/admin', () => ({ checkAdminPrivileges: mocks.admin }))
vi.mock('../utils/logger', () => ({
  managerLogger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
}))

const runKey = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'

describe('Windows Clash Neo login items', () => {
  const platform = process.platform

  beforeEach(() => {
    Object.defineProperty(process, 'platform', { value: 'win32' })
    vi.resetAllMocks()
    mocks.admin.mockResolvedValue(true)
    mocks.task.mockResolvedValue({ stdout: '\\clash-neo' })
    mocks.registry.mockResolvedValue({ stdout: 'clash-neo    REG_SZ    "' + mocks.exe + '"' })
  })

  afterEach(() => {
    Object.defineProperty(process, 'platform', { value: platform })
    vi.useRealTimers()
  })

  it('ignores Party login items and queries only the Neo task and registry value', async () => {
    mocks.task.mockResolvedValue({ stdout: '\\mihomo-party' })
    mocks.registry.mockResolvedValue({ stdout: 'mihomo-party    REG_SZ    "Clash Party.exe"' })
    expect(await checkAutoRun()).toBe(false)
    expect(mocks.task).toHaveBeenCalledWith(expect.stringContaining('/query /tn "clash-neo"'))
    expect(mocks.registry).toHaveBeenCalledWith('reg', ['query', runKey, '/v', 'clash-neo'])
  })

  it('reports the Neo task or its fallback registry value', async () => {
    expect(await checkAutoRun()).toBe(true)
    expect(mocks.registry).not.toHaveBeenCalled()
    mocks.task.mockRejectedValueOnce(new Error('task missing'))
    expect(await checkAutoRun()).toBe(true)
    expect(mocks.registry).toHaveBeenCalledOnce()
  })

  it('creates an independent Neo task targeting the current executable', async () => {
    await enableAutoRun()
    expect(mocks.task).toHaveBeenCalledWith(expect.stringContaining('/create /tn "clash-neo"'))
    const [file, xml] = mocks.writeFile.mock.calls[0]
    expect(file).toMatch(/[\\/]clash-neo\.xml$/)
    expect(xml.toString('utf16le')).toContain('<Command>"' + mocks.exe + '"</Command>')
    expect(mocks.registry.mock.calls).toEqual([
      ['reg', ['delete', runKey, '/v', 'clash-neo', '/f']]
    ])
  })

  it('writes only the Neo fallback when task creation fails', async () => {
    mocks.task.mockRejectedValue(new Error('task service unavailable'))
    await enableAutoRun()
    expect(mocks.task).toHaveBeenLastCalledWith(expect.stringContaining('/query /tn "clash-neo"'))
    expect(mocks.registry).toHaveBeenLastCalledWith('reg', [
      'add',
      runKey,
      '/v',
      'clash-neo',
      '/t',
      'REG_SZ',
      '/d',
      '"' + mocks.exe + '"',
      '/f'
    ])
  })

  it('requests only the Neo task when elevation is required', async () => {
    vi.useFakeTimers()
    mocks.admin.mockResolvedValue(false)
    const pending = enableAutoRun()
    await vi.runAllTimersAsync()
    await pending
    expect(mocks.task).toHaveBeenCalledWith(
      expect.stringContaining("'/create', '/tn', 'clash-neo'")
    )
    expect(mocks.task).toHaveBeenLastCalledWith(expect.stringContaining('/query /tn "clash-neo"'))
  })

  it.each([true, false])('removes only Neo login items with admin=%s', async (admin) => {
    mocks.admin.mockResolvedValue(admin)
    await disableAutoRun()
    const expected = admin ? '/delete /tn "clash-neo"' : "'/delete', '/tn', 'clash-neo'"
    expect(mocks.task.mock.calls).toEqual([[expect.stringContaining(expected)]])
    expect(mocks.registry.mock.calls).toEqual([
      ['reg', ['delete', runKey, '/v', 'clash-neo', '/f']]
    ])
  })
})
