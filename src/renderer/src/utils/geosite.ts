// GeoSiteList -> repeated GeoSite -> repeated Domain. The database stays in memory.
export type GeoSiteEntry = { type: number; value: string; attrs: string[] }
export type GeoSiteCategory = { name: string; entries: GeoSiteEntry[] }
const emptyAttrs: string[] = []
const decoder = new TextDecoder('utf-8', { fatal: true })

class Reader {
  pos = 0
  constructor(readonly bytes: Uint8Array) {}

  uint(end: number): number {
    let n = 0
    for (let shift = 0; shift <= 28 && this.pos < end; shift += 7) {
      const byte = this.bytes[this.pos++]
      n += (byte & 127) * 2 ** shift
      if (byte < 128) return n
    }
    throw new Error('Invalid GeoSite integer')
  }

  limit(end: number): number {
    const length = this.uint(end)
    if (this.pos + length > end) throw new Error('Truncated GeoSite record')
    return this.pos + length
  }

  text(end: number): string {
    const next = this.limit(end)
    const text = decoder.decode(this.bytes.subarray(this.pos, next))
    this.pos = next
    return text
  }

  skip(tag: number, end: number): void {
    switch (tag & 7) {
      case 0:
        for (let n = 0; n < 10 && this.pos < end; n++) if (this.bytes[this.pos++] < 128) return
        break
      case 1:
        this.pos += 8
        break
      case 2:
        this.pos = this.limit(end)
        return
      case 5:
        this.pos += 4
        break
      default:
        throw new Error('Invalid GeoSite field')
    }
    if ((tag & 7) === 0 || this.pos > end) throw new Error('Truncated GeoSite field')
  }

  attribute(end: number): string {
    let key = ''
    while (this.pos < end) {
      const tag = this.uint(end)
      if (tag === 10) key = this.text(end)
      else this.skip(tag, end)
    }
    return key
  }

  domain(end: number): GeoSiteEntry {
    let type = 0
    let value = ''
    let attrs: string[] | undefined
    while (this.pos < end) {
      const tag = this.uint(end)
      if (tag === 8) type = this.uint(end)
      else if (tag === 18) value = this.text(end)
      else if (tag === 26) {
        const attr = this.attribute(this.limit(end))
        if (attr) (attrs ??= []).push(attr)
      } else this.skip(tag, end)
    }
    if (!value) throw new Error('Empty GeoSite domain')
    return { type, value, attrs: attrs ?? emptyAttrs }
  }
}

export function parseGeoSite(input: ArrayBuffer | Uint8Array): GeoSiteCategory[] {
  const reader = new Reader(input instanceof Uint8Array ? input : new Uint8Array(input))
  const end = reader.bytes.length
  const groups = new Map<string, GeoSiteCategory>()
  let count = 0
  while (reader.pos < end) {
    const tag = reader.uint(end)
    if (tag !== 10) {
      reader.skip(tag, end)
      continue
    }
    const stop = reader.limit(end)
    let name = ''
    const entries: GeoSiteEntry[] = []
    while (reader.pos < stop) {
      const field = reader.uint(stop)
      if (field === 10) name = reader.text(stop).trim().toUpperCase()
      else if (field === 18) {
        if (++count > 1000000) throw new Error('Too many GeoSite entries')
        entries.push(reader.domain(reader.limit(stop)))
      } else reader.skip(field, stop)
    }
    if (!name || groups.size >= 50000) throw new Error('Invalid GeoSite category')
    const previous = groups.get(name)
    if (previous) {
      for (const entry of entries) previous.entries.push(entry)
    } else groups.set(name, { name, entries })
  }
  if (!count) throw new Error('GeoSite database is empty')
  return Array.from(groups.values()).sort((a, b) => a.name.localeCompare(b.name))
}

// Pick one label per connection. A service wins ties with a catch-all list;
// narrower lists such as GitHub win over their parent (Microsoft).
function scope(name: string): number {
  if (/^(CN|GFW|PRIVATE|GEOLOCATION-.*|TLD-.*)$/.test(name)) return 2
  return name.startsWith('CATEGORY-') ? 1 : 0
}

export function normalizeGeoSiteHost(host: string): string {
  const domain = host.trim().toLowerCase().replace(/\.$/, '')
  return domain.length > 253 || /[\s/:]/.test(domain) || /^[\d.]+$/.test(domain) ? '' : domain
}

export function createGeoSiteMatcher(categories: GeoSiteCategory[]) {
  const full = new Map<string, string>()
  const suffix = new Map<string, string>()
  const keywords = new Map<string, string>()
  const patterns = new Map<string, string>()
  const ranked = categories
    .slice()
    .sort(
      (a, b) =>
        scope(a.name) - scope(b.name) ||
        a.entries.length - b.entries.length ||
        a.name.localeCompare(b.name)
    )
  for (const { name, entries } of ranked) {
    for (const entry of entries) {
      if (entry.type === 1 && !patterns.has(entry.value)) patterns.set(entry.value, name)
      const index =
        entry.type === 2 ? suffix : entry.type === 3 ? full : entry.type === 0 ? keywords : null
      if (!index) continue
      const key = entry.value.toLowerCase().replace(/\.$/, '')
      if (key && !index.has(key)) index.set(key, name)
    }
  }
  function match(host: string): string | undefined {
    const domain = normalizeGeoSiteHost(host)
    if (!domain) return
    const exact = full.get(domain)
    if (exact) return exact
    let tail = domain
    while (tail) {
      const result = suffix.get(tail)
      if (result) return result
      const dot = tail.indexOf('.')
      if (dot < 0) break
      tail = tail.slice(dot + 1)
    }
    for (const [text, name] of keywords) if (domain.includes(text)) return name
    return undefined
  }
  return { match, patterns }
}
