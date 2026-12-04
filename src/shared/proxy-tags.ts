// Regions where YouTube typically does not serve ads
export const AD_FREE_COUNTRIES = new Set([
  'AL',
  'AM',
  'BA',
  'BY',
  'GE',
  'MD',
  'MM',
  'MN',
  'RU',
  'RS'
])

const COUNTRY_PATTERNS: Array<[RegExp, string]> = [
  [/🇭🇰|\bhk\b|hong\s*kong|香港/i, 'HK'],
  [/🇹🇼|\btw\b|taiwan|台北|台湾|台灣/i, 'TW'],
  [/🇯🇵|\bjp\b|japan|tokyo|osaka|日本|东京|大阪/i, 'JP'],
  [/🇸🇬|\bsg\b|singapore|新加坡|狮城/i, 'SG'],
  [
    /🇺🇸|\bus\b|united\s*states|america|los\s*angeles|san\s*jose|seattle|new\s*york|美国|洛杉矶|圣何塞/i,
    'US'
  ],
  [/🇰🇷|\bkr\b|korea|seoul|韩国|首尔/i, 'KR'],
  [/🇬🇧|\buk\b|\bgb\b|united\s*kingdom|london|britain|英国|伦敦/i, 'GB'],
  [/🇩🇪|\bde\b|germany|frankfurt|德国|法兰克福/i, 'DE'],
  [/🇫🇷|\bfr\b|france|paris|法国|巴黎/i, 'FR'],
  [/🇨🇦|\bca\b|canada|toronto|vancouver|加拿大/i, 'CA'],
  [/🇦🇺|\bau\b|australia|sydney|melbourne|澳大利亚|澳洲/i, 'AU'],
  [/🇳🇱|\bnl\b|netherlands|amsterdam|荷兰/i, 'NL'],
  [/🇮🇳|\bin\b|india|mumbai|印度(?!尼西亚)/i, 'IN'],
  [/🇷🇺|\bru\b|russia|moscow|俄罗斯/i, 'RU'],
  [/🇦🇱|\bal\b|albania|阿尔巴尼亚/i, 'AL'],
  [/🇦🇲|\bam\b|armenia|亚美尼亚/i, 'AM'],
  [/🇬🇪|\bge\b|georgia|格鲁吉亚/i, 'GE'],
  [/🇲🇩|\bmd\b|moldova|摩尔多瓦/i, 'MD'],
  [/🇹🇷|\btr\b|turkey|istanbul|土耳其/i, 'TR'],
  [/🇹🇭|\bth\b|thailand|bangkok|泰国/i, 'TH'],
  [/🇻🇳|\bvn\b|vietnam|越南/i, 'VN'],
  [/🇲🇾|\bmy\b|malaysia|马来西亚/i, 'MY'],
  [/🇮🇩|\bid\b|indonesia|jakarta|印尼|印度尼西亚/i, 'ID'],
  [/🇵🇭|\bph\b|philippines|manila|菲律宾/i, 'PH']
]

const ATTRIBUTE_PATTERNS: Array<[RegExp, string]> = [
  [/native|原生/i, 'native'],
  [/iepl|iplc/i, 'iepl']
]

/** Convert a 2-letter ISO country code (e.g. 'JP') to its regional-indicator flag emoji. */
export function countryCodeToFlag(code: string): string | null {
  const upper = code.trim().toUpperCase()
  if (!/^[A-Z]{2}$/.test(upper)) return null
  return String.fromCodePoint(
    0x1f1e6 + upper.charCodeAt(0) - 65,
    0x1f1e6 + upper.charCodeAt(1) - 65
  )
}

/** Infer 2-letter ISO country code from proxy name when exit-IP location is unavailable. */
export function inferCountryFromName(name: string): string | null {
  for (const [pattern, code] of COUNTRY_PATTERNS) {
    if (pattern.test(name)) return code
  }
  return null
}

/** Compute ordered, deduplicated tags for a proxy: ad-free -> attributes -> custom. */
export function computeProxyTags(
  name: string,
  measuredCountry?: string | null,
  customTags: readonly string[] = []
): { country: string | null; tags: string[] } {
  const normalizedMeasured =
    measuredCountry && /^[A-Z]{2}$/.test(measuredCountry) ? measuredCountry : null
  const country = normalizedMeasured
  const tags: string[] = []
  const push = (tag: string): void => {
    const clean = tag.trim().toLowerCase()
    if (clean && !tags.includes(clean)) tags.push(clean)
  }

  if (country && AD_FREE_COUNTRIES.has(country)) {
    push('ad-free')
  }

  for (const [pattern, attr] of ATTRIBUTE_PATTERNS) {
    if (pattern.test(name)) push(attr)
  }

  for (const custom of customTags) {
    push(custom)
  }

  return { country, tags }
}

/** Return Tailwind badge classes for a proxy tag. */
export function tagBadgeClass(tag: string): string {
  if (tag === 'ad-free') {
    return 'text-sky-600 dark:text-sky-400 bg-sky-500/10 border-sky-500/30'
  }
  if (tag === 'residential') {
    return 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/30'
  }
  return 'text-default-500 bg-content2 border-divider'
}
