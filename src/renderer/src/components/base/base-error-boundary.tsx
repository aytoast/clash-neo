import React, { ReactNode, useEffect, useRef, useState } from 'react'
import { ErrorBoundary, FallbackProps } from 'react-error-boundary'
import { useTranslation } from 'react-i18next'
import { LuCheck, LuChevronRight, LuCopy, LuRotateCw, LuTriangleAlert } from 'react-icons/lu'
import { Button } from '@renderer/components/ui/button'

export const ErrorFallback = ({ error, resetErrorBoundary }: FallbackProps): React.ReactElement => {
  const { t } = useTranslation()
  const errorMessage = error instanceof Error ? error.message : String(error || 'Unknown error')
  const errorStack = error instanceof Error ? (error.stack ?? '') : ''
  const [copied, setCopied] = useState(false)
  const [showDetails, setShowDetails] = useState(false)
  const copyTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const handleCopy = (): void => {
    const payload = errorStack ? `${errorMessage}\n\n${errorStack}` : errorMessage
    void navigator.clipboard?.writeText(payload)
    setCopied(true)
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current)
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false)
      copyTimerRef.current = null
    }, 1500)
  }

  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center overflow-y-auto bg-background px-5 py-8 text-foreground">
      <div className="w-full max-w-[340px] space-y-4">
        <div className="flex flex-col items-center space-y-2 text-center">
          <div className="flex size-11 items-center justify-center rounded-2xl bg-danger/10 text-danger">
            <LuTriangleAlert className="size-5" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold tracking-tight text-foreground">
            Something went wrong
          </h2>
          <p className="text-xs leading-relaxed text-default-500">
            The interface encountered an unexpected error and could not finish rendering.
          </p>
        </div>

        <div className="space-y-2 rounded-2xl border border-divider/60 bg-content1 p-3.5 text-left">
          <p className="break-words font-mono text-2xs leading-relaxed text-danger select-text">
            {errorMessage}
          </p>

          {errorStack && (
            <div className="border-t border-divider/50 pt-2">
              <button
                type="button"
                onClick={() => setShowDetails((prev) => !prev)}
                aria-expanded={showDetails}
                className="flex w-full items-center justify-between text-2xs font-medium text-default-500 transition-colors hover:text-foreground"
              >
                <span>Stack trace</span>
                <LuChevronRight
                  className={`size-3.5 transition-transform duration-150 ${showDetails ? 'rotate-90' : ''}`}
                  aria-hidden="true"
                />
              </button>
              {showDetails && (
                <pre className="mt-2 max-h-44 overflow-auto whitespace-pre-wrap break-all rounded-xl bg-content2/70 p-2.5 font-mono text-2xs leading-relaxed text-default-600 select-text">
                  {errorStack}
                </pre>
              )}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <Button size="sm" className="w-full gap-1.5" onClick={() => location.reload()}>
            <LuRotateCw className="size-3.5" aria-hidden="true" />
            <span>{t('common.error.reload', { defaultValue: 'Reload' })}</span>
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button size="sm" variant="outline" onClick={resetErrorBoundary}>
              Try again
            </Button>
            <Button size="sm" variant="outline" className="gap-1.5" onClick={handleCopy}>
              {copied ? (
                <>
                  <LuCheck className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <LuCopy className="size-3.5" />
                  <span>Copy details</span>
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

interface Props {
  children?: ReactNode
}

const BaseErrorBoundary = (props: Props): React.ReactElement => {
  return <ErrorBoundary FallbackComponent={ErrorFallback}>{props.children}</ErrorBoundary>
}

export default BaseErrorBoundary
