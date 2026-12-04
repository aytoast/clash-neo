import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import UpdaterButton from '@renderer/components/updater/updater-button'
import { toast } from '@renderer/components/base/toast'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import { useGroups } from '@renderer/hooks/use-groups'
import { useProfileConfig } from '@renderer/hooks/use-profile-config'
import { platform } from '@renderer/utils/init'
import { isAlwaysOnTop, setAlwaysOnTop, windowClose, windowMinimize } from '@renderer/utils/ipc'
import { markInitialContentPartReady } from '@renderer/utils/startup'
import {
  LuClock,
  LuCompass,
  LuHouse,
  LuLayers,
  LuMinus,
  LuPin,
  LuSettings,
  LuX
} from 'react-icons/lu'

interface MobileShellProps {
  children: React.ReactNode
}

type MobileTabId = 'home' | 'proxies' | 'routing' | 'activity' | 'settings'

const MOBILE_TABS: ReadonlyArray<{
  id: MobileTabId
  label: string
  route: string
  tourTarget?: string
  icon: React.ComponentType<{ className?: string }>
  matches: (pathname: string) => boolean
}> = [
  {
    id: 'home',
    label: 'Home',
    route: '/dashboard',
    icon: LuHouse,
    matches: (pathname) => pathname === '/' || pathname.startsWith('/dashboard')
  },
  {
    id: 'proxies',
    label: 'Proxies',
    route: '/proxies',
    tourTarget: 'profiles',
    icon: LuLayers,
    matches: (pathname) =>
      pathname.startsWith('/proxies') ||
      pathname.startsWith('/nodes') ||
      pathname.startsWith('/profiles') ||
      pathname.startsWith('/substore')
  },
  {
    id: 'routing',
    label: 'Routing',
    route: '/routing',
    tourTarget: 'overrides',
    icon: LuCompass,
    matches: (pathname) =>
      pathname.startsWith('/routing') ||
      pathname.startsWith('/rules') ||
      pathname.startsWith('/override') ||
      pathname.startsWith('/resources')
  },
  {
    id: 'activity',
    label: 'Activity',
    route: '/connections',
    icon: LuClock,
    matches: (pathname) =>
      pathname.startsWith('/connections') ||
      pathname.startsWith('/traffic') ||
      pathname.startsWith('/network') ||
      pathname.startsWith('/logs')
  },
  {
    id: 'settings',
    label: 'Settings',
    route: '/settings',
    tourTarget: 'dns',
    icon: LuSettings,
    matches: (pathname) =>
      pathname.startsWith('/settings') ||
      pathname.startsWith('/mihomo') ||
      pathname.startsWith('/tun') ||
      pathname.startsWith('/dns') ||
      pathname.startsWith('/sniffer')
  }
]

const MobileShell: React.FC<MobileShellProps> = ({ children }) => {
  const location = useLocation()
  const navigate = useNavigate()
  const { appConfig } = useAppConfig()
  const { profileConfig } = useProfileConfig()
  const { groups = [] } = useGroups()

  const { useWindowFrame = false } = appConfig || {}
  const hasProfiles = (profileConfig?.items?.length ?? 0) > 0
  const isBrowserShim = Boolean(
    (window.electron as { __isBrowserShim?: boolean } | undefined)?.__isBrowserShim
  )
  const showWindowControls = (isBrowserShim || !useWindowFrame) && platform !== 'darwin'

  const [pinned, setPinned] = useState(false)

  useEffect(() => {
    markInitialContentPartReady('sider')
  }, [])

  useEffect(() => {
    void isAlwaysOnTop()
      .then((val) => setPinned(Boolean(val)))
      .catch(() => {})
  }, [])

  const handleTogglePin = useCallback(async (): Promise<void> => {
    const next = !pinned
    setPinned(next)
    try {
      await setAlwaysOnTop(next)
    } catch (e) {
      setPinned(!next)
      toast.error(String(e))
    }
  }, [pinned])

  const groupMap = useMemo(() => new Map(groups.map((g) => [g.name, g])), [groups])

  const hasDegradedLane = useMemo(() => {
    if (!hasProfiles || groups.length === 0) return false
    for (const grp of groups) {
      if (grp.name === 'GLOBAL' || !grp.now) continue
      let current = grp.now
      const visited = new Set<string>()
      while (current && !visited.has(current)) {
        visited.add(current)
        const nested = groupMap.get(current)
        if (nested?.now) {
          current = nested.now
          continue
        }
        const leaf = grp.all?.find((item) => item.name === current && !groupMap.has(item.name))
        if (leaf) {
          const lastDelay = leaf.history?.length ? leaf.history[leaf.history.length - 1].delay : -1
          if (lastDelay === 0 || ('alive' in leaf && leaf.alive === false)) {
            return true
          }
        } else {
          for (const candidateGroup of groups) {
            const found = candidateGroup.all?.find(
              (item) => item.name === current && !groupMap.has(item.name)
            )
            if (found) {
              const lastDelay = found.history?.length
                ? found.history[found.history.length - 1].delay
                : -1
              if (lastDelay === 0 || ('alive' in found && found.alive === false)) {
                return true
              }
              break
            }
          }
        }
        break
      }
    }
    return false
  }, [hasProfiles, groups, groupMap])

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-background text-foreground">
      {/* Compact 32px Top Window Chrome */}
      <header
        className={`app-drag flex h-8 shrink-0 items-center justify-between bg-background px-4 select-none ${
          !useWindowFrame && platform === 'darwin' ? 'pl-16' : ''
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="app-nodrag truncate text-2xs font-semibold tracking-tight text-foreground/85 hover:text-foreground"
          >
            Clash Neo
          </button>
          <div className="app-nodrag flex items-center">
            <UpdaterButton />
          </div>
        </div>

        <div className="app-nodrag flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            title={pinned ? 'Unpin window' : 'Always on top'}
            aria-label={pinned ? 'Unpin window' : 'Always on top'}
            aria-pressed={pinned}
            onClick={() => void handleTogglePin()}
            className={`inline-flex size-6 items-center justify-center rounded-lg transition-colors ${
              pinned
                ? 'bg-primary/15 text-primary'
                : 'text-default-500 hover:bg-content2/70 hover:text-foreground'
            }`}
          >
            <LuPin className="size-3.5" />
          </button>

          {showWindowControls && (
            <>
              <div className="mx-1 h-3.5 w-px bg-divider/40" />
              <button
                type="button"
                title="Minimize"
                aria-label="Minimize"
                onClick={() => void windowMinimize()}
                className="inline-flex size-6 items-center justify-center rounded-lg text-default-500 transition-colors hover:bg-content2/70 hover:text-foreground"
              >
                <LuMinus className="size-3.5" />
              </button>
              <button
                type="button"
                title="Close"
                aria-label="Close"
                onClick={() => void windowClose()}
                className="inline-flex size-6 items-center justify-center rounded-lg text-default-500 transition-colors hover:bg-danger hover:text-white"
              >
                <LuX className="size-3.5" />
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
        {children}
      </main>

      {/* Bottom 5-Tab Translucent Navigation Bar */}
      <nav
        aria-label="Primary navigation"
        data-review-target="sider-nav"
        className="glass-chrome grid h-14 shrink-0 grid-cols-5 border-t border-divider/35 px-2 select-none"
      >
        {MOBILE_TABS.map((tab) => {
          const Icon = tab.icon
          const active = tab.matches(location.pathname)
          const showExceptionDot = tab.id === 'proxies' && hasDegradedLane
          return (
            <button
              key={tab.id}
              type="button"
              data-tour={tab.tourTarget}
              aria-current={active ? 'page' : undefined}
              onClick={() => navigate(tab.route)}
              className={`group relative my-1 flex flex-col items-center justify-center gap-0.5 rounded-xl transition-[color,background-color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.94] ${
                active
                  ? 'bg-primary/10 text-primary'
                  : 'text-default-500 hover:bg-content2/50 hover:text-foreground'
              }`}
            >
              <span className="relative inline-flex items-center justify-center">
                <Icon className="size-[17px]" />
                {showExceptionDot && (
                  <span
                    className="absolute -right-1 -top-0.5 size-1.5 rounded-full bg-danger ring-2 ring-background"
                    aria-label="Node issue detected"
                  />
                )}
              </span>
              <span
                className={`text-2xs leading-none tracking-tight ${
                  active ? 'font-semibold' : 'font-medium'
                }`}
              >
                {tab.label}
              </span>
            </button>
          )
        })}
      </nav>

      {/* Sheet Portal Container confined within mobile frame */}
      <div id="mobile-sheet-portal" className="pointer-events-none absolute inset-0 z-50" />
    </div>
  )
}

export default MobileShell
