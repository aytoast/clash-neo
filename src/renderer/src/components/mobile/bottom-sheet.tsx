import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { LuX } from 'react-icons/lu'

interface BottomSheetProps {
  open: boolean
  onClose: () => void
  title?: React.ReactNode
  subtitle?: React.ReactNode
  headerAction?: React.ReactNode
  children: React.ReactNode
  maxHeightClassName?: string
}

const SHEET_EASE = [0.32, 0.72, 0, 1] as const

const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  onClose,
  title,
  subtitle,
  headerAction,
  children,
  maxHeightClassName = 'max-h-[86vh]'
}) => {
  const [dragY, setDragY] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const startYRef = useRef<number | null>(null)
  const dragYRef = useRef(0)

  useEffect(() => {
    if (!open) {
      setDragY(0)
      setIsDragging(false)
      startYRef.current = null
      dragYRef.current = 0
      return
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  if (typeof document === 'undefined') return null
  const portalTarget = document.getElementById('mobile-sheet-portal') ?? document.body

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>): void => {
    startYRef.current = event.clientY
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
    const shouldClose = dragYRef.current > 72
    startYRef.current = null
    dragYRef.current = 0
    setIsDragging(false)
    setDragY(0)
    if (shouldClose) {
      onClose()
    }
  }

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          className="pointer-events-auto absolute inset-0 z-50 flex flex-col justify-end"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            onClick={onClose}
            className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ y: '100%', opacity: 0.92 }}
            animate={{ y: dragY, opacity: 1 }}
            exit={{ y: '100%', opacity: 0.9 }}
            transition={isDragging ? { duration: 0 } : { duration: 0.28, ease: SHEET_EASE }}
            className={`relative z-10 mx-auto flex w-full max-w-md flex-col overflow-hidden rounded-t-[20px] rounded-b-none border-t border-divider/45 bg-content1 text-foreground ${maxHeightClassName}`}
          >
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerEnd}
              onPointerCancel={handlePointerEnd}
              className="flex shrink-0 cursor-grab touch-none items-center justify-center pt-2.5 pb-0.5 active:cursor-grabbing"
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
                    <div className="truncate text-sm font-semibold leading-none tracking-tight text-foreground">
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
