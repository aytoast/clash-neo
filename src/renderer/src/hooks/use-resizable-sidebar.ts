import { useCallback, useEffect, useRef, useState } from 'react'

export function useResizableSidebar(options: {
  storageKey: string
  defaultWidth: number
  minWidth: number
  maxWidth: number
}): {
  width: number
  isResizing: boolean
  onPointerDownResize: (e: React.PointerEvent<HTMLDivElement>) => void
  onResetWidth: () => void
} {
  const { storageKey, defaultWidth, minWidth, maxWidth } = options

  const [width, setWidth] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(storageKey))
      if (Number.isFinite(saved) && saved >= minWidth && saved <= maxWidth) {
        return saved
      }
    } catch {
      // ignore storage errors
    }
    return defaultWidth
  })
  const [isResizing, setIsResizing] = useState(false)
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null)

  const onPointerDownResize = useCallback(
    (e: React.PointerEvent<HTMLDivElement>): void => {
      e.preventDefault()
      dragRef.current = { startX: e.clientX, startWidth: width }
      setIsResizing(true)
    },
    [width]
  )

  const onResetWidth = useCallback((): void => {
    setWidth(defaultWidth)
    try {
      localStorage.removeItem(storageKey)
    } catch {
      // ignore
    }
  }, [defaultWidth, storageKey])

  useEffect(() => {
    if (!isResizing) return
    const handleMove = (e: PointerEvent): void => {
      if (!dragRef.current) return
      const next = Math.min(
        maxWidth,
        Math.max(
          minWidth,
          Math.round(dragRef.current.startWidth + (e.clientX - dragRef.current.startX))
        )
      )
      setWidth(next)
    }
    const handleUp = (): void => {
      dragRef.current = null
      setIsResizing(false)
    }
    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', handleUp)
    return () => {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleUp)
    }
  }, [isResizing, maxWidth, minWidth])

  useEffect(() => {
    if (isResizing) return
    try {
      localStorage.setItem(storageKey, String(width))
    } catch {
      // ignore
    }
  }, [isResizing, storageKey, width])

  return { width, isResizing, onPointerDownResize, onResetWidth }
}
