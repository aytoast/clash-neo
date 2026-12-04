import { createHash } from 'node:crypto'
import { watch, type FSWatcher } from 'node:fs'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

export interface WatchedConfigEntry {
  id: string
  filePath: string
  onChange: () => Promise<void>
}

export interface ConfigHotReloadOptions {
  debounceMs?: number
  onError?: (id: string, error: unknown) => void
}

function sha256(content: string): string {
  return createHash('sha256').update(content, 'utf8').digest('hex')
}

/** Watch top-level config files for external edits while deduplicating redundant unchanged flushes. */
export function createConfigFileHotReloader(
  entries: WatchedConfigEntry[],
  options: ConfigHotReloadOptions = {}
): {
  syncAll: () => Promise<void>
  markKnown: (id: string, content: string) => void
  close: () => void
} {
  const debounceMs = Math.max(0, options.debounceMs ?? 200)
  let closed = false
  const states = new Map<
    string,
    {
      entry: WatchedConfigEntry
      file: string
      lastHash?: string
      timer?: ReturnType<typeof setTimeout>
      queue: Promise<void>
    }
  >()

  for (const entry of entries) {
    states.set(entry.id, {
      entry,
      file: path.resolve(entry.filePath),
      queue: Promise.resolve()
    })
  }

  const processEntry = (id: string): Promise<void> => {
    const state = states.get(id)
    if (!state || closed) return Promise.resolve()
    const next = state.queue.then(async () => {
      if (closed) return
      let raw: string
      try {
        raw = await readFile(state.file, 'utf8')
      } catch (error) {
        if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return
        throw error
      }
      if (!raw.trim()) return
      const hash = sha256(raw)
      if (state.lastHash === hash) return
      const isInitialBaseline = state.lastHash === undefined
      state.lastHash = hash
      if (!isInitialBaseline) {
        await state.entry.onChange()
      }
    })
    state.queue = next.catch((error) => {
      options.onError?.(id, error)
    })
    return state.queue
  }

  const scheduleEntry = (id: string): void => {
    const state = states.get(id)
    if (!state || closed) return
    if (state.timer) clearTimeout(state.timer)
    state.timer = setTimeout(() => {
      state.timer = undefined
      void processEntry(id)
    }, debounceMs)
    state.timer.unref?.()
  }

  const dirsToWatch = new Map<string, Map<string, string[]>>()
  for (const state of states.values()) {
    const dir = path.dirname(state.file)
    const base = path.basename(state.file).toLowerCase()
    let dirMap = dirsToWatch.get(dir)
    if (!dirMap) {
      dirMap = new Map()
      dirsToWatch.set(dir, dirMap)
    }
    const list = dirMap.get(base) ?? []
    list.push(state.entry.id)
    dirMap.set(base, list)
  }

  const watchers: FSWatcher[] = []
  for (const [dir, baseMap] of dirsToWatch.entries()) {
    try {
      const watcher = watch(dir, { persistent: false }, (_event, filename) => {
        if (closed || !filename) return
        const matched = baseMap.get(path.basename(filename.toString()).toLowerCase())
        if (!matched) return
        for (const id of matched) scheduleEntry(id)
      })
      watcher.on('error', (error) => {
        options.onError?.(dir, error)
      })
      watchers.push(watcher)
    } catch (error) {
      options.onError?.(dir, error)
    }
  }

  // Record initial hashes without triggering duplicate startup reloads.
  const baselinePromise = Promise.all([...states.keys()].map((id) => processEntry(id))).then(
    () => {}
  )

  return {
    syncAll: async () => {
      await baselinePromise
      await Promise.all([...states.keys()].map((id) => processEntry(id)))
    },
    markKnown: (id: string, content: string) => {
      const state = states.get(id)
      if (state) state.lastHash = sha256(content)
    },
    close: () => {
      closed = true
      for (const state of states.values()) {
        if (state.timer) clearTimeout(state.timer)
      }
      for (const watcher of watchers) watcher.close()
    }
  }
}
