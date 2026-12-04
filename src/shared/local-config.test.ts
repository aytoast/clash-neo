import { describe, expect, it } from 'vitest'
import { canEditProfileFile } from './local-config'

describe('canEditProfileFile', () => {
  it('blocks direct profile file edits for remote sources', () => {
    expect(canEditProfileFile({ type: 'remote' })).toBe(false)
    expect(canEditProfileFile({ type: 'local' })).toBe(true)
    expect(canEditProfileFile(undefined)).toBe(true)
  })
})
