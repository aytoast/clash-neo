import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createConfigFileHotReloader } from './configHotReload'

describe('createConfigFileHotReloader', () => {
  const tempDirs: string[] = []

  afterEach(async () => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()
      if (dir) await rm(dir, { recursive: true, force: true })
    }
  })

  it('reloads only when watched config content hash changes externally', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'clash-neo-hot-reload-'))
    tempDirs.push(dir)
    const file = path.join(dir, 'config.yaml')
    await writeFile(file, 'language: en-US\n', 'utf8')

    const onChange = vi.fn(async () => {})
    const reloader = createConfigFileHotReloader([{ id: 'app', filePath: file, onChange }], {
      debounceMs: 20
    })

    await reloader.syncAll()
    expect(onChange).not.toHaveBeenCalled()

    await writeFile(file, 'language: en-US\n', 'utf8')
    await reloader.syncAll()
    expect(onChange).not.toHaveBeenCalled()

    await writeFile(file, 'language: zh-CN\n', 'utf8')
    await reloader.syncAll()
    expect(onChange).toHaveBeenCalledTimes(1)

    reloader.markKnown('app', 'language: fr-FR\n')
    await writeFile(file, 'language: fr-FR\n', 'utf8')
    await reloader.syncAll()
    expect(onChange).toHaveBeenCalledTimes(1)

    reloader.close()
  })

  it('ignores empty transient writes until valid content is written', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'clash-neo-hot-reload-'))
    tempDirs.push(dir)
    const file = path.join(dir, 'mihomo.yaml')
    await writeFile(file, 'mixed-port: 7890\n', 'utf8')

    const onChange = vi.fn(async () => {})
    const reloader = createConfigFileHotReloader([{ id: 'mihomo', filePath: file, onChange }], {
      debounceMs: 20
    })

    await reloader.syncAll()
    await writeFile(file, '   \n', 'utf8')
    await reloader.syncAll()
    expect(onChange).not.toHaveBeenCalled()

    await writeFile(file, 'mixed-port: 7891\n', 'utf8')
    await reloader.syncAll()
    expect(onChange).toHaveBeenCalledTimes(1)

    reloader.close()
  })
})
