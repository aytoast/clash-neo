import { useEffect } from 'react'
import useSWR from 'swr'
import { parse } from 'yaml'
import { useProfileConfig } from '@renderer/hooks/use-profile-config'
import { getProfileStr } from '@renderer/utils/ipc'
import { cleanNodeName } from '@renderer/utils/clean-nodes'
import { mergeAndDedupProfiles } from '@renderer/utils/profile-merge'
import { LEGACY_SIMPLE_PROFILE_ID, LOCAL_PROFILE_ID } from '../../../shared/local-config'

interface ProfileProxiesData {
  proxies: ReturnType<typeof mergeAndDedupProfiles>['proxies']
  nameProviders: Record<string, string[]>
}

/** Load merged profile proxies and map each node name to its source subscription provider(s). */
export function useProfileProxies(): {
  proxies: ReturnType<typeof mergeAndDedupProfiles>['proxies']
  nameProviders: Record<string, string[]>
} {
  const { profileConfig } = useProfileConfig()
  const profileItems = (profileConfig?.items ?? []).filter(
    (item) => item.id !== LOCAL_PROFILE_ID && item.id !== LEGACY_SIMPLE_PROFILE_ID
  )
  const profileIdsKey = profileItems.map((p) => p.id).join(',')

  const { data, mutate } = useSWR<ProfileProxiesData>(
    profileIdsKey ? ['allProfileProxies', profileIdsKey] : null,
    async () => {
      const rawProfiles = await Promise.all(profileItems.map((item) => getProfileStr(item.id)))
      const merged = mergeAndDedupProfiles(rawProfiles, { cleanNames: false })
      const fpProviders = new Map<string, Set<string>>()
      const nameProviders: Record<string, string[]> = {}
      const addProvider = (key: string, label: string): void => {
        if (!key) return
        const existing = nameProviders[key] || []
        if (!existing.includes(label)) nameProviders[key] = [...existing, label]
      }
      rawProfiles.forEach((raw, idx) => {
        const label = profileItems[idx]?.name || profileItems[idx]?.id || 'profile'
        try {
          const doc = parse(raw) as { proxies?: Array<Record<string, unknown>> } | null
          const list = Array.isArray(doc?.proxies) ? doc.proxies : []
          for (const p of list) {
            if (!p || typeof p.name !== 'string') continue
            const fp =
              p.server && p.port
                ? `${String(p.type ?? '')}|${String(p.server)}|${String(p.port)}|${String(p.uuid ?? p.password ?? p.username ?? '')}`
                : `name:${p.name}`
            let fpSet = fpProviders.get(fp)
            if (!fpSet) {
              fpSet = new Set()
              fpProviders.set(fp, fpSet)
            }
            fpSet.add(label)
            addProvider(p.name, label)
            addProvider(cleanNodeName(p.name), label)
          }
        } catch {
          // ignore malformed yaml
        }
      })
      for (const p of merged.proxies) {
        const fp =
          p.server && p.port
            ? `${String(p.type ?? '')}|${String(p.server)}|${String(p.port)}|${String(p.uuid ?? p.password ?? p.username ?? '')}`
            : `name:${p.name}`
        const set = fpProviders.get(fp)
        if (set) {
          for (const label of set) addProvider(String(p.name ?? ''), label)
        }
      }
      return { proxies: merged.proxies, nameProviders }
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
    nameProviders: data?.nameProviders ?? {}
  }
}
