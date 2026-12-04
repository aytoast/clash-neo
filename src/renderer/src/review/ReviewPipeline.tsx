import React, {
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode
} from 'react'
import './review-pipeline.css'

export type ReviewItem = { id: string; description: string }

export type ReviewPlayback = {
  supported: boolean
  playing: boolean
  onToggle: () => void
  onStep: () => void
  limitation?: string
}

export type ReviewPipelineProps = {
  items: readonly ReviewItem[]
  /** Index of the fully prepared, visible example. */
  index: number
  onNavigate: (index: number) => void
  /** Keep these nodes mounted while navigating so each version retains its state. */
  current: ReactNode
  proposed: ReactNode
  onReplay: () => void
  busy?: boolean
  error?: string
  playback?: ReviewPlayback
}

export function ReviewPipeline({
  items,
  index,
  onNavigate,
  current,
  proposed,
  onReplay,
  busy = false,
  error,
  playback
}: ReviewPipelineProps): React.JSX.Element {
  const stage = useRef<HTMLDivElement>(null)
  const [divider, setDivider] = useState(0)
  const comparing = divider > 0 && divider < 100
  const item = items[index]

  const move = (clientX: number): void => {
    const bounds = stage.current?.getBoundingClientRect()
    if (bounds && bounds.width > 0) {
      setDivider(Math.max(0, Math.min(100, ((clientX - bounds.left) * 100) / bounds.width)))
    }
  }

  const pointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    event.currentTarget.setPointerCapture(event.pointerId)
    move(event.clientX)
  }

  const pointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) move(event.clientX)
  }

  const keyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    setDivider((value) =>
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? 100
          : Math.max(0, Math.min(100, value + (event.key === 'ArrowLeft' ? -5 : 5)))
    )
  }

  return (
    <main className="review-pipeline">
      <div className="review-pipeline-stage" ref={stage} aria-busy={busy}>
        <div
          className="review-pipeline-screen"
          aria-hidden={divider === 100}
          inert={divider === 100}
        >
          {proposed}
        </div>
        <div
          className="review-pipeline-screen"
          style={{
            clipPath: `inset(0 ${100 - divider}% 0 0)`,
            pointerEvents: divider === 0 ? 'none' : undefined
          }}
          aria-hidden={divider === 0}
          inert={divider === 0}
        >
          {current}
        </div>
        {comparing && (
          <div
            className="review-pipeline-divider"
            role="slider"
            tabIndex={0}
            aria-label="Comparison divider"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(divider)}
            aria-valuetext={`${Math.round(divider)}% Current, ${100 - Math.round(divider)}% New`}
            style={{ left: `${divider}%` }}
            onPointerDown={pointerDown}
            onPointerMove={pointerMove}
            onKeyDown={keyDown}
          >
            <span aria-hidden="true" />
          </div>
        )}
      </div>
      <section className="review-pipeline-controls" aria-label="Review changes">
        <button
          type="button"
          onClick={() => onNavigate(index - 1)}
          disabled={busy || index <= 0}
          aria-label="Previous change"
        >
          ‹ <span>Previous</span>
        </button>
        <p role="status">
          <span className="review-pipeline-number">
            {item ? index + 1 : 0} / {items.length}
          </span>
          <span>{error || item?.description || 'No prepared changes are awaiting review.'}</span>
        </p>
        <button
          type="button"
          onClick={() => onNavigate(index + 1)}
          disabled={busy || !item || index >= items.length - 1}
          aria-label="Next change"
        >
          <span>Next</span> ›
        </button>
        <div className="review-pipeline-switch" role="group" aria-label="Comparison mode">
          <button type="button" aria-pressed={divider === 100} onClick={() => setDivider(100)}>
            Current
          </button>
          <button
            type="button"
            className="review-pipeline-compare"
            aria-label="Compare versions"
            aria-pressed={comparing}
            onClick={() => setDivider(50)}
          >
            <span aria-hidden="true" />
          </button>
          <button type="button" aria-pressed={divider === 0} onClick={() => setDivider(0)}>
            New
          </button>
        </div>
        {playback && (
          <button
            type="button"
            disabled={!playback.supported}
            title={
              playback.supported
                ? undefined
                : playback.limitation || 'Playback is unavailable for this example.'
            }
            onClick={playback.onToggle}
          >
            {playback.playing ? 'Pause' : 'Play'}
          </button>
        )}
        <button type="button" onClick={onReplay} disabled={busy || !item}>
          Replay
        </button>
        {playback && (
          <button
            type="button"
            disabled={!playback.supported || playback.playing}
            title={
              playback.supported
                ? undefined
                : playback.limitation || 'Frame stepping is unavailable for this example.'
            }
            onClick={playback.onStep}
          >
            Next frame
          </button>
        )}
        {playback && !playback.supported && (
          <span className="review-pipeline-limitation" role="status">
            {playback.limitation || 'Playback unavailable.'}
          </span>
        )}
      </section>
    </main>
  )
}
