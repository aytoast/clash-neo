import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearAppliedProfile,
  confirmAppliedProfile,
  getAppliedProfile,
  profileWritten
} from './applied-profile'

describe('confirmed running configuration', () => {
  beforeEach(() => clearAppliedProfile())

  it('records a snapshot only after the engine accepts it', async () => {
    const first = { proxies: [{ name: 'first', server: 'first.invalid' }] }
    await confirmAppliedProfile(first, async () => {})
    await expect(
      confirmAppliedProfile(
        { proxies: [{ name: 'second', server: 'second.invalid' }] },
        async () => {
          throw new Error('reload rejected')
        }
      )
    ).rejects.toThrow('reload rejected')
    expect(getAppliedProfile()).toEqual(first)
  })

  it('isolates the accepted snapshot from later mutations', async () => {
    const candidate = { proxies: [{ name: 'first', server: 'first.invalid' }] }
    await confirmAppliedProfile(candidate, async () => {})
    candidate.proxies[0].name = 'changed'
    const returned = getAppliedProfile()
    expect(returned?.proxies).toEqual([{ name: 'first', server: 'first.invalid' }])
    if (Array.isArray(returned?.proxies)) returned.proxies.length = 0
    expect(getAppliedProfile()?.proxies).toHaveLength(1)
    clearAppliedProfile()
    expect(getAppliedProfile()).toBeUndefined()
  })

  it('does not mark a configuration as applied if another generation replaced the file', async () => {
    const first = { proxies: [{ name: 'first' }] }
    await confirmAppliedProfile(first, async () => {})
    const ticket = profileWritten()
    await confirmAppliedProfile(
      { proxies: [{ name: 'second' }] },
      async () => {
        profileWritten()
      },
      ticket
    )
    expect(getAppliedProfile()).toBeUndefined()
  })

  it('does not restore an old snapshot after the engine has stopped', async () => {
    await confirmAppliedProfile({ proxies: [{ name: 'old' }] }, async () => {
      clearAppliedProfile()
    })
    expect(getAppliedProfile()).toBeUndefined()
  })
})
