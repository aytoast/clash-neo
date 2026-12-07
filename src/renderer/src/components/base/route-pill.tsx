import React from 'react'
import { cleanNodeName, resolveFlagCode, stripLeadingFlagEmoji } from '../../utils/clean-nodes'
import { classifyRouteKind, ROUTE_COLORS } from '../../utils/route-colors'

interface RoutePillProps {
  route?: string
  isDirect?: boolean
  className?: string
}

export function getRouteDisplayLabel(route?: string, isDirect?: boolean): string {
  const raw = (route || 'DIRECT').trim()
  const kind = classifyRouteKind(raw, isDirect)
  if (kind === 'direct') return 'Direct'
  if (kind === 'blocked') return 'Blocked'
  return cleanNodeName(raw) || raw
}

export const RoutePill: React.FC<RoutePillProps> = ({ route, isDirect, className = '' }) => {
  const raw = (route || 'DIRECT').trim()
  const kind = classifyRouteKind(raw, isDirect)
  const colors = ROUTE_COLORS[kind]
  const label = getRouteDisplayLabel(raw, isDirect)
  const flagCode = resolveFlagCode(label)

  return (
    <span
      className={`metric-badge max-w-full font-mono flag-emoji ${colors.badgeClass} ${className}`.trim()}
    >
      {flagCode && (
        <span
          className={`fi fi-${flagCode} rounded-xs text-[10px] shrink-0 mr-1`}
          aria-hidden="true"
        />
      )}
      <span className="truncate">{flagCode ? stripLeadingFlagEmoji(label) : label}</span>
    </span>
  )
}

export default RoutePill
