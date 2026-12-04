import React from 'react'
import { Navigate } from 'react-router-dom'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import { useProfileConfig } from '@renderer/hooks/use-profile-config'
import { getInitialSiderRoute } from '@renderer/utils/sider'
import { isReviewCurrentVersion } from '@renderer/review/version'
import {
  Dashboard,
  ProxiesHub,
  RoutingHub,
  SettingsHub,
  NetworkPageComponent,
  Override,
  Proxies,
  Rules,
  Settings,
  Logs,
  Connections,
  Mihomo,
  Tun,
  Resources,
  DNS,
  Sniffer,
  SubStore
} from './route-pages'

export { useDeferredRoutePreload } from './route-pages'

const HomeRedirect: React.FC = () => {
  const { appConfig } = useAppConfig()
  const { profileConfig } = useProfileConfig()
  if (!appConfig || !profileConfig) return null
  if (!isReviewCurrentVersion() && (profileConfig.items?.length ?? 0) === 0) {
    return <Navigate to="/dashboard" replace />
  }
  return (
    <Navigate
      to={getInitialSiderRoute(
        appConfig.rememberSelectedSiderCard ?? false,
        appConfig.lastSelectedSiderCard
      )}
      replace
    />
  )
}

const routes = [
  {
    path: '/dashboard',
    element: <Dashboard />
  },
  {
    path: '/proxies',
    element: <ProxiesHub />
  },
  {
    path: '/proxies/nodes',
    element: <Proxies />
  },
  {
    path: '/nodes',
    element: <Proxies />
  },
  {
    path: '/profiles',
    element: <Navigate to="/proxies" replace />
  },
  {
    path: '/substore',
    element: <SubStore />
  },
  {
    path: '/routing',
    element: <RoutingHub />
  },
  {
    path: '/rules',
    element: <Rules />
  },
  {
    path: '/override',
    element: <Override />
  },
  {
    path: '/resources',
    element: <Resources />
  },
  {
    path: '/connections',
    element: <Connections />
  },
  {
    path: '/traffic',
    element: <Navigate to="/connections?window=24h" replace />
  },
  {
    path: '/network',
    element: <NetworkPageComponent />
  },
  {
    path: '/logs',
    element: <Logs />
  },
  {
    path: '/settings',
    element: <SettingsHub />
  },
  {
    path: '/settings/general',
    element: <Settings />
  },
  {
    path: '/mihomo',
    element: <Mihomo />
  },
  {
    path: '/tun',
    element: <Tun />
  },
  {
    path: '/dns',
    element: <DNS />
  },
  {
    path: '/sniffer',
    element: <Sniffer />
  },
  {
    path: '/',
    element: <HomeRedirect />
  },
  {
    path: '*',
    element: <HomeRedirect />
  }
]

export default routes
