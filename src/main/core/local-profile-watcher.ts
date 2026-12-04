import { watch, type FSWatcher } from 'node:fs'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

export function watchLocalProfile(
  sourcePath: string,
  apply: (content: string) => Promise<void>,
  options: {
    debounceMs?: number
    retryMs?: number
    pollMs?: number
    onError?: (error: unknown) => void
  } = {}
): { refresh: () => Promise<void>; close: () => void } {
  const file = path.resolve(sourcePath)
  const basename = path.basename(file)
  let previous: string | undefined
  let closed = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let pending: Promise<unknown> = Promise.resolve()
  let failures = 0
  let watcher: FSWatcher | undefined
  const refresh = (): Promise<void> => {
    const task = pending.then(async () => {
      if (closed) return
      const data = await readFile(file, 'utf8')
      if (closed || data === previous) return
      if (!data.trim()) throw new Error('Local source is empty')
      await apply(data)
      previous = data
    })
    pending = task.catch(() => {})
    return task.catch((error) => {
      if (!closed) {
        failures++
        schedule(
          Math.min(30_000, Math.max(10, options.retryMs ?? 1000) * 2 ** Math.min(failures - 1, 5))
        )
      }
      throw error
    })
  }
  const schedule = (delayMs: number): void => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = undefined
      void refresh().then(
        () => {
          failures = 0
        },
        (error) => {
          options.onError?.(error)
        }
      )
    }, delayMs)
    timer.unref?.()
  }
  const attach = (): void => {
    if (closed || watcher) return
    try {
      const next = watch(path.dirname(file), { persistent: false }, (_event, name) => {
        if (closed || (name && name.toString().toLowerCase() !== basename.toLowerCase())) return
        failures = 0
        schedule(Math.max(0, options.debounceMs ?? 250))
      })
      watcher = next
      next.on('error', (error) => {
        if (watcher === next) watcher = undefined
        next.close()
        options.onError?.(error)
        if (!closed) schedule(0)
      })
    } catch {
      // Polling will retry when an unavailable parent directory returns.
    }
  }
  attach()
  if (!watcher) schedule(0)
  let polling = false
  const poll = setInterval(
    () => {
      if (closed || timer || polling) return
      attach()
      polling = true
      void refresh()
        .then(
          () => {
            failures = 0
          },
          (error) => {
            options.onError?.(error)
          }
        )
        .finally(() => {
          polling = false
        })
    },
    Math.max(10, options.pollMs ?? 5000)
  )
  poll.unref?.()
  return {
    refresh,
    close: () => {
      closed = true
      if (timer) clearTimeout(timer)
      clearInterval(poll)
      watcher?.close()
    }
  }
}
