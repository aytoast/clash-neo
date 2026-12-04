import { afterEach, describe, expect, it, vi } from 'vitest'
import { getReviewVersion, isReviewCurrentVersion } from './version'

afterEach(() => vi.unstubAllGlobals())

describe('review baseline', () => {
  it('uses ordinary application branches for the latest current baseline', () => {
    vi.stubGlobal('window', {
      location: { search: '?data=demo&reviewVersion=current&reviewBaseline=latest' }
    })
    expect(getReviewVersion()).toBe('current')
    expect(isReviewCurrentVersion()).toBe(false)
  })

  it('retains legacy baseline compatibility', () => {
    vi.stubGlobal('window', { location: { search: '?reviewVersion=current' } })
    expect(isReviewCurrentVersion()).toBe(true)
  })
})
