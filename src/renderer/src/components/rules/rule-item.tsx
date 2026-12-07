import { LuEllipsis } from 'react-icons/lu'
import React, { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { mihomoRulesDisable } from '@renderer/utils/ipc'
import { isReviewCurrentVersion } from '@renderer/review/version'
import { isGeoRuleType } from '../../utils/sources'
import { getRouteColors } from '../../utils/route-colors'
import InlineSpinner from '../base/inline-spinner'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '../ui/dropdown-menu'

export type RuleOrigin = 'override' | 'source' | 'fallback'

export function getRuleOrigin(type: string, isLocalOverride = false): RuleOrigin {
  if (isLocalOverride) return 'override'
  const norm = type.replace(/[-_]/g, '').toUpperCase()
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
  striped?: boolean
  grouped?: boolean
  onInspect?: () => void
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
    onInspect,
    onEdit,
    onDelete,
    isOverride,
    originLabel,
    bordered = true,
    striped = false,
    grouped = false
  } = props
  const { t } = useTranslation()
  const ruleIndex = props.index ?? listIndex

  const [isEnabled, setIsEnabled] = useState(!extra?.disabled)
  const [toggling, setToggling] = useState(false)

  useEffect(() => {
    setIsEnabled(!extra?.disabled)
  }, [extra?.disabled])

  const handleToggle = async (v: boolean): Promise<void> => {
    setIsEnabled(v)
    setToggling(true)
    try {
      await mihomoRulesDisable({ [ruleIndex]: !v })
    } catch (error) {
      console.error('Failed to toggle rule:', error)
      setIsEnabled(!v)
    } finally {
      setToggling(false)
    }
  }

  const origin = getRuleOrigin(type, Boolean(isOverride))
  const originStyle = ORIGIN_STYLES[origin]
  const dbLabel = getDatabaseOriginLabelKey(type)
  const resolvedOriginLabel =
    origin === 'override'
      ? t(originStyle.key, originStyle.fallback)
      : origin === 'fallback'
        ? originLabel
          ? t('rules.origin.fallbackWithSource', {
              source: originLabel,
              defaultValue: `Fallback · ${originLabel}`
            })
          : t(originStyle.key, originStyle.fallback)
        : originLabel ||
          (isGeoRuleType(type)
            ? t(dbLabel.key, dbLabel.fallback)
            : t(originStyle.key, originStyle.fallback))
  const displayPayload = payload || '*'
  const routeBadgeClass = getRouteColors(proxy).badgeClass

  const hitsLabel =
    extra && extra.hitCount > 0
      ? extra.hitCount === 1
        ? t('rules.item.hit', {
            count: extra.hitCount,
            defaultValue: `${extra.hitCount.toLocaleString()} hit`
          })
        : t('rules.item.hits', {
            count: extra.hitCount,
            defaultValue: `${extra.hitCount.toLocaleString()} hits`
          })
      : null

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
            disabled={toggling}
            aria-busy={toggling}
            title={t('rules.item.actions', 'Rule actions')}
            aria-label={t('rules.item.actionsFor', {
              payload: displayPayload,
              defaultValue: `Rule actions for ${displayPayload}`
            })}
            className="inline-flex size-5 items-center justify-center rounded text-default-500 transition-colors hover:bg-content2 hover:text-foreground disabled:opacity-70"
          >
            {toggling ? (
              <InlineSpinner className="size-3 text-default-500" />
            ) : (
              <LuEllipsis className="size-3.5" />
            )}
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

  const rowClick = onInspect ?? onEdit

  return (
    <div
      role={rowClick ? 'button' : undefined}
      tabIndex={rowClick ? 0 : undefined}
      onClick={rowClick}
      onKeyDown={
        rowClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                rowClick()
              }
            }
          : undefined
      }
      className={`w-full h-[30px] ${bordered ? 'border-b border-divider/35' : ''} ${
        striped ? 'bg-content1/35' : 'bg-background'
      } hover:bg-content2/60 px-2.5 flex flex-row items-center gap-2 transition-[color,background-color,opacity] duration-150 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${rowClick ? 'cursor-pointer' : ''} ${!isEnabled ? 'opacity-50' : ''}`}
    >
      {/* Rule / Primary Cell (always single line) */}
      <div
        className={`flex flex-1 min-w-0 h-full items-center gap-1.5 overflow-hidden ${
          grouped ? 'pl-3' : ''
        }`}
      >
        <span
          title={displayPayload}
          className="text-xs font-medium tracking-tight text-foreground min-w-0 truncate select-text"
        >
          {displayPayload}
        </span>
        {origin === 'override' && (
          <span className="meta-tag @[540px]:hidden shrink-0 bg-amber-500/12 text-amber-700 dark:text-amber-400 font-medium">
            {resolvedOriginLabel}
          </span>
        )}
      </div>

      {/* Match Type (>= 760px) */}
      <div
        title={type}
        className="hidden @[760px]:flex w-[112px] h-full shrink-0 items-center truncate font-mono text-2xs text-default-500"
      >
        <span className="truncate">{type}</span>
      </div>

      {/* Source (>= 540px) */}
      <div
        title={resolvedOriginLabel}
        className="hidden @[540px]:flex w-[96px] @[760px]:w-[104px] h-full shrink-0 items-center overflow-hidden"
      >
        {origin === 'override' ? (
          <span className="meta-tag max-w-full bg-amber-500/12 text-amber-700 dark:text-amber-400 font-medium">
            <span className="truncate">{resolvedOriginLabel}</span>
          </span>
        ) : (
          <span className={`truncate text-2xs ${originStyle.className}`}>
            {resolvedOriginLabel}
          </span>
        )}
      </div>

      {/* Hit Count (>= 640px) */}
      <div className="hidden @[640px]:flex w-[64px] h-full shrink-0 items-center justify-end font-mono text-2xs tabular-nums whitespace-nowrap text-default-500">
        {hitsLabel ?? ''}
      </div>

      {/* Route Badge (always visible) */}
      <div
        title={proxy}
        className="flex w-[92px] @[540px]:w-[116px] h-full shrink-0 items-center justify-end @[540px]:justify-start overflow-hidden"
      >
        <span className={`metric-badge max-w-full font-mono flag-emoji ${routeBadgeClass}`}>
          <span className="truncate">{proxy}</span>
        </span>
      </div>

      {/* Actions Menu (always visible) */}
      <div className="flex w-6 h-full shrink-0 items-center justify-center">{actionsMenu}</div>
    </div>
  )
}

export default React.memo(RuleItem)
