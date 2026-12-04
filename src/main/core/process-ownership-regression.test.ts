import { describe, it, expect, vi } from 'vitest'
import { cleanupSocketFile } from './process'

const mocks = vi.hoisted(() => ({ execFile: vi.fn() }))
vi.mock('child_process', () => ({ execFile: mocks.execFile }))
vi.mock('../utils/dirs', () => ({ mihomoCoreDir: () => 'C:\\Clash Party\\sidecar' }))
vi.mock('../utils/logger', () => ({
  managerLogger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
}))
vi.mock('./mihomoApi', () => ({ getAxios: vi.fn() }))

describe.skipIf(process.platform !== 'win32')('Windows socket cleanup', () => {
  it('does not inspect or terminate other Mihomo processes', async () => {
    mocks.execFile.mockImplementation((_file, _args, _options, callback) =>
      callback(null, { stdout: '"mihomo.exe","12345","Console","1","20,000 K"', stderr: '' })
    )
    const kill = vi.spyOn(process, 'kill').mockImplementation(() => true)
    try {
      await cleanupSocketFile()
      expect(mocks.execFile).not.toHaveBeenCalled()
      expect(kill).not.toHaveBeenCalled()
    } finally {
      kill.mockRestore()
    }
  })
})
