import React, { forwardRef, useImperativeHandle, useRef } from 'react'
import { LuChevronLeft, LuChevronRight } from 'react-icons/lu'

interface BreadcrumbParent {
  parentLabel: string
  onBack: () => void
  mobileOnly?: boolean
}

interface Props {
  title?: React.ReactNode
  leading?: React.ReactNode
  breadcrumb?: BreadcrumbParent
  header?: React.ReactNode
  subheader?: React.ReactNode
  children?: React.ReactNode
  contentClassName?: string
  scrollable?: boolean
}

const BasePage = forwardRef<HTMLDivElement, Props>((props, ref) => {
  const { scrollable = true, contentClassName = '', breadcrumb } = props
  const contentRef = useRef<HTMLDivElement>(null)
  useImperativeHandle(ref, () => {
    return contentRef.current as HTMLDivElement
  })

  return (
    <div
      ref={contentRef}
      className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-background select-none"
    >
      <div className="glass-chrome z-30 w-full shrink-0">
        <div className="page-header page-frame page-gutter flex items-center justify-between gap-2">
          {breadcrumb ? (
            <>
              <nav
                aria-label="Breadcrumb"
                className={`flex min-w-0 flex-1 items-center gap-1 text-xs ${
                  breadcrumb.mobileOnly ? '@[700px]:hidden' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={breadcrumb.onBack}
                  className="app-nodrag inline-flex shrink-0 items-center gap-0.5 rounded-md py-0.5 pr-1 font-medium text-default-500 transition-colors hover:text-foreground"
                >
                  <LuChevronLeft className="size-4 shrink-0" aria-hidden="true" />
                  <span>{breadcrumb.parentLabel}</span>
                </button>
                <LuChevronRight className="size-3.5 shrink-0 text-default-400" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold tracking-[-0.015em] text-foreground">
                  {props.title}
                </span>
              </nav>
              {breadcrumb.mobileOnly && (
                <div className="hidden @[700px]:flex min-w-0 flex-1 items-center gap-2">
                  {props.leading}
                  <div className="min-w-0 flex-1 truncate text-base font-semibold tracking-[-0.02em] text-foreground">
                    {breadcrumb.parentLabel}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex min-w-0 flex-1 items-center gap-2">
              {props.leading}
              <div className="min-w-0 flex-1 truncate text-base font-semibold tracking-[-0.02em] text-foreground">
                {props.title}
              </div>
            </div>
          )}

          {props.header && (
            <div className="page-header-actions flex shrink-0 items-center justify-end gap-1">
              {props.header}
            </div>
          )}
        </div>
        {props.subheader && <div className="page-frame page-gutter pb-1.5">{props.subheader}</div>}
      </div>

      <div
        className={`min-h-0 flex-1 ${
          scrollable ? 'overflow-y-auto custom-scrollbar' : 'flex flex-col overflow-hidden'
        } ${contentClassName}`}
      >
        {props.children}
      </div>
    </div>
  )
})

BasePage.displayName = 'BasePage'
export default BasePage
