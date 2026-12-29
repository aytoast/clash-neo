import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { TrafficUsageTimelineSession } from '../../../../shared/trafficUsage'
import { buildDemoLiveConnections } from '../../utils/browser-shim'
import { buildThroughputHistogram, niceScaleCeiling } from '../base/throughput-bars'
import {
  buildBulkCloseModalCopy,
  buildHistoryFilterStats,
  createBulkCloseSnapshot,
  executeBulkClose,
  filterAndSortHistorySessions,
  formatActivityTimingLabel,
  formatDurationShort,
  getFeedAxisLabels,
  groupActivityByGeoSite,
  matchConnectionForFeedItem,
  reconcileBulkCloseSnapshot,
  resolveBulkClosePlan,
  resolveEffectiveSortKey,
  UNMATCHED_GEOSITE,
  type ActivityTimelineItem
} from './activity-helpers'
import ConnectionTimeline, {
  buildOverviewConcurrencySeries,
  computeDevToolsTimeBounds,
  computePercentSpan,
  computeTimelineBarBounds,
  computeTimelinePanAnchor,
  packDevToolsOverviewBands,
  resolveTimelineRowAction,
  timelineXOf
} from './connection-timeline'

vi.mock('@renderer/utils/calc', () => ({
  calcTraffic: (bytes: number) => `${bytes} B`
}))
vi.mock('@renderer/utils/dayjs', async () => {
  const dayjsMod = await import('dayjs')
  return { default: dayjsMod.default }
})
vi.mock('@renderer/utils/format', () => ({
  formatTraffic: (bytes: number) => `${bytes} B`
}))

function makeConn(overrides: {
  id: string
  host?: string
  process?: string
  chains?: string[]
  isActive?: boolean
  start?: string
}): IMihomoConnectionDetail {
  return {
    id: overrides.id,
    metadata: {
      network: 'tcp',
      type: 'HTTPS',
      sourceIP: '127.0.0.1',
      sourceGeoIP: [],
      sourceIPASN: '',
      destinationIP: '1.1.1.1',
      destinationGeoIP: [],
      destinationIPASN: '',
      sourcePort: '50000',
      destinationPort: '443',
      inboundIP: '127.0.0.1',
      inboundPort: '7890',
      inboundName: 'mixed-in',
      inboundUser: '',
      host: overrides.host ?? 'example.com',
      dnsMode: 'normal',
      uid: 0,
      process: overrides.process ?? 'chrome.exe',
      processPath: '/usr/bin/chrome',
      specialProxy: '',
      specialRules: '',
      remoteDestination: '',
      dscp: 0,
      sniffHost: ''
    },
    upload: 100,
    download: 200,
    start: overrides.start ?? new Date().toISOString(),
    chains: overrides.chains ?? ['ProxyA'],
    providerChains: [],
    rule: 'MATCH',
    rulePayload: '',
    isActive: overrides.isActive ?? true
  }
}

describe('resolveBulkClosePlan', () => {
  const baseFilters = {
    statusFilter: 'all' as const,
    routeFilter: 'all' as const,
    selectedProvider: 'all',
    selectedDomain: 'all',
    selectedApp: 'all',
    healthFilter: 'all' as const,
    filter: ''
  }

  it('uses fast close-all only when no filters including status/health are active and not paused', () => {
    const now = 1_000_000_000
    const active = makeConn({ id: 'a1', isActive: true })
    const closedVisible = makeConn({ id: 'c1', isActive: false })
    const closedOld = makeConn({ id: 'c2', isActive: false })
    const endTimes: Record<string, number> = {
      c1: now - 10_000,
      c2: now - 4_000_000
    }

    const plan = resolveBulkClosePlan({
      filteredConnections: [active, closedVisible, closedOld],
      filters: baseFilters,
      isPaused: false,
      windowStartMs: now - 3_600_000,
      getConnectionEndMs: (c) => endTimes[c.id] ?? now
    })

    expect(plan.useFastCloseAll).toBe(true)
    expect(plan.activeIds).toEqual(['a1'])
    expect(plan.closedIds).toEqual(['c1'])
    expect(plan.targetConnections.map((c) => c.id)).toEqual(['a1', 'c1'])
  })

  it('disables fast close-all when statusFilter or healthFilter is active or paused', () => {
    const now = 1_000_000_000
    const active = makeConn({ id: 'a1', isActive: true })
    const closedVisible = makeConn({ id: 'c1', isActive: false })

    const closedOnly = resolveBulkClosePlan({
      filteredConnections: [closedVisible],
      filters: { ...baseFilters, statusFilter: 'closed' },
      isPaused: false,
      windowStartMs: now - 3_600_000,
      getConnectionEndMs: () => now - 5000
    })
    expect(closedOnly.useFastCloseAll).toBe(false)
    expect(closedOnly.activeIds).toEqual([])
    expect(closedOnly.closedIds).toEqual(['c1'])

    const issuesOnly = resolveBulkClosePlan({
      filteredConnections: [active],
      filters: { ...baseFilters, healthFilter: 'issues' },
      isPaused: false,
      windowStartMs: now - 3_600_000,
      getConnectionEndMs: () => now
    })
    expect(issuesOnly.useFastCloseAll).toBe(false)
    expect(issuesOnly.activeIds).toEqual(['a1'])
    expect(issuesOnly.closedIds).toEqual([])

    const pausedPlan = resolveBulkClosePlan({
      filteredConnections: [active],
      filters: baseFilters,
      isPaused: true,
      windowStartMs: now - 3_600_000,
      getConnectionEndMs: () => now
    })
    expect(pausedPlan.useFastCloseAll).toBe(false)
  })

  it('scopes targets to the viewed past window and disables fast close-all when navigated away from Now', () => {
    const now = 10_000_000_000
    const windowEnd = now - 1_800_000 // 30m ago
    const windowStart = windowEnd - 3_600_000 // 90m ago

    const activeInWindow = makeConn({
      id: 'a-in',
      isActive: true,
      start: new Date(windowEnd - 600_000).toISOString()
    })
    const activeAfterWindow = makeConn({
      id: 'a-after',
      isActive: true,
      start: new Date(windowEnd + 300_000).toISOString()
    })
    const closedInWindow = makeConn({
      id: 'c-in',
      isActive: false,
      start: new Date(windowStart + 60_000).toISOString()
    })
    const closedBeforeWindow = makeConn({
      id: 'c-before',
      isActive: false,
      start: new Date(windowStart - 300_000).toISOString()
    })
    const closedAfterWindow = makeConn({
      id: 'c-after',
      isActive: false,
      start: new Date(windowEnd + 60_000).toISOString()
    })

    const endTimes: Record<string, number> = {
      'c-in': windowStart + 120_000,
      'c-before': windowStart - 10_000,
      'c-after': windowEnd + 120_000
    }

    const plan = resolveBulkClosePlan({
      filteredConnections: [
        activeInWindow,
        activeAfterWindow,
        closedInWindow,
        closedBeforeWindow,
        closedAfterWindow
      ],
      filters: baseFilters,
      isPaused: false,
      followNow: false,
      windowStartMs: windowStart,
      windowEndMs: windowEnd,
      getConnectionEndMs: (c) => endTimes[c.id] ?? now
    })

    expect(plan.useFastCloseAll).toBe(false)
    expect(plan.activeIds).toEqual(['a-in'])
    expect(plan.closedIds).toEqual(['c-in'])
    expect(plan.targetConnections.map((c) => c.id)).toEqual(['a-in', 'c-in'])
  })

  it('disables fast close-all when only closed connections are in scope even with statusFilter all', () => {
    const now = 10_000_000_000
    const closedVisible = makeConn({ id: 'c1', isActive: false })

    const plan = resolveBulkClosePlan({
      filteredConnections: [closedVisible],
      filters: baseFilters,
      isPaused: false,
      followNow: true,
      windowStartMs: now - 3_600_000,
      windowEndMs: now,
      getConnectionEndMs: () => now - 5_000
    })

    expect(plan.useFastCloseAll).toBe(false)
    expect(plan.activeIds).toEqual([])
    expect(plan.closedIds).toEqual(['c1'])
  })
})

describe('bulk-close snapshot reconciliation, confirmation copy, and error handling', () => {
  const baseFilters = {
    statusFilter: 'all' as const,
    routeFilter: 'all' as const,
    selectedProvider: 'all',
    selectedDomain: 'all',
    selectedApp: 'all',
    healthFilter: 'all' as const,
    filter: ''
  }

  it('prevents closing newly opened connections and disables fast close-all when live connections change while open', async () => {
    const now = 10_000_000_000
    const a1 = makeConn({ id: 'a1', isActive: true })
    const a2 = makeConn({ id: 'a2', isActive: true })
    const c1 = makeConn({ id: 'c1', isActive: false })

    const plan = resolveBulkClosePlan({
      filteredConnections: [a1, a2, c1],
      filters: baseFilters,
      isPaused: false,
      followNow: true,
      windowStartMs: now - 3_600_000,
      windowEndMs: now,
      getConnectionEndMs: (c) => (c.isActive ? now : now - 10_000)
    })
    const snapshot = createBulkCloseSnapshot({
      plan,
      statusFilter: 'all',
      isPaused: false,
      followNow: true
    })

    // While confirmation is open, a1 closes on its own and a3 opens
    const a3 = makeConn({ id: 'a3', isActive: true })
    const reconciled = reconcileBulkCloseSnapshot({
      snapshot,
      activeConnections: [a2, a3],
      closedConnections: [c1, { ...a1, isActive: false }]
    })

    expect(reconciled.activeIds).toEqual(['a2'])
    expect(reconciled.closedIds).toEqual(['c1'])
    expect(reconciled.newActiveCount).toBe(1)
    expect(reconciled.canUseFastCloseAll).toBe(false)

    const copy = buildBulkCloseModalCopy({
      snapshot,
      reconciled,
      closeAllTitle: 'Close All Connections'
    })
    expect(copy.confirmDisabled).toBe(false)
    expect(copy.content).toContain('close 1 active connection and clear 1 closed connection')
    expect(copy.content).toContain('1 newer active connection will stay open')

    const closeAllConnections = vi.fn(async () => undefined)
    const closeConnection = vi.fn(async () => undefined)
    const trashClosedConnections = vi.fn()

    const result = await executeBulkClose({
      reconciled,
      closeAllConnections,
      closeConnection,
      trashClosedConnections
    })

    expect(result.closedAllSucceeded).toBe(true)
    expect(closeAllConnections).not.toHaveBeenCalled()
    expect(closeConnection).toHaveBeenCalledTimes(1)
    expect(closeConnection).toHaveBeenCalledWith('a2')
    expect(trashClosedConnections).toHaveBeenCalledWith(new Set(['c1']))
  })

  it('updates confirmation copy and disables confirm when all targets close before confirming', async () => {
    const now = 10_000_000_000
    const a1 = makeConn({ id: 'a1', isActive: true })
    const plan = resolveBulkClosePlan({
      filteredConnections: [a1],
      filters: { ...baseFilters, selectedApp: 'chrome' },
      isPaused: false,
      followNow: true,
      windowStartMs: now - 3_600_000,
      windowEndMs: now,
      getConnectionEndMs: () => now
    })
    const snapshot = createBulkCloseSnapshot({
      plan,
      statusFilter: 'all',
      isPaused: false,
      followNow: true
    })

    const reconciled = reconcileBulkCloseSnapshot({
      snapshot,
      activeConnections: [],
      closedConnections: []
    })

    const copy = buildBulkCloseModalCopy({
      snapshot,
      reconciled,
      closeAllTitle: 'Close All Connections'
    })
    expect(copy.confirmDisabled).toBe(true)
    expect(copy.title).toBe('No connections to close')
    expect(copy.content).not.toContain('This will  matching')

    const closeAllConnections = vi.fn(async () => undefined)
    const closeConnection = vi.fn(async () => undefined)
    const trashClosedConnections = vi.fn()

    const result = await executeBulkClose({
      reconciled,
      closeAllConnections,
      closeConnection,
      trashClosedConnections
    })

    expect(result.closedAllSucceeded).toBe(true)
    expect(closeAllConnections).not.toHaveBeenCalled()
    expect(closeConnection).not.toHaveBeenCalled()
    expect(trashClosedConnections).not.toHaveBeenCalled()
  })

  it('switches copy to clearing closed connections when active targets close leaving only closed ones', () => {
    const now = 10_000_000_000
    const a1 = makeConn({ id: 'a1', isActive: true })
    const c1 = makeConn({ id: 'c1', isActive: false })
    const plan = resolveBulkClosePlan({
      filteredConnections: [a1, c1],
      filters: baseFilters,
      isPaused: false,
      followNow: true,
      windowStartMs: now - 3_600_000,
      windowEndMs: now,
      getConnectionEndMs: (c) => (c.isActive ? now : now - 5_000)
    })
    const snapshot = createBulkCloseSnapshot({
      plan,
      statusFilter: 'all',
      isPaused: false,
      followNow: true
    })

    const reconciled = reconcileBulkCloseSnapshot({
      snapshot,
      activeConnections: [],
      closedConnections: [c1]
    })

    expect(reconciled.canUseFastCloseAll).toBe(false)
    const copy = buildBulkCloseModalCopy({
      snapshot,
      reconciled,
      closeAllTitle: 'Close All Connections'
    })
    expect(copy.title).toBe('Clear closed connections')
    expect(copy.content).toBe('Remove 1 visible closed connection from the activity list?')
    expect(copy.content).not.toContain('0 active')
  })

  it('describes past-window targets accurately without claiming filters are active', () => {
    const now = 10_000_000_000
    const windowEnd = now - 1_800_000
    const a1 = makeConn({
      id: 'a1',
      isActive: true,
      start: new Date(windowEnd - 60_000).toISOString()
    })
    const plan = resolveBulkClosePlan({
      filteredConnections: [a1],
      filters: baseFilters,
      isPaused: false,
      followNow: false,
      windowStartMs: windowEnd - 3_600_000,
      windowEndMs: windowEnd,
      getConnectionEndMs: () => now
    })
    const snapshot = createBulkCloseSnapshot({
      plan,
      statusFilter: 'all',
      isPaused: false,
      followNow: false
    })
    const reconciled = reconcileBulkCloseSnapshot({
      snapshot,
      activeConnections: [a1],
      closedConnections: []
    })

    const copy = buildBulkCloseModalCopy({
      snapshot,
      reconciled,
      closeAllTitle: 'Close All Connections'
    })
    expect(copy.title).toBe('Close connections in window')
    expect(copy.content).toBe('This will close 1 active connection in this time window.')
    expect(copy.content).not.toContain('matching current filters')
  })

  it('reports partial individual close failures, retains failed IDs for retry, and defers trashing closed connections until retry succeeds', async () => {
    const now = 10_000_000_000
    const a1 = makeConn({ id: 'a1', isActive: true })
    const a2 = makeConn({ id: 'a2', isActive: true })
    const a3 = makeConn({ id: 'a3', isActive: true })
    const c1 = makeConn({ id: 'c1', isActive: false })

    const plan = resolveBulkClosePlan({
      filteredConnections: [a1, a2, a3, c1],
      filters: { ...baseFilters, routeFilter: 'proxied' },
      isPaused: false,
      followNow: true,
      windowStartMs: now - 3_600_000,
      windowEndMs: now,
      getConnectionEndMs: (c) => (c.isActive ? now : now - 5_000)
    })
    const snapshot = createBulkCloseSnapshot({
      plan,
      statusFilter: 'all',
      isPaused: false,
      followNow: true
    })
    const reconciled = reconcileBulkCloseSnapshot({
      snapshot,
      activeConnections: [a1, a2, a3],
      closedConnections: [c1]
    })

    const closeAllConnections = vi.fn(async () => undefined)
    const closeConnection = vi.fn(async (id: string) => {
      if (id === 'a2' || id === 'a3') {
        throw new Error(`timeout closing ${id}`)
      }
    })
    const trashClosedConnections = vi.fn()

    const firstAttempt = await executeBulkClose({
      reconciled,
      closeAllConnections,
      closeConnection,
      trashClosedConnections
    })

    expect(firstAttempt.closedAllSucceeded).toBe(false)
    expect(firstAttempt.succeededActiveCount).toBe(1)
    expect(firstAttempt.failedActiveIds).toEqual(['a2', 'a3'])
    expect(firstAttempt.errorMessage).toContain('Closed 1 of 3 active connections, but 2 failed')
    expect(firstAttempt.errorMessage).toContain('timeout closing a2')
    expect(trashClosedConnections).not.toHaveBeenCalled()

    const retrySnapshot = {
      ...snapshot,
      activeIds: firstAttempt.failedActiveIds,
      useFastCloseAll: false,
      lastError: firstAttempt.errorMessage
    }
    const retryReconciled = reconcileBulkCloseSnapshot({
      snapshot: retrySnapshot,
      activeConnections: [a2, a3],
      closedConnections: [c1]
    })
    const retryCopy = buildBulkCloseModalCopy({
      snapshot: retrySnapshot,
      reconciled: retryReconciled,
      closeAllTitle: 'Close All Connections'
    })
    expect(retryCopy.confirmText).toBe('Retry')
    expect(retryCopy.content).toContain('Closed 1 of 3 active connections, but 2 failed')
    expect(retryCopy.content).toContain('close 2 active connections and clear 1 closed connection')

    const retryCloseConnection = vi.fn(async () => undefined)
    const retryResult = await executeBulkClose({
      reconciled: retryReconciled,
      closeAllConnections,
      closeConnection: retryCloseConnection,
      trashClosedConnections
    })

    expect(retryResult.closedAllSucceeded).toBe(true)
    expect(retryCloseConnection).toHaveBeenCalledTimes(2)
    expect(retryCloseConnection).toHaveBeenCalledWith('a2')
    expect(retryCloseConnection).toHaveBeenCalledWith('a3')
    expect(trashClosedConnections).toHaveBeenCalledWith(new Set(['c1']))
  })

  it('reports fast close-all failure without trashing closed connections', async () => {
    const now = 10_000_000_000
    const a1 = makeConn({ id: 'a1', isActive: true })
    const c1 = makeConn({ id: 'c1', isActive: false })

    const plan = resolveBulkClosePlan({
      filteredConnections: [a1, c1],
      filters: baseFilters,
      isPaused: false,
      followNow: true,
      windowStartMs: now - 3_600_000,
      windowEndMs: now,
      getConnectionEndMs: (c) => (c.isActive ? now : now - 5_000)
    })
    const snapshot = createBulkCloseSnapshot({
      plan,
      statusFilter: 'all',
      isPaused: false,
      followNow: true
    })
    const reconciled = reconcileBulkCloseSnapshot({
      snapshot,
      activeConnections: [a1],
      closedConnections: [c1]
    })

    const trashClosedConnections = vi.fn()
    const result = await executeBulkClose({
      reconciled,
      closeAllConnections: async () => {
        throw new Error('core unreachable')
      },
      closeConnection: async () => undefined,
      trashClosedConnections
    })

    expect(result.closedAllSucceeded).toBe(false)
    expect(result.failedActiveIds).toEqual(['a1'])
    expect(result.errorMessage).toBe('Failed to close active connections: core unreachable.')
    expect(trashClosedConnections).not.toHaveBeenCalled()
  })
})

describe('history activity filters and sorting', () => {
  const sessions: TrafficUsageTimelineSession[] = [
    {
      host: 'api.github.com',
      process: 'git.exe',
      outbound: 'HK-01',
      upload: 500,
      download: 1000,
      total: 1500,
      count: 3,
      lastSeen: 2000,
      spans: [{ startMs: 1000, endMs: 2000, upload: 500, download: 1000 }]
    },
    {
      host: 'mygithub.com',
      process: 'curl',
      outbound: 'DIRECT',
      upload: 200,
      download: 3000,
      total: 3200,
      count: 1,
      lastSeen: 1500,
      spans: [{ startMs: 1000, endMs: 1500, upload: 200, download: 3000 }]
    },
    {
      host: 'ads.tracker.net',
      process: 'chrome.exe',
      outbound: 'REJECT',
      upload: 10,
      download: 20,
      total: 30,
      count: 1,
      lastSeen: 3000,
      spans: [{ startMs: 2500, endMs: 3000, upload: 10, download: 20 }]
    }
  ]

  const providersMap = {
    'HK-01': ['AirportA']
  }

  it('searches the same GeoSite labels that group live and historical activity', () => {
    const geoSiteLabel = (host: string, sniffHost?: string) =>
      [host, sniffHost].includes('api.github.com') ? 'DEVELOPER' : UNMATCHED_GEOSITE
    const history = filterAndSortHistorySessions({
      sessions,
      proxyProvidersMap: providersMap,
      routeFilter: 'all',
      selectedProvider: 'all',
      selectedDomain: 'all',
      selectedApp: 'all',
      query: 'developer',
      geoSiteLabel,
      sortBy: 'time',
      direction: 'desc'
    })
    expect(history.map((item) => item.title)).toEqual(['api.github.com'])

    const live = {
      id: 'now',
      title: '192.0.2.1',
      sniffHost: 'api.github.com',
      startMs: 2100,
      endMs: 2300,
      total: 10,
      isActive: true
    }
    const unknown = { ...live, id: 'ip-only', sniffHost: undefined }
    const groups = groupActivityByGeoSite([unknown, live, ...history], geoSiteLabel)
    expect(groups.map((group) => group.label)).toEqual(['DEVELOPER', 'Unmatched'])
    expect(groups[0].items).toEqual([live, ...history])
    expect(groups[1].items).toEqual([unknown])
  })

  it('derives accurate filter counts and options from history sessions', () => {
    const stats = buildHistoryFilterStats(sessions, providersMap)
    expect(stats.totalCount).toBe(3)
    expect(stats.proxiedCount).toBe(2)
    expect(stats.directCount).toBe(1)
    expect(stats.providerOptions).toEqual([
      { name: 'AirportA', count: 1 },
      { name: 'Direct', count: 1 },
      { name: 'Reject', count: 1 }
    ])
    expect(stats.domainOptions.map((d) => d.name)).toEqual([
      'github.com',
      'mygithub.com',
      'tracker.net'
    ])
  })

  it('filters history sessions by provider and exact base domain without substring false positives', () => {
    const byProvider = filterAndSortHistorySessions({
      sessions,
      proxyProvidersMap: providersMap,
      routeFilter: 'all',
      selectedProvider: 'AirportA',
      selectedDomain: 'all',
      selectedApp: 'all',
      query: '',
      sortBy: 'time',
      direction: 'desc'
    })
    expect(byProvider.map((i) => i.title)).toEqual(['api.github.com'])
    expect(byProvider[0].isHistorical).toBe(true)

    const byDomain = filterAndSortHistorySessions({
      sessions,
      proxyProvidersMap: providersMap,
      routeFilter: 'all',
      selectedProvider: 'all',
      selectedDomain: 'github.com',
      selectedApp: 'all',
      query: '',
      sortBy: 'time',
      direction: 'desc'
    })
    expect(byDomain.map((i) => i.title)).toEqual(['api.github.com'])
  })

  it('falls back unsupported history sort options to time and applies supported sorts', () => {
    expect(resolveEffectiveSortKey('uploadSpeed', true)).toBe('time')
    expect(resolveEffectiveSortKey('downloadSpeed', true)).toBe('time')
    expect(resolveEffectiveSortKey('rule', true)).toBe('time')
    expect(resolveEffectiveSortKey('upload', true)).toBe('upload')
    expect(resolveEffectiveSortKey('rule', false)).toBe('rule')

    const sortedByUploadSpeedFallback = filterAndSortHistorySessions({
      sessions,
      proxyProvidersMap: providersMap,
      routeFilter: 'all',
      selectedProvider: 'all',
      selectedDomain: 'all',
      selectedApp: 'all',
      query: '',
      sortBy: 'uploadSpeed',
      direction: 'desc'
    })
    expect(sortedByUploadSpeedFallback.map((i) => i.title)).toEqual([
      'ads.tracker.net',
      'api.github.com',
      'mygithub.com'
    ])

    const sortedByDownloadAsc = filterAndSortHistorySessions({
      sessions,
      proxyProvidersMap: providersMap,
      routeFilter: 'all',
      selectedProvider: 'all',
      selectedDomain: 'all',
      selectedApp: 'all',
      query: '',
      sortBy: 'download',
      direction: 'asc'
    })
    expect(sortedByDownloadAsc.map((i) => i.title)).toEqual([
      'ads.tracker.net',
      'api.github.com',
      'mygithub.com'
    ])
  })
})

describe('historical feed labels and connection matching', () => {
  it('labels live trailing windows with Now and past windows with explicit timestamps', () => {
    const now = new Date('2026-12-02T14:30:00Z').getTime()
    const live = getFeedAxisLabels(now, 24 * 60 * 60 * 1000, true, now)
    expect(live.isLiveNow).toBe(true)
    expect(live.leftLabel).toBe('-24h')
    expect(live.rightLabel).toBe('Now →')
    expect(live.rowTitle).toContain('Now on right')

    const pastEnd = now - 24 * 60 * 60 * 1000
    const past = getFeedAxisLabels(pastEnd, 24 * 60 * 60 * 1000, false, now)
    expect(past.isLiveNow).toBe(false)
    expect(past.rightLabel).not.toContain('Now')
    expect(past.leftLabel).not.toBe('-24h')
    expect(past.rowTitle).not.toContain('Now on right')
  })

  it('never matches historical items to current connections or falls back to host-only matches', () => {
    const conn = makeConn({ id: 'live-1', host: 'example.com', process: 'firefox.exe' })
    const historicalItem: ActivityTimelineItem = {
      id: 'example.com::firefox',
      title: 'example.com',
      subtitle: 'firefox',
      total: 1024,
      startMs: 1000,
      endMs: 2000,
      isHistorical: true
    }
    expect(matchConnectionForFeedItem(historicalItem, [conn])).toBeUndefined()

    const differentAppLiveItem: ActivityTimelineItem = {
      id: 'missing-id',
      title: 'example.com',
      subtitle: 'curl',
      total: 512,
      startMs: 1000,
      endMs: 2000
    }
    expect(matchConnectionForFeedItem(differentAppLiveItem, [conn])).toBeUndefined()

    const exactLiveItem: ActivityTimelineItem = {
      id: 'live-1',
      title: 'example.com',
      subtitle: 'firefox',
      total: 300,
      startMs: 1000,
      endMs: 2000
    }
    expect(matchConnectionForFeedItem(exactLiveItem, [conn])?.id).toBe('live-1')
  })

  it('passes matched live connection to onSelectItem when onSelectConnection is omitted', () => {
    const onSelectItem = vi.fn()
    const liveConn = makeConn({ id: 'live-1', host: 'example.com', process: 'chrome.exe' })
    const connById = new Map([[liveConn.id, liveConn]])

    const liveItem: ActivityTimelineItem = {
      id: 'live-1',
      title: 'example.com',
      subtitle: 'chrome',
      total: 300,
      startMs: 1000,
      endMs: 2000
    }
    expect(
      resolveTimelineRowAction({
        item: liveItem,
        view: 'details',
        connections: [liveConn],
        connById,
        onSelectItem
      })
    ).toBe(true)
    expect(onSelectItem).toHaveBeenCalledWith(liveItem, 'details', liveConn)
  })

  it('formats intuitive activity duration and live/closed timing labels', () => {
    const now = new Date('2026-12-03T15:00:00Z').getTime()
    expect(formatDurationShort(12_000)).toBe('12s')
    expect(formatDurationShort(180_000)).toBe('3m')
    expect(formatDurationShort(5_400_000)).toBe('1h 30m')

    expect(
      formatActivityTimingLabel(
        { startMs: now - 180_000, endMs: now, isActive: true },
        3_600_000,
        now
      )
    ).toBe('Live · 3m')

    expect(
      formatActivityTimingLabel(
        { startMs: now - 300_000, endMs: now - 120_000, isActive: false },
        3_600_000,
        now
      )
    ).toBe('2m ago · 3m')
  })

  it('assigns unique item and span ids when same host and process cross multiple outbounds', () => {
    const multiOutboundSessions: TrafficUsageTimelineSession[] = [
      {
        host: 'daily-cloudcode-pa.googleapis.com',
        process: 'language_server.exe',
        outbound: 'SG-01',
        upload: 1000,
        download: 2000,
        total: 3000,
        count: 2,
        lastSeen: 4000,
        spans: [{ startMs: 1000, endMs: 4000, upload: 1000, download: 2000 }]
      },
      {
        host: 'daily-cloudcode-pa.googleapis.com',
        process: 'language_server.exe',
        outbound: 'JP-01',
        upload: 500,
        download: 1500,
        total: 2000,
        count: 1,
        lastSeen: 3000,
        spans: [{ startMs: 1000, endMs: 3000, upload: 500, download: 1500 }]
      }
    ]

    const items = filterAndSortHistorySessions({
      sessions: multiOutboundSessions,
      proxyProvidersMap: {},
      routeFilter: 'all',
      selectedProvider: 'all',
      selectedDomain: 'all',
      selectedApp: 'all',
      query: '',
      sortBy: 'time',
      direction: 'desc'
    })

    expect(items).toHaveLength(2)
    expect(new Set(items.map((item) => item.id)).size).toBe(2)
    const spanIds = items.flatMap((item) => item.spans?.map((sp) => sp.id) ?? [])
    expect(new Set(spanIds).size).toBe(2)
  })
})

describe('ConnectionTimeline direction, responsiveness, overflow, and historical clicks', () => {
  it('places older timestamps on the left and newer timestamps on the right to match list view', () => {
    const startMs = 1_000_000
    const windowMs = 600_000
    const endMs = startMs + windowMs
    const trackWidth = 1200

    expect(timelineXOf(startMs, startMs, windowMs, trackWidth)).toBe(0)
    expect(timelineXOf(endMs, startMs, windowMs, trackWidth)).toBe(trackWidth)

    const bar = computeTimelineBarBounds({
      itemStartMs: startMs + 100_000,
      itemEndMs: startMs + 200_000,
      startMs,
      endMs,
      windowMs,
      trackWidth,
      minWidth: 6
    })
    expect(bar.left).toBe(200)
    expect(bar.width).toBe(200)

    // Dragging right (dx > 0) pans backward toward older history on the left.
    const pannedAnchor = computeTimelinePanAnchor({
      startAnchor: endMs,
      dx: 300,
      trackWidth,
      windowMs,
      nowMs: endMs + 100_000
    })
    expect(pannedAnchor).toBe(endMs - 150_000)
  })

  it('opens the inspector callback for historical rows and spans while keeping live connection modal', () => {
    const onSelectConnection = vi.fn()
    const onSelectItem = vi.fn()
    const liveConn = makeConn({ id: 'live-1', host: 'example.com', process: 'chrome.exe' })
    const connById = new Map([[liveConn.id, liveConn]])

    const historicalItem: ActivityTimelineItem = {
      id: 'example.com::chrome.exe::SG-01',
      title: 'example.com',
      subtitle: 'chrome',
      total: 1024,
      startMs: 1000,
      endMs: 2000,
      isHistorical: true,
      badge: 'SG-01',
      spans: [{ id: 'example.com::chrome.exe::SG-01::0', startMs: 1000, endMs: 2000 }]
    }

    expect(
      resolveTimelineRowAction({
        item: historicalItem,
        spanId: historicalItem.spans?.[0].id,
        view: 'logs',
        connections: [liveConn],
        connById,
        onSelectConnection,
        onSelectItem
      })
    ).toBe(true)
    expect(onSelectItem).toHaveBeenCalledWith(historicalItem, 'logs')
    expect(onSelectConnection).not.toHaveBeenCalled()

    const liveItem: ActivityTimelineItem = {
      id: 'live-1',
      title: 'example.com',
      subtitle: 'chrome',
      total: 300,
      startMs: 1000,
      endMs: 2000
    }
    expect(
      resolveTimelineRowAction({
        item: liveItem,
        view: 'details',
        connections: [liveConn],
        connById,
        onSelectConnection,
        onSelectItem
      })
    ).toBe(true)
    expect(onSelectConnection).toHaveBeenCalledWith(liveConn, 'details')
  })

  it('keeps services flat and limits route selection to hosts in the current view', () => {
    const endMs = 1700000000000
    const item = {
      id: 'cdn',
      title: 'example.cloudfront.net',
      service: { id: 'chatgpt', name: 'ChatGPT', routable: false, evidence: 'App only' },
      subtitle: 'ChatGPT',
      total: 2048,
      startMs: endMs - 20_000,
      endMs: endMs - 10_000,
      badge: 'SG'
    }
    const props = {
      items: [
        item,
        {
          ...item,
          id: 'old',
          title: 'old.example.org',
          startMs: endMs - 7_200_000,
          endMs: endMs - 7_140_000
        }
      ],
      anchorEnd: endMs,
      followNow: false,
      windowMs: 3_600_000,
      trendData: [],
      onServiceClick: vi.fn()
    }
    const flat = renderToStaticMarkup(React.createElement(ConnectionTimeline, props))
    expect(flat).toContain('View all ChatGPT activity')
    expect(flat).toContain('Excluded from routing')
    expect(flat).toContain('Domain')
    const visible: string[] = []
    const filtered = renderToStaticMarkup(
      React.createElement(ConnectionTimeline, {
        ...props,
        serviceBar: (rows) => {
          visible.push(...rows.map((r) => r.title))
          return 'ChatGPT'
        }
      })
    )
    expect(visible).toEqual(['example.cloudfront.net'])
    expect(filtered).toContain('View only')
    expect(filtered).toContain('Transferred')
    expect(filtered).not.toContain('data-activity-service')
  })

  it('renders DevTools waterfall overview, clips group labels, and orders ticks left-to-right', () => {
    const endMs = new Date('2026-12-02T12:00:00Z').getTime()
    const windowMs = 60 * 60 * 1000
    const html = renderToStaticMarkup(
      React.createElement(ConnectionTimeline, {
        anchorEnd: endMs,
        followNow: false,
        windowMs,
        trendData: [],
        groups: [
          {
            key: 'grp-long',
            label: 'Very-Long-Group-Label-That-Should-Truncate',
            items: [
              {
                id: 'api.github.com::git.exe::SG-01',
                title: 'api.github.com',
                subtitle: 'git',
                total: 2048,
                startMs: endMs - 300_000,
                endMs: endMs - 60_000,
                isHistorical: true,
                badge: 'SG-01'
              }
            ]
          }
        ]
      })
    )

    expect(html).toContain('flag-emoji truncate text-xs font-semibold text-foreground')
    expect(html).toContain('timeline-throughput-underlay')
    expect(html).toContain('Name')
    expect(html).toContain('Route')
    expect(html).toContain('Size')
    expect(html).not.toContain('Waterfall')
    expect(html).toContain('1 / 1 connections')

    const span = computePercentSpan({
      itemStartMs: endMs - 300_000,
      itemEndMs: endMs - 60_000,
      viewStartMs: endMs - windowMs,
      viewEndMs: endMs
    })
    expect(span.visible).toBe(true)
    expect(span.leftPct).toBeCloseTo((3_300_000 / 3_600_000) * 100, 4)

    const times = Array.from(html.matchAll(/<time[^>]*>([^<]*)<\/time>/g))
      .map((m) => m[1])
      .filter(Boolean)
    expect(times.length).toBeGreaterThanOrEqual(2)
    expect(times[0]).not.toBe(times[times.length - 1])
    // Chronological: earlier minute label comes before later minute label.
    const firstMin = Number(times[0].split(':')[0]) * 60 + Number(times[0].split(':')[1])
    const secondMin = Number(times[1].split(':')[0]) * 60 + Number(times[1].split(':')[1])
    expect(firstMin).toBeLessThan(secondMin)
  })
  it('renders DevTools timeline without status dot and packs non-overlapping bands cleanly', () => {
    const base = 1_700_000_000_000
    const bounds = computeDevToolsTimeBounds({
      items: [
        { id: 'a', title: 'a', total: 100, startMs: base + 100_000, endMs: base + 200_000 },
        { id: 'b', title: 'b', total: 100, startMs: base + 210_000, endMs: base + 420_000 }
      ],
      windowStartMs: base - 3_600_000,
      windowEndMs: base + 500_000,
      autoFit: true
    })
    expect(bounds.spanMs).toBeLessThan(600_000)

    const packed = packDevToolsOverviewBands(
      [
        { id: 'seq-1', startMs: base, endMs: base + 10_000 },
        { id: 'conc-1', startMs: base + 2_000, endMs: base + 12_000 },
        { id: 'seq-2', startMs: base + 15_000, endMs: base + 25_000 }
      ],
      30_000
    )
    const byId = new Map(packed.map((p) => [p.id, p.band]))
    expect(byId.get('seq-1')).toBe(0)
    expect(byId.get('conc-1')).toBe(1)
    expect(byId.get('seq-2')).toBe(0)

    const html = renderToStaticMarkup(
      React.createElement(ConnectionTimeline, {
        windowMs: 3_600_000,
        anchorEnd: base + 300_000,
        followNow: false,
        trendData: [],
        items: [
          {
            id: 'no-dot',
            title: 'api.openai.com',
            total: 512,
            startMs: base,
            endMs: base + 10_000,
            isActive: true
          }
        ]
      })
    )
    expect(html).not.toContain('rounded-full')
    expect(html).toContain('data-testid="timeline-concurrency-chart"')
  })

  it('aggregates high-concurrency proxy, direct, and blocked spans without truncation', () => {
    const base = 1_700_000_000_000
    const span = 600_000
    const items = [
      ...Array.from({ length: 120 }, (_, i) => ({
        id: `p-${i}`,
        title: `proxy-${i}.example`,
        total: 1024,
        startMs: base + 10_000,
        endMs: base + 500_000,
        badge: 'SG-01',
        isDirect: false
      })),
      ...Array.from({ length: 45 }, (_, i) => ({
        id: `d-${i}`,
        title: `direct-${i}.local`,
        total: 512,
        startMs: base + 200_000,
        endMs: base + 550_000,
        badge: 'DIRECT',
        isDirect: true
      })),
      ...Array.from({ length: 15 }, (_, i) => ({
        id: `b-${i}`,
        title: `blocked-${i}.ads`,
        total: 0,
        startMs: base + 300_000,
        endMs: base + 350_000,
        badge: 'REJECT',
        isDirect: false
      }))
    ]
    const summary = buildOverviewConcurrencySeries({
      items,
      startMs: base,
      endMs: base + span,
      bucketCount: 24
    })
    expect(summary.totalSpans).toBe(180)
    expect(summary.peakActive).toBe(180)
    expect(summary.peakStarted).toBe(120)
    const peakBucket = summary.buckets.find((b) => b.totalActive === 180)
    expect(peakBucket).toBeDefined()
    expect(peakBucket?.proxyActive).toBe(120)
    expect(peakBucket?.directActive).toBe(45)
    expect(peakBucket?.blockedActive).toBe(15)
  })
})

describe('demo Mihomo connection chains ordering', () => {
  it('orders multi-hop demo connection chains leaf-first to match Mihomo and code assumptions', () => {
    const info = buildDemoLiveConnections(1, false)
    const proxied = info.connections.filter((c) => c.chains.length > 1)
    expect(proxied.length).toBeGreaterThan(0)
    for (const conn of proxied) {
      expect(conn.chains[0]).not.toBe('Proxy')
      expect(conn.chains[conn.chains.length - 1]).toBe('Proxy')
    }
  })
})

describe('throughput time-series stability', () => {
  it('quantizes niceScaleCeiling into discrete steps so minor last-bar growth does not rescale history', () => {
    expect(niceScaleCeiling(100, 1024)).toBe(1024)
    expect(niceScaleCeiling(1050, 1024)).toBe(1250)
    expect(niceScaleCeiling(1240, 1024)).toBe(1250)
    expect(niceScaleCeiling(1300, 1024)).toBe(1500)
  })

  it('maps 60s aligned trend points 1-to-1 into 60 aligned 1h buckets without gaps', () => {
    const startMs = Math.floor(1_700_000_000_000 / 60_000) * 60_000
    const endMs = startMs + 60 * 60_000
    const trendData = Array.from({ length: 60 }, (_, i) => ({
      timestamp: startMs + i * 60_000,
      download: (i + 1) * 1024,
      upload: (i + 1) * 512
    }))
    const hist = buildThroughputHistogram({
      trendData,
      startMs,
      endMs,
      bucketCount: 60
    })
    expect(hist.buckets).toHaveLength(60)
    expect(hist.buckets.every((b) => b.downBytes > 0 && b.upBytes > 0)).toBe(true)
    expect(hist.buckets[0].downBytes).toBe(1024)
    expect(hist.buckets[59].downBytes).toBe(60 * 1024)
  })
})
