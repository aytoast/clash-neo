import { describe, expect, it } from 'vitest'
import { takePreviewSettings } from './preview-env'

describe('preview connection settings', () => {
  it('removes the credential from the environment inherited by child processes', () => {
    const env: NodeJS.ProcessEnv = {
      CLASH_NEO_PREVIEW_PIPE: 'pipe',
      CLASH_NEO_PREVIEW_TOKEN: 'token',
      OTHER: 'preserved'
    }
    expect(takePreviewSettings(env)).toEqual({
      CLASH_NEO_PREVIEW_PIPE: 'pipe',
      CLASH_NEO_PREVIEW_TOKEN: 'token'
    })
    expect(env).toEqual({ OTHER: 'preserved' })
  })
})
