import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { watchLocalProfile } from './local-profile-watcher'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'clash-watch-test-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})
describe('local profile watcher', () => {
  it('starts watching after a missing parent directory becomes available', async () => {
    const parent = path.join(dir, 'missing')
    const file = path.join(parent, 'input.yaml')
    const apply = vi.fn(async () => {})
    const watcher = watchLocalProfile(file, apply, { pollMs: 20, retryMs: 20 })
    try {
      await mkdir(parent)
      await writeFile(file, 'reappeared')
      await vi.waitFor(() => expect(apply).toHaveBeenCalledWith('reappeared'), {
        timeout: 3000,
        interval: 20
      })
    } finally {
      watcher.close()
    }
  })
  it('notices changes after the watched parent directory is replaced', async () => {
    const parent = path.join(dir, 'parent')
    const file = path.join(parent, 'input.yaml')
    await mkdir(parent)
    await writeFile(file, 'old')
    const apply = vi.fn(async () => {})
    const watcher = watchLocalProfile(file, apply, { debounceMs: 5, pollMs: 20, retryMs: 20 })
    try {
      await watcher.refresh()
      await rename(parent, path.join(dir, 'previous'))
      await mkdir(parent)
      await writeFile(file, 'new')
      await vi.waitFor(() => expect(apply).toHaveBeenCalledWith('new'), {
        timeout: 3000,
        interval: 20
      })
    } finally {
      watcher.close()
    }
  })
  it('stops polling after the watcher closes', async () => {
    const file = path.join(dir, 'input.yaml')
    await writeFile(file, 'old')
    const apply = vi.fn(async (_content: string) => {})
    const watcher = watchLocalProfile(file, apply, { pollMs: 20 })
    await watcher.refresh()
    watcher.close()
    await writeFile(file, 'new')
    await new Promise((resolve) => setTimeout(resolve, 80))
    expect(apply.mock.calls.map(([value]) => value)).toEqual(['old'])
  })
  it('refreshes a changed local file and suppresses repeated identical content', async () => {
    const file = path.join(dir, 'input.yaml')
    await writeFile(file, 'first')
    const apply = vi.fn(async () => {})
    const watcher = watchLocalProfile(file, apply, { debounceMs: 5 })
    try {
      await watcher.refresh()
      await watcher.refresh()
      expect(apply).toHaveBeenCalledTimes(1)
      await writeFile(file, 'second')
      await vi.waitFor(() => expect(apply).toHaveBeenCalledWith('second'), {
        timeout: 3000,
        interval: 20
      })
    } finally {
      watcher.close()
    }
  })
  it('retries failed content and keeps later changes', async () => {
    const file = path.join(dir, 'input.yaml')
    await writeFile(file, 'bad')
    const apply = vi.fn(async (data: string) => {
      if (data === 'bad') throw new Error('invalid')
    })
    const watcher = watchLocalProfile(file, apply, { debounceMs: 5 })
    try {
      await expect(watcher.refresh()).rejects.toThrow('invalid')
      await expect(watcher.refresh()).rejects.toThrow('invalid')
      await writeFile(file, 'good')
      await vi.waitFor(() => expect(apply).toHaveBeenCalledWith('good'), {
        timeout: 3000,
        interval: 20
      })
    } finally {
      watcher.close()
    }
  })
  it('retries a transient update failure even if the original file does not change again', async () => {
    const file = path.join(dir, 'input.yaml')
    await writeFile(file, 'initial')
    const apply = vi.fn(async () => {
      if (apply.mock.calls.length === 1) throw new Error('temporarily unavailable')
    })
    const onError = vi.fn()
    const watcher = watchLocalProfile(file, apply, { debounceMs: 5, retryMs: 10, onError })
    try {
      await writeFile(file, 'changed')
      await vi.waitFor(() => expect(apply).toHaveBeenCalledTimes(2), {
        timeout: 3000,
        interval: 20
      })
      expect(apply).toHaveBeenLastCalledWith('changed')
      expect(onError).toHaveBeenCalledOnce()
    } finally {
      watcher.close()
    }
  })
  it('stops retrying when the source watcher is closed', async () => {
    const file = path.join(dir, 'input.yaml')
    await writeFile(file, 'initial')
    const apply = vi.fn(async () => {
      throw new Error('temporarily unavailable')
    })
    const onError = vi.fn()
    const watcher = watchLocalProfile(file, apply, { debounceMs: 5, retryMs: 40, onError })
    await writeFile(file, 'changed')
    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce(), { timeout: 3000, interval: 10 })
    watcher.close()
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(apply).toHaveBeenCalledOnce()
  })
  it('retries a failed initial refresh without requiring another file event', async () => {
    const file = path.join(dir, 'input.yaml')
    await writeFile(file, 'changed before watching')
    const apply = vi.fn(async () => {
      if (apply.mock.calls.length === 1) throw new Error('temporarily unavailable')
    })
    const watcher = watchLocalProfile(file, apply, { retryMs: 10 })
    try {
      await expect(watcher.refresh()).rejects.toThrow('temporarily unavailable')
      await vi.waitFor(() => expect(apply).toHaveBeenCalledTimes(2), {
        timeout: 3000,
        interval: 20
      })
      expect(apply).toHaveBeenLastCalledWith('changed before watching')
    } finally {
      watcher.close()
    }
  })
  it('applies a newer file instead of retrying an older invalid version', async () => {
    const file = path.join(dir, 'input.yaml')
    await writeFile(file, 'initial')
    const apply = vi.fn(async (content: string) => {
      if (content === 'bad') throw new Error('invalid')
    })
    const onError = vi.fn()
    const watcher = watchLocalProfile(file, apply, { debounceMs: 5, retryMs: 100, onError })
    try {
      await writeFile(file, 'bad')
      await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce(), {
        timeout: 3000,
        interval: 10
      })
      await writeFile(file, 'good')
      await vi.waitFor(() => expect(apply).toHaveBeenCalledWith('good'), {
        timeout: 3000,
        interval: 10
      })
      await new Promise((resolve) => setTimeout(resolve, 150))
      expect(apply.mock.calls.map(([content]) => content)).toEqual(['bad', 'good'])
    } finally {
      watcher.close()
    }
  })
})
