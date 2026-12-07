import { useEffect, useMemo } from 'react'
import useSWR from 'swr'
import { useOverrideConfig } from '@renderer/hooks/use-override-config'
import { useProfileConfig } from '@renderer/hooks/use-profile-config'
import { getProfileStr } from '@renderer/utils/ipc'
import {
  buildUnifiedSources,
  filterProxySources,
  filterRuleSources,
  inspectProfileCapabilities,
  type AppSource,
  type ProfileCapabilities
} from '@renderer/utils/sources'
import { LEGACY_SIMPLE_PROFILE_ID, LOCAL_PROFILE_ID } from '../../../shared/local-config'

export function useSources(): {
  sources: AppSource[]
  proxySources: AppSource[]
  ruleSources: AppSource[]
  profileCapabilities: Record<string, ProfileCapabilities>
  profileRulesMap: Record<string, Set<string>>
  isLoading: boolean
  mutateCapabilities: () => void
} {
  const { profileConfig } = useProfileConfig()
  const { overrideConfig } = useOverrideConfig()

  const profileItems = useMemo(
    () =>
      (profileConfig?.items ?? []).filter(
        (item) => item.id !== LOCAL_PROFILE_ID && item.id !== LEGACY_SIMPLE_PROFILE_ID
      ),
    [profileConfig?.items]
  )
  const overrideItems = useMemo(() => overrideConfig?.items ?? [], [overrideConfig?.items])
  const profileKeyIds = useMemo(
    () => profileItems.map((item) => `${item.id}:${item.updated ?? 0}`).join(','),
    [profileItems]
  )

  const {
    data: profileCapabilities,
    isLoading,
    mutate
  } = useSWR<Record<string, ProfileCapabilities>>(
    profileItems.length > 0 ? ['unifiedSourceCapabilities', profileKeyIds] : null,
    async () => {
      const result: Record<string, ProfileCapabilities> = {}
      await Promise.all(
        profileItems.map(async (item) => {
          try {
            const raw = await getProfileStr(item.id)
            result[item.id] = inspectProfileCapabilities(raw)
          } catch {
            result[item.id] = {
              proxyCount: 0,
              ruleCount: 0,
              providesProxies: true,
              providesRules: true,
              ruleKeys: new Set()
            }
          }
        })
      )
      return result
    },
    { revalidateOnFocus: false, dedupingInterval: 5000 }
  )

  useEffect(() => {
    const refresh = (): void => {
      void mutate()
    }
    const unsubProfile = window.electron.ipcRenderer.on('profileConfigUpdated', refresh)
    const unsubFocused = window.electron.ipcRenderer.on('windowFocused', refresh)
    return () => {
      unsubProfile()
      unsubFocused()
    }
  }, [mutate])

  const sources = useMemo(
    () =>
      buildUnifiedSources({
        profileItems,
        profileCapabilities,
        overrideItems
      }),
    [profileItems, profileCapabilities, overrideItems]
  )

  const proxySources = useMemo(() => filterProxySources(sources), [sources])
  const ruleSources = useMemo(() => filterRuleSources(sources), [sources])

  const profileRulesMap = useMemo(() => {
    const map: Record<string, Set<string>> = {}
    if (!profileCapabilities) return map
    for (const [id, caps] of Object.entries(profileCapabilities)) {
      map[id] = caps.ruleKeys
    }
    return map
  }, [profileCapabilities])

  return {
    sources,
    proxySources,
    ruleSources,
    profileCapabilities: profileCapabilities ?? {},
    profileRulesMap,
    isLoading,
    mutateCapabilities: () => {
      void mutate()
    }
  }
}
