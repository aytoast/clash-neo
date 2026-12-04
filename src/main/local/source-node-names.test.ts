import { describe, expect, it } from 'vitest'
import { parse } from '../utils/yaml'
import { normalizeSourceNodeNames } from './source-node-names'

const key = 'ab'.repeat(32)
const input = (servers: string[]) =>
  'proxies:\n' +
  servers.map((server) => `  - {name: same, type: http, server: ${server}, port: 8080}\n`).join('')

describe('source node name collisions', () => {
  it('deduplicates aliases for a new node-only source and retains its name on reorder', () => {
    const firstInput =
      'proxies:\n  - {name: first, type: http, server: a.invalid, port: 8080}\n  - {name: second, type: http, server: a.invalid, port: 8080}\n'
    const secondInput =
      'proxies:\n  - {name: second, type: http, server: a.invalid, port: 8080}\n  - {name: first, type: http, server: a.invalid, port: 8080}\n'
    const first = normalizeSourceNodeNames(firstInput, { key, names: {}, deduplicateAliases: true })
    const second = normalizeSourceNodeNames(secondInput, first.state)
    expect((parse(first.content) as { proxies: unknown[] }).proxies).toHaveLength(1)
    expect((parse(second.content) as { proxies: Array<{ name: string }> }).proxies).toEqual([
      expect.objectContaining({ name: 'first' })
    ])
  })
  it('rewrites chain references to a deduplicated alias', () => {
    const content =
      'proxies:\n  - {name: first, type: http, server: a.invalid, port: 8080}\n  - {name: second, type: http, server: a.invalid, port: 8080}\n  - {name: exit, type: http, server: b.invalid, port: 8080, dialer-proxy: second}\n'
    const result = normalizeSourceNodeNames(content, { key, names: {}, deduplicateAliases: true })
    const nodes = (parse(result.content) as { proxies: Array<Record<string, unknown>> }).proxies
    expect(nodes).toHaveLength(2)
    expect(nodes.find((node) => node.name === 'exit')?.['dialer-proxy']).toBe('first')
  })
  it('retains aliases in full configurations whose groups can refer to them', () => {
    const content =
      'proxies:\n  - {name: first, type: http, server: a.invalid, port: 8080}\n  - {name: second, type: http, server: a.invalid, port: 8080}\nproxy-groups:\n  - {name: PICK, type: select, proxies: [second]}\n'
    const result = normalizeSourceNodeNames(content, { key, names: {}, deduplicateAliases: true })
    expect((parse(result.content) as { proxies: unknown[] }).proxies).toHaveLength(2)
  })
  it('preserves distinct nodes and their assigned names when a source is reordered', () => {
    const first = normalizeSourceNodeNames(input(['a.invalid', 'b.invalid']), { key, names: {} })
    const second = normalizeSourceNodeNames(input(['b.invalid', 'a.invalid']), first.state)
    const names = (content: string) =>
      Object.fromEntries(
        (parse(content) as { proxies: Array<{ name: string; server: string }> }).proxies.map(
          (node) => [node.server, node.name]
        )
      )
    expect(new Set(Object.values(names(first.content))).size).toBe(2)
    expect(names(second.content)).toEqual(names(first.content))
  })
  it('retains an existing name when a new node with the same name appears first', () => {
    const first = normalizeSourceNodeNames(input(['a.invalid']), { key, names: {} })
    const second = normalizeSourceNodeNames(input(['b.invalid', 'a.invalid']), first.state)
    const nodes = (parse(second.content) as { proxies: Array<{ name: string; server: string }> })
      .proxies
    expect(nodes.find((node) => node.server === 'a.invalid')?.name).toBe('same')
    expect(nodes.find((node) => node.server === 'b.invalid')?.name).not.toBe('same')
  })
  it('preserves group references when one conflicting node keeps the original name', () => {
    const content =
      input(['a.invalid', 'b.invalid']) +
      'proxy-groups:\n  - {name: PICK, type: select, proxies: [same]}\n'
    const result = normalizeSourceNodeNames(content, { key, names: {} })
    const config = parse(result.content) as {
      proxies: Array<{ name: string }>
      'proxy-groups': Array<{ proxies: string[] }>
    }
    expect(config.proxies.map((node) => node.name)).toEqual(['same', 'same (2)'])
    expect(config['proxy-groups'][0].proxies).toEqual(['same'])
  })
  it('rejects ambiguous chain references rather than changing their meaning', () => {
    const chained =
      input(['a.invalid', 'b.invalid']) +
      '  - {name: exit, type: http, server: exit.invalid, port: 8080, dialer-proxy: same}\n'
    expect(() => normalizeSourceNodeNames(chained, { key, names: {} })).toThrow('ambiguous')
  })
  it('keeps an existing distinct label when allocating a suffix', () => {
    const content =
      input(['a.invalid', 'b.invalid']) +
      '  - {name: "same (2)", type: http, server: c.invalid, port: 8080}\n'
    const result = normalizeSourceNodeNames(content, { key, names: {} })
    const nodes = (parse(result.content) as { proxies: Array<{ name: string; server: string }> })
      .proxies
    expect(nodes.find((node) => node.server === 'c.invalid')?.name).toBe('same (2)')
    expect(new Set(nodes.map((node) => node.name)).size).toBe(3)
  })
  it('avoids generated names already used by groups', () => {
    const content =
      input(['a.invalid', 'b.invalid']) +
      'proxy-groups:\n  - {name: "same (2)", type: select, proxies: [same]}\n'
    const result = normalizeSourceNodeNames(content, { key, names: {} })
    const config = parse(result.content) as {
      proxies: Array<{ name: string }>
      'proxy-groups': Array<{ name: string }>
    }
    expect(config.proxies.map((node) => node.name)).toEqual(['same', 'same (3)'])
    expect(config['proxy-groups'][0].name).toBe('same (2)')
  })
  it('rejects a new group that collides with an already assigned node name', () => {
    const first = normalizeSourceNodeNames(input(['a.invalid', 'b.invalid']), { key, names: {} })
    const updated =
      input(['a.invalid', 'b.invalid']) +
      'proxy-groups:\n  - {name: "same (2)", type: select, proxies: [same]}\n'
    expect(() => normalizeSourceNodeNames(updated, first.state)).toThrow('ambiguous')
  })
  it('keeps input unchanged when its node names are already unique', () => {
    const content = 'proxies:\n  - {name: one, type: http, server: a.invalid, port: 8080}\n'
    expect(normalizeSourceNodeNames(content, { key, names: {} }).content).toBe(content)
  })
  it('updates an ordinary unique source name without restoring its previous label', () => {
    const first = normalizeSourceNodeNames(input(['a.invalid']), { key, names: {} })
    const changed = 'proxies:\n  - {name: renamed, type: http, server: a.invalid, port: 8080}\n'
    expect(normalizeSourceNodeNames(changed, first.state).content).toBe(changed)
  })
  it('retains the selected name after another same-name node disappears', () => {
    const first = normalizeSourceNodeNames(input(['a.invalid', 'b.invalid']), { key, names: {} })
    const nodes = (parse(first.content) as { proxies: Array<{ name: string; server: string }> })
      .proxies
    const expected = nodes.find((node) => node.server === 'b.invalid')?.name
    const remaining = normalizeSourceNodeNames(input(['b.invalid']), first.state)
    expect((parse(remaining.content) as { proxies: Array<{ name: string }> }).proxies[0].name).toBe(
      expected
    )
  })
  it('rewrites unambiguous chain references when preserving a previously assigned name', () => {
    const first = normalizeSourceNodeNames(input(['a.invalid', 'b.invalid']), { key, names: {} })
    const initial = (parse(first.content) as { proxies: Array<{ name: string; server: string }> })
      .proxies
    const expected = initial.find((node) => node.server === 'b.invalid')?.name
    const updated =
      'proxies:\n' +
      '  - {name: same, type: http, server: a.invalid, port: 8080}\n' +
      '  - {name: new-label, type: http, server: b.invalid, port: 8080}\n' +
      '  - {name: exit, type: http, server: exit.invalid, port: 8080, dialer-proxy: new-label}\n'
    const result = normalizeSourceNodeNames(updated, first.state)
    const nodes = (parse(result.content) as { proxies: Array<Record<string, unknown>> }).proxies
    expect(nodes.find((node) => node.server === 'b.invalid')?.name).toBe(expected)
    expect(nodes.find((node) => node.name === 'exit')?.['dialer-proxy']).toBe(expected)
  })
})
