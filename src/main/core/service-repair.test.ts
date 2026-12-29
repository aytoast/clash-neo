import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseDialFailure, ServiceHealth } from '../../shared/service-health'
import { ServiceRepair, type RepairContext } from './service-repair'

const host = 'ws.chatgpt.com'
const suffix = 'DOMAIN-SUFFIX,chatgpt.com,testFallback'
const exception = 'AND,((DOMAIN,ws.chatgpt.com),(NETWORK,TCP),(DST-PORT,443)),testBackup'
// /rules and /connections use Mihomo's rendered expression, not its YAML syntax.
const trialPayload = '((Domain,ws.chatgpt.com) && (Network,tcp) && (DstPort,443))'
const guard = 'DOMAIN,private.example,REJECT'
const baseRules = [guard, suffix, 'MATCH,REJECT']

// Match the log shape observed from the bundled Mihomo core, including the
// upstream socket in its error text. The client port identifies the attempt.
function warning(port: number, reason = 'i/o timeout'): IMihomoLogInfo {
  return {
    type: 'warning',
    payload: `[TCP] dial testFallback (match DomainSuffix/chatgpt.com) 127.0.0.1:${port} --> ${host}:443 error: 127.0.0.1:63065 connect error: connect failed: dial tcp 127.0.0.1:63065: ${reason}`
  }
}

function trialWarning(): IMihomoLogInfo {
  return {
    type: 'warning',
    payload: `[TCP] dial testBackup (match AND/${trialPayload}) 127.0.0.1:50104 --> ${host}:443 error: 127.0.0.1:63066 connect error: connect failed: dial tcp 127.0.0.1:63066: connectex: No connection could be made because the target machine actively refused it.`
  }
}

function connection(id: string, changes: Partial<IMihomoConnectionDetail> = {}) {
  return {
    id,
    metadata: { host, network: 'tcp', destinationPort: '443', process: 'Chrome.exe' },
    start: new Date().toISOString(),
    chains: ['testBackup'],
    rule: 'AND',
    rulePayload: trialPayload,
    download: 1024,
    ...changes
  } as IMihomoConnectionDetail
}

function original(id: string) {
  return connection(id, {
    chains: ['testPrimary', 'testFallback'],
    rule: 'DomainSuffix',
    rulePayload: 'chatgpt.com'
  })
}

function fixture() {
  const base = { mode: 'rule', rules: [...baseRules] }
  const group = {
    name: 'testFallback',
    type: 'Fallback',
    now: 'testPrimary',
    all: ['testPrimary', 'testBackup'],
    fixed: ''
  } as IMihomoGroup
  const primary = { name: 'testPrimary', type: 'Http' } as IMihomoProxy
  const backup = { name: 'testBackup', type: 'Http' } as IMihomoProxy
  const runtime = { rules: [...baseRules], disabled: -1, trialPayload }
  const current = vi.fn(() => true)
  const apply = vi.fn<RepairContext['apply']>(async (profile) => {
    runtime.rules = [...(profile.rules as string[])]
  })
  const probe = vi.fn<RepairContext['probe']>(async (node) => node === 'testBackup')
  const context: RepairContext = {
    current,
    base,
    subscription: [suffix],
    probe,
    apply,
    groups: async () => ({ testFallback: group, testPrimary: primary, testBackup: backup }),
    rules: async () =>
      runtime.rules.map((line, index) => {
        if (line === exception)
          return { type: 'AND', payload: runtime.trialPayload, proxy: 'testBackup' }
        const [raw, payload, target] = line.split(',')
        const type = raw === 'MATCH' ? 'Match' : raw === 'DOMAIN' ? 'Domain' : 'DomainSuffix'
        return {
          type,
          payload: target ? payload : '',
          proxy: target ?? payload,
          extra: {
            disabled: index === runtime.disabled,
            hitCount: 0,
            hitAt: '',
            missCount: 0,
            missAt: ''
          }
        }
      })
  }
  const load = vi.fn(async () => context)
  const repair = new ServiceRepair(load, vi.fn())
  repair.enable(true)
  async function trigger() {
    for (const port of [50101, 50102, 50103]) await repair.log(warning(port))
  }
  return { repair, context, runtime, load, group, primary, backup, current, probe, apply, trigger }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-01-01T12:00:00Z'))
})

afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
})

describe('service failure attribution', () => {
  it('counts ten dial retries from one client socket as one failure', async () => {
    const { repair, load } = fixture()
    const health = new ServiceHealth()
    const entry = warning(
      50101,
      'connectex: No connection could be made because the target machine actively refused it.'
    )
    const failure = parseDialFailure(entry)
    assert.isDefined(failure)
    expect(failure).toMatchObject({
      host,
      group: 'testFallback',
      rule: 'DomainSuffix/chatgpt.com',
      cause: 'Connection refused',
      eligible: true
    })
    for (let i = 0; i < 10; i++) {
      health.fail(failure, Date.now())
      await repair.log(entry)
      vi.advanceTimersByTime(100)
    }
    expect(health.recent.get(host)?.failures).toBe(1)
    expect(load).not.toHaveBeenCalled()
  })

  it.each([
    ['DNS', warning(1, 'lookup example.invalid: i/o timeout'), 'DNS'],
    ['TLS', warning(1, 'TLS handshake timeout'), 'TLS'],
    ['UDP', { ...warning(1), payload: warning(1).payload.replace('[TCP]', '[UDP]') }, 'UDP'],
    [
      'shared endpoint',
      { ...warning(1), payload: warning(1).payload.replace(host, 'a.cloudfront.net') },
      'Timeout'
    ]
  ] as const)('keeps %s events diagnostic only', async (_, entry, cause) => {
    expect(parseDialFailure(entry)).toMatchObject({ cause, eligible: false })
    const { repair, load } = fixture()
    for (const port of [50101, 50102, 50103]) {
      await repair.log({ ...entry, payload: entry.payload.replace(':1 -->', ':' + port + ' -->') })
    }
    expect(load).not.toHaveBeenCalled()
  })

  it('does not let other destination ports prime a repair on 443', async () => {
    const { repair, load } = fixture()
    for (const port of [50101, 50102]) {
      const log = warning(port)
      await repair.log({ ...log, payload: log.payload.replace(':443 error', ':80 error') })
    }
    await repair.log(warning(50103))
    expect(load).not.toHaveBeenCalled()
  })

  it('requires the three independent failures to fall within a minute', async () => {
    const { repair, load } = fixture()
    for (const port of [50101, 50102, 50103]) {
      await repair.log(warning(port))
      vi.advanceTimersByTime(59_000)
    }
    expect(load).not.toHaveBeenCalled()
  })

  it('resets the streak when a fresh connection receives bytes through the original group', async () => {
    const { repair, load } = fixture()
    await repair.log(warning(50101))
    await repair.log(warning(50102))
    vi.advanceTimersByTime(500)
    repair.connections([original('working')])
    await repair.log(warning(50103))
    expect(load).not.toHaveBeenCalled()
  })

  it('keeps a TCP 443 incident open when UDP or another port succeeds', async () => {
    const { repair, apply } = fixture()
    await repair.log(warning(50101))
    await repair.log(warning(50102))
    vi.advanceTimersByTime(100)
    const udp = original('udp')
    udp.metadata.network = 'udp'
    const http = original('http')
    http.metadata.destinationPort = '80'
    repair.connections([udp, http])
    await repair.log(warning(50103))
    expect(apply).toHaveBeenCalledTimes(1)
  })
})

describe('service repair safety', () => {
  it.each([
    'disabled feature',
    'disabled rule',
    'fixed node',
    'manual group',
    'reject candidate',
    'direct candidate',
    'reject current',
    'non-subscription',
    'duplicate rule',
    'stale runtime'
  ])('does not probe or apply for %s', async (reason) => {
    const { repair, group, context, runtime, primary, backup, trigger, probe, apply } = fixture()
    if (reason === 'disabled feature') repair.enable(false)
    if (reason === 'disabled rule') runtime.disabled = 1
    if (reason === 'fixed node') group.fixed = 'testPrimary'
    if (reason === 'manual group') group.type = 'Selector'
    if (reason === 'reject candidate') backup.type = 'Reject'
    if (reason === 'direct candidate') backup.type = 'Direct'
    if (reason === 'reject current') primary.type = 'RejectDrop'
    if (reason === 'non-subscription') context.subscription = []
    if (reason === 'duplicate rule') {
      runtime.rules.unshift(suffix)
      context.base.rules = [...runtime.rules]
    }
    if (reason === 'stale runtime') runtime.rules.unshift(guard)
    await trigger()
    expect(probe).not.toHaveBeenCalled()
    expect(apply).not.toHaveBeenCalled()
  })

  it('keeps the original route when its same-host probe succeeds', async () => {
    const { repair, trigger, probe, apply } = fixture()
    probe.mockResolvedValue(true)
    await trigger()
    expect(probe.mock.calls).toEqual([['testPrimary', host]])
    expect(repair.read()?.phase).toBe('unchanged')
    expect(apply).not.toHaveBeenCalled()
  })

  it('does not apply a candidate that failed its own probe', async () => {
    const { trigger, probe, apply } = fixture()
    probe.mockResolvedValue(false)
    await trigger()
    expect(probe.mock.calls).toEqual([
      ['testPrimary', host],
      ['testBackup', host]
    ])
    expect(apply).not.toHaveBeenCalled()
  })

  it('leaves the rules unchanged on an ambiguous probe error', async () => {
    const { repair, trigger, probe, apply } = fixture()
    probe.mockRejectedValueOnce(new Error('controller unavailable'))
    await trigger()
    expect(probe).toHaveBeenCalledTimes(1)
    expect(apply).not.toHaveBeenCalled()
    expect(repair.read()?.phase).toBe('unchanged')
  })

  it('rechecks manual selection before applying a successful probe', async () => {
    const { group, trigger, probe, apply } = fixture()
    probe.mockImplementation(async (node) => {
      if (node === 'testPrimary') return false
      group.fixed = 'testPrimary'
      return true
    })
    await trigger()
    expect(apply).not.toHaveBeenCalled()
  })

  it('stops a pending trial when a newer independent failure is followed by a recovery', async () => {
    const { repair, trigger, probe, apply } = fixture()
    probe.mockImplementation(async (node) => {
      if (node === 'testPrimary') return false
      await repair.log(warning(50104))
      vi.advanceTimersByTime(100)
      repair.connections([original('recovered')])
      return true
    })
    await trigger()
    expect(apply).not.toHaveBeenCalled()
  })

  it('cancels an in-flight probe when the user starts an edit', async () => {
    const { repair, trigger, probe, apply } = fixture()
    let editing: Promise<void> | undefined
    probe.mockImplementation(async (node) => {
      if (node === 'testPrimary') return false
      editing = repair.beforeEdit()
      return true
    })
    await trigger()
    expect(editing).toBeDefined()
    await editing
    expect(apply).not.toHaveBeenCalled()
  })
})

describe('temporary TCP 443 domain rule', () => {
  it('preserves earlier rules and requires two distinct new downloads before ten-minute retention', async () => {
    const { repair, context, group, runtime, trigger, probe, apply } = fixture()
    group.type = 'URLTest'
    const existing = connection('old')
    await trigger()
    expect(probe.mock.calls).toEqual([
      ['testPrimary', host],
      ['testBackup', host]
    ])
    expect(runtime.rules).toEqual([guard, exception, suffix, 'MATCH,REJECT'])
    expect(context.base.rules).toEqual(baseRules)
    expect(repair.read()).toMatchObject({
      phase: 'verifying',
      from: 'testPrimary',
      to: 'testBackup',
      successes: 0
    })
    vi.advanceTimersByTime(1000)
    const udp = connection('udp')
    udp.metadata.network = 'udp'
    const http = connection('http')
    http.metadata.destinationPort = '80'
    repair.connections([
      existing,
      udp,
      http,
      connection('zero', { download: 0 }),
      connection('other-route', { chains: ['testPrimary'] }),
      connection('other-rule', { rulePayload: trialPayload.replace('443', '80') }),
      connection('unscoped-rule', { rule: 'Domain', rulePayload: host }),
      original('old-route')
    ])
    expect(repair.read()?.successes).toBe(0)
    const first = connection('first')
    repair.connections([first])
    repair.connections([first])
    expect(repair.read()).toMatchObject({ phase: 'verifying', successes: 1 })
    repair.connections([connection('second')])
    expect(repair.read()).toMatchObject({
      phase: 'repaired',
      successes: 2,
      until: Date.now() + 600_000
    })
    await vi.advanceTimersByTimeAsync(599_999)
    expect(apply).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(apply).toHaveBeenLastCalledWith(context.base)
    expect(runtime.rules).toEqual(baseRules)
    expect(repair.read()?.phase).toBe('restored')
  })

  it('restores after 90 seconds without two downloads', async () => {
    const { repair, trigger, runtime } = fixture()
    await trigger()
    await vi.advanceTimersByTimeAsync(89_999)
    expect(runtime.rules).toContain(exception)
    repair.connections([connection('only')])
    await vi.advanceTimersByTimeAsync(1)
    expect(runtime.rules).toEqual(baseRules)
    expect(repair.read()?.phase).toBe('restored')
  })

  it('handles process names containing spaces on nested rules', () => {
    const log = trialWarning()
    const result = parseDialFailure({
      ...log,
      payload: log.payload.replace(':50104 -->', ':50104(Windows client.exe) -->')
    })
    expect(result).toMatchObject({ rule: 'AND/' + trialPayload, source: 'TCP/127.0.0.1:50104/443' })
  })

  it('rolls back immediately when the trial route fails', async () => {
    const { repair, trigger, runtime } = fixture()
    await trigger()
    const entry = trialWarning()
    expect(parseDialFailure(entry)).toMatchObject({
      host,
      group: 'testBackup',
      rule: 'AND/' + trialPayload,
      cause: 'Connection refused'
    })
    repair.log(entry)
    await vi.advanceTimersByTimeAsync(0)
    expect(runtime.rules).toEqual(baseRules)
  })

  it('ignores unrelated UDP and port 80 warnings when verifying TCP 443', async () => {
    const { repair, trigger, runtime } = fixture()
    await trigger()
    const log = trialWarning()
    repair.log({ ...log, payload: log.payload.replace('[TCP]', '[UDP]') })
    repair.log({ ...log, payload: log.payload.replace(':443 error', ':80 error') })
    await vi.advanceTimersByTimeAsync(0)
    expect(repair.read()?.phase).toBe('verifying')
    expect(runtime.rules).toContain(exception)
  })

  it('restores immediately on an unknown AND representation after applying the trial', async () => {
    const { repair, runtime, trigger, apply, context } = fixture()
    runtime.trialPayload = '((DOMAIN,ws.chatgpt.com),(NETWORK,TCP),(DST-PORT,443))'
    await trigger()
    expect(apply).toHaveBeenCalledTimes(2)
    expect(apply).toHaveBeenLastCalledWith(context.base)
    expect(runtime.rules).toEqual(baseRules)
    expect(repair.read()?.phase).toBe('restored')
  })

  it('restores if the runtime applied the change but the controller lost the response', async () => {
    const { repair, runtime, trigger, apply, context } = fixture()
    apply.mockImplementationOnce(async (profile) => {
      runtime.rules = [...(profile.rules as string[])]
      throw new Error('connection reset after configuration was applied')
    })
    await trigger()
    expect(apply).toHaveBeenCalledTimes(2)
    expect(apply).toHaveBeenLastCalledWith(context.base)
    expect(runtime.rules).toEqual(baseRules)
    expect(repair.read()?.phase).toBe('restored')
  })

  it('does not overwrite the base if the controller rejected the temporary rule', async () => {
    const { runtime, trigger, apply } = fixture()
    apply.mockRejectedValueOnce(new Error('invalid configuration'))
    await trigger()
    expect(apply).toHaveBeenCalledTimes(1)
    expect(runtime.rules).toEqual(baseRules)
  })

  it('makes undo idempotent and cancels the scheduled rollback', async () => {
    const { repair, trigger, runtime, apply } = fixture()
    await trigger()
    await repair.undo()
    await repair.undo()
    await vi.advanceTimersByTimeAsync(600_000)
    expect(apply).toHaveBeenCalledTimes(2)
    expect(runtime.rules).toEqual(baseRules)
  })

  it('preserves a newer user edit when the temporary rule was replaced', async () => {
    const { repair, trigger, runtime, apply } = fixture()
    await trigger()
    runtime.rules[1] = 'DOMAIN,' + host + ',REJECT'
    await repair.undo()
    expect(apply).toHaveBeenCalledTimes(1)
    expect(runtime.rules[1]).toBe('DOMAIN,' + host + ',REJECT')
  })

  it('blocks competing edits until a failed restore has retried', async () => {
    const { repair, trigger, runtime, apply } = fixture()
    await trigger()
    apply.mockRejectedValueOnce(new Error('temporary reload failure'))
    await expect(repair.beforeEdit()).rejects.toThrow('Restoring')
    expect(repair.read()?.phase).toBe('retrying')
    await vi.advanceTimersByTimeAsync(15_000)
    expect(runtime.rules).toEqual(baseRules)
    await expect(repair.beforeEdit()).resolves.toBeUndefined()
  })
})
