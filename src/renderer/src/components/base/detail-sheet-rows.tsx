import React from 'react'
import { LuCheck } from 'react-icons/lu'

interface DetailSectionProps {
  title: React.ReactNode
  action?: React.ReactNode
  children: React.ReactNode
  className?: string
}

/**
 * Shared section container matching ProxyDetailDialog visual cadence.
 */
export const DetailSection: React.FC<DetailSectionProps> = ({
  title,
  action,
  children,
  className = ''
}) => (
  <div className={`space-y-1.5 border-t border-divider/60 pt-3 ${className}`.trim()}>
    <div className="flex items-center justify-between gap-2 pb-0.5">
      <span className="text-xs font-semibold text-foreground">{title}</span>
      {action}
    </div>
    {children}
  </div>
)

interface DetailRowProps {
  label: React.ReactNode
  value: React.ReactNode
}

/**
 * Shared key/value row matching ProxyDetailDialog density and typography.
 */
export const DetailRow: React.FC<DetailRowProps> = ({ label, value }) => (
  <div className="flex items-center justify-between gap-4 py-1.5 text-xs">
    <span className="text-muted-foreground shrink-0">{label}</span>
    <div className="min-w-0 flex justify-end font-mono text-foreground">
      {typeof value === 'string' || typeof value === 'number' ? (
        <span className="truncate text-right">{value}</span>
      ) : (
        value
      )}
    </div>
  </div>
)

interface DetailCopyButtonProps {
  value: string
  copied?: boolean
  onCopy: () => void
  title?: string
  ariaLabel?: string
}

/**
 * Inline monospace copy trigger with transient check feedback.
 */
export const DetailCopyButton: React.FC<DetailCopyButtonProps> = ({
  value,
  copied = false,
  onCopy,
  title = 'Copy value',
  ariaLabel
}) => (
  <button
    type="button"
    onClick={onCopy}
    title={title}
    aria-label={ariaLabel ?? `Copy ${value}`}
    data-copied={copied ? 'true' : undefined}
    className={`inline-flex items-center gap-1 rounded-md px-1 py-0.5 max-w-full transition-colors hover:bg-content3/60 active:bg-content3 ${
      copied ? 'text-emerald-500' : 'text-foreground'
    }`}
  >
    <span className="truncate">{value}</span>
    {copied && <LuCheck className="size-3 shrink-0 text-emerald-500" />}
  </button>
)
