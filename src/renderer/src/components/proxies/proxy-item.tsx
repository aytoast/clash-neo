import React, { useMemo, useState, useCallback } from 'react'
import { FaMapPin } from 'react-icons/fa6'
import { LuCheck, LuChevronRight, LuInfo } from 'react-icons/lu'
import { useTranslation } from 'react-i18next'
import { KeyedMutator } from 'swr'
import { mihomoUnfixedProxy } from '@renderer/utils/ipc'
import { cleanNodeName } from '@renderer/utils/clean-nodes'
import { formatLatency, latencyBadgeClass } from '@renderer/utils/format'
import { countryCodeToFlag } from '../../../../shared/proxy-tags'
import type { ProxyHealthInfo } from '../../../../shared/proxy-health'
import { proxyOptionKind } from './proxy-option-kind'

interface Props {
  showProxyKind?: boolean
  lastInGroup?: boolean
  onOpenGroup?: (name: string) => void
  mutateProxies: KeyedMutator<IMihomoMixedGroup[]>
  onProxyDelay: (proxy: IMihomoProxy | IMihomoGroup, url?: string) => Promise<IMihomoDelay>
  proxyDisplayMode: 'simple' | 'full'
  proxy: IMihomoProxy | IMihomoGroup
  group: IMihomoMixedGroup
  onSelect: (group: string, proxy: string) => void
  selected: boolean
  isActiveExit?: boolean
  isGroupTesting?: boolean
  serverAddress?: string
  tags?: string[]
  providers?: string[]
  health?: ProxyHealthInfo
  onOpenDetail?: (
    proxy: IMihomoProxy | IMihomoGroup,
    group: IMihomoMixedGroup,
    providers?: string[],
    health?: ProxyHealthInfo
  ) => void
}

const ProxyItemBase: React.FC<Props> = (props) => {
  const { t } = useTranslation()
  const {
    mutateProxies,
    showProxyKind = true,
    onOpenGroup,
    group,
    proxy,
    selected,
    isActiveExit = false,
    onSelect,
    onProxyDelay,
    isGroupTesting = false,
    providers = [],
    health,
    onOpenDetail
  } = props

  const delay = useMemo(() => {
    if (proxy.history && proxy.history.length > 0) {
      return proxy.history[proxy.history.length - 1].delay
    }
    return -1
  }, [proxy.history])

  const [loading, setLoading] = useState(false)

  const isLoading = loading || isGroupTesting

  const delayText = useMemo(
    () =>
      formatLatency(delay, {
        untested: t('proxies.delay.test'),
        timeout: t('proxies.delay.timeout')
      }),
    [delay, t]
  )

  const onDelay = useCallback((): void => {
    setLoading(true)
    onProxyDelay(proxy, group.testUrl).finally(() => {
      mutateProxies()
      setLoading(false)
    })
  }, [proxy, group.testUrl, onProxyDelay, mutateProxies])

  const groupCountryCode = useMemo(
    () =>
      'all' in proxy && countryCodeToFlag(proxy.name) ? proxy.name.trim().toLowerCase() : null,
    [proxy]
  )

  const displayName = useMemo(
    () => ('all' in proxy ? proxy.name : cleanNodeName(proxy.name)),
    [proxy]
  )

  const fixed = useMemo(() => group.fixed && group.fixed === proxy.name, [group.fixed, proxy.name])
  const kind = proxyOptionKind(proxy)
  const activate = (): void => {
    onSelect(group.name, proxy.name)
  }

  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      onClick={activate}
      data-review-option={proxy.name}
      data-review-parent={group.name}
      data-review-option-kind={kind}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          activate()
        }
      }}
      data-selected={selected ? 'true' : undefined}
      data-active-exit={isActiveExit ? 'true' : undefined}
      className={`relative flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 overflow-hidden px-3 py-2 text-left transition-[color,background-color,box-shadow,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${
        isActiveExit
          ? 'bg-primary/[0.14]'
          : selected
            ? 'bg-primary/[0.10]'
            : 'bg-content1 hover:bg-content2/75'
      }`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <span
          aria-hidden="true"
          className="inline-flex size-3.5 shrink-0 items-center justify-center"
        >
          {selected && (
            <LuCheck
              className={`size-3.5 ${
                isActiveExit ? 'text-emerald-600 dark:text-emerald-400' : 'text-primary'
              }`}
            />
          )}
        </span>
        {groupCountryCode && (
          <span
            className={`fi fi-${groupCountryCode} rounded-xs text-xs shrink-0`}
            aria-hidden="true"
          />
        )}
        <span
          title={proxy.name}
          className={`flag-emoji truncate text-sm tracking-tight ${
            selected ? 'font-semibold text-foreground' : 'font-medium text-foreground'
          }`}
        >
          {displayName}
        </span>
        {showProxyKind && kind === 'group' && (
          <span className="truncate text-xs text-default-500">
            {'now' in proxy && proxy.now ? cleanNodeName(proxy.now) : 'Group'}
          </span>
        )}
      </div>

      <div
        className="flex shrink-0 items-center gap-1.5"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {fixed && (
          <button
            type="button"
            title={t('proxies.unpin')}
            aria-label={t('proxies.unpin')}
            onClick={async () => {
              await mihomoUnfixedProxy(group.name)
              mutateProxies()
            }}
            className="page-icon-button-quiet text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/12"
          >
            <FaMapPin className="size-3" />
          </button>
        )}
        <button
          type="button"
          title={`Test ${displayName}`}
          disabled={isLoading}
          onClick={() => onDelay()}
          className={`metric-badge min-w-[56px] font-mono tabular-nums transition-opacity hover:opacity-85 disabled:opacity-60 ${latencyBadgeClass(delay)}`}
        >
          {isLoading ? '...' : delayText}
        </button>
        {showProxyKind && kind === 'group' && (
          <button
            type="button"
            data-review-open-option={proxy.name}
            aria-label={`Open ${displayName}`}
            className="page-icon-button-quiet"
            onClick={() => onOpenGroup?.(proxy.name)}
          >
            <LuChevronRight className="size-4 text-default-500" aria-hidden="true" />
          </button>
        )}
        {onOpenDetail && !(showProxyKind && kind === 'group') && (
          <button
            type="button"
            aria-label="Proxy details"
            title="Details"
            onClick={() => onOpenDetail(proxy, group, providers, health)}
            className="page-icon-button-quiet"
          >
            <LuInfo className="size-3.5" />
          </button>
        )}
      </div>
    </div>
  )
}

const ProxyItem = React.memo(ProxyItemBase, (prevProps, nextProps) => {
  return (
    prevProps.showProxyKind === nextProps.showProxyKind &&
    prevProps.lastInGroup === nextProps.lastInGroup &&
    prevProps.onOpenGroup === nextProps.onOpenGroup &&
    prevProps.proxy.name === nextProps.proxy.name &&
    prevProps.proxy.history === nextProps.proxy.history &&
    prevProps.selected === nextProps.selected &&
    prevProps.isActiveExit === nextProps.isActiveExit &&
    prevProps.proxyDisplayMode === nextProps.proxyDisplayMode &&
    prevProps.group.fixed === nextProps.group.fixed &&
    prevProps.isGroupTesting === nextProps.isGroupTesting &&
    prevProps.serverAddress === nextProps.serverAddress &&
    prevProps.tags === nextProps.tags &&
    prevProps.health === nextProps.health
  )
})

ProxyItem.displayName = 'ProxyItem'

export default ProxyItem
