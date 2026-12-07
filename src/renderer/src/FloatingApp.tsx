import { useEffect, useMemo, useState, useCallback } from 'react'
import MihomoIcon from './components/base/mihomo-icon'
import { calcTraffic } from './utils/calc'
import { showContextMenu, triggerMainWindow } from './utils/ipc'
import { useAppConfig } from './hooks/use-app-config'
import { useProxyRuntimeStatus } from './hooks/use-proxy-runtime-status'

const FloatingApp: React.FC = () => {
  const { appConfig } = useAppConfig()
  const { isProxyActive: tunEnabled } = useProxyRuntimeStatus()
  const { spinFloatingIcon = true } = appConfig || {}

  const [upload, setUpload] = useState(0)
  const [download, setDownload] = useState(0)

  const spinSpeed = useMemo(() => {
    const total = upload + download
    if (total === 0) return 0
    if (total < 1024) return 2
    if (total < 1024 * 1024) return 3
    if (total < 1024 * 1024 * 1024) return 4
    return 5
  }, [upload, download])

  const [rotation, setRotation] = useState(0)

  useEffect(() => {
    if (!spinFloatingIcon || spinSpeed === 0) return
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return
    }

    let animationFrameId: number
    const animate = (): void => {
      setRotation((prev) => {
        const next = prev + spinSpeed
        return next >= 360 ? next % 360 : next
      })
      animationFrameId = requestAnimationFrame(animate)
    }

    animationFrameId = requestAnimationFrame(animate)
    return (): void => {
      cancelAnimationFrame(animationFrameId)
    }
  }, [spinSpeed, spinFloatingIcon])

  const handleTraffic = useCallback((_e: unknown, ...args: unknown[]) => {
    const info = args[0] as IMihomoTrafficInfo
    setUpload(info.up)
    setDownload(info.down)
  }, [])

  useEffect(() => {
    const unsubscribe = window.electron.ipcRenderer.on('mihomoTraffic', handleTraffic)
    return unsubscribe
  }, [handleTraffic])

  return (
    <div className="app-drag h-screen w-screen overflow-hidden">
      <div className="floating-bg border border-divider flex items-center bg-content1 h-full w-full px-1 rounded-[8px]">
        <div className="flex shrink-0 justify-center items-center h-full aspect-square">
          <button
            type="button"
            aria-label="Open Clash Neo"
            onContextMenu={(e) => {
              e.preventDefault()
              showContextMenu()
            }}
            onClick={() => {
              triggerMainWindow()
            }}
            style={
              spinFloatingIcon && spinSpeed > 0
                ? {
                    transform: `rotate(${rotation}deg)`
                  }
                : undefined
            }
            className={`app-nodrag cursor-pointer floating-thumb rounded-[6px] flex items-center justify-center ${
              tunEnabled ? 'bg-emerald-500 text-zinc-950' : 'bg-content3 text-default-500'
            } hover:opacity-90 h-[calc(100%-6px)] aspect-square`}
          >
            <MihomoIcon className="floating-icon text-[18px] mx-auto" />
          </button>
        </div>
        <div className="flex-1 min-w-0 overflow-hidden pr-2">
          <div className="flex flex-col justify-center h-full w-full font-mono">
            <h2 className="text-end floating-text whitespace-nowrap text-[10px] leading-[13px] font-medium text-default-500">
              ↑ {calcTraffic(upload)}/s
            </h2>
            <h2 className="text-end floating-text whitespace-nowrap text-[10px] leading-[13px] font-semibold text-foreground">
              ↓ {calcTraffic(download)}/s
            </h2>
          </div>
        </div>
      </div>
    </div>
  )
}

export default FloatingApp
