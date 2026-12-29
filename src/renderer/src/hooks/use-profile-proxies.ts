import { useEffect } from 'react'
import useSWR from 'swr'
import { useProfileConfig } from '@renderer/hooks/use-profile-config'
import { getProfileStr } from '@renderer/utils/ipc'
import type { ProfileProxiesData } from '@renderer/utils/profile-merge'
import { LEGACY_SIMPLE_PROFILE_ID, LOCAL_PROFILE_ID } from '../../../shared/local-config'

export function useProfileProxies(): ProfileProxiesData {
  const { profileConfig } = useProfileConfig()
  const profileItems = (profileConfig?.items ?? []).filter(
    (item) => item.id !== LOCAL_PROFILE_ID && item.id !== LEGACY_SIMPLE_PROFILE_ID
  )
  const sources = profileItems.map(({ id, name }) => ({ id, label: name || id }))

  const { data, mutate } = useSWR<ProfileProxiesData>(
    sources.length ? ['allProfileProxies', sources] : null,
    async () => {
      const [{ collectProfileProxies }, profiles] = await Promise.all([
        import('@renderer/utils/profile-merge'),
        Promise.all(sources.map(async ({ id, label }) => ({ label, raw: await getProfileStr(id) })))
      ])
      return collectProfileProxies(profiles)
    },
    { revalidateOnFocus: true, focusThrottleInterval: 5000, dedupingInterval: 5000 }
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

  return {
    proxies: data?.proxies ?? [],
    nameProviders: data?.nameProviders ?? Object.create(null)
  }
}
