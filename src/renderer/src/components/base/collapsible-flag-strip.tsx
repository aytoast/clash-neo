import React, { useEffect, useRef, useState } from 'react'
import { LuChevronDown, LuChevronUp } from 'react-icons/lu'

interface CollapsibleFlagStripProps {
  children: React.ReactNode
  className?: string
}

const SINGLE_ROW_HEIGHT = 28

const CollapsibleFlagStrip: React.FC<CollapsibleFlagStripProps> = ({
  children,
  className = ''
}) => {
  const listRef = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [hasOverflow, setHasOverflow] = useState(false)

  useEffect(() => {
    const el = listRef.current
    if (!el) return

    const checkOverflow = (): void => {
      setHasOverflow(el.scrollHeight > SINGLE_ROW_HEIGHT + 4)
    }

    checkOverflow()
    const observer = new ResizeObserver(checkOverflow)
    observer.observe(el)
    return () => observer.disconnect()
  }, [children])

  return (
    <div className={`flex items-start gap-2 ${className}`}>
      <div
        ref={listRef}
        className={`flex-1 min-w-0 flex flex-wrap items-center gap-1.5 ${
          !expanded && hasOverflow ? 'max-h-6 overflow-hidden' : ''
        }`}
      >
        {children}
      </div>
      {hasOverflow && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-label={expanded ? 'Collapse flags' : 'Show more flags'}
          onClick={() => setExpanded((prev) => !prev)}
          className="h-6 px-2 inline-flex items-center gap-1 rounded-[6px] border border-divider bg-content1 hover:bg-content2 text-xs font-medium text-foreground-600 hover:text-foreground transition-colors shrink-0"
        >
          <span>{expanded ? 'Less' : 'More'}</span>
          {expanded ? <LuChevronUp className="size-3" /> : <LuChevronDown className="size-3" />}
        </button>
      )}
    </div>
  )
}

export default CollapsibleFlagStrip
