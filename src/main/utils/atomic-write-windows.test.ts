import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { atomicWriteFile } from './safeFile'

const state = vi.hoisted(() => ({ failures: 0, code: 'EPERM', attempts: 0, seen: [] as string[] }))
vi.mock('fs/promises', async (original) => {
  const fs = await original<typeof import('fs/promises')>()
  return {
    ...fs,
    rename: async (from: string, to: string) => {
      state.attempts++
      state.seen.push(await fs.readFile(to, 'utf8'))
      if (state.failures-- > 0) throw Object.assign(new Error('file in use'), { code: state.code })
      await fs.rename(from, to)
    }
  }
})
let dir: string
beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'clash-atomic-windows-'))
  state.failures = 0
  state.code = 'EPERM'
  state.attempts = 0
  state.seen = []
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

describe.skipIf(process.platform !== 'win32')('atomic replacement on Windows', () => {
  it('retries a temporary file lock without exposing a partial file', async () => {
    const file = path.join(dir, 'config.yaml')
    await writeFile(file, 'old')
    state.failures = 2
    await atomicWriteFile(file, 'new')
    expect(state.attempts).toBe(3)
    expect(state.seen).toEqual(['old', 'old', 'old'])
    expect(await readFile(file, 'utf8')).toBe('new')
    expect(await readdir(dir)).toEqual(['config.yaml'])
  })
  it('preserves the old file and removes temporary files after persistent failure', async () => {
    const file = path.join(dir, 'config.yaml')
    await writeFile(file, 'old')
    state.failures = 100
    await expect(atomicWriteFile(file, 'new')).rejects.toMatchObject({ code: 'EPERM' })
    expect(state.attempts).toBe(6)
    expect(await readFile(file, 'utf8')).toBe('old')
    expect(await readdir(dir)).toEqual(['config.yaml'])
  })
  it('does not retry unrelated file errors', async () => {
    const file = path.join(dir, 'config.yaml')
    await writeFile(file, 'old')
    state.failures = 5
    state.code = 'ENOENT'
    await expect(atomicWriteFile(file, 'new')).rejects.toMatchObject({ code: 'ENOENT' })
    expect(state.attempts).toBe(1)
    expect(await readFile(file, 'utf8')).toBe('old')
  })
})
