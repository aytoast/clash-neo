import { isIP } from 'node:net'
import { LOCAL_BUILTIN_OUTBOUNDS } from '../../shared/local-config'
import { ruleParts } from '../../shared/local-rules'
import { exportSingBoxNodes, importSingBoxNodes } from './sing-box-format'

type ObjectValue = Record<string, unknown>
const unsupported = 'Conversion would discard configuration'

function object(value: unknown): ObjectValue {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(unsupported)
  return value as ObjectValue
}

function only(value: ObjectValue, allowed: readonly string[]): void {
  if (Object.keys(value).some((key) => !allowed.includes(key))) throw new Error(unsupported)
}

function list(value: unknown): unknown[] {
  return value === undefined ? [] : Array.isArray(value) ? value : [value]
}

function tag(value: unknown): string {
  if (typeof value !== 'string' || !value || value.trim() !== value || /[,()]|\p{Cc}/u.test(value))
    throw new Error('Unsupported sing-box outbound tag')
  return value
}

function domain(value: unknown): string {
  if (
    typeof value !== 'string' ||
    value.length > 253 ||
    !/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i.test(value) ||
    value.includes('..')
  )
    throw new Error('Unsupported sing-box domain')
  return value.toLowerCase()
}

function domainKeyword(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-z0-9.-]+$/.test(value))
    throw new Error('Unsupported sing-box domain keyword')
  return value
}

function ipCidr(value: unknown): { cidr: string; version: 4 | 6 } {
  if (typeof value !== 'string' || value.includes('%') || value.toLowerCase().startsWith('::ffff:'))
    throw new Error('Unsupported sing-box IP range')
  const parts = value.split('/')
  if (parts.length > 2 || (parts.length === 2 && !/^\d+$/.test(parts[1])))
    throw new Error('Unsupported sing-box IP range')
  const version = isIP(parts[0])
  if (version !== 4 && version !== 6) throw new Error('Unsupported sing-box IP range')
  const bits = parts.length === 2 ? Number(parts[1]) : version === 4 ? 32 : 128
  if (!Number.isInteger(bits) || bits < 0 || bits > (version === 4 ? 32 : 128))
    throw new Error('Unsupported sing-box IP range')
  return { cidr: `${parts[0]}/${bits}`, version }
}

function port(value: unknown): string {
  if (!Number.isInteger(value) || Number(value) < 1 || Number(value) > 65535)
    throw new Error('Unsupported sing-box port')
  return String(value)
}

function portRange(value: unknown): string {
  if (typeof value !== 'string' || !/^\d*:\d*$/.test(value) || value === ':')
    throw new Error('Unsupported sing-box port range')
  const [first, last] = value.split(':')
  const start = first ? Number(first) : 0
  const end = last ? Number(last) : 65535
  if (start < 0 || end > 65535 || start > end) throw new Error('Unsupported sing-box port range')
  return `${start}-${end}`
}

/** Convert only settings whose routing semantics can be preserved. */
export function importSingBoxConfiguration(value: unknown): ObjectValue {
  const input = object(value)
  only(input, ['outbounds', 'endpoints', 'route'])
  if (input.endpoints !== undefined && (!Array.isArray(input.endpoints) || input.endpoints.length))
    throw new Error('Unsupported sing-box endpoint')
  if (!Array.isArray(input.outbounds) || !input.outbounds.length)
    throw new Error('Subscription contains no proxies')
  const outbounds = input.outbounds.map(object)
  const tags = new Map<string, string>()
  const reserved = new Set([...LOCAL_BUILTIN_OUTBOUNDS, 'GLOBAL'])
  for (const outbound of outbounds) {
    const name = tag(outbound.tag)
    if (tags.has(name)) throw new Error('Duplicate sing-box outbound tag')
    if (outbound.type === 'direct') {
      only(outbound, ['type', 'tag'])
      tags.set(name, 'DIRECT')
    } else {
      if (reserved.has(name)) throw new Error('Unsupported sing-box outbound tag')
      tags.set(name, name)
    }
  }
  const target = (value: unknown): string => {
    const name = tag(value)
    const resolved = tags.get(name)
    if (!resolved) throw new Error('Unknown sing-box outbound')
    return resolved
  }
  const nodes = outbounds.filter((entry) => entry.type !== 'selector' && entry.type !== 'direct')
  const proxies = importSingBoxNodes({ outbounds: nodes })
  const groups = outbounds
    .filter((entry) => entry.type === 'selector')
    .map((entry) => {
      only(entry, ['type', 'tag', 'outbounds', 'default', 'interrupt_exist_connections'])
      if (
        !Array.isArray(entry.outbounds) ||
        !entry.outbounds.length ||
        (entry.interrupt_exist_connections !== undefined &&
          entry.interrupt_exist_connections !== false)
      )
        throw new Error(unsupported)
      const members = entry.outbounds.map(target)
      const selected =
        entry.default === undefined || entry.default === '' ? undefined : target(entry.default)
      if (selected && !entry.outbounds.includes(entry.default))
        throw new Error('Invalid sing-box default outbound')
      return {
        name: tag(entry.tag),
        type: 'select',
        proxies: members,
        ...(selected ? { 'default-selected': selected } : {})
      }
    })
  const graph = new Map(groups.map((group) => [group.name, group.proxies]))
  const visited = new Set<string>()
  const visiting = new Set<string>()
  const checkGroup = (name: string): void => {
    if (visited.has(name) || !graph.has(name)) return
    if (visiting.has(name)) throw new Error('Cyclic sing-box selectors')
    visiting.add(name)
    for (const member of graph.get(name) || []) checkGroup(member)
    visiting.delete(name)
    visited.add(name)
  }
  for (const name of graph.keys()) checkGroup(name)
  const udpByName = new Map(proxies.map((node) => [String(node.name), node.udp === true]))
  const supportsUdp = (name: string): boolean => {
    if (name === 'DIRECT') return true
    const members = graph.get(name)
    if (members) return members.every(supportsUdp)
    return udpByName.get(name) === true
  }

  const route = input.route === undefined ? {} : object(input.route)
  only(route, ['rules', 'final'])
  if (route.rules !== undefined && !Array.isArray(route.rules)) throw new Error(unsupported)
  const rules: string[] = []
  for (const value of (route.rules || []) as unknown[]) {
    const rule = object(value)
    only(rule, [
      'type',
      'action',
      'outbound',
      'domain',
      'domain_suffix',
      'domain_keyword',
      'ip_cidr',
      'source_ip_cidr',
      'port',
      'port_range',
      'source_port',
      'source_port_range',
      'network',
      'invert'
    ])
    if (
      (rule.type !== undefined && rule.type !== 'default') ||
      (rule.action !== undefined && rule.action !== 'route') ||
      (rule.invert !== undefined && rule.invert !== false)
    )
      throw new Error(unsupported)
    const destination = target(rule.outbound)
    const domains = [
      ...list(rule.domain).map((entry) => `DOMAIN,${domain(entry)}`),
      ...list(rule.domain_suffix).map((entry) => `DOMAIN-SUFFIX,${domain(entry)}`),
      ...list(rule.domain_keyword).map((entry) => `DOMAIN-KEYWORD,${domainKeyword(entry)}`),
      ...list(rule.ip_cidr).map((entry) => {
        const { cidr, version } = ipCidr(entry)
        return `${version === 4 ? 'IP-CIDR' : 'IP-CIDR6'},${cidr},no-resolve`
      })
    ]
    const sourceIps = list(rule.source_ip_cidr).map((entry) => `SRC-IP-CIDR,${ipCidr(entry).cidr}`)
    const ports = [
      ...list(rule.port).map((entry) => `DST-PORT,${port(entry)}`),
      ...list(rule.port_range).map((entry) => `DST-PORT,${portRange(entry)}`)
    ]
    const sourcePorts = [
      ...list(rule.source_port).map((entry) => `SRC-PORT,${port(entry)}`),
      ...list(rule.source_port_range).map((entry) => `SRC-PORT,${portRange(entry)}`)
    ]
    const networks = list(rule.network).map((entry) => {
      if (entry !== 'tcp' && entry !== 'udp') throw new Error(unsupported)
      return `NETWORK,${entry}`
    })
    if ((!networks.length || networks.includes('NETWORK,udp')) && !supportsUdp(destination))
      throw new Error('Cannot preserve UDP routing through a TCP-only outbound')
    const clauses = [domains, ports, sourceIps, sourcePorts, networks].filter(
      (entries) => entries.length
    )
    let combinations: string[][] = [[]]
    for (const entries of clauses) {
      if (combinations.length * entries.length > 512)
        throw new Error('Too many sing-box rule combinations')
      combinations = combinations.flatMap((combination) =>
        entries.map((entry) => [...combination, entry])
      )
    }
    for (const combination of combinations) {
      if (rules.length >= 50_000) throw new Error('Too many sing-box rules')
      if (!combination.length) rules.push(`MATCH,${destination}`)
      else if (combination.length === 1) {
        const entry = combination[0]
        rules.push(
          entry.endsWith(',no-resolve')
            ? `${entry.slice(0, -',no-resolve'.length)},${destination},no-resolve`
            : `${entry},${destination}`
        )
      } else
        rules.push(`AND,(${combination.map((entry) => `(${entry})`).join(',')}),${destination}`)
    }
  }
  const final = route.final === undefined || route.final === '' ? outbounds[0].tag : route.final
  const finalTarget = target(final)
  if (!supportsUdp(finalTarget))
    throw new Error('Cannot preserve UDP routing through a TCP-only outbound')
  rules.push(`MATCH,${finalTarget}`)
  return { proxies, 'proxy-groups': groups, rules }
}

/** Export a configuration only when every routing and configuration field is representable. */
export function exportSingBoxConfiguration(value: unknown): ObjectValue {
  try {
    const config = object(value)
    only(config, ['proxies', 'proxy-groups', 'rules', 'mode'])
    if (config.mode !== undefined && config.mode !== 'rule') throw new Error(unsupported)
    if (!Array.isArray(config.proxies) || !Array.isArray(config.rules) || !config.rules.length)
      throw new Error(unsupported)
    if (config['proxy-groups'] !== undefined && !Array.isArray(config['proxy-groups']))
      throw new Error(unsupported)
    const proxies = exportSingBoxNodes(config.proxies)
    const names = new Set(['DIRECT'])
    for (const node of proxies.outbounds) {
      const name = tag(node.tag)
      if (names.has(name) || LOCAL_BUILTIN_OUTBOUNDS.includes(name) || name === 'GLOBAL')
        throw new Error(unsupported)
      names.add(name)
    }
    const groups = ((config['proxy-groups'] || []) as unknown[]).map(object)
    for (const group of groups) {
      const name = tag(group.name)
      if (names.has(name) || LOCAL_BUILTIN_OUTBOUNDS.includes(name) || name === 'GLOBAL')
        throw new Error(unsupported)
      names.add(name)
    }
    const target = (value: unknown): string => {
      const name = tag(value)
      if (!names.has(name)) throw new Error(unsupported)
      return name
    }
    const selectors = groups.map((group) => {
      only(group, ['name', 'type', 'proxies', 'default-selected'])
      if (group.type !== 'select' || !Array.isArray(group.proxies) || !group.proxies.length)
        throw new Error(unsupported)
      const members = group.proxies.map(target)
      const selected =
        group['default-selected'] === undefined ? undefined : target(group['default-selected'])
      if (selected && !members.includes(selected)) throw new Error(unsupported)
      return {
        type: 'selector',
        tag: tag(group.name),
        outbounds: members,
        ...(selected ? { default: selected } : {})
      }
    })
    const converted: ObjectValue[] = []
    let final: string | undefined
    for (const [index, raw] of config.rules.entries()) {
      if (typeof raw !== 'string') throw new Error(unsupported)
      const pieces = ruleParts(raw)
      if (pieces[0] === 'MATCH') {
        if (pieces.length !== 2 || index !== config.rules.length - 1) throw new Error(unsupported)
        final = target(pieces[1])
        continue
      }
      if (
        pieces.length !== 3 &&
        !(
          pieces.length === 4 &&
          ['IP-CIDR', 'IP-CIDR6'].includes(pieces[0]) &&
          pieces[3] === 'no-resolve'
        )
      )
        throw new Error(unsupported)
      const destination = target(pieces[2])
      const clauses =
        pieces[0] === 'AND'
          ? (() => {
              const payload = pieces[1]
              if (!payload.startsWith('(') || !payload.endsWith(')')) throw new Error(unsupported)
              return ruleParts(payload.slice(1, -1)).map((part) => {
                if (!part.startsWith('(') || !part.endsWith(')')) throw new Error(unsupported)
                return ruleParts(part.slice(1, -1))
              })
            })()
          : [[pieces[0], pieces[1], ...pieces.slice(3)]]
      if (!clauses.length) throw new Error(unsupported)
      const result: ObjectValue = { outbound: destination }
      const categories = new Set<string>()
      for (const clause of clauses) {
        if (clause.length < 2 || clause.length > 3) throw new Error(unsupported)
        const [kind, payload] = clause
        let key: string
        let category: string
        let data: unknown
        if (kind === 'IP-CIDR' || kind === 'IP-CIDR6' || kind === 'SRC-IP-CIDR') {
          const ip = ipCidr(payload)
          if ((kind === 'IP-CIDR' && ip.version !== 4) || (kind === 'IP-CIDR6' && ip.version !== 6))
            throw new Error(unsupported)
          if (
            kind === 'SRC-IP-CIDR'
              ? clause.length !== 2
              : clause.length !== 3 || clause[2] !== 'no-resolve'
          )
            throw new Error(unsupported)
          key = kind === 'SRC-IP-CIDR' ? 'source_ip_cidr' : 'ip_cidr'
          category = kind === 'SRC-IP-CIDR' ? 'source_ip' : 'domain'
          data = ip.cidr
        } else if (kind === 'DOMAIN' || kind === 'DOMAIN-SUFFIX' || kind === 'DOMAIN-KEYWORD') {
          if (clause.length !== 2) throw new Error(unsupported)
          key =
            kind === 'DOMAIN'
              ? 'domain'
              : kind === 'DOMAIN-SUFFIX'
                ? 'domain_suffix'
                : 'domain_keyword'
          category = 'domain'
          data = kind === 'DOMAIN-KEYWORD' ? domainKeyword(payload.toLowerCase()) : domain(payload)
        } else if (kind === 'NETWORK') {
          if (clause.length !== 2) throw new Error(unsupported)
          key = category = 'network'
          data = payload.toLowerCase()
          if (data !== 'tcp' && data !== 'udp') throw new Error(unsupported)
        } else if (kind === 'DST-PORT' || kind === 'SRC-PORT') {
          if (clause.length !== 2) throw new Error(unsupported)
          category = kind === 'DST-PORT' ? 'port' : 'source_port'
          if (/^\d+$/.test(payload)) {
            key = category
            data = Number(port(Number(payload)))
          } else if (/^\d+-\d+$/.test(payload)) {
            key = `${category}_range`
            const [start, end] = payload.split('-').map(Number)
            if (start < 0 || end > 65535 || start > end) throw new Error(unsupported)
            data = `${start || ''}:${end === 65535 ? '' : end}`
            if (data === ':') throw new Error(unsupported)
          } else throw new Error(unsupported)
        } else throw new Error(unsupported)
        if (categories.has(category)) throw new Error(unsupported)
        categories.add(category)
        result[key] = data
      }
      converted.push(result)
    }
    if (!final) throw new Error(unsupported)
    const result = {
      outbounds: [...selectors, ...proxies.outbounds, { type: 'direct', tag: 'DIRECT' }],
      endpoints: [],
      route: { rules: converted, final }
    }
    importSingBoxConfiguration(result)
    return result
  } catch (error) {
    throw new Error('Cannot preserve configuration in sing-box format', { cause: error })
  }
}
