import { calcTraffic } from './calc'

export type LatencyTone = 'untested' | 'timeout' | 'fast' | 'medium' | 'slow'

export function getLatencyTone(delay: number | undefined | null): LatencyTone {
  if (delay === undefined || delay === null || delay < 0) return 'untested'
  if (delay === 0 || delay >= 9999) return 'timeout'
  if (delay < 150) return 'fast'
  if (delay < 350) return 'medium'
  return 'slow'
}

export function formatLatency(
  delay: number | undefined | null,
  labels?: { untested?: string; timeout?: string }
): string {
  if (delay === undefined || delay === null || delay < 0) {
    return labels?.untested ?? 'Untested'
  }
  if (delay === 0 || delay >= 9999) {
    return labels?.timeout ?? 'Timeout'
  }
  return `${Math.round(delay)} ms`
}

export function latencyTextClass(delay: number | undefined | null): string {
  switch (getLatencyTone(delay)) {
    case 'fast':
      return 'text-emerald-700 dark:text-emerald-400'
    case 'medium':
      return 'text-amber-700 dark:text-amber-400'
    case 'slow':
    case 'timeout':
      return 'text-rose-700 dark:text-rose-400'
    case 'untested':
    default:
      return 'text-default-600 dark:text-default-400'
  }
}

export function latencyBadgeClass(delay: number | undefined | null): string {
  switch (getLatencyTone(delay)) {
    case 'fast':
      return 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
    case 'medium':
      return 'bg-amber-500/12 text-amber-700 dark:text-amber-400'
    case 'slow':
    case 'timeout':
      return 'bg-rose-500/12 text-rose-700 dark:text-rose-400'
    case 'untested':
    default:
      return 'bg-content2 text-default-600 dark:text-default-400'
  }
}

export function formatTraffic(bytes: number): string {
  return calcTraffic(bytes)
}

export function formatThroughput(bytesPerSec: number): string {
  return `${calcTraffic(bytesPerSec)}/s`
}
