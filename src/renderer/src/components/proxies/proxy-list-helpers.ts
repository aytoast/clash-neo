import { isInfoNodeName } from '../../utils/clean-nodes'

export interface ProxiesEmptyState {
  kind: 'no-sources' | 'empty-source' | 'no-search-results' | 'no-groups'
  title: string
  description: string
  showClearSearch: boolean
  showClearSource: boolean
}

/** True when a proxy group has at least one non-info leaf node or nested renderable group. */
export function hasRenderableGroupMembers(
  group: Pick<IMihomoMixedGroup, 'name' | 'all'> | undefined,
  groupMap: ReadonlyMap<string, Pick<IMihomoMixedGroup, 'name' | 'all'>>,
  visited: ReadonlySet<string> = new Set()
): boolean {
  if (!group || !Array.isArray(group.all) || visited.has(group.name)) return false
  const nextVisited = new Set(visited)
  nextVisited.add(group.name)
  return group.all.some((member) => {
    if (!member || !member.name || isInfoNodeName(member.name)) return false
    const nested = groupMap.get(member.name)
    if (nested) return hasRenderableGroupMembers(nested, groupMap, nextVisited)
    return true
  })
}

export function resolveProxiesEmptyState(params: {
  hasProfiles: boolean
  selectedSourceLabel: string | null
  searchValue: string
  hasActiveFilters?: boolean
  groupCount: number
  visibleRowCounts: readonly number[]
  hideUnavailableProxies?: boolean
}): ProxiesEmptyState | null {
  const {
    hasProfiles,
    selectedSourceLabel,
    searchValue,
    hasActiveFilters = false,
    groupCount,
    visibleRowCounts,
    hideUnavailableProxies = false
  } = params
  const trimmedSearch = searchValue.trim()
  const isSearching = trimmedSearch !== ''
  const isFiltering = isSearching || hasActiveFilters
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

  if (isFiltering && !hasVisibleRows) {
    const qualifiers: string[] = []
    if (selectedSourceLabel) qualifiers.push(`in ${selectedSourceLabel}`)
    if (hideUnavailableProxies) qualifiers.push('with unavailable proxies hidden')
    const suffix = qualifiers.length > 0 ? ` ${qualifiers.join(' ')}` : ''
    return {
      kind: 'no-search-results',
      title: 'No matching proxies',
      description: isSearching
        ? `No proxies matched "${trimmedSearch}"${suffix}.`
        : `No proxies matched active filters${suffix}.`,
      showClearSearch: true,
      showClearSource: Boolean(selectedSourceLabel)
    }
  }

  return null
}
