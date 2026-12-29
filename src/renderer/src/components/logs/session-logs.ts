import { ConnectionLogBuffer } from '../connections/connection-logs'

// Keep history across navigation without importing either page at startup.
const recent: IMihomoLogInfo[] = []
const listeners = new Set<() => void>()
export const connectionLogs = new ConnectionLogBuffer()
const maxRecentLogs = 500

export function subscribeLogs(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function readLogs(): IMihomoLogInfo[] {
  return recent.slice()
}

export function clearLogs(): void {
  recent.length = 0
  for (const listener of listeners) listener()
}

const unsubscribe = window.electron.ipcRenderer.on('mihomoLogs', (_event, ...args) => {
  const log = args[0] as IMihomoLogInfo | undefined
  if (!log) return
  const entry = { ...log, time: new Date().toLocaleString() }
  recent.push(entry)
  if (recent.length > maxRecentLogs) recent.shift()
  connectionLogs.append(entry)
  for (const listener of listeners) listener()
})

if (import.meta.hot) import.meta.hot.dispose(unsubscribe)
