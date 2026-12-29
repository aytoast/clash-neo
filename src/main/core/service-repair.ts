import {
  parseDialFailure,
  ServiceHealth,
  type DialFailure,
  type RepairStatus
} from '../../shared/service-health'

type Rule = Pick<IMihomoRulesDetail, 'type' | 'payload' | 'proxy' | 'extra'>
type Profile = Record<string, unknown>
export interface RepairContext {
  base: Profile
  subscription: string[]
  current: () => boolean
  groups: () => Promise<IMihomoProxies['proxies']>
  rules: () => Promise<Rule[]>
  probe: (node: string, host: string) => Promise<boolean>
  apply: (profile: Profile) => Promise<void>
}

function sameRule(rule: Rule | undefined, type: string, host: string, proxy: string) {
  return rule?.type === type && rule.payload === host && rule.proxy === proxy
}

// Narrow a single active subscription rule. Keep all preceding application,
// network, reject and user rules ahead of the temporary entry.
export async function repairPlan(context: RepairContext, f: DialFailure) {
  const match = /^(DomainSuffix|Domain)\/([\w.-]+)$/.exec(f.rule)
  if (!f.eligible || !match || !Array.isArray(context.base.rules)) return
  const [, kind, domain] = match
  if (f.host !== domain && !(kind === 'DomainSuffix' && f.host.endsWith('.' + domain))) return
  const [rules, proxies] = await Promise.all([context.rules(), context.groups()])
  const index = rules.findIndex((r) => sameRule(r, kind, domain, f.group))
  const base = context.base.rules as string[]
  const line = [kind === 'DomainSuffix' ? 'DOMAIN-SUFFIX' : 'DOMAIN', domain, f.group].join(',')
  if (
    index < 0 ||
    base[index] !== line ||
    rules.length !== base.length ||
    rules.some((r) => r.extra?.disabled) ||
    base.indexOf(line) !== base.lastIndexOf(line) ||
    !context.subscription.includes(line)
  )
    return
  const group = proxies[f.group]
  if (
    !group ||
    !('all' in group) ||
    !['Fallback', 'URLTest'].includes(group.type) ||
    group.fixed ||
    !group.all.includes(group.now)
  )
    return
  const safe = (name: string) => {
    const proxy = proxies[name]
    return (
      !!proxy &&
      !('all' in proxy) &&
      !/[,\r\n\0]/.test(name) &&
      !/^(direct|pass|reject.*|compatible|dns|global)$/i.test(name) &&
      !/^(direct|pass|reject.*|compatible|dns)$/i.test(proxy.type)
    )
  }
  if (!safe(group.now)) return
  const targets = group.all.filter((p) => p !== group.now && safe(p)).slice(0, 2)
  if (!targets.length) return
  return { index, from: group.now, targets, base }
}

// Mihomo's /rules and /connections return the parsed expression.
const expression = (host: string) => '((Domain,' + host + ') && (Network,tcp) && (DstPort,443))'

interface Trial {
  ctx: RepairContext
  index: number
  started: number
  ids: Set<string>
  verified?: boolean
}

export class ServiceRepair {
  private health = new ServiceHealth()
  private trial?: Trial
  private status?: RepairStatus
  private pending: Promise<void> = Promise.resolve()
  private generation = 0
  private cooldown = 0
  private timer?: ReturnType<typeof setTimeout>
  private enabled = false
  constructor(
    private context: () => Promise<RepairContext | undefined>,
    private notify: () => void
  ) {}

  read() {
    if (this.status && !this.trial && this.status.until < Date.now()) this.status = undefined
    return this.status && { ...this.status }
  }
  private publish(status?: RepairStatus) {
    this.status = status
    this.notify()
  }

  enable(value: boolean) {
    if (this.enabled === value) return
    this.enabled = value
    if (!value) void this.undo()
  }

  coreStopped() {
    this.generation++
    clearTimeout(this.timer)
    this.trial = undefined
    this.health = new ServiceHealth()
    if (this.status) this.publish(undefined)
  }

  log(entry: IMihomoLogInfo, now = Date.now()) {
    if (!this.enabled) return
    const f = parseDialFailure(entry)
    if (!f) return
    if (
      this.trial &&
      f.host === this.status?.host &&
      f.group === this.status.to &&
      f.source.startsWith('TCP/') &&
      f.source.endsWith('/443')
    ) {
      void this.undo()
      return
    }
    const incident = this.health.fail(f, now)
    if (
      !incident ||
      incident.failures < 3 ||
      !f.eligible ||
      this.trial ||
      now < this.cooldown ||
      this.status?.phase === 'checking'
    )
      return
    this.cooldown = now + 120_000
    this.publish({
      host: f.host,
      from: f.group,
      phase: 'checking',
      until: now + 30_000,
      successes: 0
    })
    const generation = this.generation
    this.pending = this.pending.then(async () => {
      try {
        await this.tryRoute(f, generation, incident)
      } catch {
        if (this.trial) await this.restore()
      } finally {
        if (this.status?.phase === 'checking') {
          this.publish({ ...this.status, phase: 'unchanged', until: Date.now() + 60_000 })
        }
      }
    })
    return this.pending
  }

  private async tryRoute(f: DialFailure, generation: number, incident: { recovered: boolean }) {
    const ctx = await this.context()
    if (!ctx) return
    const valid = () =>
      this.enabled &&
      !incident.recovered &&
      this.health.recent.get(f.host) === incident &&
      generation === this.generation &&
      ctx.current()
    const plan = await repairPlan(ctx, f)
    if (!plan || !valid()) return
    if (await ctx.probe(plan.from, f.host)) return
    for (const to of plan.targets) {
      if (!valid()) return
      if (!(await ctx.probe(to, f.host))) continue
      const latest = await repairPlan(ctx, f)
      if (!latest || !valid() || latest.from !== plan.from || !latest.targets.includes(to)) return
      const rules = [...plan.base]
      rules.splice(
        plan.index,
        0,
        'AND,((DOMAIN,' + f.host + '),(NETWORK,TCP),(DST-PORT,443)),' + to
      )
      const started = Date.now()
      this.trial = { ctx, index: plan.index, started, ids: new Set() }
      this.publish({
        host: f.host,
        phase: 'verifying',
        from: plan.from,
        to,
        until: started + 90_000,
        successes: 0
      })
      await ctx.apply({ ...ctx.base, rules })
      if (!sameRule((await ctx.rules())[plan.index], 'AND', expression(f.host), to) || !valid()) {
        await this.restore()
        return
      }
      if (!this.trial) return
      this.trial.verified = true
      this.schedule(90_000)
      this.notify()
      return
    }
  }

  connections(conns: IMihomoConnectionDetail[], now = Date.now()) {
    if (!this.enabled) return
    this.health.expire(now)
    const trial = this.trial
    for (const c of conns) {
      if (this.health.recent.size) this.health.received(c, now)
      const state = this.status
      if (
        !trial?.verified ||
        state?.phase !== 'verifying' ||
        !trial.ctx.current() ||
        !c.download ||
        c.metadata.network !== 'tcp' ||
        String(c.metadata.destinationPort) !== '443' ||
        !state.to ||
        c.metadata.host !== state.host ||
        c.chains[0] !== state.to ||
        c.rule !== 'AND' ||
        c.rulePayload !== expression(state.host) ||
        !(Date.parse(c.start) > trial.started) ||
        trial.ids.has(c.id)
      )
        continue
      trial.ids.add(c.id)
      if (trial.ids.size >= 2) {
        this.publish({
          ...state,
          successes: trial.ids.size,
          phase: 'repaired',
          until: now + 600_000
        })
        this.schedule(600_000)
      } else this.publish({ ...state, successes: trial.ids.size })
    }
  }

  private schedule(ms: number) {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.undo(), ms)
    this.timer.unref?.()
  }

  private async restore() {
    const active = this.trial
    const state = this.status
    if (!active || !state?.to) return
    clearTimeout(this.timer)
    try {
      const { ctx, index } = active
      if (ctx.current()) {
        const rules = await ctx.rules()
        const candidate = rules[index]
        // On a rejected or lost initial response, also recognize an alternate
        // rendering of the same temporary predicate. Later edits require exact equality.
        const activeRule =
          candidate?.type === 'AND' &&
          candidate.proxy === state.to &&
          (candidate.payload === expression(state.host) ||
            (!active.verified && candidate.payload.split(/[^a-z0-9.-]+/i).includes(state.host))) &&
          rules.length === (ctx.base.rules as string[]).length + 1
        if (activeRule && ctx.current()) {
          await ctx.apply(ctx.base)
          if (ctx.current() && (await ctx.rules()).length !== (ctx.base.rules as string[]).length)
            throw new Error('Rule still active')
        }
      }
    } catch {
      this.publish({ ...state, phase: 'retrying', until: Date.now() + 15_000 })
      this.schedule(15_000)
      return
    }
    this.trial = undefined
    this.cooldown = Date.now() + 300_000
    this.publish({ ...state, phase: 'restored', until: Date.now() + 60_000 })
  }

  undo() {
    this.generation++
    this.health = new ServiceHealth()
    this.pending = this.pending.then(() => this.restore())
    return this.pending
  }

  // A user/profile edit supersedes the trial and must not race a temporary PUT.
  async beforeEdit() {
    await this.undo()
    if (this.trial) throw new Error('Restoring temporary service route. Retry shortly.')
  }
}
