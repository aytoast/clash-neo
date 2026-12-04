import { LuArrowRight, LuEllipsis } from 'react-icons/lu'
import React, { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { mihomoRulesDisable } from '@renderer/utils/ipc'
import { isReviewCurrentVersion } from '@renderer/review/version'
import { Badge } from '../ui/badge'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '../ui/dropdown-menu'

export type RuleOrigin = 'override' | 'source' | 'database' | 'fallback'

export function getRuleOrigin(type: string, isLocalOverride = false): RuleOrigin {
  if (isLocalOverride) return 'override'
  const norm = type.replace(/[-_]/g, '').toUpperCase()
  if (
    norm === 'GEOIP' ||
    norm === 'GEOSITE' ||
    norm === 'MMDB' ||
    norm === 'IPASN' ||
    norm === 'SRCGEOIP' ||
    norm === 'SRCIPASN'
  ) {
    return 'database'
  }
  if (norm === 'MATCH') return 'fallback'
  return 'source'
}

export function getDatabaseOriginLabelKey(type: string): { key: string; fallback: string } {
  const norm = type.replace(/[-_]/g, '').toUpperCase()
  if (norm === 'GEOSITE') return { key: 'rules.origin.geositeDb', fallback: 'GeoSite DB' }
  if (norm === 'MMDB') return { key: 'rules.origin.mmdbDb', fallback: 'MMDB' }
  if (norm === 'IPASN' || norm === 'SRCIPASN') {
    return { key: 'rules.origin.asnDb', fallback: 'ASN DB' }
  }
  if (norm === 'GEOIP' || norm === 'SRCGEOIP') {
    return { key: 'rules.origin.geoipDb', fallback: 'GeoIP DB' }
  }
  return { key: 'rules.origin.database', fallback: 'Database' }
}

export function getDatabaseOriginLabel(type: string): string {
  return getDatabaseOriginLabelKey(type).fallback
}

const ORIGIN_STYLES: Record<RuleOrigin, { key: string; fallback: string; className: string }> = {
  override: {
    key: 'rules.origin.override',
    fallback: 'Override',
    className: 'font-semibold text-amber-700 dark:text-amber-400'
  },
  source: {
    key: 'rules.origin.source',
    fallback: 'Source',
    className: 'text-default-500'
  },
  database: {
    key: 'rules.origin.database',
    fallback: 'Database',
    className: 'text-default-500'
  },
  fallback: {
    key: 'rules.origin.fallback',
    fallback: 'Fallback',
    className: 'text-default-500'
  }
}

interface RuleItemProps extends IMihomoRulesDetail {
  index: number
  isOverride?: boolean
  originLabel?: string
  bordered?: boolean
  onEdit?: () => void
  onDelete?: () => Promise<void>
}

const RuleItem: React.FC<RuleItemProps> = (props) => {
  const {
    type,
    payload,
    proxy,
    index: listIndex,
    extra,
    onEdit,
    onDelete,
    isOverride,
    originLabel,
    bordered = true
  } = props
  const { t } = useTranslation()
  const ruleIndex = props.index ?? listIndex

  const [isEnabled, setIsEnabled] = useState(!extra?.disabled)

  useEffect(() => {
    setIsEnabled(!extra?.disabled)
  }, [extra?.disabled])

  const handleToggle = async (v: boolean): Promise<void> => {
    setIsEnabled(v)
    try {
      await mihomoRulesDisable({ [ruleIndex]: !v })
    } catch (error) {
      console.error('Failed to toggle rule:', error)
      setIsEnabled(!v)
    }
  }

  const origin = getRuleOrigin(type, Boolean(isOverride))
  const originStyle = ORIGIN_STYLES[origin]
  const dbLabel = getDatabaseOriginLabelKey(type)
  const resolvedOriginLabel =
    origin === 'database'
      ? t(dbLabel.key, dbLabel.fallback)
      : origin === 'override'
        ? t(originStyle.key, originStyle.fallback)
        : origin === 'fallback'
          ? originLabel
            ? t('rules.origin.fallbackWithSource', {
                source: originLabel,
                defaultValue: `Fallback · ${originLabel}`
              })
            : t(originStyle.key, originStyle.fallback)
          : originLabel || t(originStyle.key, originStyle.fallback)
  const displayPayload = payload || '*'
  const upperProxy = proxy.toUpperCase()
  const targetBadgeVariant =
    upperProxy === 'DIRECT'
      ? 'success'
      : upperProxy === 'REJECT' || upperProxy === 'REJECT-DROP'
        ? 'destructive'
        : 'secondary'

  const hasMenuActions = Boolean(extra || onEdit || onDelete)
  const actionsMenu = hasMenuActions ? (
    <div
      onPointerDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            title={t('rules.item.actions', 'Rule actions')}
            aria-label={t('rules.item.actionsFor', {
              payload: displayPayload,
              defaultValue: `Rule actions for ${displayPayload}`
            })}
            className="page-icon-button-quiet"
          >
            <LuEllipsis className="size-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {extra && (
            <DropdownMenuItem onSelect={() => void handleToggle(!isEnabled)}>
              {isEnabled ? t('rules.item.disable', 'Disable') : t('rules.item.enable', 'Enable')}
            </DropdownMenuItem>
          )}
          {onEdit && (
            <DropdownMenuItem onSelect={() => onEdit()}>
              {t('rules.item.edit', 'Edit')}
            </DropdownMenuItem>
          )}
          {onDelete && (
            <>
              {(extra || onEdit) && <DropdownMenuSeparator />}
              <DropdownMenuItem variant="destructive" onSelect={() => void onDelete()}>
                {t('common.delete', 'Delete')}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  ) : null

  if (isReviewCurrentVersion()) {
    return (
      <div className="page-frame page-gutter pb-2">
        <div
          className={`flex flex-col gap-1.5 rounded-2xl bg-content1 p-3 transition-opacity duration-150 ${
            !isEnabled ? 'opacity-50' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2 min-w-0">
            <span
              title={displayPayload}
              className="text-sm font-medium text-foreground flex-1 min-w-0 truncate select-text"
            >
              {displayPayload}
            </span>
            {actionsMenu}
          </div>
          <div className="row-secondary flex items-center gap-2 min-w-0 whitespace-nowrap">
            <span className="font-mono shrink-0">{type}</span>
            <span className="shrink-0">·</span>
            <span
              title={resolvedOriginLabel}
              className={`truncate min-w-0 ${originStyle.className}`}
            >
              {resolvedOriginLabel}
            </span>
            <span className="shrink-0">·</span>
            <span className="truncate min-w-0 max-w-[120px]" title={proxy}>
              → {proxy}
            </span>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      role={onEdit ? 'button' : undefined}
      tabIndex={onEdit ? 0 : undefined}
      onClick={onEdit}
      onKeyDown={
        onEdit
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onEdit()
              }
            }
          : undefined
      }
      className={`w-[calc(100%-2rem)] mx-4 my-1.5 rounded-xl ${bordered ? 'border border-divider/55' : ''} bg-content1 px-3 py-3 flex flex-col gap-1 transition-[background-color,opacity] duration-150 ease-[var(--ease-out)] hover:bg-content2/45 ${onEdit ? 'cursor-pointer' : ''} ${!isEnabled ? 'opacity-50' : ''}`}
    >
      {/* Line 1: Payload + Destination Tag + Three-dot Actions Menu */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <span
          title={displayPayload}
          className="text-sm font-medium text-foreground flex-1 min-w-0 truncate select-text"
        >
          {displayPayload}
        </span>

        <div className="flex items-center gap-1.5 shrink-0">
          <Badge size="sm" variant={targetBadgeVariant} className="max-w-[110px]" title={proxy}>
            <LuArrowRight className="size-3 shrink-0 opacity-70" />
            <span className="truncate">{proxy}</span>
          </Badge>

          {actionsMenu}
        </div>
      </div>

      {/* Line 2: Quieter Secondary Metadata */}
      <div className="flex items-center justify-between gap-2 min-w-0 whitespace-nowrap text-xs text-default-600">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-mono shrink-0">{type}</span>
          <span aria-hidden="true" className="shrink-0">
            ·
          </span>
          <span title={resolvedOriginLabel} className={`truncate min-w-0 ${originStyle.className}`}>
            {resolvedOriginLabel}
          </span>
        </div>

        {extra && extra.hitCount > 0 && (
          <span className="shrink-0 font-mono text-default-500 tabular-nums">
            {extra.hitCount === 1
              ? t('rules.item.hit', {
                  count: extra.hitCount,
                  defaultValue: `${extra.hitCount.toLocaleString()} hit`
                })
              : t('rules.item.hits', {
                  count: extra.hitCount,
                  defaultValue: `${extra.hitCount.toLocaleString()} hits`
                })}
          </span>
        )}
      </div>
    </div>
  )
}

export default React.memo(RuleItem)
