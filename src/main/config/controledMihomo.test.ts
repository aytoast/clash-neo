import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getControledMihomoConfig } from './controledMihomo'

const fixtures = vi.hoisted(() => ({ local: false, savedMode: 'direct' }))

vi.mock('fs', () => ({ existsSync: () => true }))
vi.mock('fs/promises', () => ({
  readFile: async () => `mode: ${fixtures.savedMode}\ntun:\n  enable: true\n`
}))
vi.mock('../utils/dirs', () => ({
  controledMihomoConfigPath: () => 'mihomo.yaml',
  isIsolatedPreview: () => false
}))
vi.mock('../core/factory', () => ({}))
vi.mock('../core/mihomoApi', () => ({}))
vi.mock('../utils/template', () => ({ defaultControledMihomoConfig: { mode: 'rule' } }))
vi.mock('../utils/logger', () => ({ createLogger: () => ({ warn: vi.fn() }) }))
vi.mock('./app', () => ({}))
vi.mock('./profile', async () => {
  const { LOCAL_PROFILE_ID } = await import('../../shared/local-config')
  return {
    getProfileConfig: async () => ({ current: fixtures.local ? LOCAL_PROFILE_ID : 'remote' }),
    getProfileItem: async (id: string) => ({
      id,
      type: id === LOCAL_PROFILE_ID ? 'local' : 'remote'
    })
  }
})
vi.mock('../local/store', () => ({
  getLocalState: async () => ({ published: { modules: { general: 'mode: direct\n' } } })
}))

describe('saved Direct mode', () => {
  beforeEach(() => {
    fixtures.local = false
    fixtures.savedMode = 'direct'
  })

  it('preserves traffic routing when loading a saved configuration with the tunnel on', async () => {
    expect(await getControledMihomoConfig(true)).toMatchObject({
      mode: 'direct',
      tun: { enable: true }
    })
  })

  it('preserves Direct mode from a local profile', async () => {
    fixtures.local = true
    fixtures.savedMode = 'rule'
    expect(await getControledMihomoConfig(true)).toMatchObject({
      mode: 'direct',
      tun: { enable: true }
    })
  })
})
