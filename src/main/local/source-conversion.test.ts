import { describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => ({ convert: vi.fn() }))
vi.mock('../utils/dirs', () => ({ mihomoWorkDir: () => 'test-work' }))
vi.mock('./proxy-format-converter', () => ({ convertProxySource: calls.convert }))
import { convertSourceContent } from './source-conversion'

describe('source conversion entry point', () => {
  it('uses the installed converter and forwards the selected format', async () => {
    calls.convert.mockResolvedValue({ text: 'converted', omittedConfig: [] })
    await expect(convertSourceContent('input', 'ClashMeta')).resolves.toEqual({
      text: 'converted',
      omittedConfig: []
    })
    expect(calls.convert).toHaveBeenCalledWith(
      expect.objectContaining({
        bundle: expect.stringMatching(/test-work[\\/]sub-store\.bundle\.cjs$/),
        input: 'input',
        target: 'ClashMeta'
      })
    )
  })
  it('propagates conversion failures', async () => {
    calls.convert.mockRejectedValueOnce(new Error('Target cannot preserve the source proxies'))
    await expect(convertSourceContent('input', 'URI')).rejects.toThrow('cannot preserve')
  })
})
