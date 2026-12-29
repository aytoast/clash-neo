import { driver, type Config } from 'driver.js'
import { TFunction } from 'i18next'

let driverInstance: ReturnType<typeof driver> | null = null

export function getDriver(): ReturnType<typeof driver> | null {
  return driverInstance
}

export function createTourDriver(t: TFunction, compact: boolean): void {
  const config: Config = {
    showProgress: true,
    nextBtnText: t('common.next'),
    prevBtnText: t('common.prev'),
    doneBtnText: t('common.done'),
    progressText: '{{current}} / {{total}}',
    overlayOpacity: 0.9,
    disableActiveInteraction: true,
    steps: [
      {
        popover: {
          title: t('guide.welcome.title'),
          description: t('guide.welcome.description')
        }
      },
      ...[
        { route: '/dashboard', title: 'Home', description: t('guide.tabs.home') },
        { route: '/proxies', title: 'Proxies', description: t('guide.tabs.proxies') },
        { route: '/routing', title: 'Routing', description: t('guide.tabs.routing') },
        { route: '/connections', title: 'Activity', description: t('guide.tabs.activity') },
        { route: '/settings', title: 'Settings', description: t('guide.tabs.settings') }
      ].map(({ route, title, description }) => ({
        element: (compact ? 'nav' : 'aside') + ' [data-tour-route="' + route + '"]',
        skipMissingElement: true,
        popover: {
          title,
          description,
          side: compact ? ('top' as const) : ('right' as const),
          align: 'center' as const
        }
      }))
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

export function startTourIfNeeded(): () => void {
  if (window.localStorage.getItem('tourShown') || !driverInstance) return () => {}

  // A profile update can arrive before the import dialog closes.
  const tryStart = (): void => {
    if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return
    observer.disconnect()
    if (!driverInstance || driverInstance.isActive()) return
    window.localStorage.setItem('tourShown', 'true')
    driverInstance.drive()
  }
  const observer = new MutationObserver(tryStart)
  observer.observe(document.body, { childList: true, subtree: true })
  const frame = requestAnimationFrame(tryStart)
  return () => {
    cancelAnimationFrame(frame)
    observer.disconnect()
  }
}
