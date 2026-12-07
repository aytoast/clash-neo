import { useTheme } from '@renderer/hooks/use-theme'
import { MotionConfig } from 'motion/react'
import { Suspense, lazy, useCallback, useEffect, useRef } from 'react'
import { useLocation, useNavigate, useRoutes } from 'react-router-dom'
import routes, { useDeferredRoutePreload } from '@renderer/routes'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import { useProfileConfig } from '@renderer/hooks/use-profile-config'
import { applyTheme, setNativeTheme, setTitleBarOverlay } from '@renderer/utils/ipc'
import { platform } from '@renderer/utils/init'
import { TitleBarOverlayOptions } from 'electron'
import { useTrafficLogger } from '@renderer/hooks/use-traffic-logger'
import { useDnsOverrideAutoDisabledNotice } from '@renderer/hooks/use-dns-override-notice'
import { createTourDriver, getDriver, startTourIfNeeded } from '@renderer/utils/tour'
import { hasPendingPluginFile, subscribePluginFile } from '@renderer/utils/plugin-file-open'
import 'driver.js/dist/driver.css'
import { useTranslation } from 'react-i18next'
import { DEFAULT_ENABLE_TRAFFIC_LOGGER } from '../../shared/appConfig'
import MobileShell from './components/mobile/mobile-shell'
import CommandPalette from './components/base/command-palette'
import { getSiderCardByPath } from './utils/sider'
import { markInitialContentPartReady } from './utils/startup'
import { getReviewVersion, isReviewCurrentVersion } from './review/version'

const ReviewPage = lazy(() => import('./review/ReviewPage'))

export { getDriver }

const FirstContentReady: React.FC = () => {
  const { appConfig } = useAppConfig()
  const location = useLocation()
  const sent = useRef(false)

  useEffect(() => {
    const ready = Boolean(appConfig) && location.pathname !== '/'
    if (!ready || sent.current) return
    sent.current = true
    markInitialContentPartReady('route')
  }, [appConfig, location.pathname])

  return null
}

const App: React.FC = () => {
  const { t, ready } = useTranslation()
  const { appConfig, patchAppConfig } = useAppConfig()
  const { profileConfig } = useProfileConfig()
  const location = useLocation()
  const isReviewRoute = location.pathname.startsWith('/review')
  const hasAppConfig = Boolean(appConfig)
  const hasProfileConfig = Boolean(profileConfig)
  const needsProfileOnboarding =
    !isReviewRoute &&
    !isReviewCurrentVersion() &&
    hasAppConfig &&
    hasProfileConfig &&
    (profileConfig?.items?.length ?? 0) === 0
  const {
    enableTrafficLogger = DEFAULT_ENABLE_TRAFFIC_LOGGER,
    appTheme = 'system',
    customTheme,
    useWindowFrame = false,
    lastSelectedSiderCard = 'proxy',
    rememberSelectedSiderCard = false
  } = appConfig || {}
  useTrafficLogger(enableTrafficLogger)
  useDnsOverrideAutoDisabledNotice()

  useDeferredRoutePreload()
  const { setTheme, systemTheme } = useTheme()
  const navigate = useNavigate()
  const page = useRoutes(routes)

  useEffect(() => {
    const openPluginImport = (): void => {
      navigate('/profiles')
    }
    const unsubscribe = subscribePluginFile(openPluginImport)
    if (hasPendingPluginFile()) openPluginImport()
    return unsubscribe
  }, [navigate])

  const setTitlebar = useCallback((): void => {
    if (!useWindowFrame && platform !== 'darwin') {
      const options = { height: 32 } as TitleBarOverlayOptions
      try {
        options.color = window.getComputedStyle(document.documentElement).backgroundColor
        options.symbolColor = window.getComputedStyle(document.documentElement).color
        setTitleBarOverlay(options)
      } catch {
        // ignore
      }
    }
  }, [useWindowFrame])

  useEffect(() => {
    if (!needsProfileOnboarding) return
    const allowedOnboardingPrefixes = [
      '/dashboard',
      '/proxies',
      '/nodes',
      '/profiles',
      '/substore',
      '/settings',
      '/mihomo',
      '/tun',
      '/dns',
      '/sniffer'
    ]
    const isAllowed = allowedOnboardingPrefixes.some((prefix) =>
      location.pathname.startsWith(prefix)
    )
    if (!isAllowed) {
      navigate('/dashboard', { replace: true })
    }
  }, [needsProfileOnboarding, location.pathname, navigate])

  useEffect(() => {
    if (!hasAppConfig || needsProfileOnboarding) return
    if (!rememberSelectedSiderCard) return
    const currentSiderCard = getSiderCardByPath(location.pathname, location.search)
    if (!currentSiderCard || currentSiderCard === lastSelectedSiderCard) return
    patchAppConfig({ lastSelectedSiderCard: currentSiderCard })
  }, [
    hasAppConfig,
    needsProfileOnboarding,
    rememberSelectedSiderCard,
    lastSelectedSiderCard,
    location.pathname,
    location.search,
    patchAppConfig
  ])

  useEffect(() => {
    if (
      !ready ||
      !hasAppConfig ||
      !hasProfileConfig ||
      needsProfileOnboarding ||
      isReviewRoute ||
      getReviewVersion() !== null
    ) {
      return
    }
    createTourDriver(t, navigate)
    startTourIfNeeded()
  }, [t, ready, navigate, hasAppConfig, hasProfileConfig, needsProfileOnboarding, isReviewRoute])

  useEffect(() => {
    setNativeTheme(appTheme)
    setTheme(appTheme)
    setTitlebar()
  }, [appTheme, systemTheme, setTheme, setTitlebar])

  useEffect(() => {
    applyTheme(customTheme || 'default.css').then(() => {
      setTitlebar()
    })
  }, [customTheme, setTitlebar])

  const isBrowserShim = Boolean(
    (window.electron as { __isBrowserShim?: boolean } | undefined)?.__isBrowserShim
  )
  const isDemoFrame =
    isBrowserShim && new URLSearchParams(window.location.search).get('demoFrame') === '1'

  useEffect(() => {
    if (!isDemoFrame || window.parent === window) return
    try {
      const parentUrl = new URL(window.parent.location.href)
      if (parentUrl.hash !== window.location.hash) {
        parentUrl.hash = window.location.hash
        window.parent.history.replaceState(null, '', parentUrl.toString())
      }
    } catch {
      // ignore cross-origin restrictions if embedded externally
    }
  }, [isDemoFrame, location.pathname, location.search])

  if (isReviewRoute) {
    return (
      <MotionConfig reducedMotion="user">
        <Suspense fallback={null}>
          <ReviewPage />
        </Suspense>
      </MotionConfig>
    )
  }

  const shellContent = (
    <MobileShell>
      <Suspense fallback={<div className="h-full w-full bg-background" />}>
        {page}
        <FirstContentReady />
      </Suspense>
    </MobileShell>
  )

  return (
    <MotionConfig reducedMotion="user">
      <div className="@container relative flex h-screen w-screen flex-col overflow-hidden bg-background text-foreground">
        <CommandPalette />
        {shellContent}
      </div>
    </MotionConfig>
  )
}

export default App
