import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import { HeroUIProvider } from '@heroui/react'
import { ThemeProvider } from '@renderer/hooks/use-theme'
import { init, platform } from '@renderer/utils/init'
import '@renderer/assets/main.css'
import 'flag-icons/css/flag-icons.min.css'
import App from '@renderer/App'
import PreviewStage from './components/base/preview-stage'
import BaseErrorBoundary from './components/base/base-error-boundary'
import { getReviewVersion } from './review/version'
import { TooltipProvider } from './components/ui/tooltip'
import { openDevTools, quitApp } from './utils/ipc'
import { AppConfigProvider } from './hooks/use-app-config'
import { ControledMihomoConfigProvider } from './hooks/use-controled-mihomo-config'
import { OverrideConfigProvider } from './hooks/use-override-config'
import { ProfileConfigProvider } from './hooks/use-profile-config'
import { PluginConfigProvider } from './hooks/use-plugin-config'
import { RulesProvider } from './hooks/use-rules'
import { GroupsProvider } from './hooks/use-groups'
import { ToastProvider } from './components/base/toast'
import './i18n'

let F12Count = 0

if (!window.location.hash) {
  window.history.replaceState(null, '', '#/')
}

export async function mountApp(): Promise<void> {
  await init()

  document.addEventListener('contextmenu', (e) => {
    const target = e.target as HTMLElement | null
    if (
      target?.tagName === 'INPUT' ||
      target?.tagName === 'TEXTAREA' ||
      target?.isContentEditable
    ) {
      return
    }
    e.preventDefault()
  })

  document.addEventListener('keydown', (e) => {
    if (platform !== 'darwin' && e.ctrlKey && e.key === 'q') {
      e.preventDefault()
      quitApp()
    }
    if (platform === 'darwin' && e.metaKey && e.key === 'q') {
      e.preventDefault()
      quitApp()
    }
    if (e.key === 'F12') {
      e.preventDefault()
      F12Count++
      if (F12Count >= 5) {
        openDevTools()
        F12Count = 0
      }
    }
  })

  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return
    const target = e.target as HTMLElement | null
    if (
      target?.tagName === 'INPUT' ||
      target?.tagName === 'TEXTAREA' ||
      target?.tagName === 'SELECT' ||
      target?.isContentEditable
    ) {
      return
    }
    if (
      document.querySelector(
        '[role="dialog"], [aria-modal="true"], [data-radix-popper-content-wrapper], [data-slot="popover"], [role="menu"]'
      )
    ) {
      return
    }
    e.preventDefault()
    window.close()
  })

  const isBrowserShim = Boolean(
    (window.electron as { __isBrowserShim?: boolean } | undefined)?.__isBrowserShim
  )
  const isDemoFrame = new URLSearchParams(window.location.search).get('demoFrame') === '1'
  const isReviewMode = getReviewVersion() !== null || window.location.hash.startsWith('#/review')
  const showPreviewStage = isBrowserShim && !isDemoFrame && !isReviewMode

  ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    showPreviewStage ? (
      <React.StrictMode>
        <PreviewStage showToggle={import.meta.env.DEV} />
      </React.StrictMode>
    ) : (
      <React.StrictMode>
        <HeroUIProvider>
          <ThemeProvider defaultTheme="dark">
            <BaseErrorBoundary>
              <HashRouter>
                <AppConfigProvider>
                  <ControledMihomoConfigProvider>
                    <ProfileConfigProvider>
                      <PluginConfigProvider>
                        <OverrideConfigProvider>
                          <GroupsProvider>
                            <RulesProvider>
                              <ToastProvider>
                                <TooltipProvider>
                                  <App />
                                </TooltipProvider>
                              </ToastProvider>
                            </RulesProvider>
                          </GroupsProvider>
                        </OverrideConfigProvider>
                      </PluginConfigProvider>
                    </ProfileConfigProvider>
                  </ControledMihomoConfigProvider>
                </AppConfigProvider>
              </HashRouter>
            </BaseErrorBoundary>
          </ThemeProvider>
        </HeroUIProvider>
      </React.StrictMode>
    )
  )
}
