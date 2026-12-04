import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { computeIpapiHealth, type ProxyHealthInfo } from '../../shared/proxy-health'
import { getAppConfig } from '../config/app'
import { getProfile, getProfileConfig } from '../config/profile'
import { dataDir, mihomoCorePath } from '../utils/dirs'
import { atomicWriteFile } from '../utils/safeFile'
import { probeProxyJson } from './proxy-exit-probe'
import { getCatalogProbeTargets, getUnifiedProxyCatalog } from './source-catalog'

const CACHE_TTL_MS = 24 * 60 * 60 * 1000
let healthCache: Record<string, ProxyHealthInfo> | null = null
const inflightProbes = new Map<string, Promise<ProxyHealthInfo>>()

function cacheFilePath(): string {
  return path.join(dataDir(), 'proxy-health.json')
}

async function loadCache(): Promise<Record<string, ProxyHealthInfo>> {
  if (healthCache) return healthCache
  const file = cacheFilePath()
  if (!existsSync(file)) {
    healthCache = {}
    return healthCache
  }
  try {
    const raw = await readFile(file, 'utf8')
    const parsed = JSON.parse(raw) as unknown
    healthCache =
      parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, ProxyHealthInfo>)
        : {}
  } catch {
    healthCache = {}
  }
  return healthCache
}

async function saveCache(cache: Record<string, ProxyHealthInfo>): Promise<void> {
  await atomicWriteFile(cacheFilePath(), JSON.stringify(cache, null, 2))
}

async function findProxyDefinition(
  proxyName: string
): Promise<{ proxy: Record<string, unknown>; dependencies?: Record<string, unknown>[] } | null> {
  const { current } = await getProfileConfig()
  if (current) {
    try {
      const profile = (await getProfile(current)) as unknown as Record<string, unknown> | undefined
      const proxies = Array.isArray(profile?.proxies)
        ? (profile.proxies as Record<string, unknown>[])
        : []
      const directMatch = proxies.find(
        (p) => p && typeof p.name === 'string' && p.name === proxyName
      )
      if (directMatch) {
        return { proxy: directMatch, dependencies: proxies }
      }
    } catch {
      // fall through to unified catalog
    }
  }

  try {
    const catalog = await getUnifiedProxyCatalog()
    const match = catalog.proxies.find((p) => p.name === proxyName)
    if (match) {
      const targets = await getCatalogProbeTargets([match.id])
      if (targets[0]) {
        return { proxy: targets[0].definition, dependencies: targets[0].dependencies }
      }
    }
  } catch {
    // ignore
  }
  return null
}

/** Return cached IP health probe results keyed by proxy name. */
export async function getProxyHealth(): Promise<Record<string, ProxyHealthInfo>> {
  const cache = await loadCache()
  return { ...cache }
}

/** Probe a proxy node through an isolated mihomo tunnel against ipapi.is. */
export async function probeProxyHealth(proxyName: string): Promise<ProxyHealthInfo> {
  const cache = await loadCache()
  const existing = cache[proxyName]
  if (existing && Date.now() - existing.checkedAt < CACHE_TTL_MS) {
    return existing
  }

  const inflight = inflightProbes.get(proxyName)
  if (inflight) return inflight

  const run = (async (): Promise<ProxyHealthInfo> => {
    const target = await findProxyDefinition(proxyName)
    if (!target) {
      throw new Error(`Proxy "${proxyName}" definition not found in active profile`)
    }
    const { core = 'mihomo' } = await getAppConfig()
    const raw = await probeProxyJson({
      executable: mihomoCorePath(core),
      proxy: target.proxy,
      dependencies: target.dependencies,
      endpoint: 'https://api.ipapi.is/',
      timeoutMs: 15000
    })
    const info = computeIpapiHealth(raw)
    cache[proxyName] = info
    await saveCache(cache).catch(() => {})
    return info
  })()

  inflightProbes.set(proxyName, run)
  try {
    return await run
  } finally {
    inflightProbes.delete(proxyName)
  }
}
