import { useCallback, useEffect, useRef, useState } from 'react'
import { connectionLogs, subscribeLogs } from '../logs/session-logs'
import { updateConnections, type ConnectionSnapshot } from './live-connections'

export function useConnectionLogs() {
  const [snapshot, setSnapshot] = useState(() => connectionLogs.snapshot())
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const scheduleUpdate = (): void => {
      if (timer !== undefined) return
      timer = setTimeout(() => {
        timer = undefined
        setSnapshot(connectionLogs.snapshot())
      }, 250)
    }
    const unsubscribe = subscribeLogs(scheduleUpdate)
    return () => {
      unsubscribe()
      clearTimeout(timer)
    }
  }, [])
  return snapshot
}

let cached: ConnectionSnapshot = { active: [], closed: [] }

export function useLiveConnections(isPaused: boolean) {
  // Use cached counters for the next delta, but wait for a fresh frame before
  // exposing active connections to close actions on a remounted page.
  const latest = useRef(cached)
  const [snapshot, setSnapshot] = useState<ConnectionSnapshot>({ active: [], closed: [] })
  const publish = useCallback((next: ConnectionSnapshot) => {
    latest.current = next
    cached = next
    setSnapshot(next)
  }, [])
  const trashClosedConnections = useCallback(
    (ids: Set<string>) => {
      if (!ids.size) return
      const { active, closed } = latest.current
      publish({ active, closed: closed.filter((conn) => !ids.has(conn.id)) })
    },
    [publish]
  )

  useEffect(() => {
    let pendingInfo: IMihomoConnectionsInfo | undefined
    let frameId: number | undefined
    const handler = (_e: unknown, ...args: unknown[]): void => {
      const info = args[0] as IMihomoConnectionsInfo | undefined
      if (!info || document.hidden) return

      pendingInfo = info
      if (frameId !== undefined) return
      frameId = window.requestAnimationFrame(() => {
        frameId = undefined
        const latestInfo = pendingInfo
        pendingInfo = undefined
        if (!latestInfo || document.hidden || !('connections' in latestInfo)) return
        publish(updateConnections(latest.current, latestInfo.connections ?? [], Date.now()))
      })
    }

    let unsubscribe: (() => void) | null = null
    if (!isPaused) {
      unsubscribe = window.electron.ipcRenderer.on('mihomoConnections', handler)
    }

    return (): void => {
      unsubscribe?.()
      if (frameId !== undefined) window.cancelAnimationFrame(frameId)
      pendingInfo = undefined
    }
  }, [isPaused, publish])

  return { ...snapshot, latest, trashClosedConnections }
}
