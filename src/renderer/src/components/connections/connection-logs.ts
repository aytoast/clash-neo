interface ParsedLog {
  entry: IMihomoLogInfo
  source?: string
  host?: string
  addresses?: string[]
}

function hostName(value: string): string {
  const host = value.toLowerCase()
  if (host.startsWith('[')) return host.slice(1).split(']')[0]
  return host.indexOf(':') === host.lastIndexOf(':') ? host.replace(/:\d+$/, '') : host
}

function sourceAddress(value: string): string {
  return value
    .split('(')[0]
    .replace(/^\[([^\]]+)\]:/, '$1:')
    .toLowerCase()
}

function parseLog(entry: IMihomoLogInfo): ParsedLog {
  const payload = (entry.payload || '').trim()
  const connection = /^\[(?:TCP|UDP)\]\s+(\S+)\s+-->\s+(\S+)\s+match\s+/.exec(payload)
  if (connection) {
    return { entry, source: sourceAddress(connection[1]), host: hostName(connection[2]) }
  }
  const dial = /^\[(?:TCP|UDP)\]\s+dial\s+.*?-->\s+(\S+)\s+error:/.exec(payload)
  if (dial) return { entry, host: hostName(dial[1]) }
  const lookup = /^\[DNS\]\s+(?:resolve|cache hit)\s+(\S+)/.exec(payload)
  if (lookup) return { entry, host: hostName(lookup[1]) }
  const answer = /^\[DNS\]\s+(\S+)\s+-->\s+(.+)$/.exec(payload)
  if (answer) {
    const ips = /\[([^\]]+)\]/.exec(answer[2])?.[1] ?? answer[2].split(/\s+/)[0]
    return { entry, host: hostName(answer[1]), addresses: ips.toLowerCase().split(/\s+/) }
  }
  const process = /^\[Process\].*?for\s+([^\s:]+):/.exec(payload)
  if (process) return { entry, host: hostName(process[1]) }
  const auth = /^Auth success from\s+(\S+)\s+->/.exec(payload)
  return auth ? { entry, source: sourceAddress(auth[1]) } : { entry }
}

export class ConnectionLogBuffer {
  private readonly logs: ParsedLog[] = []

  constructor(private readonly limit = 800) {}

  append(raw: IMihomoLogInfo): void {
    const entry = { ...raw, time: raw.time || new Date().toLocaleTimeString() }
    this.logs.push(parseLog(entry))
    if (this.logs.length > this.limit) this.logs.shift()
  }

  // Rebuild once per display update. DNS answers expire with their log entries.
  snapshot() {
    const logs = this.logs.slice()
    const dns = new Map<string, string>()
    const issueHosts = new Set<string>()
    const issueSources = new Set<string>()
    for (const { entry, host, source, addresses } of logs) {
      if (host && addresses) {
        for (const ip of addresses) if (ip) dns.set(ip, host)
      }
      if (entry.type !== 'error' && entry.type !== 'warning') continue
      if (source) issueSources.add(source)
      if (host) issueHosts.add(host)
    }

    function keys({ metadata }: IMihomoConnectionDetail) {
      const source = (metadata.sourceIP + ':' + metadata.sourcePort).toLowerCase()
      const ip = (metadata.destinationIP || '').toLowerCase()
      const host = (metadata.host || metadata.sniffHost || dns.get(ip) || '').toLowerCase()
      return { source, host, ip }
    }

    return {
      hasIssues(conn: IMihomoConnectionDetail): boolean {
        if (!issueHosts.size && !issueSources.size) return false
        const { source, host, ip } = keys(conn)
        return issueSources.has(source) || issueHosts.has(host) || issueHosts.has(ip)
      },
      getLogs(conn: IMihomoConnectionDetail): IMihomoLogInfo[] {
        const { source, host, ip } = keys(conn)
        const result: IMihomoLogInfo[] = []
        for (const item of logs) {
          if (item.source === source || item.host === host || item.host === ip) {
            result.push(item.entry)
          }
        }
        return result
      }
    }
  }
}
