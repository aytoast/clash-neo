import React, { useMemo, useState, useCallback } from 'react'
import { FaMapPin } from 'react-icons/fa6'
import { LuCheck, LuChevronRight, LuInfo } from 'react-icons/lu'
import { useTranslation } from 'react-i18next'
import { KeyedMutator } from 'swr'
import { mihomoUnfixedProxy } from '@renderer/utils/ipc'
import { cleanNodeName, resolveFlagCode, stripLeadingFlagEmoji } from '@renderer/utils/clean-nodes'
import { formatLatency, latencyBadgeClass } from '@renderer/utils/format'
import { ROUTE_COLORS } from '@renderer/utils/route-colors'
import InlineSpinner from '@renderer/components/base/inline-spinner'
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
  activeConnections?: number
  isGroupTesting?: boolean
  isSwitching?: boolean
  serverAddress?: string
  tags?: string[]
  providers?: string[]
  health?: ProxyHealthInfo
  onOpenConnections?: () => void
  onUnpin?: (groupName: string) => Promise<void> | void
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
    activeConnections = 0,
    onSelect,
    onProxyDelay,
    isGroupTesting = false,
    onOpenConnections,
    onUnpin,
    isSwitching = false,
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
  const showReloading = isLoading || delay < 0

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

  const nodeFlagCode = useMemo(() => resolveFlagCode(proxy.name), [proxy.name])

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
      className={`relative flex h-[30px] w-full cursor-pointer items-center justify-between gap-1.5 overflow-hidden px-2.5 text-left transition-[color,background-color,box-shadow,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${
        isActiveExit
          ? 'bg-primary/[0.14]'
          : selected
            ? 'bg-primary/[0.10]'
            : 'bg-transparent hover:bg-content2/65'
      }`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <span
          aria-hidden="true"
          className="inline-flex size-3 shrink-0 items-center justify-center"
        >
          {isSwitching ? (
            <InlineSpinner className="size-3 text-primary" />
          ) : (
            selected && (
              <LuCheck className={`size-3 ${isActiveExit ? 'text-primary' : 'text-default-500'}`} />
            )
          )}
        </span>
        {nodeFlagCode && (
          <span
            className={`fi fi-${nodeFlagCode} rounded-xs text-2xs shrink-0`}
            aria-hidden="true"
          />
        )}
        <span
          title={proxy.name}
          className={`flag-emoji truncate text-xs tracking-tight ${
            selected ? 'font-semibold text-foreground' : 'font-medium text-foreground'
          }`}
        >
          {nodeFlagCode ? stripLeadingFlagEmoji(displayName) : displayName}
        </span>
        {isActiveExit && (
          <span
            title="Default exit for unmatched proxied traffic"
            className="meta-tag shrink-0 bg-primary/12 font-medium text-primary"
          >
            Default
          </span>
        )}
        {showProxyKind && kind === 'group' && (
          <span className="truncate text-2xs text-default-500">
            {'now' in proxy && proxy.now ? cleanNodeName(proxy.now) : 'Group'}
          </span>
        )}
      </div>

      <div
        className="flex shrink-0 items-center gap-1"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {fixed && (
          <button
            type="button"
            title={t('proxies.unpin')}
            aria-label={t('proxies.unpin')}
            onClick={async () => {
              if (onUnpin) {
                await onUnpin(group.name)
              } else {
                await mihomoUnfixedProxy(group.name)
                mutateProxies()
              }
            }}
            className="inline-flex size-5 items-center justify-center rounded text-amber-700 transition-colors hover:bg-amber-500/12 dark:text-amber-400"
          >
            <FaMapPin className="size-2.5" />
          </button>
        )}
        {activeConnections > 0 &&
          (onOpenConnections ? (
            <button
              type="button"
              title={`${activeConnections} active ${activeConnections === 1 ? 'connection' : 'connections'} in use — open Activity`}
              aria-label={`${activeConnections} active ${activeConnections === 1 ? 'connection' : 'connections'} in use — open Activity`}
              onClick={onOpenConnections}
              className={`metric-badge inline-flex items-center gap-1 font-mono tabular-nums transition-opacity hover:opacity-85 ${ROUTE_COLORS.proxied.badgeClass}`}
            >
              <span
                aria-hidden="true"
                className={`size-1.5 rounded-full ${ROUTE_COLORS.proxied.dotClass}`}
              />
              <span>{activeConnections}</span>
            </button>
          ) : (
            <span
              title={`${activeConnections} active ${activeConnections === 1 ? 'connection' : 'connections'} in use`}
              className={`metric-badge inline-flex items-center gap-1 font-mono tabular-nums ${ROUTE_COLORS.proxied.badgeClass}`}
            >
              <span
                aria-hidden="true"
                className={`size-1.5 rounded-full ${ROUTE_COLORS.proxied.dotClass}`}
              />
              <span>{activeConnections}</span>
            </span>
          ))}
        <button
          type="button"
          title={delay < 0 ? `Testing ${displayName} latency` : `Test ${displayName}`}
          aria-busy={showReloading}
          disabled={isLoading}
          onClick={() => onDelay()}
          className={`metric-badge min-w-[46px] font-mono tabular-nums transition-opacity hover:opacity-85 disabled:opacity-75 ${latencyBadgeClass(delay)}`}
        >
          {showReloading ? <InlineSpinner className="size-2.5" /> : delayText}
        </button>
        {showProxyKind && kind === 'group' && (
          <button
            type="button"
            data-review-open-option={proxy.name}
            aria-label={`Open ${displayName}`}
            className="inline-flex size-5 items-center justify-center rounded text-default-500 transition-colors hover:bg-content2 hover:text-foreground"
            onClick={() => onOpenGroup?.(proxy.name)}
          >
            <LuChevronRight className="size-3.5" aria-hidden="true" />
          </button>
        )}
        {onOpenDetail && !(showProxyKind && kind === 'group') && (
          <button
            type="button"
            aria-label="Proxy details"
            title="Details"
            onClick={() => onOpenDetail(proxy, group, providers, health)}
            className="inline-flex size-5 items-center justify-center rounded text-default-500 transition-colors hover:bg-content2 hover:text-foreground"
          >
            <LuInfo className="size-3" />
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
    prevProps.activeConnections === nextProps.activeConnections &&
    prevProps.proxyDisplayMode === nextProps.proxyDisplayMode &&
    prevProps.group.fixed === nextProps.group.fixed &&
    prevProps.isGroupTesting === nextProps.isGroupTesting &&
    prevProps.isSwitching === nextProps.isSwitching &&
    prevProps.serverAddress === nextProps.serverAddress &&
    prevProps.tags === nextProps.tags &&
    prevProps.health === nextProps.health &&
    prevProps.onOpenConnections === nextProps.onOpenConnections &&
    prevProps.onUnpin === nextProps.onUnpin
  )
})

ProxyItem.displayName = 'ProxyItem'

export default ProxyItem
