import { chatgpt, claude, xhs, lilith, products } from '../../../shared/service-health'
import { normalizeGeoSiteHost, type GeoSiteCategory } from './geosite'

type Service = { id: string; name: string }
export type ServiceMatch = Service & { evidence: string; routable: boolean }

// DOUYIN and BYTEDANCE overlap. Only resolve product-specific hosts, keeping
// shared delivery domains and other ByteDance products outside this group.
// This display attribution does not expand the automatic repair allowlist.
const douyin = { id: 'douyin', name: '抖音' }
const douyinHosts = new Set([
  'douyin.com',
  'douyincdn.com',
  'douyinvod.com',
  'douyinpic.com',
  'douyinstatic.com',
  'douyinliving.com',
  'douyinfe.com',
  'iesdouyin.com',
  'iesdouyin.net',
  'amemv.com',
  'amemv.cn',
  'amemv.net',
  'idouyinvod.com',
  'idouyinpic.com',
  'idouyinstatic.com',
  'idouyinliving.com'
])

const apps = new Map<string, Service>([
  ['com.ss.android.ugc.aweme', douyin],
  ['com.ss.android.ugc.aweme.lite', douyin],
  ['douyin', douyin],
  ['抖音', douyin],
  ['chatgpt', chatgpt],
  ['com.openai.chatgpt', chatgpt],
  ['claude', claude],
  ['com.anthropic.claude', claude],
  ['xiaohongshu', xhs],
  ['小红书', xhs],
  ['com.xingin.xhs', xhs],
  ['rise of kingdoms', lilith],
  ['com.lilithgame.roc.gp', lilith]
])

const displayNames = new Map([
  ['OPENAI', 'OpenAI'],
  ['XIAOHONGSHU', '小红书'],
  ['GITHUB', 'GitHub'],
  ['GITHUB-COPILOT', 'GitHub Copilot'],
  ['GITLAB', 'GitLab'],
  ['ICLOUD', 'iCloud'],
  ['NPMJS', 'npm'],
  ['YOUTUBE', 'YouTube'],
  ['GOOGLE-GEMINI', 'Gemini'],
  ['WHATSAPP', 'WhatsApp'],
  ['TIKTOK', 'TikTok'],
  ['DEEPSEEK', 'DeepSeek'],
  ['BYTEDANCE', 'ByteDance'],
  ['DOUYIN', douyin.name],
  ['BILIBILI', 'Bilibili']
])

const broad =
  /^(?:CATEGORY-|GEOLOCATION-|TLD-|WIN-|CN$|GFW$|PRIVATE$|TRACKER$|TEST$|CONNECTIVITY-CHECK$)/
const infrastructure =
  /^(AWS|AZURE|CLOUDFLARE|AKAMAI|FASTLY|JSDELIVR|ALIBABACLOUD|ALIYUN|QCLOUD|VERCEL|NETLIFY|SENTRY|CLOUDINARY|DIGITALOCEAN|FIREBASE)(-|$)/
const shared = new Set([
  'cloudfront.net',
  'amazonaws.com',
  'azureedge.net',
  'azurefd.net',
  'blob.core.windows.net',
  'cloudflare.net',
  'cloudflare.com',
  'workers.dev',
  'pages.dev',
  'fastly.net',
  'akamaized.net',
  'akamai.net',
  'edgekey.net',
  'jsdelivr.net',
  'sentry.io',
  'browser-intake-datadoghq.com',
  'googleapis.com',
  'gstatic.com',
  'googleusercontent.com',
  'ggpht.com',
  'github.io',
  'livekit.cloud',
  'vercel.app',
  'netlify.app',
  'cloudinary.com',
  'alicdn.com',
  'aliyuncs.com'
])

function hostname(raw: string): string {
  const host = normalizeGeoSiteHost(raw)
  return host.includes('.') &&
    host.split('.').every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
    ? host
    : ''
}

// A null entry records a conflict between services at equal specificity.
type DomainIndex = Map<string, Service | null>
export function createServiceMatcher(categories: GeoSiteCategory[]) {
  const exact: DomainIndex = new Map()
  const suffix: DomainIndex = new Map()
  const sharedDomains = new Set(shared)
  const sharedHosts = new Set<string>()
  for (const category of categories) {
    const key = category.name.toUpperCase()
    if (key.startsWith('CATEGORY-CDN-')) {
      for (const { type, value } of category.entries) {
        if (type === 2) sharedDomains.add(hostname(value))
        if (type === 3) sharedHosts.add(hostname(value))
      }
      continue
    }
    if (broad.test(key) || infrastructure.test(key) || !/^[A-Z0-9][A-Z0-9-]*$/.test(key)) continue
    const id = key.toLowerCase()
    const name =
      displayNames.get(key) ?? id.replaceAll('-', ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase())
    const service = { id, name }
    for (const { type, value } of category.entries) {
      // Keyword and regex hits alone are too weak for selecting a route.
      if (type !== 2 && type !== 3) continue
      const host = hostname(value)
      if (!host) continue
      const index = type === 2 ? suffix : exact
      const prior = index.get(host)
      // instagram.com belongs to both META and INSTAGRAM. Use the brand
      // matching the domain itself, otherwise leave unresolved ties unlabeled.
      if (prior === undefined || host.startsWith(id + '.')) index.set(host, service)
      else if (prior && prior.id !== id && !host.startsWith(prior.id + '.')) index.set(host, null)
    }
  }

  function resolve(host: string): ServiceMatch | undefined {
    if (!host || sharedHosts.has(host)) return
    let candidate = exact.get(host)
    let matched = host
    for (let tail = host; tail.includes('.'); tail = tail.slice(tail.indexOf('.') + 1)) {
      if (sharedDomains.has(tail)) return
      const product = douyinHosts.has(tail) ? douyin : products.get(tail)
      if (product) return { ...product, evidence: 'Domain · ' + tail, routable: true }
      if (candidate === undefined && suffix.has(tail)) {
        candidate = suffix.get(tail)
        matched = tail
      }
    }
    if (candidate) return { ...candidate, evidence: 'GeoSite · ' + matched, routable: true }
    return
  }

  return (host: string, process?: string, sniffHost?: string): ServiceMatch | undefined => {
    const processName = process
      ?.trim()
      .split(/[\\/]/)
      .pop()
      ?.toLowerCase()
      .replace(/\.exe$/, '')
    const app = processName && apps.get(processName)
    const domain = hostname(host)
    const direct = resolve(domain)
    const sniffed = sniffHost && hostname(sniffHost)
    if (sniffed && sniffed !== domain) {
      const hint = resolve(sniffed)
      if (hint && !direct) return { ...hint, evidence: 'Sniffed · ' + sniffed, routable: false }
      if (direct && hint?.id !== direct.id)
        return { ...direct, evidence: 'Host and sniffed domain differ', routable: false }
    }
    // A native client using a shared endpoint is useful attribution, but a
    // domain rule there would redirect connections from unrelated clients.
    const appOnly =
      (direct?.id === 'openai-api' && app === chatgpt) ||
      (direct?.id === 'bytedance' && app === douyin)
    if (direct && !appOnly) return direct
    if (app) return { ...app, evidence: 'App only · ' + app.name, routable: false }
    return
  }
}
