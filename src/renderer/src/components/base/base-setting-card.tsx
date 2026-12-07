import React from 'react'
import { cn } from '@renderer/lib/utils'

interface Props {
  title?: string
  actions?: React.ReactNode
  children?: React.ReactNode
  className?: string
}

const SettingCard: React.FC<Props> = ({ title, actions, children, className }) => {
  const hasHeader = Boolean(title || actions)

  return (
    <section className={cn('w-full space-y-1', className)}>
      {hasHeader && (
        <div className="flex items-center justify-between gap-2">
          {title && <h3 className="mobile-section-label truncate">{title}</h3>}
          {actions && <div className="flex shrink-0 items-center gap-1 px-0.5">{actions}</div>}
        </div>
      )}
      <div className="mobile-inset-card overflow-hidden px-3">{children}</div>
    </section>
  )
}

export default SettingCard
