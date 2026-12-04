import React, { useEffect } from 'react'
import { motion } from 'motion/react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@renderer/components/ui/tooltip'
import { useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useProfileConfig } from '@renderer/hooks/use-profile-config'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import { useControledMihomoConfig } from '@renderer/hooks/use-controled-mihomo-config'
import { markInitialContentPartReady } from '@renderer/utils/startup'
import { isReviewCurrentVersion } from '@renderer/review/version'
import { LuActivity, LuCompass, LuLayoutDashboard, LuLayers, LuSettings } from 'react-icons/lu'

interface WorkspaceSidebarProps {
  collapsed?: boolean
}

const WorkspaceSidebar: React.FC<WorkspaceSidebarProps> = ({ collapsed = false }) => {
  const { t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()

  const { appConfig } = useAppConfig()
  const { controledMihomoConfig } = useControledMihomoConfig()
  const tunEnabled = controledMihomoConfig?.tun?.enable ?? false
  const status = tunEnabled ? 'VPN connected' : 'VPN off'
  const { profileConfig } = useProfileConfig()
  const needsProfileOnboarding =
    !isReviewCurrentVersion() &&
    Boolean(appConfig) &&
    Boolean(profileConfig) &&
    (profileConfig?.items?.length ?? 0) === 0
  useEffect(() => {
    markInitialContentPartReady('sider')
  }, [])

  const isRouteActive = (route: string): boolean => {
    if (route === '/dashboard') {
      return location.pathname === '/' || location.pathname.startsWith('/dashboard')
    }
    if (route === '/proxies') {
      return location.pathname.startsWith('/proxies') || location.pathname.startsWith('/nodes')
    }
    if (route === '/profiles') {
      return location.pathname.startsWith('/profiles') || location.pathname.startsWith('/substore')
    }
    if (route === '/routing') {
      return (
        location.pathname.startsWith('/routing') ||
        location.pathname.startsWith('/rules') ||
        location.pathname.startsWith('/override') ||
        location.pathname.startsWith('/resources')
      )
    }
    if (route === '/connections') {
      return (
        location.pathname.startsWith('/connections') ||
        location.pathname.startsWith('/traffic') ||
        location.pathname.startsWith('/logs')
      )
    }
    if (route === '/settings') {
      return (
        location.pathname.startsWith('/settings') ||
        location.pathname.startsWith('/mihomo') ||
        location.pathname.startsWith('/tun') ||
        location.pathname.startsWith('/dns') ||
        location.pathname.startsWith('/sniffer')
      )
    }
    return location.pathname.startsWith(route)
  }

  const renderNavRow = (opts: {
    route: string
    icon: React.ReactNode
    label: string
    tourTarget?: string
    disabled?: boolean
  }): React.JSX.Element => {
    const active = !opts.disabled && isRouteActive(opts.route)
    const row = (
      <div
        role="button"
        aria-label={opts.label}
        aria-current={active ? 'page' : undefined}
        tabIndex={opts.disabled ? -1 : 0}
        aria-disabled={opts.disabled ? true : undefined}
        data-tour={opts.tourTarget}
        key={opts.route}
        onClick={() => {
          if (!opts.disabled) navigate(opts.route)
        }}
        onKeyDown={(e) => {
          if (!opts.disabled && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault()
            navigate(opts.route)
          }
        }}
        className={`relative w-full text-left group flex items-center ${
          collapsed ? 'justify-center px-1.5 py-2' : 'justify-between gap-2 px-2.5 py-1.5'
        } rounded-md transition-[color,opacity,background-color] duration-150 outline-none focus-visible:ring-1 focus-visible:ring-primary ${
          opts.disabled
            ? 'text-default-400/60 opacity-30 cursor-not-allowed'
            : active
              ? 'text-foreground font-medium opacity-100 cursor-pointer'
              : 'text-default-600 opacity-75 hover:opacity-100 hover:bg-content2/60 hover:text-foreground font-normal cursor-pointer'
        }`}
      >
        {active && (
          <motion.span
            layoutId={collapsed ? 'sider-active-bg-collapsed' : 'sider-active-bg'}
            transition={{ type: 'spring', duration: 0.28, bounce: 0.12 }}
            className="absolute inset-0 rounded-md bg-content2 -z-0"
          />
        )}
        <div
          className={`relative z-10 flex items-center ${collapsed ? 'justify-center' : 'gap-2 min-w-0'}`}
        >
          <span
            className={`shrink-0 text-sm transition-colors duration-150 ${active ? 'text-primary' : 'text-default-400'}`}
          >
            {opts.icon}
          </span>
          {!collapsed && <span className="text-xs truncate tracking-tight">{opts.label}</span>}
        </div>
      </div>
    )

    if (collapsed || opts.disabled) {
      return (
        <Tooltip key={opts.route}>
          <TooltipTrigger asChild>{row}</TooltipTrigger>
          <TooltipContent side="right">
            {opts.disabled ? `${opts.label} · Import a profile first` : opts.label}
          </TooltipContent>
        </Tooltip>
      )
    }

    return row
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 justify-between select-none bg-content1">
      {/* Navigation Pillar List */}
      <div
        data-review-target="sider-nav"
        className="flex-1 overflow-y-auto px-2 py-2 space-y-0.5 no-scrollbar"
      >
        {renderNavRow({
          route: '/dashboard',
          icon: <LuLayoutDashboard />,
          label: 'Home'
        })}
        {renderNavRow({
          route: '/proxies',
          icon: <LuLayers />,
          label: 'Proxies',
          tourTarget: 'profiles'
        })}
        {renderNavRow({
          route: '/routing',
          icon: <LuCompass />,
          label: 'Routing',
          tourTarget: 'overrides',
          disabled: needsProfileOnboarding
        })}
        {renderNavRow({
          route: '/connections',
          icon: <LuActivity />,
          label: t('connections.title'),
          disabled: needsProfileOnboarding
        })}
        {renderNavRow({
          route: '/settings',
          icon: <LuSettings />,
          label: 'Settings',
          tourTarget: 'dns'
        })}
      </div>

      <div className="shrink-0 border-t border-divider p-2">
        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          title={status}
          aria-label={status}
          className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-default-600 hover:bg-content2 focus-visible:ring-1 focus-visible:ring-primary ${collapsed ? 'justify-center' : ''}`}
        >
          <span
            aria-hidden="true"
            className={`size-2 shrink-0 rounded-full ${tunEnabled ? 'bg-emerald-500' : 'bg-default-400'}`}
          />
          {!collapsed && status}
        </button>
      </div>
    </div>
  )
}

export default WorkspaceSidebar
