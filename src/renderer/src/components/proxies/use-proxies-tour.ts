import { useCallback, useEffect, useState } from 'react'
import { driver } from 'driver.js'
import type { TFunction } from 'i18next'

const PROXIES_GUIDE_SEEN_KEY = 'clash-neo:proxies-guide-seen'

interface UseProxiesTourParams {
  embedded: boolean
  profileCount: number
  hasImportItem: boolean
  addMenuOpen: boolean
  setAddMenuOpen: (open: boolean) => void
  t: TFunction
}

export function useProxiesTour({
  embedded,
  profileCount,
  hasImportItem,
  addMenuOpen,
  setAddMenuOpen,
  t
}: UseProxiesTourParams): void {
  const [guideDismissed, setGuideDismissed] = useState(() => {
    try {
      return window.localStorage.getItem(PROXIES_GUIDE_SEEN_KEY) === '1'
    } catch {
      return false
    }
  })
  const [guideConfirmed, setGuideConfirmed] = useState(false)

  const dismissGuide = useCallback((): void => {
    try {
      window.localStorage.setItem(PROXIES_GUIDE_SEEN_KEY, '1')
    } catch {
      // Ignore storage errors
    }
    setGuideDismissed(true)
  }, [])

  useEffect(() => {
    if (embedded || profileCount > 0 || hasImportItem || guideDismissed) {
      return
    }
    let disposed = false
    const guide = driver({
      showProgress: false,
      showButtons: ['next', 'previous'],
      allowClose: false,
      animate: false,
      overlayOpacity: 0.45,
      stagePadding: 6,
      stageRadius: 8,
      onDestroyStarted: () => {
        if (!disposed) {
          dismissGuide()
          guide.destroy()
        }
      }
    })

    const timer = window.setTimeout(
      () => {
        if (disposed) return
        try {
          window.localStorage.setItem(PROXIES_GUIDE_SEEN_KEY, '1')
        } catch {
          // Ignore storage errors
        }
        if (!guideConfirmed) {
          guide.highlight({
            popover: {
              title: 'Quick tour',
              description: 'Walk through importing your first source?',
              showButtons: ['previous', 'next'],
              prevBtnText: 'Skip',
              nextBtnText: t('common.next', 'Next'),
              onPrevClick: () => {
                dismissGuide()
                guide.destroy()
              },
              onNextClick: () => {
                setGuideConfirmed(true)
              }
            }
          })
        } else if (addMenuOpen) {
          const menuEl = document.querySelector('[data-tour="sources-import-menu"]')
          if (menuEl) {
            guide.highlight({
              element: '[data-tour="sources-import-menu"]',
              popover: {
                title: 'Choose import method',
                description:
                  'Select URL import for a subscription link, Open file for a local config, or Airport plugin.',
                side: 'left',
                align: 'start',
                showButtons: ['previous', 'next'],
                prevBtnText: 'Skip',
                nextBtnText: t('common.done', 'Done'),
                onPrevClick: () => {
                  dismissGuide()
                  guide.destroy()
                },
                onNextClick: () => {
                  dismissGuide()
                  guide.destroy()
                }
              }
            })
          }
        } else {
          const btnEl = document.querySelector('button.new-profile')
          if (btnEl) {
            guide.highlight({
              element: 'button.new-profile',
              popover: {
                title: 'Import your first source',
                description:
                  'Click + to add a subscription URL, local config file, or Airport plugin.',
                side: 'bottom',
                align: 'end',
                showButtons: ['previous', 'next'],
                prevBtnText: 'Skip',
                nextBtnText: t('common.next', 'Next'),
                onPrevClick: () => {
                  dismissGuide()
                  guide.destroy()
                },
                onNextClick: () => {
                  setAddMenuOpen(true)
                }
              }
            })
          }
        }
      },
      addMenuOpen ? 40 : 60
    )

    return (): void => {
      disposed = true
      window.clearTimeout(timer)
      guide.destroy()
    }
  }, [
    embedded,
    profileCount,
    hasImportItem,
    addMenuOpen,
    guideDismissed,
    guideConfirmed,
    dismissGuide,
    setAddMenuOpen,
    t
  ])
}
