import { useEffect } from 'react'
import useSWR from 'swr'
import { useControledMihomoConfig } from '@renderer/hooks/use-controled-mihomo-config'
import { useGroups } from '@renderer/hooks/use-groups'
import { getProxyRuntimeStatus, type ProxyRuntimeStatus } from '@renderer/utils/ipc'

export interface ResolvedProxyRuntimeStatus {
  coreRunning: boolean
  tunActive: boolean
  sysProxyActive: boolean
  isProxyActive: boolean
  mode: string
  errorCode: string | null
  errorDetail: string | null
  statusError: string | null
  mutate: () => Promise<ProxyRuntimeStatus | null | undefined>
}

export function useProxyRuntimeStatus(): ResolvedProxyRuntimeStatus {
  const { controledMihomoConfig } = useControledMihomoConfig()
  const { groups = [] } = useGroups()

  const { data: runtime, mutate } = useSWR<ProxyRuntimeStatus | null>(
    'getProxyRuntimeStatus',
    getProxyRuntimeStatus,
    {
      refreshInterval: 4000,
      dedupingInterval: 1500,
      revalidateOnFocus: true,
      shouldRetryOnError: false
    }
  )

  useEffect(() => {
    const refresh = (): void => {
      void mutate()
    }
    const unsubs = [
      window.electron.ipcRenderer.on('core-started', refresh),
      window.electron.ipcRenderer.on('core-error', refresh),
      window.electron.ipcRenderer.on('controledMihomoConfigUpdated', refresh),
      window.electron.ipcRenderer.on('groupsUpdated', refresh),
      window.electron.ipcRenderer.on('windowFocused', refresh)
    ]
    return () => {
      unsubs.forEach((u) => u())
    }
  }, [mutate])

  if (runtime && typeof runtime.coreRunning === 'boolean') {
    const mode = runtime.mode || controledMihomoConfig?.mode || 'rule'
    const tunActive = runtime.coreRunning && runtime.tunActive
    const sysProxyActive = runtime.coreRunning && runtime.sysProxyActive
    const isProxyActive = runtime.coreRunning && (tunActive || sysProxyActive) && mode !== 'direct'
    const errorCode = runtime.errorCode ?? null
    const errorDetail =
      runtime.errorDetail ??
      runtime.coreError ??
      (runtime.tunConfigured && !tunActive ? runtime.tunError : null) ??
      null
    return {
      coreRunning: runtime.coreRunning,
      tunActive,
      sysProxyActive,
      isProxyActive,
      mode,
      errorCode,
      errorDetail,
      statusError: errorDetail,
      mutate
    }
  }

  const mode = controledMihomoConfig?.mode || 'rule'
  const coreRunning = groups.length > 0
  const tunActive = coreRunning && Boolean(controledMihomoConfig?.tun?.enable)
  const isProxyActive = tunActive && mode !== 'direct'
  return {
    coreRunning,
    tunActive,
    sysProxyActive: false,
    isProxyActive,
    mode,
    errorCode: !coreRunning && controledMihomoConfig?.tun?.enable ? 'CORE_NOT_RUNNING' : null,
    errorDetail:
      !coreRunning && controledMihomoConfig?.tun?.enable ? 'Mihomo core is not running' : null,
    statusError: null,
    mutate
  }
}
