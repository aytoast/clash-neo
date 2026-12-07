import React, { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@renderer/components/ui/tooltip'
import { useLocation, useNavigate } from 'react-router-dom'
import { useProfileConfig } from '@renderer/hooks/use-profile-config'
import { useProfileProxies } from '@renderer/hooks/use-profile-proxies'
import { useLiveProxyUsage } from '@renderer/hooks/use-live-proxy-usage'
import { useGroups } from '@renderer/hooks/use-groups'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import { resolveFlagCode, stripLeadingFlagEmoji } from '@renderer/utils/clean-nodes'
import { useProxyRuntimeStatus } from '@renderer/hooks/use-proxy-runtime-status'
import { ROUTE_COLORS } from '@renderer/utils/route-colors'
import { markInitialContentPartReady } from '@renderer/utils/startup'
import { isReviewCurrentVersion } from '@renderer/review/version'
import { fetchIPInfo } from '@renderer/utils/ipc'
import {
  formatRouteLabel,
  IP_ENDPOINTS,
  parseIpProvider,
  resolveExitTarget,
  shouldUseDashboardEgress,
  type IPProvider
} from '@renderer/utils/egress'
import { type EgressWhoisDetail } from '@renderer/components/proxies/proxy-detail-dialog'
import { LuActivity, LuCompass, LuHouse, LuLayers, LuSettings } from 'react-icons/lu'

function formatProtocolTag(rawType?: string): string {
  const upper = (rawType || '').trim().toUpperCase()
  if (!upper) return ''
  if (upper === 'SHADOWSOCKS') return 'SS'
  if (upper === 'SHADOWSOCKSR') return 'SSR'
  if (upper === 'HYSTERIA2') return 'Hy2'
  if (upper === 'HYSTERIA') return 'Hysteria'
  if (upper === 'WIREGUARD') return 'WG'
  if (upper === 'VMESS') return 'VMess'
  if (upper === 'VLESS') return 'VLESS'
  if (upper === 'TROJAN') return 'Trojan'
  if (upper === 'TUIC') return 'TUIC'
  if (upper === 'DIRECT') return 'Direct'
  if (upper === 'REJECT') return 'Reject'
  return rawType ? rawType.trim() : ''
}

interface WorkspaceSidebarProps {
  collapsed?: boolean
  hasDegradedProxies?: boolean
}

const WorkspaceSidebar: React.FC<WorkspaceSidebarProps> = ({
  collapsed = false,
  hasDegradedProxies = false
}) => {
  const location = useLocation()
  const navigate = useNavigate()

  const { appConfig } = useAppConfig()
  const { isProxyActive: tunEnabled } = useProxyRuntimeStatus()
  const { groups = [] } = useGroups()
  const { profileConfig } = useProfileConfig()
  const { nameProviders } = useProfileProxies()
  const liveProxyUsage = useLiveProxyUsage()
  const ipProvider = ((appConfig?.networkIPProvider as IPProvider) || 'ip.sb') as IPProvider

  const groupMap = useMemo(() => new Map(groups.map((g) => [g.name, g])), [groups])
  const primaryGroup = useMemo(
    () => groups.find((g) => g.type === 'Selector' && g.name !== 'GLOBAL') ?? groups[0],
    [groups]
  )
  const resolvedExit = useMemo(
    () => resolveExitTarget(groups, groupMap, primaryGroup?.now),
    [groups, groupMap, primaryGroup?.now]
  )
  const leafName = resolvedExit.leafNode?.name || primaryGroup?.now || 'Direct'
  const proxyLabel = formatRouteLabel(leafName)
  const proxyFlagCode = resolveFlagCode(leafName) || resolveFlagCode(proxyLabel)
  const protocolTag = useMemo(() => {
    if (resolvedExit.isBuiltin) return leafName.toUpperCase()
    if (resolvedExit.leafNode?.type) return formatProtocolTag(resolvedExit.leafNode.type)
    for (const grp of groups) {
      const hit = grp.all?.find((item) => item.name === leafName)
      if (hit?.type) return formatProtocolTag(hit.type)
    }
    return ''
  }, [groups, leafName, resolvedExit.isBuiltin, resolvedExit.leafNode?.type])
  const subscriptionSource = useMemo(() => {
    const providerList = leafName ? nameProviders[leafName] : undefined
    if (providerList && providerList.length > 0) return providerList[0]
    const currentId = profileConfig?.current
    const activeItem = profileConfig?.items?.find((item) => item.id === currentId)
    return activeItem?.name || ''
  }, [leafName, nameProviders, profileConfig])

  const [egressInfo, setEgressInfo] = useState<EgressWhoisDetail | null>(null)
  const egressFetchIdRef = useRef(0)

  useEffect(() => {
    if (!tunEnabled || resolvedExit.isBuiltin || !leafName) {
      setEgressInfo(null)
      return
    }
    const fetchId = ++egressFetchIdRef.current
    void fetchIPInfo(IP_ENDPOINTS[ipProvider])
      .then((data) => {
        if (fetchId !== egressFetchIdRef.current) return
        const parsed = parseIpProvider(ipProvider, data as Record<string, unknown>)
        setEgressInfo(shouldUseDashboardEgress(parsed, leafName, true) ? parsed : null)
      })
      .catch(() => {})
  }, [ipProvider, leafName, resolvedExit.isBuiltin, tunEnabled])

  const otherActiveNodes = useMemo(
    () =>
      liveProxyUsage.activeProxyNodes.filter(
        (node) => node.name !== leafName && node.cleanName !== proxyLabel
      ),
    [liveProxyUsage.activeProxyNodes, leafName, proxyLabel]
  )
  const inUseSummary =
    liveProxyUsage.activeProxyNodes.length > 0
      ? `In use: ${liveProxyUsage.activeProxyNodes
          .slice(0, 3)
          .map((n) => `${n.cleanName} (${n.count})`)
          .join(', ')}`
      : ''

  const statusTitle = [
    `Default exit: ${proxyLabel}`,
    protocolTag,
    subscriptionSource,
    egressInfo?.ip || (tunEnabled ? 'Connected' : 'Off'),
    inUseSummary
  ]
    .filter(Boolean)
    .join(' · ')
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
      return (
        location.pathname.startsWith('/proxies') ||
        location.pathname.startsWith('/nodes') ||
        location.pathname.startsWith('/profiles') ||
        location.pathname.startsWith('/substore')
      )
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
        location.pathname.startsWith('/network') ||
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
    hasAlertDot?: boolean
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
            className={`relative shrink-0 text-sm transition-colors duration-150 ${active ? 'text-primary' : 'text-default-400'}`}
          >
            {opts.icon}
            {opts.hasAlertDot && (
              <span
                className="absolute -right-1 -top-0.5 size-1.5 rounded-full bg-danger ring-2 ring-content1"
                aria-label="Node issue detected"
              />
            )}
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
          icon: <LuHouse />,
          label: 'Home'
        })}
        {renderNavRow({
          route: '/proxies',
          icon: <LuLayers />,
          label: 'Proxies',
          tourTarget: 'profiles',
          hasAlertDot: hasDegradedProxies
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
          label: 'Activity',
          disabled: needsProfileOnboarding
        })}
        {renderNavRow({
          route: '/settings',
          icon: <LuSettings />,
          label: 'Settings',
          tourTarget: 'dns'
        })}
      </div>

      {tunEnabled && (
        <div className="shrink-0 border-t border-divider p-2">
          <button
            type="button"
            onClick={() => navigate('/proxies')}
            title={statusTitle}
            aria-label={statusTitle}
            className={`flex w-full flex-col gap-1 rounded-md border border-divider/45 bg-content2/35 px-2 py-1.5 text-left transition-colors hover:bg-content2/70 focus-visible:ring-1 focus-visible:ring-primary ${collapsed ? 'items-center px-1' : ''}`}
          >
            <div
              className={`flex w-full items-center gap-1.5 ${collapsed ? 'justify-center' : ''}`}
            >
              {!collapsed ? (
                <>
                  {proxyFlagCode && (
                    <span
                      className={`fi fi-${proxyFlagCode} rounded-xs text-2xs shrink-0`}
                      aria-hidden="true"
                    />
                  )}
                  <span className="flag-emoji min-w-0 flex-1 truncate text-xs font-medium text-foreground">
                    {proxyFlagCode ? stripLeadingFlagEmoji(proxyLabel) : proxyLabel}
                  </span>
                  {otherActiveNodes.length > 0 && (
                    <span
                      className={`shrink-0 rounded px-1 py-px font-mono text-[10px] leading-none tabular-nums ${ROUTE_COLORS.proxied.badgeClass}`}
                    >
                      +{otherActiveNodes.length}
                    </span>
                  )}
                  {protocolTag && (
                    <span className="shrink-0 rounded bg-content3/80 px-1 py-px font-mono text-[10px] leading-none text-default-600">
                      {protocolTag}
                    </span>
                  )}
                </>
              ) : (
                <span className="font-mono text-[10px] font-semibold text-foreground">
                  {protocolTag || 'VPN'}
                </span>
              )}
            </div>
            {!collapsed && (
              <div className="flex w-full items-center justify-between gap-1 font-mono text-[10px] leading-tight text-default-500">
                {egressInfo?.ip ? (
                  <span className="truncate">{egressInfo.ip}</span>
                ) : !resolvedExit.isBuiltin ? (
                  <span className="skeleton-shimmer h-2.5 w-16 rounded" aria-hidden="true" />
                ) : (
                  <span className="truncate">Direct</span>
                )}
                {subscriptionSource && (
                  <span className="shrink-0 max-w-[68px] truncate text-default-400">
                    {subscriptionSource}
                  </span>
                )}
              </div>
            )}
          </button>
        </div>
      )}
    </div>
  )
}

export default WorkspaceSidebar
