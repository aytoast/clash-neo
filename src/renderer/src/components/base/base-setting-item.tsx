import React from 'react'
import { Separator } from '@renderer/components/ui/separator'

interface Props {
  title: React.ReactNode
  actions?: React.ReactNode
  children?: React.ReactNode
  divider?: boolean
}

const SettingItem: React.FC<Props> = ({ title, actions, children, divider = false }) => {
  return (
    <>
      <div className="select-text flex min-h-11 w-full flex-wrap items-center justify-between gap-x-3 gap-y-2 py-2.5">
        <div className="flex min-w-0 flex-1 basis-32 flex-wrap items-center gap-x-1.5 gap-y-1">
          <h4 className="min-w-0 text-sm font-medium leading-5 text-foreground break-words">
            {title}
          </h4>
          {actions && (
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1">{actions}</div>
          )}
        </div>
        {children && (
          <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-1.5">
            {children}
          </div>
        )}
      </div>
      {divider && <Separator className="bg-border/60" />}
    </>
  )
}

export default SettingItem
