import { describe, expect, it } from 'vitest'
import { collectProfileProxies } from './profile-merge'

describe('collectProfileProxies', () => {
  it('preserves labels and aliases while assigning stable unique names', () => {
    const result = collectProfileProxies([
      {
        label: 'a',
        raw: `proxies:
  - { name: Tokyo, server: one, port: 80 }
  - { name: Tokyo, server: two, port: 80 }
  - { name: Tokyo, server: three, port: 80 }`
      },
      {
        label: 'b',
        raw: 'proxies: [{ name: "Japan [premium]", server: two, port: "80" }]'
      }
    ])
    expect(result.proxies.map((p) => p.name)).toEqual(['Tokyo', 'Tokyo (2)', 'Tokyo (3)'])
    expect(result.nameProviders['Tokyo (2)']).toEqual(['a', 'b'])
    expect(result.nameProviders['Japan [premium]']).toEqual(['b'])
    expect(result.nameProviders.Japan).toEqual(['b'])
  })

  it('isolates bad sources and handles built-in property names', () => {
    const result = collectProfileProxies([
      { label: 'bad', raw: 'proxies: [' },
      { label: 'ok', raw: 'proxies: [null, {name: 官网}, {name: constructor}, {name: __proto__}]' }
    ])
    expect(result.proxies).toHaveLength(2)
    expect(result.nameProviders.constructor).toEqual(['ok'])
    expect(result.nameProviders['__proto__']).toEqual(['ok'])
  })
})
