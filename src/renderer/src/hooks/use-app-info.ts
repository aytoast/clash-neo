import { useCallback, useEffect, useState } from 'react'
import { getAppInfo } from '@renderer/utils/ipc'

export type AppVisualKind = 'app' | 'system' | 'network'

export interface AppVisual {
  label: string
  icon: string
  kind: AppVisualKind
}

const STORAGE_KEY = 'clash-neo:os-app-icons:v1'
const MAX_CACHE_ENTRIES = 128

const pathInfoCache = new Map<string, IAppInfo>()
const nameInfoCache = new Map<string, IAppInfo>()
const inFlightPaths = new Set<string>()
let hydratedFromStorage = false

function normalizePathKey(filePath?: string): string {
  return (filePath || '').trim().replace(/\\/g, '/').toLowerCase()
}

export function normalizeProcessKey(raw?: string): string {
  return (raw || '')
    .trim()
    .replace(/\.(exe|app)$/i, '')
    .toLowerCase()
}

function isIpLiteral(raw?: string): boolean {
  if (!raw) return false
  const value = raw.trim()
  return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(value) || value.includes(':')
}

function hydrateNameCache(): void {
  if (hydratedFromStorage || typeof window === 'undefined') return
  hydratedFromStorage = true
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw) as Record<string, IAppInfo>
    for (const [key, value] of Object.entries(parsed)) {
      if (key && value && typeof value.icon === 'string' && typeof value.name === 'string') {
        nameInfoCache.set(key, value)
      }
    }
  } catch {
    // ignore storage access or parse errors
  }
}

function persistNameCache(): void {
  if (typeof window === 'undefined') return
  try {
    const entries = Array.from(nameInfoCache.entries()).slice(-MAX_CACHE_ENTRIES)
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)))
  } catch {
    // ignore quota errors
  }
}

function recordAppInfo(pathKey: string, processName: string | undefined, info: IAppInfo): void {
  if (pathInfoCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = pathInfoCache.keys().next().value
    if (oldest !== undefined) pathInfoCache.delete(oldest)
  }
  pathInfoCache.set(pathKey, info)

  const nameKey = normalizeProcessKey(processName)
  if (nameKey && (info.icon || info.name)) {
    if (nameInfoCache.size >= MAX_CACHE_ENTRIES) {
      const oldest = nameInfoCache.keys().next().value
      if (oldest !== undefined) nameInfoCache.delete(oldest)
    }
    nameInfoCache.set(nameKey, info)
    persistNameCache()
  }
}

export function resolveCachedAppVisual(processName?: string, processPath?: string): AppVisual {
  hydrateNameCache()
  const rawName = (processName || '').trim()
  const cleanName = rawName.replace(/\.exe$/i, '')
  const pathKey = normalizePathKey(processPath)
  const nameKey = normalizeProcessKey(cleanName)

  if ((!cleanName && !pathKey) || nameKey === 'system' || nameKey === 'unknown') {
    return { label: 'System', icon: '', kind: 'system' }
  }
  if (!pathKey && isIpLiteral(cleanName)) {
    return { label: cleanName, icon: '', kind: 'network' }
  }

  const info = (pathKey ? pathInfoCache.get(pathKey) : undefined) ?? nameInfoCache.get(nameKey)
  const label = info?.name?.trim() || cleanName || 'System'
  return {
    label,
    icon: info?.icon || '',
    kind: 'app'
  }
}

export function useAppInfoRegistry(connections: IMihomoConnectionDetail[]): {
  resolveAppVisual: (processName?: string, processPath?: string) => AppVisual
  version: number
} {
  hydrateNameCache()
  const [version, setVersion] = useState(0)

  useEffect(() => {
    const pending: Array<{ pathKey: string; metadata: IMihomoConnectionDetail['metadata'] }> = []
    const seen = new Set<string>()
    for (const conn of connections) {
      const pathKey = normalizePathKey(conn.metadata.processPath)
      if (!pathKey || seen.has(pathKey) || pathInfoCache.has(pathKey) || inFlightPaths.has(pathKey))
        continue
      seen.add(pathKey)
      pending.push({ pathKey, metadata: conn.metadata })
    }
    if (pending.length === 0) return

    let cancelled = false
    const queue = [...pending]
    const run = async (): Promise<void> => {
      let updated = false
      const workers = Array.from({ length: Math.min(4, queue.length) }, async () => {
        while (!cancelled && queue.length > 0) {
          const item = queue.shift()
          if (!item) break
          inFlightPaths.add(item.pathKey)
          try {
            const info = await getAppInfo(item.metadata)
            if (info && (info.icon || info.name)) {
              recordAppInfo(item.pathKey, item.metadata.process, info)
              updated = true
            } else {
              pathInfoCache.set(item.pathKey, { name: '', icon: '' })
            }
          } catch {
            // keep uncached on transient failure
          } finally {
            inFlightPaths.delete(item.pathKey)
          }
        }
      })
      await Promise.all(workers)
      if (!cancelled && updated) {
        setVersion((v) => v + 1)
      }
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [connections])

  const resolveAppVisual = useCallback(
    (processName?: string, processPath?: string): AppVisual => {
      void version
      return resolveCachedAppVisual(processName, processPath)
    },
    [version]
  )

  return { resolveAppVisual, version }
}

export function useSingleAppInfo(metadata?: IMihomoConnectionDetail['metadata']): AppVisual {
  hydrateNameCache()
  const [, setVersion] = useState(0)
  const pathKey = normalizePathKey(metadata?.processPath)
  const processName = metadata?.process

  useEffect(() => {
    if (!metadata || !pathKey || pathInfoCache.has(pathKey) || inFlightPaths.has(pathKey)) return
    let cancelled = false
    inFlightPaths.add(pathKey)
    void getAppInfo(metadata)
      .then((info) => {
        if (info && (info.icon || info.name)) {
          recordAppInfo(pathKey, metadata.process, info)
        } else {
          pathInfoCache.set(pathKey, { name: '', icon: '' })
        }
        if (!cancelled) setVersion((v) => v + 1)
      })
      .catch(() => {})
      .finally(() => {
        inFlightPaths.delete(pathKey)
      })
    return () => {
      cancelled = true
    }
  }, [metadata, pathKey])

  return resolveCachedAppVisual(processName, metadata?.processPath)
}
