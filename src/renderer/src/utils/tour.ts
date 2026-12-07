import { driver, type Config } from 'driver.js'
import { TFunction } from 'i18next'
import { NavigateFunction } from 'react-router-dom'

let driverInstance: ReturnType<typeof driver> | null = null

export function getDriver(): ReturnType<typeof driver> | null {
  return driverInstance
}

export function createTourDriver(t: TFunction, navigate: NavigateFunction): void {
  const config: Config = {
    showProgress: true,
    nextBtnText: t('common.next'),
    prevBtnText: t('common.prev'),
    doneBtnText: t('common.done'),
    progressText: '{{current}} / {{total}}',
    overlayOpacity: 0.9,
    steps: [
      {
        element: 'none',
        popover: {
          title: t('guide.welcome.title'),
          description: t('guide.welcome.description'),
          side: 'top',
          align: 'center'
        }
      },
      {
        element: "[data-review-target='sider-nav']",
        popover: {
          title: t('guide.sider.title'),
          description: t('guide.sider.description'),
          side: 'right',
          align: 'center'
        }
      },
      {
        element: 'main',
        popover: {
          title: t('guide.main.title'),
          description: t('guide.main.description'),
          side: 'left',
          align: 'center'
        }
      },
      {
        element: "[data-tour='profiles']",
        popover: {
          title: t('guide.profile.title'),
          description: t('guide.profile.description'),
          side: 'right',
          align: 'start',
          onNextClick: async (): Promise<void> => {
            navigate('/proxies')
            setTimeout(() => {
              driverInstance?.moveNext()
            }, 50)
          }
        }
      },
      {
        element: "[data-tour='tun']",
        popover: {
          title: t('guide.tun.title'),
          description: t('guide.tun.description'),
          side: 'right',
          align: 'start',
          onNextClick: async (): Promise<void> => {
            navigate('/settings?tab=tun')
            setTimeout(() => {
              driverInstance?.moveNext()
            }, 50)
          }
        }
      },
      {
        element: "[data-tour='overrides']",
        popover: {
          title: t('guide.override.title'),
          description: t('guide.override.description'),
          side: 'right',
          align: 'center'
        }
      },
      {
        element: "[data-tour='dns']",
        popover: {
          title: t('guide.dns.title'),
          description: t('guide.dns.description'),
          side: 'right',
          align: 'center',
          onNextClick: async (): Promise<void> => {
            navigate('/proxies')
            setTimeout(() => {
              driverInstance?.moveNext()
            }, 50)
          }
        }
      },
      {
        element: 'none',
        popover: {
          title: t('guide.end.title'),
          description: t('guide.end.description'),
          side: 'top',
          align: 'center',
          onNextClick: async (): Promise<void> => {
            navigate('/dashboard')
            setTimeout(() => {
              driverInstance?.destroy()
            }, 0)
          }
        }
      }
    ]
  }
  if (driverInstance) {
    // Tour text is resolved eagerly; refresh it when the app language changes.
    driverInstance.setConfig(config)
    if (driverInstance.isActive()) {
      driverInstance.drive(driverInstance.getActiveIndex() ?? 0)
    }
  } else {
    driverInstance = driver(config)
  }
}

export function startTourIfNeeded(): void {
  const tourShown = window.localStorage.getItem('tourShown')
  if (!tourShown && driverInstance) {
    window.localStorage.setItem('tourShown', 'true')
    driverInstance.drive()
  }
}
