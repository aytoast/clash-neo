import { countryCodeToFlag, inferCountryFromName } from '../../../shared/proxy-tags'

const INFO_NODE_RE =
  /(?:官网|最新|永久|网址|限时|折扣|倍率|剩余|流量|到期|重置|群组|通知|频道|发布页|防失联|导航)/i
const LEADING_FLAG_EMOJI_RE = /^(?:[\u{1F1E6}-\u{1F1FF}]{2}\s*)+/u

export function stripLeadingFlagEmoji(name: string): string {
  if (!name || typeof name !== 'string') return name
  const stripped = name.replace(LEADING_FLAG_EMOJI_RE, '').trim()
  return stripped.length > 0 ? stripped : name
}

export function resolveFlagCode(name: string): string | null {
  if (!name || typeof name !== 'string') return null
  const trimmed = name.trim()
  const upper = trimmed.toUpperCase()
  if (!trimmed || ['AUTO', 'DIRECT', 'REJECT', 'FALLBACK', 'MATCH', 'PROXY'].includes(upper)) {
    return null
  }
  if (countryCodeToFlag(trimmed)) return trimmed.toLowerCase()
  const inferred = inferCountryFromName(trimmed)
  return inferred ? inferred.toLowerCase() : null
}

export function isInfoNodeName(name: string): boolean {
  return Boolean(name && INFO_NODE_RE.test(name))
}

export function cleanNodeName(name: string): string {
  if (!name || typeof name !== 'string') return name

  // Strip promotional brackets and common ad words
  const cleaned = name
    .replace(/【[^】]*】/g, '')
    .replace(/\[(?!(?:HK|US|SG|JP|TW|KR|UK|DE|FR|RU|SG|CA|AU|GB|CN|IN)\b)[^\]]*\]/gi, '')
    .replace(
      /(?:官网|最新|永久|网址|限时|折扣|倍率|剩余|流量|到期|重置|群组|通知|频道|发布页|防失联|导航)[^\s-]*/gi,
      ''
    )
    .replace(/(?:https?:\/\/)?(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(?:\/[^\s]*)?/gi, '')
    .replace(/[|｜•·_\-—]+(?:\s*[|｜•·_\-—]+)+/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-_—|｜•·]+|[\s\-_—|｜•·]+$/g, '')
    .trim()

  return cleaned.length > 0 ? cleaned : name
}

export function cleanProxiesList<T extends { name: string }>(proxies: T[]): T[] {
  if (!Array.isArray(proxies)) return proxies
  return proxies.map((proxy) => {
    if (proxy && typeof proxy.name === 'string') {
      return {
        ...proxy,
        name: cleanNodeName(proxy.name)
      }
    }
    return proxy
  })
}
