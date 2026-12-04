import { describe, expect, it, vi } from 'vitest'
import { createPreviewHandlers } from './preview-handlers'

describe('preview source operations', () => {
  it('edits the original source without changing its linked file', async () => {
    const update = vi.fn()
    const handlers = createPreviewHandlers({
      chooseFile: () => [],
      addProfileItem: vi.fn(),
      getProfileItem: vi
        .fn()
        .mockResolvedValue({ id: 'source', type: 'local', sourcePath: 'original.yaml' }),
      existing: { updateProfileItem: update }
    })
    const item = { id: 'source', type: 'local', sourcePath: 'original.yaml', name: 'Renamed' }
    await handlers.updateProfileItem(item, { mode: 'nodes' })
    expect(update).toHaveBeenCalledWith(item, { mode: 'nodes' })
    await expect(handlers.updateProfileItem({ ...item, sourcePath: 'other.yaml' })).rejects.toThrow(
      'unavailable'
    )
    expect(update).toHaveBeenCalledOnce()
  })

  it('reports its protocol without allowing an existing handler to override it', () => {
    const handlers = createPreviewHandlers({
      chooseFile: () => [],
      addProfileItem: vi.fn(),
      getProfileItem: vi.fn(),
      existing: { previewStatus: () => ({ ready: false }) }
    })
    expect(handlers.previewStatus()).toEqual({ ready: true, protocol: 1 })
  })

  it('does not import the same selected file twice concurrently', async () => {
    let finish!: () => void
    const pending = new Promise<void>((resolve) => {
      finish = resolve
    })
    const add = vi.fn().mockReturnValue(pending)
    const handlers = createPreviewHandlers({
      chooseFile: () => ['C:\\original.yaml'],
      addProfileItem: add,
      getProfileItem: vi.fn(),
      existing: {}
    })
    const selected = handlers.selectSourceFile()
    const first = handlers.addProfileItem({ type: 'local', ...selected })
    await expect(handlers.addProfileItem({ type: 'local', ...selected })).rejects.toThrow(
      'in progress'
    )
    finish()
    await first
    expect(add).toHaveBeenCalledOnce()
  })

  it('uses the native file chooser and links the selected original file', async () => {
    const add = vi.fn().mockResolvedValue({ id: 'source' })
    const handlers = createPreviewHandlers({
      chooseFile: () => ['C:\\original\\config.yaml'],
      addProfileItem: add,
      getProfileItem: vi.fn().mockResolvedValue(undefined),
      existing: {}
    })
    const selected = await handlers.selectSourceFile()
    expect(selected).toEqual({ sourcePath: 'C:\\original\\config.yaml', name: 'config.yaml' })
    await handlers.addProfileItem({ type: 'local', ...selected }, { mode: 'nodes' })
    expect(add).toHaveBeenCalledWith(
      { type: 'local', sourcePath: 'C:\\original\\config.yaml', name: 'config.yaml' },
      { mode: 'nodes', requireLinkedFile: true }
    )
  })

  it('rejects a local path that was not selected in the native chooser', async () => {
    const add = vi.fn()
    const handlers = createPreviewHandlers({
      chooseFile: () => [],
      addProfileItem: add,
      getProfileItem: vi.fn(),
      existing: {}
    })
    await expect(
      handlers.addProfileItem({ type: 'local', sourcePath: 'C:\\private.yaml' }, { mode: 'nodes' })
    ).rejects.toThrow()
    expect(add).not.toHaveBeenCalled()
  })

  it('preserves an existing linked source during a refresh', async () => {
    const add = vi.fn()
    const handlers = createPreviewHandlers({
      chooseFile: () => [],
      addProfileItem: add,
      getProfileItem: vi
        .fn()
        .mockResolvedValue({ id: 'source', type: 'local', sourcePath: 'C:\\original.yaml' }),
      existing: {}
    })
    await handlers.addProfileItem({ id: 'source', type: 'local', sourcePath: 'C:\\original.yaml' })
    expect(add).toHaveBeenCalledWith({
      id: 'source',
      type: 'local',
      sourcePath: 'C:\\original.yaml'
    })
  })

  it('imports a new URL through the existing unified source workflow', async () => {
    const add = vi.fn()
    const handlers = createPreviewHandlers({
      chooseFile: () => [],
      addProfileItem: add,
      getProfileItem: vi.fn(),
      existing: {}
    })
    await handlers.addProfileItem({ type: 'remote', url: 'https://example.test/sub' })
    expect(add).toHaveBeenCalledWith(
      { type: 'remote', url: 'https://example.test/sub', useProxy: true },
      { mode: 'nodes' }
    )
  })

  it('keeps file selection available after a failed import and handles cancellation', async () => {
    const add = vi
      .fn()
      .mockRejectedValueOnce(new Error('invalid file'))
      .mockResolvedValueOnce({ id: 'source' })
    const choose = vi.fn().mockReturnValueOnce([]).mockReturnValueOnce(['C:\\original.yaml'])
    const handlers = createPreviewHandlers({
      chooseFile: choose,
      addProfileItem: add,
      getProfileItem: vi.fn(),
      existing: {}
    })
    expect(await handlers.selectSourceFile()).toBeNull()
    const selected = await handlers.selectSourceFile()
    await expect(
      handlers.addProfileItem({ type: 'local', ...selected }, { mode: 'nodes' })
    ).rejects.toThrow('invalid file')
    await expect(
      handlers.addProfileItem({ type: 'local', ...selected }, { mode: 'nodes' })
    ).resolves.toEqual({ id: 'source' })
  })
})
