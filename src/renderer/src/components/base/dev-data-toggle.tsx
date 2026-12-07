import React, { useState } from 'react'

type DataMode = 'demo' | 'worst' | 'empty' | 'one' | 'huge'
export type PreviewViewport = 'phone' | 'desktop'

const MODES: ReadonlyArray<{ id: DataMode; label: string }> = [
  { id: 'demo', label: 'Demo' },
  { id: 'worst', label: 'Worst case' },
  { id: 'empty', label: 'Empty' },
  { id: 'one', label: 'One' },
  { id: 'huge', label: '1,000 rows' }
]

interface DataCtlWindow extends Window {
  __dataCtl?: {
    setDataMode: (mode: DataMode) => void
  }
}

interface DevDataToggleProps {
  onSelectMode?: (mode: DataMode) => void
  viewport?: PreviewViewport
  onSelectViewport?: (viewport: PreviewViewport) => void
}

const DevDataToggle: React.FC<DevDataToggleProps> = ({
  onSelectMode,
  viewport,
  onSelectViewport
}) => {
  const [mode, setMode] = useState<DataMode>(() => {
    const param = new URLSearchParams(window.location.search).get('data')
    if (
      param === 'demo' ||
      param === 'worst' ||
      param === 'empty' ||
      param === 'one' ||
      param === 'huge'
    ) {
      return param
    }
    return 'demo'
  })

  const selectMode = (next: DataMode): void => {
    setMode(next)
    const url = new URL(window.location.href)
    url.searchParams.set('data', next)
    window.history.replaceState(null, '', url.toString())
    if (onSelectMode) {
      onSelectMode(next)
    } else {
      ;(window as DataCtlWindow).__dataCtl?.setDataMode(next)
    }
  }

  return (
    <div
      role="group"
      aria-label="Test dataset toggle"
      style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}
      className="fixed bottom-2 left-1/2 -translate-x-1/2 z-50 inline-flex items-center gap-0.5 p-1 rounded-full bg-zinc-900/90 text-2xs text-zinc-300"
    >
      {MODES.map((m) => {
        const active = mode === m.id
        return (
          <button
            key={m.id}
            type="button"
            aria-pressed={active}
            onClick={() => selectMode(m.id)}
            className={`px-2.5 py-1 rounded-full whitespace-nowrap cursor-pointer ${
              active ? 'bg-white text-zinc-900 font-medium' : 'hover:text-white'
            }`}
          >
            {m.label}
          </button>
        )
      })}
      {viewport && onSelectViewport && (
        <>
          <span aria-hidden="true" className="mx-1 h-3.5 w-px bg-zinc-700" />
          {(['phone', 'desktop'] as const).map((vp) => {
            const active = viewport === vp
            return (
              <button
                key={vp}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectViewport(vp)}
                className={`px-2.5 py-1 rounded-full whitespace-nowrap capitalize cursor-pointer ${
                  active ? 'bg-sky-500 text-white font-medium' : 'hover:text-white'
                }`}
              >
                {vp}
              </button>
            )
          })}
        </>
      )}
    </div>
  )
}

export default DevDataToggle
