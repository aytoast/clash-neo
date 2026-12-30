import { clearTrafficUsage, queryTrafficUsageOverview } from '@renderer/utils/ipc'
import { legacyTrafficUsageDatabase } from '@renderer/utils/legacy-traffic-db'
import type {
  TrafficUsageAggregate,
  TrafficUsageDimension,
  TrafficUsageOverview,
  TrafficUsageTrendPoint
} from '../../../shared/trafficUsage'

export type { TrafficUsageTimelineSession } from '../../../shared/trafficUsage'
export type DataUsageType = TrafficUsageDimension
export type AggregatedData = TrafficUsageAggregate

function fillTrend(
  trend: TrafficUsageTrendPoint[],
  startTime: number,
  endTime: number,
  bucketSizeMs: number
): TrafficUsageTrendPoint[] {
  const values = new Map(trend.map((point) => [point.timestamp, point]))
  const result: TrafficUsageTrendPoint[] = []
  const first = Math.floor(startTime / bucketSizeMs) * bucketSizeMs
  const last = Math.floor(endTime / bucketSizeMs) * bucketSizeMs
  for (let timestamp = first; timestamp <= last; timestamp += bucketSizeMs) {
    result.push(values.get(timestamp) ?? { timestamp, upload: 0, download: 0 })
  }
  return result
}

export async function getTrafficOverview(
  type: DataUsageType,
  startTime: number,
  endTime: number,
  bucketSizeMs: number,
  includeRouteSamples = false
): Promise<TrafficUsageOverview> {
  const result = __LEGACY_BUILD__
    ? await legacyTrafficUsageDatabase.overview(type, startTime, endTime, bucketSizeMs)
    : await queryTrafficUsageOverview(type, startTime, endTime, bucketSizeMs, includeRouteSamples)
  return {
    ...result,
    trend: fillTrend(result.trend, startTime, endTime, bucketSizeMs)
  }
}

export async function clearTrafficUsageData(): Promise<void> {
  await legacyTrafficUsageDatabase.clear()
  if (!__LEGACY_BUILD__) await clearTrafficUsage()
}
