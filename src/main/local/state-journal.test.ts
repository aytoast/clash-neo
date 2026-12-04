import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { atomicWriteFile } from '../utils/safeFile'
import { loadStateRecord, removeStateRecord, writeStateRecord } from './state-journal'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'clash-journal-test-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

describe('profile and source state journal', () => {
  it('restores the last complete pair if replacing the profile fails', async () => {
    const file = path.join(dir, 'profile.yaml')
    await writeStateRecord(file, 'old config', { revision: 1 })
    await expect(
      writeStateRecord(file, 'new config', { revision: 2 }, async (target, contents, options) => {
        if (target === file) throw new Error('simulated write failure')
        await atomicWriteFile(target, contents, options)
      })
    ).rejects.toThrow('simulated write failure')
    expect(await readFile(file, 'utf8')).toBe('old config')
    expect(await loadStateRecord(file, 'old config')).toEqual({ revision: 1 })
  })
  it('does not apply metadata to a profile edited outside the application', async () => {
    const file = path.join(dir, 'profile.yaml')
    await writeStateRecord(file, 'old config', { revision: 1 })
    expect(await loadStateRecord(file, 'external config')).toBeUndefined()
  })
  it('does not replace the profile when the journal cannot be written', async () => {
    const file = path.join(dir, 'profile.yaml')
    await writeStateRecord(file, 'old config', { revision: 1 })
    await expect(
      writeStateRecord(file, 'new config', { revision: 2 }, async () => {
        throw new Error('journal write failed')
      })
    ).rejects.toThrow('journal write failed')
    expect(await readFile(file, 'utf8')).toBe('old config')
    expect(await loadStateRecord(file, 'old config')).toEqual({ revision: 1 })
  })
  it('removes the metadata when the profile is deleted', async () => {
    const file = path.join(dir, 'profile.yaml')
    await writeStateRecord(file, 'old config', { revision: 1 })
    await removeStateRecord(file)
    expect(await loadStateRecord(file, 'old config')).toBeUndefined()
    await removeStateRecord(file)
  })
  it('commits metadata-only edits without rewriting an unchanged profile', async () => {
    const file = path.join(dir, 'profile.yaml')
    await writeStateRecord(file, 'same config', { revision: 1 })
    await writeStateRecord(
      file,
      'same config',
      { revision: 2 },
      async (target, contents, options) => {
        if (target === file) throw new Error('unchanged profile should not be rewritten')
        await atomicWriteFile(target, contents, options)
      }
    )
    expect(await loadStateRecord(file, 'same config')).toEqual({ revision: 2 })
  })
})
