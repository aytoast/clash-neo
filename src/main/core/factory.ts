import { copyFile, mkdir, readFile, stat } from 'fs/promises'
import vm from 'vm'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import path from 'path'
import { isIP } from 'net'
import {
  getControledMihomoConfig,
  getProfileConfig,
  getProfile,
  getProfileItem,
  getOverride,
  getOverrideItem,
  getOverrideConfig,
  getAppConfig
} from '../config'
import {
  dataDir,
  mihomoProfileWorkDir,
  mihomoWorkConfigPath,
  mihomoWorkDir,
  overridePath,
  rulePath
} from '../utils/dirs'
import { parse, stringify } from '../utils/yaml'
import { deepMerge } from '../utils/merge'
import { createLogger } from '../utils/logger'
import { decryptAgeContent } from '../utils/age'
import {
  CAPTIVE_PORTAL_DOMAINS,
  DEFAULT_CONTROL_DNS,
  DEFAULT_CONTROL_SNIFF
} from '../../shared/appConfig'
import { atomicWriteFile } from '../utils/safeFile'
import { compileLocalRuntime } from '../local/service'
import { isLocalProfile } from '../../shared/local-config'
import { inferCountryFromName } from '../../shared/proxy-tags'
import { profileWritten } from './applied-profile'
import { evaluateDnsOverrideGuard, type DnsOverrideGuardResult } from './dnsOverrideGuard'
import { selectPrimaryProxyTarget } from './routingRules'

const factoryLogger = createLogger('Factory')
const SMART_OVERRIDE_ID = 'smart-core-override'

let runtimeConfigStr: string = ''
let runtimeConfig: IMihomoConfig = {} as IMihomoConfig

interface GenerateProfileOptions {
  profileId?: string
  baseProfile?: IMihomoConfig
  ageSecretKey?: string
  profileOverrideIds?: string[]
  // 调用方已读取的全局 override id 集合：给出时不再自行读取，生成所用的集合与调用方记录的完全一致
  //（插件订阅校验用它把"参与校验的集合"绑定到校验本身）
  globalOverrideIds?: string[]
  outputPath?: string
  updateRuntimeConfig?: boolean
}

export interface GenerateProfileResult {
  profileId: string | undefined
  runtimeProfile: Record<string, unknown>
  writeVersion: number
  // 随本次配置成功应用后同步。
  dnsGuard: DnsOverrideGuardResult
}

export async function globalOverrideIdsNow(): Promise<string[]> {
  const { items = [] } = (await getOverrideConfig()) || {}
  return items.filter((item) => item.global).map((item) => item.id)
}

// 辅助函数：处理带偏移量的规则
function processRulesWithOffset(ruleStrings: string[], currentRules: string[], isAppend = false) {
  const normalRules: string[] = []
  const rules = [...currentRules]

  ruleStrings.forEach((ruleStr) => {
    const parts = ruleStr.split(',')
    const firstPartIsNumber =
      !isNaN(Number(parts[0])) && parts[0].trim() !== '' && parts.length >= 3

    if (firstPartIsNumber) {
      const offset = parseInt(parts[0])
      const rule = parts.slice(1).join(',')

      if (isAppend) {
        // 后置规则的插入位置计算
        const insertPosition = Math.max(0, rules.length - Math.min(offset, rules.length))
        rules.splice(insertPosition, 0, rule)
      } else {
        // 前置规则的插入位置计算
        const insertPosition = Math.min(offset, rules.length)
        rules.splice(insertPosition, 0, rule)
      }
    } else {
      normalRules.push(ruleStr)
    }
  })

  return { normalRules, insertRules: rules }
}

/**
 * 确保在启用特定条件（如 Smart 覆写）且启用了 TUN 模式时，将代理服务器的 IP 地址添加到路由排除列表中，以避免路由回环。
 * 该函数会遍历配置中的所有代理节点，提取出服务器的 IP 地址（支持 IPv4/IPv6），并将其转换为对应的 CIDR 格式（IPv4: /32, IPv6: /128）。
 *
 * @param profile 当前的 Mihomo 配置对象
 * @param enabled 是否需要执行排除逻辑（通常为是否启用了 Smart 核心覆写）
 * @returns 此次新添加到排除列表中的网段/IP 数组
 */
function ensureSmartProxyServerTunExclude(profile: IMihomoConfig, enabled: boolean): string[] {
  if (!enabled || profile.tun?.enable !== true || !Array.isArray(profile.proxies)) return []

  const routeExcludeAddress = Array.isArray(profile.tun['route-exclude-address'])
    ? [...profile.tun['route-exclude-address']]
    : []
  profile.tun['route-exclude-address'] = routeExcludeAddress

  const existing = new Set(routeExcludeAddress.map((address) => address.trim().toLowerCase()))
  const added: string[] = []

  for (const proxy of profile.proxies as unknown[]) {
    if (!proxy || typeof proxy !== 'object') continue

    const server = (proxy as Record<string, unknown>).server
    if (typeof server !== 'string' && typeof server !== 'number') continue

    const host = String(server)
      .trim()
      .replace(/^\[(.*)\]$/, '$1')
      .toLowerCase()
    const ipVersion = isIP(host)
    if (!ipVersion) continue

    const cidr = ipVersion === 4 ? `${host}/32` : `${host}/128`
    if (existing.has(host) || existing.has(cidr)) continue

    routeExcludeAddress.push(cidr)
    existing.add(cidr)
    added.push(cidr)
  }

  return added
}

function ensureCaptivePortalSafeDns(profile: IMihomoConfig): void {
  if (profile.tun?.enable !== true || profile.dns?.enable !== true) return

  const dns = profile.dns as unknown as Record<string, unknown>
  const existingFilter = Array.isArray(dns['fake-ip-filter'])
    ? (dns['fake-ip-filter'] as unknown[]).filter((x): x is string => typeof x === 'string')
    : []
  const filterSet = new Set(existingFilter.map((entry) => entry.trim().toLowerCase()))
  const nextFilter = [...existingFilter]
  for (const domain of CAPTIVE_PORTAL_DOMAINS) {
    if (!filterSet.has(domain.toLowerCase())) {
      nextFilter.push(domain)
      filterSet.add(domain.toLowerCase())
    }
  }
  dns['fake-ip-filter'] = nextFilter

  const existingDirectDns = Array.isArray(dns['direct-nameserver'])
    ? (dns['direct-nameserver'] as unknown[]).filter((x): x is string => typeof x === 'string')
    : []
  if (existingDirectDns.length === 0) {
    dns['direct-nameserver'] = ['system']
  }

  const rawPolicy = dns['nameserver-policy']
  const nextPolicy: Record<string, unknown> =
    rawPolicy && typeof rawPolicy === 'object' && !Array.isArray(rawPolicy)
      ? { ...(rawPolicy as Record<string, unknown>) }
      : {}
  for (const domain of CAPTIVE_PORTAL_DOMAINS) {
    if (!(domain in nextPolicy)) {
      nextPolicy[domain] = 'system'
    }
  }
  dns['nameserver-policy'] = nextPolicy
}

export async function generateProfile(
  pendingControledMihomoConfig?: Partial<IMihomoConfig>,
  options: GenerateProfileOptions = {}
): Promise<GenerateProfileResult> {
  // 第一阶段：并行读取互不依赖的配置（强制重读 profileConfig 完成后再进入第二阶段，保证缓存一致）。
  const [profileConfig, appConfig] = await Promise.all([getProfileConfig(true), getAppConfig()])
  const { current } = profileConfig
  const profileId = options.profileId ?? current
  // 第二阶段：仅依赖 profileId 的读取并行执行。
  const [currentProfileItem, overrideIds, fetchedControledMihomoConfig] = await Promise.all([
    getProfileItem(profileId),
    getOrderedOverrideIds(profileId, options.profileOverrideIds, options.globalOverrideIds),
    getControledMihomoConfig()
  ])
  const local = isLocalProfile(currentProfileItem)
  let baseProfile: IMihomoConfig
  if (local) {
    const result = await compileLocalRuntime()
    if (result.errors.length > 0) {
      throw new Error(`配置无效：\n${result.errors.join('\n')}`)
    }
    baseProfile = parse(result.yaml) as IMihomoConfig
  } else {
    baseProfile = options.baseProfile ?? (await getProfile(profileId))
  }
  const ageSecretKey = options.ageSecretKey ?? currentProfileItem?.ageSecretKey ?? ''
  let controledMihomoConfig = pendingControledMihomoConfig ?? fetchedControledMihomoConfig
  const {
    diffWorkDir: diffWorkDirSetting = false,
    controlDns: controlDnsSetting = DEFAULT_CONTROL_DNS,
    disableDnsOverrideGuard = false,
    controlSniff = DEFAULT_CONTROL_SNIFF,
    useNameserverPolicy
  } = appConfig
  const diffWorkDir = local ? false : diffWorkDirSetting
  // DNS 保护先于覆写和脚本处理，开关在内核应用成功后同步。本地配置的 DNS 由其模块自持，不参与保护。
  const dnsGuard = local
    ? { controlDns: false, autoDisabled: false, fingerprint: null, request: null }
    : evaluateDnsOverrideGuard(
        profileId ?? 'default',
        baseProfile,
        controlDnsSetting,
        options.updateRuntimeConfig !== false,
        !disableDnsOverrideGuard
      )
  const { controlDns } = dnsGuard
  const profileWithNormalOverride = await applyOverrides(
    baseProfile,
    overrideIds.normal,
    ageSecretKey
  )
  const profileWithRuleOverride = await applyRuleOverride(profileId, profileWithNormalOverride)
  const currentProfile = await applyOverrides(
    profileWithRuleOverride,
    overrideIds.smart,
    ageSecretKey
  )

  // 根据开关状态过滤控制配置
  controledMihomoConfig = { ...controledMihomoConfig }
  if (!controlDns) {
    delete controledMihomoConfig.dns
    delete controledMihomoConfig.hosts
  }
  if (!controlSniff) {
    delete controledMihomoConfig.sniffer
  }
  if (!useNameserverPolicy) {
    delete controledMihomoConfig?.dns?.['nameserver-policy']
  }

  let profile = deepMerge(currentProfile, controledMihomoConfig)
  if (!local && options.profileId === undefined && options.baseProfile === undefined) {
    let hasSources = false
    try {
      const { getLocalState } = await import('../local/store')
      hasSources = (await getLocalState()).published.sources.length > 0
    } catch (error) {
      factoryLogger.warn('Could not read linked proxy sources', error)
    }
    if (hasSources) {
      const { applyLinkedSourcesToProfile } = await import('../local/runtime-source-adapter')
      const merged = await applyLinkedSourcesToProfile(
        profile as unknown as Record<string, unknown>
      )
      if (!merged.usable)
        throw new Error('Source processing is incomplete; the previous configuration was retained')
      if (merged.incomplete) factoryLogger.warn('Using the last available proxy source snapshots')
      profile = merged.profile as unknown as IMihomoConfig
    }
  }
  if (!local) {
    ensureLocationProxyGroups(profile)
  }
  // 关闭 DNS 覆写时，如果最终配置没有启用的 DNS 配置，清空 dns-hijack 避免请求被劫持但无法处理
  if (!controlDns && profile.tun && !profile.dns?.enable) {
    profile.tun = { ...profile.tun, 'dns-hijack': [] }
  }
  // Smart Override JS 早于受控 TUN 配置合并执行；最终配置写出前再排除代理服务器 IP。
  const addedProxyServerRouteExcludes = ensureSmartProxyServerTunExclude(
    profile,
    overrideIds.smart.length > 0
  )
  ensureCaptivePortalSafeDns(profile)
  if (addedProxyServerRouteExcludes.length > 0) {
    factoryLogger.info(
      'Added Smart Override proxy server TUN route excludes',
      addedProxyServerRouteExcludes
    )
  }
  // 删除空的局域网允许列表，避免局域网访问异常
  if (!profile['lan-allowed-ips']?.length) {
    delete profile['lan-allowed-ips']
  }
  // WebUI 仅在外部控制器启用时有效；关闭面板时不向 Mihomo 写入下载地址。
  const partialProfile = profile as Partial<IMihomoConfig>
  if (profile['external-controller'] === '') {
    delete partialProfile['external-controller']
    delete partialProfile['external-ui']
    delete partialProfile['external-ui-url']
    delete partialProfile['external-controller-cors']
  } else if (profile['external-ui'] === '') {
    delete partialProfile['external-ui']
    delete partialProfile['external-ui-url']
  }
  if (appConfig.disableRoutingRules === true) {
    const target = selectPrimaryProxyTarget(profile as unknown as Record<string, unknown>)
    profile.mode = 'rule'
    profile.rules = [`MATCH,${target}`] as unknown as []
  }
  const nextRuntimeConfigStr = stringify(profile)
  const coreProfile = { ...profile }
  // 日志解析启动检测需要基础日志；预览和 Gist 保留用户的实际配置。
  if (['info', 'debug'].includes(coreProfile['log-level']) === false) {
    coreProfile['log-level'] = 'info'
  }
  const coreConfigStr = stringify(coreProfile)
  if (diffWorkDir && options.outputPath === undefined) {
    await prepareProfileWorkDir(profileId)
  }
  await atomicWriteFile(
    options.outputPath ??
      (diffWorkDir ? mihomoWorkConfigPath(profileId) : mihomoWorkConfigPath('work')),
    coreConfigStr
  )
  const writeVersion = profileWritten()
  if (options.updateRuntimeConfig !== false) {
    runtimeConfig = profile
    runtimeConfigStr = nextRuntimeConfigStr
  }
  return {
    profileId,
    dnsGuard,
    runtimeProfile: structuredClone(profile) as unknown as Record<string, unknown>,
    writeVersion
  }
}

async function applyRuleOverride(
  current: string | undefined,
  profile: IMihomoConfig
): Promise<IMihomoConfig> {
  try {
    const ruleFilePath = rulePath(current || 'default')
    if (!existsSync(ruleFilePath)) {
      return profile
    }

    const ruleFileContent = await readFile(ruleFilePath, 'utf-8')
    const ruleData = parse(ruleFileContent) as {
      prepend?: string[]
      append?: string[]
      delete?: string[]
    } | null

    if (!ruleData || typeof ruleData !== 'object') {
      return profile
    }

    if (!profile.rules) {
      profile.rules = [] as unknown as []
    }

    let rules = [...profile.rules] as unknown as string[]

    if (ruleData.prepend?.length) {
      const { normalRules: prependRules, insertRules } = processRulesWithOffset(
        ruleData.prepend,
        rules
      )
      rules = [...prependRules, ...insertRules]
    }

    if (ruleData.append?.length) {
      const { normalRules: appendRules, insertRules } = processRulesWithOffset(
        ruleData.append,
        rules,
        true
      )
      rules = [...insertRules, ...appendRules]
    }

    if (ruleData.delete?.length) {
      const deleteSet = new Set(ruleData.delete)
      rules = rules.filter((rule) => {
        const ruleStr = Array.isArray(rule) ? rule.join(',') : rule
        return !deleteSet.has(ruleStr)
      })
    }

    profile.rules = rules as unknown as []
    return profile
  } catch (error) {
    factoryLogger.error('Failed to read or apply rule file', error)
    return profile
  }
}

async function prepareProfileWorkDir(current: string | undefined): Promise<void> {
  if (!existsSync(mihomoProfileWorkDir(current))) {
    await mkdir(mihomoProfileWorkDir(current), { recursive: true })
  }

  const isSourceNewer = async (sourcePath: string, targetPath: string): Promise<boolean> => {
    try {
      const [sourceStats, targetStats] = await Promise.all([stat(sourcePath), stat(targetPath)])
      return sourceStats.mtime > targetStats.mtime
    } catch {
      return true
    }
  }

  const copy = async (file: string): Promise<void> => {
    const targetPath = path.join(mihomoProfileWorkDir(current), file)
    const sourcePath = path.join(mihomoWorkDir(), file)
    if (!existsSync(sourcePath)) return
    // 复制条件：目标不存在 或 源文件更新
    const shouldCopy = !existsSync(targetPath) || (await isSourceNewer(sourcePath, targetPath))
    if (shouldCopy) {
      await copyFile(sourcePath, targetPath)
    }
  }
  await Promise.all([
    copy('country.mmdb'),
    copy('geoip.metadb'),
    copy('geoip.dat'),
    copy('geosite.dat'),
    copy('ASN.mmdb'),
    copy('BundleMRS.7z'),
    copy('Model.bin')
  ])
}

async function getOrderedOverrideIds(
  current: string | undefined,
  profileOverrideIds?: string[],
  globalOverrideIds?: string[]
): Promise<{
  normal: string[]
  smart: string[]
}> {
  const globalOverride = globalOverrideIds ?? (await globalOverrideIdsNow())
  const override = profileOverrideIds ?? (await getProfileItem(current))?.override ?? []
  const orderedOverrideIds = [...new Set(globalOverride.concat(override))]

  return {
    normal: orderedOverrideIds.filter((id) => id !== SMART_OVERRIDE_ID),
    smart: orderedOverrideIds.filter((id) => id === SMART_OVERRIDE_ID)
  }
}

async function applyOverrides(
  profile: IMihomoConfig,
  overrideIds: string[],
  ageSecretKey: string
): Promise<IMihomoConfig> {
  for (const ov of overrideIds) {
    const item = await getOverrideItem(ov)
    const content = await getOverride(ov, item?.ext || 'js')
    switch (item?.ext) {
      case 'js':
        profile = runOverrideScript(profile, content, item)
        break
      case 'yaml': {
        const decryptedContent = await decryptAgeContent(content, ageSecretKey, `override "${ov}"`)
        let patch = parse(decryptedContent) || {}
        if (typeof patch !== 'object') patch = {}
        profile = deepMerge(profile, patch, true)
        break
      }
    }
  }
  return profile
}

function runOverrideScript(
  profile: IMihomoConfig,
  script: string,
  item: IOverrideItem
): IMihomoConfig {
  const log = (type: string, data: string, flag = 'a'): void => {
    writeFileSync(overridePath(item.id, 'log'), `[${type}] ${data}\n`, {
      encoding: 'utf-8',
      flag
    })
  }
  try {
    const ctx = {
      console: Object.freeze({
        log(data: never) {
          log('log', JSON.stringify(data))
        },
        info(data: never) {
          log('info', JSON.stringify(data))
        },
        error(data: never) {
          log('error', JSON.stringify(data))
        },
        debug(data: never) {
          log('debug', JSON.stringify(data))
        }
      })
    }
    vm.createContext(ctx)
    const code = `${script} main(${JSON.stringify(profile)})`
    log('info', '开始执行脚本', 'w')
    const newProfile = vm.runInContext(code, ctx)
    if (typeof newProfile !== 'object') {
      throw new Error('脚本返回值必须是对象')
    }
    log('info', '脚本执行成功')
    return newProfile
  } catch (e) {
    log('exception', `脚本执行失败：${e}`)
    return profile
  }
}

export async function getRuntimeConfigStr(): Promise<string> {
  return runtimeConfigStr
}

const REGION_PRIORITY = [
  'HK',
  'TW',
  'JP',
  'SG',
  'US',
  'KR',
  'GB',
  'DE',
  'FR',
  'CA',
  'AU',
  'NL',
  'IN',
  'RU'
]
const INFO_NODE_RE = /剩余流量|距离下次重置|套餐到期|官网|到期时间|Traffic|Expire/i
const BUILTIN_RULE_TARGETS = new Set(['DIRECT', 'REJECT', 'REJECT-DROP', 'PASS', 'COMPATIBLE'])

/** Read persisted exit-IP country mappings from proxy catalog and health probe caches. */
function loadMeasuredExitCountries(): Map<string, string> {
  const result = new Map<string, string>()
  try {
    const dir = dataDir()
    const catalogPath = path.join(dir, 'proxy-catalog.json')
    if (existsSync(catalogPath)) {
      const parsed = JSON.parse(readFileSync(catalogPath, 'utf8')) as {
        names?: Record<string, string>
        locations?: Record<string, { country?: string }>
      }
      const names = parsed?.names ?? {}
      const locations = parsed?.locations ?? {}
      for (const [id, loc] of Object.entries(locations)) {
        const name = names[id]
        const country = typeof loc?.country === 'string' ? loc.country.trim().toUpperCase() : ''
        if (name && /^[A-Z]{2}$/.test(country)) {
          result.set(name, country)
        }
      }
    }
    const healthPath = path.join(dir, 'proxy-health.json')
    if (existsSync(healthPath)) {
      const parsed = JSON.parse(readFileSync(healthPath, 'utf8')) as Record<
        string,
        { country?: string }
      >
      for (const [name, info] of Object.entries(parsed || {})) {
        const country = typeof info?.country === 'string' ? info.country.trim().toUpperCase() : ''
        if (name && /^[A-Z]{2}$/.test(country)) {
          result.set(name, country)
        }
      }
    }
  } catch {
    // Ignore malformed or missing caches and fall back to name hints below.
  }
  return result
}

/** Group raw profile proxies by measured exit-IP country (falling back to name hints when untested). */
function ensureLocationProxyGroups(profile: IMihomoConfig): void {
  const profileObj = profile as unknown as Record<string, unknown>
  const proxies = Array.isArray(profileObj.proxies)
    ? (profileObj.proxies as Array<Record<string, unknown>>)
    : []
  if (proxies.length === 0) return

  const measuredCountries = loadMeasuredExitCountries()
  const buckets = new Map<string, string[]>()
  const allNames: string[] = []
  for (const proxy of proxies) {
    if (!proxy || typeof proxy.name !== 'string' || INFO_NODE_RE.test(proxy.name)) continue
    allNames.push(proxy.name)
    const region = measuredCountries.get(proxy.name) ?? inferCountryFromName(proxy.name) ?? 'Other'
    const list = buckets.get(region)
    if (list) list.push(proxy.name)
    else buckets.set(region, [proxy.name])
  }
  if (allNames.length === 0) return

  const orderedRegions = Array.from(buckets.keys()).sort((a, b) => {
    if (a === 'Other') return 1
    if (b === 'Other') return -1
    const ia = REGION_PRIORITY.indexOf(a)
    const ib = REGION_PRIORITY.indexOf(b)
    if (ia !== -1 && ib !== -1) return ia - ib
    if (ia !== -1) return -1
    if (ib !== -1) return 1
    return a.localeCompare(b)
  })

  const regionGroups = orderedRegions.map((region) => ({
    name: region,
    type: 'url-test',
    url: 'https://www.gstatic.com/generate_204',
    interval: 300,
    tolerance: 10,
    proxies: buckets.get(region) ?? []
  }))

  const existingGroups = Array.isArray(profileObj['proxy-groups'])
    ? (profileObj['proxy-groups'] as Array<Record<string, unknown>>)
    : []
  const preservedUse = Array.from(
    new Set(
      existingGroups.flatMap((g) =>
        Array.isArray(g?.use)
          ? g.use.filter((item): item is string => typeof item === 'string' && item.length > 0)
          : []
      )
    )
  )

  const regionNames = regionGroups.map((g) => g.name)
  profileObj['proxy-groups'] = [
    {
      name: 'Proxy',
      type: 'select',
      proxies: ['Auto', ...regionNames, 'DIRECT'],
      ...(preservedUse.length > 0 ? { use: preservedUse } : {})
    },
    {
      name: 'Auto',
      type: 'url-test',
      url: 'https://www.gstatic.com/generate_204',
      interval: 300,
      tolerance: 10,
      proxies: allNames
    },
    ...regionGroups
  ]

  const validTargets = new Set(['Proxy', 'Auto', ...regionNames, ...allNames])
  if (Array.isArray(profileObj.rules)) {
    profileObj.rules = (profileObj.rules as unknown[]).map((rule) => {
      if (typeof rule !== 'string') return rule
      const parts = rule.split(',')
      if (parts.length < 2) return rule
      const last = parts[parts.length - 1].trim()
      const idx =
        parts.length >= 4 && (last === 'no-resolve' || last === 'src')
          ? parts.length - 2
          : parts.length - 1
      const target = parts[idx].trim()
      if (BUILTIN_RULE_TARGETS.has(target.toUpperCase()) || validTargets.has(target)) {
        return rule
      }
      parts[idx] = /auto|自动/i.test(target) ? 'Auto' : 'Proxy'
      return parts.join(',')
    })
  }
}

export async function getRuntimeConfig(): Promise<IMihomoConfig> {
  return runtimeConfig
}
