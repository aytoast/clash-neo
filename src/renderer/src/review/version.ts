export function getReviewVersion(): 'current' | 'new' | null {
  if (typeof window === 'undefined') return null
  const val = new URLSearchParams(window.location.search).get('reviewVersion')
  if (val === 'current' || val === 'new') return val
  return null
}

export function isReviewCurrentVersion(): boolean {
  return (
    getReviewVersion() === 'current' &&
    new URLSearchParams(window.location.search).get('reviewBaseline') !== 'latest'
  )
}

export function isProxyKindReview(): boolean {
  return (
    getReviewVersion() !== null &&
    new URLSearchParams(window.location.search).get('reviewCandidate') === 'proxy-kind'
  )
}

export function isProxyKindCandidate(): boolean {
  return isProxyKindReview() && getReviewVersion() === 'new'
}
