type Service = { id: string; name: string }

export const chatgpt = { id: 'chatgpt', name: 'ChatGPT' }
export const claude = { id: 'claude', name: 'Claude' }
export const xhs = { id: 'xiaohongshu', name: '小红书' }
export const lilith = { id: 'lilith', name: 'Lilith Games' }

// Product boundaries missing from GeoSite, or narrower than its publisher lists.
// Only host labels match, never substrings in another domain or URL.
export const products = new Map<string, Service>()
function register(service: Service, ...domains: string[]): void {
  for (const domain of domains) products.set(domain, service)
}
register(chatgpt, 'chatgpt.com', 'chat.openai.com', 'oaistatic.com', 'oaiusercontent.com')
register({ id: 'openai-api', name: 'OpenAI API' }, 'api.openai.com')
register(claude, 'claude.ai', 'claude.com', 'claudeusercontent.com')
register(xhs, 'xiaohongshu.com', 'xhscdn.com', 'xhscdn.net', 'xhslink.com', 'rednote.com')
register(lilith, 'lilith.games', 'lilithgames.com')
register(
  { id: 'github', name: 'GitHub' },
  'github.com',
  'githubassets.com',
  'githubusercontent.com'
)
register(
  { id: 'youtube', name: 'YouTube' },
  'youtube.com',
  'youtu.be',
  'ytimg.com',
  'googlevideo.com'
)
register({ id: 'gmail', name: 'Gmail' }, 'mail.google.com')
register({ id: 'google-gemini', name: 'Gemini' }, 'gemini.google.com')
register({ id: 'x', name: 'X' }, 'x.com', 'twitter.com', 'twimg.com')

// No request paths, credentials or log payloads are retained here.
export interface DialFailure {
  host: string
  group: string
  rule: string
  source: string
  cause: 'DNS' | 'Timeout' | 'Connection refused' | 'Connection failed' | 'UDP' | 'TLS'
  eligible: boolean
}

export function parseDialFailure(log: IMihomoLogInfo): DialFailure | undefined {
  if (log.type !== 'warning' && log.type !== 'error') return
  const m =
    /^\[(TCP|UDP)\] dial (.{1,160}?) \(match (.{1,360}?)\) ([^\s()]{1,96}:\d{1,5}(?:\([^\r\n]{0,160}\))?) --> ([\w.-]{3,253}):(\d+) error: (.*)/i.exec(
      log.payload
    )
  if (!m) return
  const [, protocol, group, rule, source, raw, port, reason] = m
  const host = raw.toLowerCase().replace(/\.$/, '')
  if (
    !host.includes('.') ||
    /^\d+(\.\d+)+$/.test(host) ||
    host.split('.').some((x) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(x))
  )
    return
  const cause = /\bdns\b|resolve|no such host|lookup /i.test(reason)
    ? 'DNS'
    : /tls|certificate|x509/i.test(reason)
      ? 'TLS'
      : protocol === 'UDP'
        ? 'UDP'
        : /timeout|timed out|deadline exceeded/i.test(reason)
          ? 'Timeout'
          : /refused/i.test(reason)
            ? 'Connection refused'
            : 'Connection failed'
  const eligible =
    port === '443' &&
    protocol === 'TCP' &&
    (cause === 'Timeout' || cause === 'Connection refused') &&
    [...products.keys()].some((domain) => host === domain || host.endsWith('.' + domain))
  return {
    host,
    group,
    rule,
    source: [protocol, source.split('(')[0], port].join('/'),
    cause,
    eligible
  }
}

export interface RouteHealth {
  host: string
  group: string
  rule: string
  cause: DialFailure['cause']
  failures: number
  first: number
  eligible: boolean
  transport: string
  last: number
  recovered: boolean
}

// Repeated dial attempts on the same socket represent only one failed connection.
export class ServiceHealth {
  readonly recent = new Map<string, RouteHealth>()
  private readonly sockets = new Map<string, number>()
  private readonly receiving = new Set<string>()

  fail(failure: DialFailure, now: number) {
    const { host, group, rule, source, cause } = failure
    const key = JSON.stringify([host, group, rule, source])
    const previous = this.sockets.get(key)
    if (previous !== undefined && now - previous < 60_000) return
    this.sockets.delete(key)
    this.sockets.set(key, now)
    if (this.sockets.size > 1024) this.sockets.delete(this.sockets.keys().next().value ?? '')
    const prior = this.recent.get(host)
    const transport = source.split('/')[0] + '/' + source.split('/').at(-1)
    const repeats =
      prior &&
      !prior.recovered &&
      group === prior.group &&
      prior.rule === rule &&
      prior.cause === cause &&
      prior.transport === transport &&
      prior.eligible === failure.eligible &&
      now - prior.first < 60_000
    const event = {
      transport,
      first: repeats ? prior.first : now,
      eligible: failure.eligible,
      host,
      group,
      rule,
      cause,
      failures: repeats ? prior.failures + 1 : 1,
      last: now,
      recovered: false
    }
    this.recent.delete(host)
    this.recent.set(host, event)
    if (this.recent.size > 128) this.recent.delete(this.recent.keys().next().value ?? '')
    return event
  }

  received(conn: IMihomoConnectionDetail, now: number) {
    if (!conn.download || this.receiving.has(conn.id)) return false
    this.receiving.add(conn.id)
    if (this.receiving.size > 4096) this.receiving.delete(this.receiving.keys().next().value ?? '')
    const event = this.recent.get(conn.metadata.host?.toLowerCase())
    if (
      !event ||
      event.recovered ||
      event.transport !==
        conn.metadata.network?.toUpperCase() + '/' + conn.metadata.destinationPort ||
      !(Date.parse(conn.start) > event.last) ||
      !conn.chains.includes(event.group)
    )
      return false
    event.recovered = true
    event.last = now
    return true
  }

  expire(now: number) {
    let changed = false
    for (const [host, event] of this.recent)
      if (now - event.last > (event.recovered ? 60_000 : 600_000)) {
        this.recent.delete(host)
        changed = true
      }
    for (const [key, time] of this.sockets) if (now - time > 60_000) this.sockets.delete(key)
    return changed
  }
}

export interface RepairStatus {
  host: string
  from: string
  to?: string
  phase: 'checking' | 'verifying' | 'repaired' | 'unchanged' | 'restored' | 'retrying'
  until: number
  successes: number
}
