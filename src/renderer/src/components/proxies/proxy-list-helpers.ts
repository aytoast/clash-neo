export interface ProxiesEmptyState {
  kind: 'no-sources' | 'empty-source' | 'no-search-results' | 'no-groups'
  title: string
  description: string
  showClearSearch: boolean
  showClearSource: boolean
}

export function resolveProxiesEmptyState(params: {
  hasProfiles: boolean
  selectedSourceLabel: string | null
  searchValue: string
  groupCount: number
  visibleRowCounts: readonly number[]
  hideUnavailableProxies?: boolean
}): ProxiesEmptyState | null {
  const {
    hasProfiles,
    selectedSourceLabel,
    searchValue,
    groupCount,
    visibleRowCounts,
    hideUnavailableProxies = false
  } = params
  const trimmedSearch = searchValue.trim()
  const isSearching = trimmedSearch !== ''
  const hasVisibleRows = visibleRowCounts.some((count) => count > 0)

  if (!hasProfiles) {
    return {
      kind: 'no-sources',
      title: 'No proxy sources yet',
      description: 'Add a subscription URL, local config file, or plugin to view proxies.',
      showClearSearch: false,
      showClearSource: false
    }
  }

  if (groupCount === 0) {
    if (selectedSourceLabel) {
      return {
        kind: 'empty-source',
        title: `No proxies from ${selectedSourceLabel}`,
        description: isSearching
          ? `No proxies from ${selectedSourceLabel} matched "${trimmedSearch}".`
          : 'This source has no active proxy groups or nodes in the current configuration.',
        showClearSearch: isSearching,
        showClearSource: true
      }
    }
    return {
      kind: 'no-groups',
      title: 'No proxy groups available',
      description: 'Check your active profile or import a proxy source.',
      showClearSearch: isSearching,
      showClearSource: false
    }
  }

  if (isSearching && !hasVisibleRows) {
    const qualifiers: string[] = []
    if (selectedSourceLabel) qualifiers.push(`in ${selectedSourceLabel}`)
    if (hideUnavailableProxies) qualifiers.push('with unavailable proxies hidden')
    const suffix = qualifiers.length > 0 ? ` ${qualifiers.join(' ')}` : ''
    return {
      kind: 'no-search-results',
      title: 'No matching proxies',
      description: `No proxies matched "${trimmedSearch}"${suffix}.`,
      showClearSearch: true,
      showClearSource: Boolean(selectedSourceLabel)
    }
  }

  return null
}
