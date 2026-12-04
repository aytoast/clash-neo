import React, { useEffect, useRef } from 'react'
import { LuSearch, LuX } from 'react-icons/lu'

interface InlineSearchButtonProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  value: string
  onChange: (value: string) => void
  placeholder: string
  ariaLabel?: string
  compact?: boolean
}

/** Smooth single-pill expanding search button that avoids layout snap and sibling overlap. */
export function InlineSearchButton({
  open,
  onOpenChange,
  value,
  onChange,
  placeholder,
  ariaLabel,
  compact = false
}: InlineSearchButtonProps): React.JSX.Element {
  const inputRef = useRef<HTMLInputElement>(null)
  const expanded = open || value.length > 0

  useEffect(() => {
    if (
      open &&
      !(window as Window & { __reviewSuppressAutofocus?: boolean }).__reviewSuppressAutofocus
    ) {
      const raf = window.requestAnimationFrame(() => {
        inputRef.current?.focus({ preventScroll: true })
      })
      return () => window.cancelAnimationFrame(raf)
    }
    return undefined
  }, [open])

  const heightClass = compact ? 'h-7' : 'h-8'
  const triggerWidthClass = compact ? 'w-7' : 'w-8'
  const radiusClass = compact ? 'rounded-md' : 'rounded-[10px]'

  return (
    <div
      data-expanded={expanded ? 'true' : 'false'}
      data-compact={compact ? 'true' : 'false'}
      className={`inline-search-pill relative inline-flex ${heightClass} shrink-0 items-center overflow-hidden ${radiusClass} border ${
        expanded
          ? 'border-primary/40 bg-content2/80 text-foreground'
          : 'border-transparent bg-transparent text-default-500 hover:bg-content2/80 hover:text-foreground'
      }`}
    >
      {expanded ? (
        <span
          className={`inline-flex ${compact ? 'w-7 pl-0.5' : 'w-8 pl-0.5'} h-full shrink-0 items-center justify-center text-primary`}
          aria-hidden="true"
        >
          <LuSearch className={compact ? 'size-3' : 'size-3.5'} />
        </span>
      ) : (
        <button
          type="button"
          title={ariaLabel || placeholder}
          aria-label={ariaLabel || placeholder}
          aria-expanded={false}
          data-review-search-open=""
          onClick={() => onOpenChange(true)}
          className={`search-trigger-btn inline-flex ${triggerWidthClass} h-full shrink-0 items-center justify-center text-current focus-visible:outline-none`}
        >
          <LuSearch className={`${compact ? 'size-3.5' : 'size-4'} search-trigger-icon`} />
        </button>
      )}

      <div
        aria-hidden={!expanded}
        className={`inline-search-field flex min-w-0 flex-1 items-center gap-1 pr-1 ${
          expanded ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        <input
          ref={inputRef}
          type="text"
          tabIndex={expanded ? 0 : -1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              onChange('')
              onOpenChange(false)
            }
          }}
          placeholder={placeholder}
          aria-label={ariaLabel || placeholder}
          className="min-w-0 flex-1 bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none"
        />
        <button
          type="button"
          tabIndex={expanded ? 0 : -1}
          data-review-search-clear={expanded ? '' : undefined}
          aria-label={value ? 'Clear search' : 'Close search'}
          onClick={() => {
            if (value) {
              onChange('')
              inputRef.current?.focus({ preventScroll: true })
            } else {
              onOpenChange(false)
            }
          }}
          className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-content3/70 hover:text-foreground active:scale-90 transition-[transform,background-color,color] duration-150 ease-[var(--ease-out)]"
        >
          <LuX className="size-3.5" />
        </button>
      </div>
    </div>
  )
}
