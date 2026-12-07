import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import DevDataToggle, { type PreviewViewport } from './dev-data-toggle'

export const DEMO_BASE_WIDTH = 402
export const DEMO_BASE_HEIGHT = 874

type DataMode = 'demo' | 'worst' | 'empty' | 'one' | 'huge'

interface DataCtlWindow extends Window {
  __dataCtl?: {
    setDataMode: (mode: DataMode) => void
  }
}

interface PreviewStageProps {
  showToggle: boolean
}

function computeFitScale(availWidth: number, availHeight: number): number {
  if (availWidth <= 0 || availHeight <= 0) return 1
  return Math.max(0.25, Math.min(availWidth / DEMO_BASE_WIDTH, availHeight / DEMO_BASE_HEIGHT))
}

/** Scales a compact iPhone or fills the desktop viewport in browser preview mode. */
export const PreviewStage: React.FC<PreviewStageProps> = ({ showToggle }) => {
  const stageRef = useRef<HTMLDivElement>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const [scale, setScale] = useState(1)
  const [viewport, setViewport] = useState<PreviewViewport>(() =>
    new URLSearchParams(window.location.search).get('viewport') === 'desktop' ? 'desktop' : 'phone'
  )

  const handleSelectViewport = useCallback((next: PreviewViewport) => {
    setViewport(next)
    const url = new URL(window.location.href)
    if (next === 'desktop') url.searchParams.set('viewport', 'desktop')
    else url.searchParams.delete('viewport')
    window.history.replaceState(null, '', url.toString())
  }, [])

  const initialSrc = useMemo(() => {
    const url = new URL(window.location.href)
    url.searchParams.set('demoFrame', '1')
    return url.toString()
  }, [])

  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const update = (): void => {
      const rect = el.getBoundingClientRect()
      setScale(computeFitScale(rect.width, rect.height))
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    window.addEventListener('resize', update)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [])

  useEffect(() => {
    const onHashChange = (): void => {
      const cw = iframeRef.current?.contentWindow
      if (cw && cw.location.hash !== window.location.hash) {
        cw.location.hash = window.location.hash
      }
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const handleSelectMode = useCallback((mode: DataMode) => {
    const cw = iframeRef.current?.contentWindow as DataCtlWindow | null | undefined
    cw?.__dataCtl?.setDataMode(mode)
  }, [])

  useEffect(() => {
    ;(window as DataCtlWindow).__dataCtl = {
      setDataMode: (mode: DataMode) => {
        const url = new URL(window.location.href)
        url.searchParams.set('data', mode)
        window.history.replaceState(null, '', url.toString())
        handleSelectMode(mode)
      }
    }
    return () => {
      delete (window as DataCtlWindow).__dataCtl
    }
  }, [handleSelectMode])

  const scaledWidth = Math.round(DEMO_BASE_WIDTH * scale)
  const scaledHeight = Math.round(DEMO_BASE_HEIGHT * scale)

  return (
    <div
      className={`flex h-screen w-screen flex-col items-center justify-center overflow-hidden bg-zinc-950/95 px-3 pt-3 ${
        showToggle ? 'pb-11' : 'pb-3'
      }`}
    >
      <div ref={stageRef} className="flex min-h-0 w-full flex-1 items-center justify-center">
        <div
          data-demo-viewport={viewport === 'desktop' ? 'desktop' : 'fixed-aspect'}
          style={
            viewport === 'desktop'
              ? { width: '100%', height: '100%' }
              : { width: scaledWidth, height: scaledHeight }
          }
          className="relative shrink-0 overflow-hidden rounded-none border border-divider/35 bg-background shadow-2xl"
        >
          <iframe
            ref={iframeRef}
            title="Clash Neo Demo"
            src={initialSrc}
            style={
              viewport === 'desktop'
                ? { width: '100%', height: '100%' }
                : {
                    width: DEMO_BASE_WIDTH,
                    height: DEMO_BASE_HEIGHT,
                    transform: `scale(${scale})`,
                    transformOrigin: 'top left'
                  }
            }
            className="block border-0 bg-background"
          />
        </div>
      </div>
      {showToggle && (
        <DevDataToggle
          onSelectMode={handleSelectMode}
          viewport={viewport}
          onSelectViewport={handleSelectViewport}
        />
      )}
    </div>
  )
}

export default PreviewStage
