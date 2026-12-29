import React, { useEffect, useState } from 'react'
import { onInitialContentReady } from '@renderer/utils/startup'

const PRIMARY_STROKE_PATH =
  'M -1 23 L 6.5 6.5 C 9.5 16.5, 15.5 22.0, 21.5 22.0 C 26.0 22.0, 28.5 17.0, 29.5 9.5 C 33.2 21.5, 36.2 32.0, 34.0 38.2 C 30.8 45.8, 16.5 48.5, 9.8 58.5 C 3.2 68.5, 6.5 83.5, 21.5 84.8 C 34.5 85.8, 44.5 62.5, 60.5 59.5 C 70.5 57.8, 76.0 67.5, 79.0 88.5'

const ACCENT_STROKE_PATH =
  'M 91.5 42.5 C 88.2 37.5, 84.0 34.8, 76.5 31.0 C 67.5 25.0, 63.5 15.0, 62.5 -1.5'

export const SplashScreen: React.FC = () => {
  const [contentReady, setContentReady] = useState(false)
  const [drawDone, setDrawDone] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  )
  const [exiting, setExiting] = useState(false)
  const [mounted, setMounted] = useState(true)

  useEffect(() => {
    const unsubscribe = onInitialContentReady(() => setContentReady(true))
    const drawTimer = drawDone ? undefined : window.setTimeout(() => setDrawDone(true), 1520)
    const fallbackTimer = window.setTimeout(() => {
      setContentReady(true)
      setDrawDone(true)
    }, 3000)
    return () => {
      unsubscribe()
      if (drawTimer !== undefined) window.clearTimeout(drawTimer)
      window.clearTimeout(fallbackTimer)
    }
  }, [drawDone])

  useEffect(() => {
    if (!contentReady || !drawDone || exiting) return
    setExiting(true)
    const hideTimer = window.setTimeout(() => setMounted(false), 230)
    return () => window.clearTimeout(hideTimer)
  }, [contentReady, drawDone, exiting])

  if (!mounted) return null

  return (
    <div
      role="status"
      aria-label="Loading Clash Neo"
      data-exiting={exiting ? 'true' : 'false'}
      className="splash-overlay fixed inset-0 z-[100] flex items-center justify-center bg-white text-default-500 select-none"
    >
      <svg
        viewBox="0 0 90 87"
        fill="none"
        aria-hidden="true"
        className="size-20 sm:size-24 overflow-hidden"
      >
        <path
          d={PRIMARY_STROKE_PATH}
          pathLength={100}
          stroke="currentColor"
          strokeWidth={6.4}
          strokeLinecap="butt"
          strokeLinejoin="round"
          fill="none"
          className="splash-stroke-primary"
        />
        <path
          d={ACCENT_STROKE_PATH}
          pathLength={100}
          stroke="currentColor"
          strokeWidth={6.4}
          strokeLinecap="butt"
          strokeLinejoin="round"
          fill="none"
          className="splash-stroke-accent"
        />
      </svg>
    </div>
  )
}

export default SplashScreen
