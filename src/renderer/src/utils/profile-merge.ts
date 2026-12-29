import { parse } from 'yaml'
import { cleanNodeName, isInfoNodeName } from './clean-nodes'

type ProxyRecord = Record<string, unknown> & { name: string }
export interface ProfileProxiesData {
  proxies: ProxyRecord[]
  nameProviders: Record<string, string[]>
}

function fingerprint(proxy: ProxyRecord): string {
  if (!proxy.server || !proxy.port) return 'name:' + proxy.name
  return JSON.stringify([
    String(proxy.type ?? ''),
    String(proxy.server),
    String(proxy.port),
    String(proxy.uuid ?? proxy.password ?? proxy.username ?? '')
  ])
}

/** Read each source once. Keep aliases and provider labels even for duplicate endpoints. */
export function collectProfileProxies(
  profiles: { raw: string; label: string }[]
): ProfileProxiesData {
  const proxies: ProxyRecord[] = []
  const endpoints = new Map<string, string>()
  const usedNames = new Set<string>()
  const suffixes = new Map<string, number>()
  const providers = new Map<string, Set<string>>()
  const addProvider = (name: string, label: string): void => {
    if (!name) return
    const labels = providers.get(name)
    if (labels) labels.add(label)
    else providers.set(name, new Set([label]))
  }

  for (const { raw, label } of profiles) {
    let doc: { proxies?: unknown } | null
    try {
      doc = parse(raw)
    } catch {
      continue
    }
    if (!Array.isArray(doc?.proxies)) continue
    for (const proxy of doc.proxies as ProxyRecord[]) {
      if (typeof proxy?.name !== 'string' || isInfoNodeName(proxy.name)) continue
      const base = proxy.name
      const key = fingerprint(proxy)
      let name = endpoints.get(key)
      if (name === undefined) {
        name = base
        let suffix = suffixes.get(base) ?? 2
        while (usedNames.has(name)) name = base + ' (' + suffix++ + ')'
        suffixes.set(base, suffix)
        usedNames.add(name)
        endpoints.set(key, name)
        proxies.push(name === base ? proxy : { ...proxy, name })
      }
      addProvider(name, label)
      addProvider(base, label)
      addProvider(cleanNodeName(base), label)
    }
  }
  const nameProviders: Record<string, string[]> = Object.create(null)
  for (const [name, labels] of providers) nameProviders[name] = [...labels]
  return { proxies, nameProviders }
}
