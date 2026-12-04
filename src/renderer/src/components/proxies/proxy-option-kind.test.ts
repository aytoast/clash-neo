import { describe, expect, it } from 'vitest'
import { proxyOptionKind } from './proxy-option-kind'

describe('proxy option kind', () => {
  it('recognizes groups from their actual member list', () => {
    expect(proxyOptionKind({ type: 'Selector', all: [] })).toBe('group')
    expect(proxyOptionKind({ type: 'URLTest', all: ['A'] })).toBe('group')
  })
  it('does not label built-in routes as nodes', () => {
    expect(proxyOptionKind({ type: 'Direct' })).toBe('builtin')
    expect(proxyOptionKind({ type: 'Reject' })).toBe('builtin')
    expect(proxyOptionKind({ type: 'Shadowsocks' })).toBe('node')
  })
})
