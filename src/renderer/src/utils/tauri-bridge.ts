import { invoke as tauriInvoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'

type IpcListener = (event: unknown, ...args: unknown[]) => void

if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
  const channelEntries = new Map<
    string,
    Set<{ listener: IpcListener; unlisten: (() => void) | null; disposed: boolean }>
  >()

  const win = window as unknown as {
    electron?: {
      ipcRenderer: {
        invoke: (channel: string, ...args: unknown[]) => Promise<unknown>
        send: (channel: string, ...args: unknown[]) => void
        on: (channel: string, listener: IpcListener) => () => void
        removeAllListeners: (channel: string) => void
      }
      process: {
        platform: string
      }
    }
  }

  const detectedPlatform =
    typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent)
      ? 'android'
      : typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent)
        ? 'ios'
        : 'win32'

  win.electron = {
    process: {
      platform: detectedPlatform
    },
    ipcRenderer: {
      invoke: (channel: string, ...args: unknown[]): Promise<unknown> => {
        if (channel === 'getGeoSiteData') return tauriInvoke('geo_data', { kind: 'geosite' })
        if (channel === 'getGeoNetworkData') return tauriInvoke('geo_data', { kind: args[0] })
        return tauriInvoke('ipc_invoke', { channel, args })
      },
      send: (channel: string, ...args: unknown[]): void => {
        void tauriInvoke('ipc_send', { channel, args }).catch(() => {})
      },
      on: (channel: string, listener: IpcListener): (() => void) => {
        let entries = channelEntries.get(channel)
        if (!entries) {
          entries = new Set()
          channelEntries.set(channel, entries)
        }
        const entry: { listener: IpcListener; unlisten: UnlistenFn | null; disposed: boolean } = {
          listener,
          unlisten: null,
          disposed: false
        }
        entries.add(entry)

        void listen<unknown>(channel, (event) => {
          if (!entry.disposed) {
            entry.listener({}, event.payload)
          }
        }).then((unlistenFn) => {
          if (entry.disposed) {
            unlistenFn()
          } else {
            entry.unlisten = unlistenFn
          }
        })

        return (): void => {
          entry.disposed = true
          if (entry.unlisten) {
            entry.unlisten()
            entry.unlisten = null
          }
          entries?.delete(entry)
        }
      },
      removeAllListeners: (channel: string): void => {
        const entries = channelEntries.get(channel)
        if (!entries) return
        for (const entry of entries) {
          entry.disposed = true
          if (entry.unlisten) {
            entry.unlisten()
            entry.unlisten = null
          }
        }
        entries.clear()
      }
    }
  }
}
