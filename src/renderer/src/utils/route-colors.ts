export type RouteKind = 'proxied' | 'direct' | 'blocked'

export interface RouteColorToken {
  badgeClass: string
  textClass: string
  dotClass: string
  softBarClass: string
  splitBarClass: string
  barClass: string
  overviewClass: string
  svgFill: string
  svgStroke: string
  badgeVariant: 'proxy' | 'muted' | 'destructive'
}

/**
 * Semantic route colors intentionally separated from throughput colors
 * (download = emerald/green, upload = sky/blue) so route paths and traffic
 * direction never collide visually:
 * - proxied -> violet (tunneled)
 * - direct  -> neutral slate (un-tunneled baseline)
 * - blocked -> rose (rejected/dropped)
 */
export const ROUTE_COLORS: Record<RouteKind, RouteColorToken> = {
  proxied: {
    badgeClass: 'bg-violet-500/12 text-violet-700 dark:text-violet-400',
    textClass: 'text-violet-600 dark:text-violet-400',
    dotClass: 'bg-violet-500',
    softBarClass: 'bg-violet-500/[0.08]',
    splitBarClass: 'bg-violet-500/80',
    barClass: 'bg-violet-500/80 border-violet-400/70',
    overviewClass: 'bg-violet-500/85',
    svgFill: 'rgb(139 92 246 / 0.16)',
    svgStroke: 'rgb(139 92 246 / 0.85)',
    badgeVariant: 'proxy'
  },
  direct: {
    badgeClass: 'bg-default-500/12 text-default-600 dark:text-default-400',
    textClass: 'text-default-600 dark:text-default-400',
    dotClass: 'bg-default-400',
    softBarClass: 'bg-default-500/[0.08]',
    splitBarClass: 'bg-default-400/75',
    barClass: 'bg-default-400/75 border-default-400/60',
    overviewClass: 'bg-default-400/80',
    svgFill: 'rgb(113 113 122 / 0.14)',
    svgStroke: 'rgb(113 113 122 / 0.8)',
    badgeVariant: 'muted'
  },
  blocked: {
    badgeClass: 'bg-rose-500/12 text-rose-700 dark:text-rose-400',
    textClass: 'text-rose-600 dark:text-rose-400',
    dotClass: 'bg-rose-500',
    softBarClass: 'bg-rose-500/[0.08]',
    splitBarClass: 'bg-rose-500/80',
    barClass: 'bg-rose-500/80 border-rose-400/70',
    overviewClass: 'bg-rose-500/85',
    svgFill: 'rgb(244 63 94 / 0.18)',
    svgStroke: 'rgb(244 63 94 / 0.9)',
    badgeVariant: 'destructive'
  }
}

export function classifyRouteKind(route?: string, isDirect?: boolean): RouteKind {
  const upper = (route ?? 'DIRECT').trim().toUpperCase()
  if (upper === 'REJECT' || upper === 'REJECT-DROP') return 'blocked'
  if (isDirect || upper === 'DIRECT') return 'direct'
  return 'proxied'
}

export function getRouteColors(route?: string, isDirect?: boolean): RouteColorToken {
  return ROUTE_COLORS[classifyRouteKind(route, isDirect)]
}
