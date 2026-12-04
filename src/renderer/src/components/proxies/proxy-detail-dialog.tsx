import React, { useEffect, useRef, useState } from 'react'
import { Badge } from '@renderer/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@renderer/components/ui/dialog'
import dayjs from '@renderer/utils/dayjs'
import { DetailCopyButton, DetailRow, DetailSection } from '../base/detail-sheet-rows'
import { countryCodeToFlag } from '../../../../shared/proxy-tags'
import type { ProxyHealthInfo } from '../../../../shared/proxy-health'
import {
  resolveCountryDisplay,
  resolveHealthBreakdown,
  resolveProtocolLabel,
  resolveProxyAddressPresentation,
  resolveProxyAliveLabel,
  writeClipboardText
} from './proxy-detail-helpers'

export interface EgressWhoisDetail {
  ip?: string
  country?: string
  countryCode?: string
  city?: string
  region?: string
  asn?: number
  org?: string
  latitude?: number
  longitude?: number
}

export interface ProxyDetailData {
  name: string
  groupPath?: string
  server?: string
  proxy?: IMihomoProxy | IMihomoGroup | IMihomoMixedGroup
  providers?: string[]
  health?: ProxyHealthInfo
  egress?: EgressWhoisDetail
}

interface ProxyDetailDialogProps {
  detail: ProxyDetailData | null
  onClose: () => void
}

const CAPABILITY_KEYS = ['udp', 'tfo', 'xudp', 'uot', 'mptcp', 'smux'] as const

export const ProxyDetailDialog: React.FC<ProxyDetailDialogProps> = ({ detail, onClose }) => {
  const [copiedValue, setCopiedValue] = useState<string | null>(null)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const copySeqRef = useRef(0)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
    }
  }, [])

  useEffect(() => {
    copySeqRef.current += 1
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current)
      copyTimerRef.current = null
    }
    setCopiedValue(null)
  }, [detail?.name, detail?.server, detail?.egress?.ip, detail?.health?.ip])

  if (!detail) return null

  const { name, server, proxy, providers = [], health, egress } = detail
  const presentation = resolveProxyAddressPresentation({ server, proxy, health, egress })
  const healthBreakdown = health ? resolveHealthBreakdown(health) : null

  const countryCodeRaw = (egress?.countryCode || health?.country || '').trim().toUpperCase()
  const countryCode =
    countryCodeRaw.toLowerCase() || (countryCodeToFlag(name) ? name.trim().toLowerCase() : '')
  const countryDisplay = resolveCountryDisplay(countryCodeRaw)

  const latestPing = proxy?.history?.length ? proxy.history[proxy.history.length - 1] : null

  const capabilities = proxy
    ? CAPABILITY_KEYS.filter((k) => Boolean((proxy as unknown as Record<string, unknown>)[k]))
    : []

  const mihomoProxy = proxy && !('all' in proxy) ? (proxy as IMihomoProxy) : undefined

  const handleCopyAddress = async (value: string): Promise<void> => {
    if (!value) return
    const seq = ++copySeqRef.current
    const ok = await writeClipboardText(value)
    if (!mountedRef.current || seq !== copySeqRef.current) return
    if (!ok) {
      setCopiedValue(null)
      return
    }
    setCopiedValue(value)
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
    copyTimerRef.current = setTimeout(() => {
      copyTimerRef.current = null
      if (mountedRef.current && seq === copySeqRef.current) {
        setCopiedValue(null)
      }
    }, 1500)
  }

  const renderCopyButton = (value: string): React.ReactNode => (
    <DetailCopyButton
      value={value}
      copied={copiedValue === value}
      title="Copy address"
      onCopy={() => void handleCopyAddress(value)}
    />
  )

  return (
    <Dialog open={Boolean(detail)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          ;(e.currentTarget as HTMLElement | null)?.focus()
        }}
        className="max-w-md gap-3"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 min-w-0 pr-6 flag-emoji">
            {countryCode && (
              <span
                className={`fi fi-${countryCode} rounded-xs text-sm shrink-0`}
                aria-hidden="true"
              />
            )}
            <span className="truncate">{name}</span>
          </DialogTitle>
        </DialogHeader>

        {(presentation.hasExitSection || presentation.primaryAddress) && (
          <DetailSection title={presentation.primarySectionTitle}>
            <DetailRow
              label={presentation.primaryRowLabel}
              value={
                presentation.primaryAddress
                  ? renderCopyButton(presentation.primaryAddress)
                  : 'Unavailable'
              }
            />
            {presentation.showServerInPrimarySection && (
              <DetailRow
                label="Relay Server"
                value={renderCopyButton(presentation.serverAddress)}
              />
            )}
            {countryDisplay && <DetailRow label="Country / Region" value={countryDisplay} />}
            {(egress?.city || egress?.region) && (
              <DetailRow
                label="City / Region"
                value={[egress.city, egress.region].filter(Boolean).join(', ')}
              />
            )}
            {(egress?.org || egress?.asn) && (
              <DetailRow
                label="Network ISP"
                value={[egress.asn ? `AS${egress.asn}` : '', egress.org]
                  .filter(Boolean)
                  .join(' · ')}
              />
            )}
          </DetailSection>
        )}

        {health && healthBreakdown && (
          <div className="space-y-2 border-t border-divider/60 pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-foreground">IP Classification</span>
              <Badge
                size="sm"
                variant={
                  health.score >= 80 ? 'success' : health.score >= 50 ? 'warning' : 'destructive'
                }
                className="font-mono"
              >
                {healthBreakdown.verdictLabel} · {health.score}/100
              </Badge>
            </div>
            <div className="space-y-0.5">
              <DetailRow label="Network Type" value={healthBreakdown.networkTypeLabel} />
              {health.checkedAt > 0 && (
                <DetailRow
                  label="Verified"
                  value={`${health.source} · ${dayjs(health.checkedAt).fromNow()}`}
                />
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {healthBreakdown.checks.map((item) => (
                <Badge
                  key={item.label}
                  size="sm"
                  variant={item.passed ? 'success' : 'warning'}
                  className="font-mono"
                >
                  <span>{item.label}:</span>
                  <span className="font-semibold">{item.statusText}</span>
                </Badge>
              ))}
            </div>
          </div>
        )}

        {proxy && (
          <DetailSection title="Connection Details">
            <DetailRow label="Protocol" value={resolveProtocolLabel(proxy.type)} />
            {presentation.showServerInNodeInfo && (
              <DetailRow
                label="Relay Server"
                value={renderCopyButton(presentation.serverAddress)}
              />
            )}
            <DetailRow label="Status" value={resolveProxyAliveLabel(proxy)} />
            {(providers.length > 0 || mihomoProxy?.['provider-name']) && (
              <DetailRow
                label="Subscription"
                value={providers.length > 0 ? providers.join(', ') : mihomoProxy?.['provider-name']}
              />
            )}
            {mihomoProxy?.['dialer-proxy'] && (
              <DetailRow label="Upstream Proxy" value={mihomoProxy['dialer-proxy']} />
            )}
            {mihomoProxy?.interface && (
              <DetailRow label="Outbound Interface" value={mihomoProxy.interface} />
            )}
            {capabilities.length > 0 && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-xs text-muted-foreground">Features</span>
                <div className="flex items-center gap-1 flex-wrap justify-end">
                  {capabilities.map((cap) => (
                    <Badge key={cap} size="sm" variant="secondary" className="font-mono">
                      {cap.toUpperCase()}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
            {latestPing && (
              <DetailRow
                label="Ping History"
                value={`${latestPing.delay > 0 ? `${latestPing.delay} ms` : 'Timeout'} · ${dayjs(latestPing.time).fromNow()}`}
              />
            )}
          </DetailSection>
        )}
      </DialogContent>
    </Dialog>
  )
}

export default ProxyDetailDialog
