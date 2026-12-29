import { ipCIDRValidator } from './validate'

export type GeoNetworkKind = 'geoip' | 'mmdb' | 'asn'

export interface GeoNetworkGroup {
  value: string
  organization?: string
  start: number
  count: number
}

export interface GeoNetworkIndex {
  groups: GeoNetworkGroup[]
  byValue: Map<string, GeoNetworkGroup>
  count: number
  networks: Uint8Array
}

// Keep the index transferable. A million pre-formatted strings would be expensive
// to retain, clone or discard. Each row is a prefix byte and up to 16 IP bytes.
// Prefixes 0..128 are IPv6, 129..161 represent IPv4 /0../32.
const STRIDE = 17
const V4 = 129
const decoder = new TextDecoder('utf-8', { fatal: true })

function check(condition: unknown): asserts condition {
  if (!condition) throw new Error('Invalid or unsupported GeoIP database')
}

class Builder {
  byValue = new Map<string, GeoNetworkGroup>()
  networks = new Uint8Array()
  remaining = 4_000_000

  group(label: string, organization?: string): GeoNetworkGroup {
    const value = label.trim().toUpperCase()
    const existing = this.byValue.get(value)
    if (existing) return existing
    check(/^[A-Z0-9_!.+-]{1,128}$/.test(value) && this.byValue.size < 250000)
    const group = { value, organization, count: 0, start: 0 }
    this.byValue.set(value, group)
    return group
  }

  // First pass counts rows. Reuse count as the write cursor in the second pass.
  fill(write: () => void, asn = false): GeoNetworkIndex {
    const groups = [...this.byValue.values()].filter((g) => g.count)
    groups.sort((a, b) =>
      asn ? Number(a.value) - Number(b.value) : a.value.localeCompare(b.value)
    )
    let count = 0
    for (const group of groups) {
      group.start = count
      count += group.count
      group.count = 0
    }
    check(count > 0 && count <= 4_000_000)
    this.networks = new Uint8Array(count * STRIDE)
    write()
    return { groups, byValue: this.byValue, count, networks: this.networks }
  }

  write(group: GeoNetworkGroup, bytes: Uint8Array, offset: number, size: number, prefix: number) {
    const start = (group.start + group.count++) * STRIDE
    this.networks[start] = size === 4 ? V4 + prefix : prefix
    let i = 0
    for (; i < prefix >> 3; i++) this.networks[start + 1 + i] = bytes[offset + i]
    if (prefix & 7) this.networks[start + 1 + i] = bytes[offset + i] & (0xff << (8 - (prefix & 7)))
  }
}

// GeoIPList -> repeated GeoIP { country_code, repeated CIDR, reverse_match }.
function parseDat(bytes: Uint8Array): GeoNetworkIndex {
  const builder = new Builder()
  let pos = 0
  function uint(end: number) {
    let n = 0
    for (let shift = 0; shift <= 28 && pos < end; shift += 7) {
      const octet = bytes[pos++]
      n += (octet & 127) * 2 ** shift
      if (octet < 128) return n
    }
    throw new Error('Invalid GeoIP integer')
  }
  function limit(end: number) {
    const length = uint(end)
    check(pos + length <= end)
    return pos + length
  }
  function skip(tag: number, end: number) {
    check(tag >= 8)
    switch (tag & 7) {
      case 0:
        for (let i = 0; i < 10 && pos < end; i++) if (bytes[pos++] < 128) return
        throw new Error('Invalid GeoIP field')
      case 1:
        pos += 8
        break
      case 2:
        pos = limit(end)
        break
      case 5:
        pos += 4
        break
      default:
        throw new Error('Unknown GeoIP wire type')
    }
    check(pos <= end)
  }
  function cidr(group: GeoNetworkGroup, end: number) {
    let offset = 0
    let size = 0
    let prefix = 0
    while (pos < end) {
      const tag = uint(end)
      if (tag === 10) {
        const next = limit(end)
        offset = pos
        size = next - pos
        pos = next
      } else if (tag === 16) prefix = uint(end)
      else skip(tag, end)
    }
    check((size === 4 || size === 16) && prefix <= size * 8)
    builder.write(group, bytes, offset, size, prefix)
  }
  const ranges: { start: number; end: number; group: GeoNetworkGroup }[] = []
  while (pos < bytes.length) {
    const tag = uint(bytes.length)
    if (tag !== 10) {
      skip(tag, bytes.length)
      continue
    }
    const end = limit(bytes.length)
    const start = pos
    let code = ''
    let count = 0
    while (pos < end) {
      const field = uint(end)
      if (field === 10) {
        const next = limit(end)
        check(next - pos <= 128)
        code = decoder.decode(bytes.subarray(pos, next))
        pos = next
      } else if (field === 18) {
        count++
        pos = limit(end)
      } else if (field === 24) {
        // The complement of a block list cannot be represented by its CIDR rows.
        check(uint(end) === 0)
      } else skip(field, end)
    }
    if (count > 0) {
      const group = builder.group(code)
      group.count += count
      check(ranges.length < 250000)
      ranges.push({ start, end, group })
    }
  }
  return builder.fill(() => {
    for (const { start, end, group } of ranges) {
      pos = start
      while (pos < end) {
        const tag = uint(end)
        if (tag === 18) cidr(group, limit(end))
        else skip(tag, end)
      }
    }
  })
}

// MMDB v2: https://maxmind.github.io/MaxMind-DB/
const marker = new Uint8Array([0xab, 0xcd, 0xef, ...new TextEncoder().encode('MaxMind.com')])

function metadataOffset(bytes: Uint8Array) {
  for (let i = bytes.length - marker.length; i >= Math.max(0, bytes.length - 131072); i--) {
    if (bytes[i] === marker[0] && marker.every((b, k) => bytes[i + k] === b)) return i
  }
  throw new Error('Missing MMDB metadata')
}

function isMap(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

// Metadata and records use the same wire format, with separate pointer bases.
// Bound pointer expansion, total decoded bytes and nesting even on malformed downloads.
class MmdbData {
  private pos = 0
  private budget = 16_000_000
  private textBudget = 64 * 1024 * 1024

  constructor(
    private bytes: Uint8Array,
    private start: number,
    private end: number
  ) {}

  private number(size: number) {
    check(this.pos + size <= this.end)
    let n = 0
    while (size-- > 0) n = n * 256 + this.bytes[this.pos++]
    return n
  }

  record(pos: number): unknown {
    check(pos >= this.start && pos < this.end)
    this.pos = pos
    return this.field(0)
  }

  private field(depth: number): unknown {
    check(depth < 32 && --this.budget > 0)
    const control = this.number(1)
    const type = control >> 5 || this.number(1) + 7
    let size = control & 31
    if (type === 1) {
      const width = 1 + (size >> 3)
      const high = width === 4 ? 0 : (size & 7) * 256 ** width
      const offset = [0, 0, 2048, 526336, 0][width] + high + this.number(width)
      const resume = this.pos
      this.pos = this.start + offset
      check(this.pos < this.end && this.bytes[this.pos] >> 5 !== 1)
      const value = this.field(depth + 1)
      this.pos = resume
      return value
    }
    if (size >= 29) size = [29, 285, 65821][size - 29] + this.number(size - 28)
    if (type === 14) return size > 0
    check(this.pos + size <= this.end)
    switch (type) {
      case 2: {
        this.textBudget -= size
        check(size <= 65536 && this.textBudget >= 0)
        this.pos += size
        return decoder.decode(this.bytes.subarray(this.pos - size, this.pos))
      }
      case 5:
      case 6:
      case 8:
      case 9:
        check(size <= 8)
        return this.number(size)
      case 7: {
        check(size <= 1024)
        const map = Object.create(null) as Record<string, unknown>
        for (let i = 0; i < size; i++) {
          const key = this.field(depth + 1)
          check(typeof key === 'string' && !(key in map))
          map[key] = this.field(depth + 1)
        }
        return map
      }
      case 11: {
        check(size <= 1024)
        const entries: unknown[] = []
        for (let i = 0; i < size; i++) entries.push(this.field(depth + 1))
        return entries
      }
      case 3:
      case 4:
      case 10:
      case 15:
        this.pos += size
        return undefined
      default:
        throw new Error('Unsupported MMDB data type')
    }
  }
}

function parseMmdb(bytes: Uint8Array, asn: boolean): GeoNetworkIndex {
  const end = metadataOffset(bytes)
  const start = end + marker.length
  const meta = new MmdbData(bytes, start, bytes.length).record(start)
  check(isMap(meta) && meta.binary_format_major_version === 2)
  const { ip_version: version, record_size: bits, node_count: nodes } = meta
  check(version === 4 || version === 6)
  check(bits === 24 || bits === 28 || bits === 32)
  const width = bits / 4
  check(typeof nodes === 'number' && nodes > 0 && nodes * width + 16 < end)
  const treeEnd = nodes * width
  check(bytes.subarray(treeEnd, treeEnd + 16).every((n) => !n))
  const data = new MmdbData(bytes, treeEnd + 16, end)
  const builder = new Builder()
  const records = new Map<number, GeoNetworkGroup[]>()
  function decode(pointer: number) {
    check(records.size < 300000)
    const value = data.record(treeEnd + pointer - Number(nodes))
    let result: GeoNetworkGroup[]
    if (asn) {
      check(isMap(value))
      const id = value.autonomous_system_number
      const name = value.autonomous_system_organization
      check(typeof id === 'number' && id > 0 && id <= 0xffffffff)
      result = [builder.group(String(id), typeof name === 'string' ? name : undefined)]
    } else if (isMap(value)) {
      const country = value.country
      const code = isMap(country) && country.iso_code
      result = typeof code === 'string' ? [builder.group(code)] : []
    } else {
      // Meta-geoip0 stores a single code or multiple labels for the same subnet.
      const codes = Array.isArray(value) ? value : [value]
      result = [
        ...new Set(
          codes.map((code) => {
            check(typeof code === 'string')
            return builder.group(code)
          })
        )
      ]
    }
    records.set(pointer, result)
    return result
  }
  const ip = new Uint8Array(16)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  function child(node: number, right: number): number {
    const p = node * width
    if (width === 8) return view.getUint32(p + right * 4)
    const offset = p + right * (width - 3)
    const low = (bytes[offset] << 16) | (bytes[offset + 1] << 8) | bytes[offset + 2]
    if (width === 6) return low
    return low + ((right ? bytes[p + 3] & 15 : bytes[p + 3] >> 4) << 24)
  }

  // In a dual-stack tree, ::/96 is IPv4. Exclude aliases of that subtree
  // (IPv4-mapped addresses, 6to4, etc.) instead of generating duplicates.
  let ipv4Root = 0
  if (version === 6) {
    for (let i = 0; i < 96 && ipv4Root < nodes; i++) ipv4Root = child(ipv4Root, 0)
  }
  const maxDepth = version === 6 ? 128 : 32
  let budget = nodes * 4
  let ipv4Visited = false
  function visit(node: number, depth: number, ipv4: boolean, writing: boolean) {
    if (node === nodes) return
    if (node > Number(nodes)) {
      const groups = records.get(node) ?? decode(node)
      for (const group of groups) {
        if (writing) {
          const offset = ipv4 && version === 6 ? 12 : 0
          builder.write(group, ip, offset, ipv4 ? 4 : 16, depth - offset * 8)
        } else {
          check(--builder.remaining >= 0)
          group.count++
        }
      }
      return
    }
    check(depth < maxDepth && --budget >= 0)
    if (version === 6 && node === ipv4Root) {
      if (ipv4Visited) return
      ipv4Visited = true
      ipv4 = true
    }
    const i = depth >>> 3
    const bit = 128 >>> (depth & 7)
    visit(child(node, 0), depth + 1, ipv4, writing)
    ip[i] |= bit
    visit(child(node, 1), depth + 1, ipv4, writing)
    ip[i] ^= bit
  }
  visit(0, 0, version === 4, false)
  return builder.fill(() => {
    ipv4Visited = false
    visit(0, 0, version === 4, true)
  }, asn)
}

export function parseGeoNetworks(
  input: ArrayBuffer | Uint8Array,
  kind: GeoNetworkKind
): GeoNetworkIndex {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  return kind === 'geoip' ? parseDat(bytes) : parseMmdb(bytes, kind === 'asn')
}

export function isGeoNetworkV6(index: GeoNetworkIndex, offset: number): boolean {
  return index.networks[offset * STRIDE] < V4
}

export function compareGeoNetworks(
  index: GeoNetworkIndex,
  leftOffset: number,
  rightOffset: number
): number {
  const a = leftOffset * STRIDE
  const b = rightOffset * STRIDE
  const { networks } = index
  const v4 = networks[a] >= V4
  if (v4 !== networks[b] >= V4) return v4 ? -1 : 1
  for (let i = 1; i <= (v4 ? 4 : 16); i++) {
    const d = networks[a + i] - networks[b + i]
    if (d !== 0) return d
  }
  return networks[a] - networks[b]
}

function formatCidr(bytes: Uint8Array, row: number): string {
  const p = row * STRIDE
  const mask = bytes[p]
  if (mask >= V4) {
    return (
      bytes[p + 1] +
      '.' +
      bytes[p + 2] +
      '.' +
      bytes[p + 3] +
      '.' +
      bytes[p + 4] +
      '/' +
      (mask - V4)
    )
  }
  // Compress the first longest run of two or more zero hextets.
  const parts: string[] = []
  let best = -1
  let length = 1
  let run = 0
  for (let i = 1; i <= 16; i += 2) {
    const n = (bytes[p + i] << 8) + bytes[p + i + 1]
    parts.push(n.toString(16))
    run = n === 0 ? run + 1 : 0
    if (run > length) {
      best = parts.length - run
      length = run
    }
  }
  const address =
    best < 0
      ? parts.join(':')
      : parts.slice(0, best).join(':') + '::' + parts.slice(best + length).join(':')
  return address + '/' + mask
}

export function geoNetworkCidr(
  index: GeoNetworkIndex,
  value: string,
  offset: number
): string | undefined {
  const group = index.byValue.get(value)
  if (!group || !Number.isInteger(offset) || offset < 0 || offset >= group.count) return
  return formatCidr(index.networks, group.start + offset)
}

export function geoNetworkRow(
  index: GeoNetworkIndex,
  offset: number
): { group: GeoNetworkGroup; cidr: string } | undefined {
  if (!Number.isInteger(offset) || offset < 0 || offset >= index.count) return
  let low = 0
  let high = index.groups.length
  while (low + 1 < high) {
    const middle = (low + high) >>> 1
    if (index.groups[middle].start <= offset) low = middle
    else high = middle
  }
  return { group: index.groups[low], cidr: formatCidr(index.networks, offset) }
}

function parseAddress(query: string): Uint8Array | undefined {
  if (query.includes('/') || !ipCIDRValidator(query + '/0')) return
  if (!query.includes(':')) return Uint8Array.from(query.split('.').map(Number))
  const [head, tail] = query.split('::')
  const left = head ? head.split(':') : []
  const right = tail ? tail.split(':') : []
  const fill = Array<string>(8 - left.length - right.length).fill('0')
  const bytes = new Uint8Array(16)
  const view = new DataView(bytes.buffer)
  ;[...left, ...fill, ...right].forEach((part, i) => view.setUint16(i * 2, parseInt(part, 16)))
  return bytes
}

function contains(bytes: Uint8Array, offset: number, ip: Uint8Array): boolean {
  const start = offset * STRIDE
  const mask = bytes[start]
  if ((ip.length === 4) !== mask >= V4) return false
  const prefix = mask >= V4 ? mask - V4 : mask
  let i = 0
  for (; i < prefix >> 3; i++) if (bytes[start + i + 1] !== ip[i]) return false
  return !(prefix & 7) || bytes[start + i + 1] === (ip[i] & (0xff << (8 - (prefix & 7))))
}

export function searchGeoNetworks(index: GeoNetworkIndex, query: string): Uint32Array {
  const term = query.trim().toLowerCase()
  const ip = parseAddress(term)
  const fragment = /[.:/]/.test(term) && /^[0-9a-f.:/]+$/.test(term)
  const allowV4 = !term.includes(':')
  const allowV6 = !term.includes('.')
  const result = new Uint32Array(index.count)
  let total = 0
  for (const group of index.groups) {
    const match =
      !term ||
      group.value.toLowerCase().includes(term) ||
      (term.startsWith('as') && /^\d+$/.test(group.value) && ('as' + group.value).includes(term)) ||
      group.organization?.toLowerCase().includes(term)
    if (!match && !ip && !fragment) continue
    for (let i = group.start, end = i + group.count; i < end; i++) {
      if (
        match ||
        (ip
          ? contains(index.networks, i, ip)
          : (isGeoNetworkV6(index, i) ? allowV6 : allowV4) &&
            formatCidr(index.networks, i).includes(term))
      ) {
        result[total++] = i
      }
    }
  }
  return total === result.length ? result : result.slice(0, total)
}
