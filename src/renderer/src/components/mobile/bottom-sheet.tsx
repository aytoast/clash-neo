import React, { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { LuX } from 'react-icons/lu'

interface BottomSheetProps {
  open: boolean
  onClose: () => void
  title?: React.ReactNode
  subtitle?: React.ReactNode
  headerAction?: React.ReactNode
  children: React.ReactNode
  maxHeightClassName?: string
  preventDismiss?: boolean
}

const SHEET_EASE = [0.32, 0.72, 0, 1] as const

const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  onClose,
  title,
  subtitle,
  headerAction,
  children,
  maxHeightClassName = 'max-h-[86vh]',
  preventDismiss = false
}) => {
  const titleId = useId()
  const reducedMotion = useReducedMotion()
  const [isCentered, setIsCentered] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 440px)').matches : false
  )
  const [dragY, setDragY] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const startYRef = useRef<number | null>(null)
  const dragStartTimeRef = useRef<number>(0)
  const dragYRef = useRef(0)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const mql = window.matchMedia('(min-width: 440px)')
    setIsCentered(mql.matches)
    const onChange = (event: MediaQueryListEvent): void => setIsCentered(event.matches)
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    if (!open) {
      setDragY(0)
      setIsDragging(false)
      startYRef.current = null
      dragYRef.current = 0
      return
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !preventDismiss) {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose, preventDismiss])

  if (typeof document === 'undefined') return null
  const portalTarget = document.getElementById('mobile-sheet-portal') ?? document.body

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (preventDismiss) return
    startYRef.current = event.clientY
    dragStartTimeRef.current = Date.now()
    dragYRef.current = 0
    setIsDragging(true)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (startYRef.current === null) return
    const delta = Math.max(0, event.clientY - startYRef.current)
    dragYRef.current = delta
    setDragY(delta)
  }

  const handlePointerEnd = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (startYRef.current === null) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    const elapsed = Math.max(1, Date.now() - dragStartTimeRef.current)
    const velocity = dragYRef.current / elapsed
    const shouldClose = !preventDismiss && (dragYRef.current > 72 || velocity > 0.11)
    startYRef.current = null
    dragYRef.current = 0
    setIsDragging(false)
    if (shouldClose) {
      onClose()
      return
    }
    setDragY(0)
  }

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          className="pointer-events-auto absolute inset-0 z-50 flex flex-col justify-end @[440px]:justify-center @[440px]:p-4 @[700px]:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby={title ? titleId : undefined}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            onClick={() => {
              if (!preventDismiss) onClose()
            }}
            className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
          />
          <motion.div
            initial={
              reducedMotion
                ? { opacity: 0 }
                : isCentered
                  ? { opacity: 0, transform: 'translateY(6px) scale(0.96)' }
                  : { opacity: 0.92, transform: 'translateY(100%)' }
            }
            animate={
              reducedMotion
                ? { opacity: 1 }
                : isCentered
                  ? { opacity: 1, transform: 'translateY(0px) scale(1)' }
                  : { opacity: 1, transform: `translateY(${dragY}px)` }
            }
            exit={
              reducedMotion
                ? { opacity: 0 }
                : isCentered
                  ? { opacity: 0, transform: 'translateY(6px) scale(0.96)' }
                  : { opacity: 0.9, transform: 'translateY(100%)' }
            }
            transition={
              reducedMotion
                ? { duration: 0.15, ease: 'easeOut' }
                : isCentered
                  ? { duration: 0.18, ease: SHEET_EASE }
                  : isDragging
                    ? { duration: 0 }
                    : { type: 'spring', duration: 0.34, bounce: 0.12 }
            }
            className={`relative z-10 mx-auto flex w-full max-w-none @[440px]:max-w-md @[700px]:max-w-lg flex-col overflow-hidden rounded-t-[20px] rounded-b-none @[440px]:rounded-2xl @[440px]:border border-t border-divider/45 bg-content1 text-foreground ${maxHeightClassName}`}
          >
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerEnd}
              onPointerCancel={handlePointerEnd}
              className="flex @[440px]:hidden shrink-0 cursor-grab touch-none items-center justify-center pt-2.5 pb-0.5 active:cursor-grabbing"
              aria-label="Drag handle to dismiss"
            >
              <div className="h-1 w-10 rounded-full bg-default-400/45" />
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close sheet"
              className="absolute top-3 right-3 z-20 rounded-lg bg-content2/80 p-1.5 text-muted-foreground transition-colors hover:bg-content2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 outline-none"
            >
              <LuX className="size-3.5" />
            </button>

            {(title || subtitle || headerAction) && (
              <div className="flex shrink-0 items-start justify-between gap-2 px-4 pt-3 pb-3 pr-11">
                <div className="min-w-0 flex-1">
                  {title && (
                    <div
                      id={titleId}
                      className="truncate text-sm font-semibold leading-none tracking-tight text-foreground"
                    >
                      {title}
                    </div>
                  )}
                  {subtitle && (
                    <div className="mt-1 truncate text-2xs font-mono text-muted-foreground">
                      {subtitle}
                    </div>
                  )}
                </div>
                {headerAction && <div className="flex shrink-0 items-center">{headerAction}</div>}
              </div>
            )}

            <div
              className={`min-h-0 flex-1 overflow-y-auto custom-scrollbar px-4 pt-3 pb-5 ${
                title || subtitle || headerAction ? 'border-t border-divider/60' : ''
              }`}
            >
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    portalTarget
  )
}

export default BottomSheet
