import { describe, expect, it } from 'vitest'
import { defaultLocalDraft, type LocalSource } from '../../shared/local-config'
import { parse } from '../utils/yaml'
import { compileLocalConfig } from './compiler'
import { withPreviousLocalRuntime } from './source-runtime-aliases'

const node = (name: string, server = 'same.invalid') => ({ name, type: 'http', server, port: 8080 })
const source = (id: string, name: string): LocalSource => ({
  id,
  name: id,
  mode: 'extract',
  prefix: '',
  interval: 0,
  proxies: [node(name)]
})
const output = (draft: ReturnType<typeof defaultLocalDraft>, previous: Record<string, unknown>) => {
  const result = compileLocalConfig(withPreviousLocalRuntime(draft, previous))
  expect(result.errors).toEqual([])
  return parse(result.yaml) as {
    proxies: Array<{ name: string }>
    'proxy-groups': Array<{ name: string; proxies: string[] }>
  }
}

describe('local source aliases', () => {
  it('merges a Shadowsocks default without modifying source data', () => {
    const draft = defaultLocalDraft()
    const original = {
      name: 'first',
      type: 'ss',
      server: 'host.example',
      port: 443,
      cipher: 'aes-128-gcm',
      password: 'secret'
    }
    const imported = { ...original, name: 'second', udp: false }
    draft.sources = [
      { ...source('one', 'first'), proxies: [original] },
      { ...source('two', 'second'), proxies: [imported] }
    ]
    draft.modules['proxy-groups'] = '- {name: PROXY, type: select, proxies: [first, second]}\n'
    expect(output(draft, { proxies: [original] }).proxies).toEqual([original])
    expect(draft.sources[1].proxies[0]).toEqual(imported)
  })
  it('merges reimported Hysteria2 defaults while preserving the selected runtime node', () => {
    const draft = defaultLocalDraft()
    const original = {
      name: 'first',
      type: 'hysteria2',
      server: 'host.example',
      port: 443,
      ports: '10000-10100',
      password: 'secret'
    }
    const imported = {
      name: 'second',
      type: 'hysteria2',
      server: 'host.example',
      ports: '10000-10100',
      password: 'secret',
      udp: true,
      'hop-interval': 30
    }
    draft.sources = [
      { ...source('one', 'first'), proxies: [original] },
      { ...source('two', 'second'), proxies: [imported] }
    ]
    draft.modules['proxy-groups'] = '- {name: PROXY, type: select, proxies: [first, second]}\n'
    const result = output(draft, { proxies: [original] })
    expect(result.proxies).toEqual([original])
    expect(result['proxy-groups'][0].proxies).toEqual(['first'])
    expect(draft.sources[1].proxies[0]).toEqual(imported)
  })
  it('preserves the old runtime name when another source has a prefix', () => {
    const draft = defaultLocalDraft()
    draft.sources = [source('one', 'first'), { ...source('two', 'second'), prefix: 'HK-' }]
    draft.modules['proxy-groups'] = '- {name: PROXY, type: select, proxies: [first, HK-second]}\n'
    const result = output(draft, { proxies: [node('first')] })
    expect(result.proxies.map((p) => p.name)).toEqual(['first'])
    expect(draft.sources[1].prefix).toBe('HK-')
    expect(draft.sources[1].proxies[0].name).toBe('second')
  })
  it('retains both previously available names when their saved selections are unknown', () => {
    const draft = defaultLocalDraft()
    draft.sources = [source('one', 'first'), source('two', 'second')]
    expect(
      output(draft, { proxies: [node('first'), node('second')] }).proxies.map((p) => p.name)
    ).toEqual(['first', 'second'])
  })
  it('does not remove an alias referenced by a rule', () => {
    const draft = defaultLocalDraft()
    draft.sources = [source('one', 'first'), source('two', 'second')]
    draft.modules.rules = '- MATCH,second\n'
    expect(output(draft, { proxies: [node('first')] }).proxies.map((p) => p.name)).toEqual([
      'first',
      'second'
    ])
  })
  it('retains aliases that affect group name filters', () => {
    const draft = defaultLocalDraft()
    draft.sources = [source('one', 'first'), source('two', 'second')]
    draft.modules['proxy-groups'] =
      '- {name: PROXY, type: select, include-all-proxies: true, filter: "sec.*", proxies: [DIRECT]}\n'
    expect(output(draft, { proxies: [node('first')] }).proxies.map((p) => p.name)).toEqual([
      'first',
      'second'
    ])
  })
  it('keeps different endpoints separately', () => {
    const draft = defaultLocalDraft()
    draft.sources = [
      source('one', 'first'),
      { ...source('two', 'second'), proxies: [node('second', 'other.invalid')] }
    ]
    expect(output(draft, { proxies: [node('first')] }).proxies.map((p) => p.name)).toEqual([
      'first',
      'second'
    ])
  })
  it('merges duplicate nodes with an explicit DIRECT dialer', () => {
    const draft = defaultLocalDraft()
    const direct = (name: string) => ({ ...node(name), 'dialer-proxy': 'DIRECT' })
    draft.sources = [
      { ...source('one', 'first'), proxies: [direct('first')] },
      { ...source('two', 'second'), proxies: [direct('second')] }
    ]
    draft.modules['proxy-groups'] = '- {name: PROXY, type: select, proxies: [first, second]}\n'
    expect(output(draft, { proxies: [direct('first')] }).proxies).toEqual([direct('first')])
  })
  it('merges identical chains and keeps their saved runtime names and dialer references', () => {
    const draft = defaultLocalDraft()
    const hop = (name: string) => node(name, 'hop.invalid')
    const exit = (name: string, dialer: string) => ({
      ...node(name, 'exit.invalid'),
      'dialer-proxy': dialer
    })
    draft.sources = [
      { ...source('one', 'hop-one'), proxies: [hop('hop-one'), exit('exit-one', 'hop-one')] },
      {
        ...source('two', 'hop-two'),
        prefix: 'HK-',
        proxies: [hop('hop-two'), exit('exit-two', 'hop-two')]
      }
    ]
    draft.modules['proxy-groups'] =
      '- {name: PROXY, type: select, proxies: [exit-one, HK-exit-two]}\n'
    const result = output(draft, { proxies: [hop('hop-one'), exit('exit-one', 'hop-one')] })
    expect(result.proxies).toEqual([hop('hop-one'), exit('exit-one', 'hop-one')])
    expect(result['proxy-groups'][0].proxies).toEqual(['exit-one'])
    expect(draft.sources[1].proxies[1]['dialer-proxy']).toBe('hop-two')
  })
  it('retains chain aliases when previously saved hop names must both remain available', () => {
    const draft = defaultLocalDraft()
    const hop = (name: string) => node(name, 'hop.invalid')
    const exit = (name: string, dialer: string) => ({
      ...node(name, 'exit.invalid'),
      'dialer-proxy': dialer
    })
    draft.sources = [
      { ...source('one', 'hop-one'), proxies: [hop('hop-one'), exit('exit-one', 'hop-one')] },
      { ...source('two', 'hop-two'), proxies: [hop('hop-two'), exit('exit-two', 'hop-two')] }
    ]
    draft.modules['proxy-groups'] = '- {name: PROXY, type: select, proxies: [exit-one, exit-two]}\n'
    const result = output(draft, {
      proxies: [hop('hop-one'), hop('hop-two'), exit('exit-one', 'hop-one')]
    })
    expect(result.proxies).toEqual([
      hop('hop-one'),
      exit('exit-one', 'hop-one'),
      hop('hop-two'),
      exit('exit-two', 'hop-two')
    ])
  })
  it('preserves other source node fields that refer to an alias', () => {
    const draft = defaultLocalDraft()
    draft.sources = [
      source('one', 'first'),
      source('two', 'second'),
      {
        ...source('three', 'third'),
        proxies: [{ ...node('third', 'other.invalid'), custom: 'second' }]
      }
    ]
    expect(output(draft, { proxies: [node('first')] }).proxies.map((p) => p.name)).toEqual([
      'first',
      'second',
      'third'
    ])
  })
})
