import React, { useCallback, useEffect, useRef, useState } from 'react'
import { LuChevronLeft, LuChevronRight } from 'react-icons/lu'

interface ScrollableChipStripProps {
  children: React.ReactNode
  className?: string
  stripClassName?: string
  fadeFromClass?: string
  ariaLabel?: string
}

const ScrollableChipStrip: React.FC<ScrollableChipStripProps> = ({
  children,
  className = '',
  stripClassName = '',
  fadeFromClass = 'from-background',
  ariaLabel
}) => {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const dragStateRef = useRef<{
    pointerId: number
    startX: number
    startScrollLeft: number
    pointerType: string
    dragged: boolean
  } | null>(null)
  const blockClickRef = useRef(false)
  const blockClickTimerRef = useRef<number | null>(null)

  const syncOverflow = useCallback((): void => {
    const el = scrollerRef.current
    if (!el) return
    const { scrollLeft, scrollWidth, clientWidth } = el
    setCanScrollLeft(scrollLeft > 4)
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 4)
  }, [])

  useEffect(() => {
    syncOverflow()
    const el = scrollerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => syncOverflow())
    ro.observe(el)
    if (el.firstElementChild) {
      ro.observe(el.firstElementChild)
    }
    return () => ro.disconnect()
  }, [syncOverflow, children])

  useEffect(() => {
    const onPointerMove = (e: PointerEvent): void => {
      const state = dragStateRef.current
      const el = scrollerRef.current
      if (!state || !el || e.pointerId !== state.pointerId) return
      const dx = e.clientX - state.startX
      if (!state.dragged && Math.abs(dx) > 4) {
        state.dragged = true
        setIsDragging(true)
        blockClickRef.current = true
      }
      if (state.dragged && state.pointerType !== 'touch') {
        el.scrollLeft = state.startScrollLeft - dx
      }
    }

    const endDrag = (e: PointerEvent): void => {
      const state = dragStateRef.current
      if (!state || e.pointerId !== state.pointerId) return
      const wasDragged = state.dragged
      dragStateRef.current = null
      setIsDragging(false)
      if (wasDragged) {
        if (blockClickTimerRef.current !== null) {
          window.clearTimeout(blockClickTimerRef.current)
        }
        blockClickTimerRef.current = window.setTimeout(() => {
          blockClickRef.current = false
          blockClickTimerRef.current = null
        }, 60)
      }
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', endDrag)
    window.addEventListener('pointercancel', endDrag)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', endDrag)
      window.removeEventListener('pointercancel', endDrag)
      if (blockClickTimerRef.current !== null) {
        window.clearTimeout(blockClickTimerRef.current)
      }
    }
  }, [])

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0) return
    const el = scrollerRef.current
    if (!el || el.scrollWidth <= el.clientWidth) return
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
      pointerType: e.pointerType,
      dragged: false
    }
  }

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>): void => {
    const el = scrollerRef.current
    if (!el || el.scrollWidth <= el.clientWidth) return
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && e.deltaY !== 0) {
      el.scrollLeft += e.deltaY
    }
  }

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>): void => {
    if (!blockClickRef.current) return
    e.preventDefault()
    e.stopPropagation()
    blockClickRef.current = false
    if (blockClickTimerRef.current !== null) {
      window.clearTimeout(blockClickTimerRef.current)
      blockClickTimerRef.current = null
    }
  }

  const scrollByStep = (direction: -1 | 1): void => {
    const el = scrollerRef.current
    if (!el) return
    const step = Math.max(120, Math.round(el.clientWidth * 0.65))
    el.scrollBy({ left: direction * step, behavior: 'smooth' })
  }

  const hasOverflow = canScrollLeft || canScrollRight

  return (
    <div className={`chip-strip-wrap relative min-w-0 ${className}`}>
      <div
        ref={scrollerRef}
        role={ariaLabel ? 'region' : undefined}
        aria-label={ariaLabel}
        onScroll={syncOverflow}
        onPointerDown={handlePointerDown}
        onWheel={handleWheel}
        onClickCapture={handleClickCapture}
        className={`chip-strip select-none ${hasOverflow ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : ''} ${stripClassName}`}
      >
        {children}
      </div>

      {canScrollLeft && (
        <div
          className={`pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center bg-gradient-to-r ${fadeFromClass} via-background/80 to-transparent pr-3`}
        >
          <button
            type="button"
            aria-label="Scroll left"
            onClick={() => scrollByStep(-1)}
            className="pointer-events-auto inline-flex size-7 items-center justify-center rounded-lg border border-divider/70 bg-content1/95 text-default-700 hover:text-foreground transition-colors"
          >
            <LuChevronLeft className="size-3.5" />
          </button>
        </div>
      )}

      {canScrollRight && (
        <div
          className={`pointer-events-none absolute inset-y-0 right-0 z-10 flex items-center bg-gradient-to-l ${fadeFromClass} via-background/80 to-transparent pl-4`}
        >
          <button
            type="button"
            aria-label="Scroll more options"
            onClick={() => scrollByStep(1)}
            className="pointer-events-auto inline-flex size-7 items-center justify-center rounded-lg border border-divider/70 bg-content1/95 text-default-700 hover:text-foreground transition-colors"
          >
            <LuChevronRight className="size-3.5" />
          </button>
        </div>
      )}
    </div>
  )
}

export default ScrollableChipStrip
