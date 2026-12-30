import React from 'react'
import { Badge } from '@renderer/components/ui/badge'
import { Button } from '@renderer/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@renderer/components/ui/dropdown-menu'
import { useActiveProfile } from '@renderer/hooks/use-active-profile'
import { useSingleAppInfo } from '@renderer/hooks/use-app-info'
import { useRules } from '@renderer/hooks/use-rules'
import { toast } from '@renderer/components/base/toast'
import { calcTraffic } from '@renderer/utils/calc'
import dayjs from '@renderer/utils/dayjs'
import { getLocalRulesEditor } from '@renderer/utils/ipc'
import { useTranslation } from 'react-i18next'
import { LuArrowRightLeft, LuCheck, LuCopy, LuTrash2 } from 'react-icons/lu'
import type { LocalRuleEditor } from '../../../../shared/local-config'
import { DetailRow, DetailSection } from '../base/detail-sheet-rows'
import { writeClipboardText } from '../proxies/proxy-detail-helpers'
import RuleEditorModal from '../rules/rule-editor-modal'
import AppIconBadge from './app-icon-badge'

export interface ConnectionInspectorPanelProps {
  connection: IMihomoConnectionDetail
  laneConnections?: IMihomoConnectionDetail[]
  getLogs?: (conn: IMihomoConnectionDetail) => IMihomoLogInfo[]
  tab: 'details' | 'logs'
  onTabChange: (tab: 'details' | 'logs') => void
  onInspectRule?: (conn: IMihomoConnectionDetail) => void
  onReroute?: (conn: IMihomoConnectionDetail) => void
  onCloseConnection?: (conn: IMihomoConnectionDetail) => void
  onOpenRuleEditor?: (ruleValue: string, editorData: LocalRuleEditor) => void
}

interface RuleCandidate {
  key: string
  text: string
}

function buildRuleCandidates(
  value: string | string[],
  displayName: string | undefined,
  prefix: string[]
): RuleCandidate[] {
  const getSubDomains = (domain: string): string[] =>
    domain.split('.').length <= 2
      ? [domain]
      : domain
          .split('.')
          .map((_, i, parts) => parts.slice(i).join('.'))
          .slice(0, -1)
  const isIPv6 = (ip: string): boolean => ip.includes(':')

  const buildFromPair = (v: string, p: string | undefined): RuleCandidate[] => {
    if (!p || !v) return []
    if (p === 'DOMAIN-SUFFIX') {
      return getSubDomains(v).map((subV) => ({
        key: `${p},${subV}`,
        text: `${p},${subV}`
      }))
    }
    if (p === 'IP-ASN' || p === 'SRC-IP-ASN') {
      const asn = v.split(' ')[0]
      return [{ key: `${p},${asn}`, text: `${p},${asn}` }]
    }
    const suffix = p === 'IP-CIDR' || p === 'SRC-IP-CIDR' ? (isIPv6(v) ? '/128' : '/32') : ''
    return [{ key: `${p},${v}${suffix}`, text: `${p},${v}${suffix}` }]
  }

  const rawText = displayName || (Array.isArray(value) ? value.join(', ') : value)
  const derived = Array.isArray(value)
    ? value.flatMap((v, i) => buildFromPair(v, prefix[i]))
    : prefix.flatMap((p) => buildFromPair(value, p))

  return [{ key: 'raw', text: rawText }, ...derived]
}

const CopyableDetailRow: React.FC<{
  title: string
  value: string | string[]
  displayName?: string
  prefix?: string[]
  copiedValue: string | null
  onCopied: (value: string) => void
  onOpenRuleEditor?: (ruleValue: string, editorData: LocalRuleEditor) => void
}> = ({ title, value, displayName, prefix = [], copiedValue, onCopied, onOpenRuleEditor }) => {
  const { isLocalActive } = useActiveProfile()
  const { mutate: mutateRules } = useRules()
  const [ruleEditor, setRuleEditor] = React.useState<LocalRuleEditor>()
  const [ruleValue, setRuleValue] = React.useState<string>()

  const renderedText = displayName || (Array.isArray(value) ? value.join(', ') : value)
  const rawCopyText = Array.isArray(value) ? value.join(', ') : value
  const isCopied = copiedValue === rawCopyText

  const validMenuItems = React.useMemo(
    () => buildRuleCandidates(value, displayName, prefix),
    [value, displayName, prefix]
  )

  const openRuleEditor = async (key: string): Promise<void> => {
    try {
      const editorData = await getLocalRulesEditor()
      const nextRuleValue = `${key},DIRECT`
      if (onOpenRuleEditor) {
        onOpenRuleEditor(nextRuleValue, editorData)
        return
      }
      setRuleEditor(editorData)
      setRuleValue(nextRuleValue)
    } catch (error) {
      console.error('[Connections] failed to load local rules', error)
    }
  }

  const copyValue = async (text: string): Promise<void> => {
    const ok = await writeClipboardText(text)
    if (ok) onCopied(rawCopyText)
  }

  return (
    <>
      <DetailRow
        label={title}
        value={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                title={renderedText}
                aria-label={`${title}: ${renderedText}`}
                data-copied={isCopied ? 'true' : undefined}
                className={`group inline-flex items-center gap-1 rounded-md px-1 py-0.5 max-w-full transition-colors hover:bg-content3/60 active:bg-content3 ${
                  isCopied ? 'text-emerald-500' : 'text-foreground'
                }`}
              >
                <span className="truncate">{renderedText}</span>
                {isCopied ? (
                  <LuCheck className="size-3 shrink-0 text-emerald-500" />
                ) : (
                  <LuCopy className="size-3 shrink-0 text-default-400 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
                )}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-w-[280px]">
              {validMenuItems.map(({ key, text }) => (
                <DropdownMenuItem
                  key={key}
                  onSelect={() => {
                    if (key === 'raw') {
                      void copyValue(rawCopyText)
                    } else if (isLocalActive) {
                      void openRuleEditor(key)
                    } else {
                      void copyValue(key)
                    }
                  }}
                >
                  <span className="truncate font-mono text-xs">
                    {key === 'raw' ? `Copy: ${text}` : isLocalActive ? `Add rule: ${text}` : text}
                  </span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />
      {ruleEditor && ruleValue && (
        <RuleEditorModal
          index={null}
          insertAt={0}
          initialValue={ruleValue}
          data={ruleEditor}
          onClose={() => {
            setRuleEditor(undefined)
            setRuleValue(undefined)
          }}
          onSaved={() => {
            toast.success('Rule saved')
            mutateRules()
          }}
        />
      )}
    </>
  )
}

export const ConnectionInspectorPanel: React.FC<ConnectionInspectorPanelProps> = (props) => {
  const {
    connection,
    laneConnections,
    getLogs,
    tab,
    onTabChange,
    onInspectRule,
    onReroute,
    onCloseConnection,
    onOpenRuleEditor
  } = props
  const { t, i18n } = useTranslation()
  const [activeConnId, setActiveConnId] = React.useState(connection.id)
  const [copiedValue, setCopiedValue] = React.useState<string | null>(null)
  const copyTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  React.useEffect(() => {
    setActiveConnId(connection.id)
    setCopiedValue(null)
  }, [connection.id])

  React.useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
    }
  }, [])

  const handleCopied = React.useCallback((value: string) => {
    setCopiedValue(value)
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
    copyTimerRef.current = setTimeout(() => {
      copyTimerRef.current = null
      setCopiedValue(null)
    }, 1500)
  }, [])

  const displayedConn = laneConnections?.find((c) => c.id === activeConnId) ?? connection
  const groupedLogs = React.useMemo(() => {
    if (!getLogs) return []
    const conns = laneConnections && laneConnections.length > 0 ? laneConnections : [displayedConn]
    return conns.map((c) => ({
      conn: c,
      logs: getLogs(c)
    }))
  }, [laneConnections, displayedConn, getLogs])
  const totalLogsCount = React.useMemo(
    () => groupedLogs.reduce((sum, entry) => sum + entry.logs.length, 0),
    [groupedLogs]
  )

  const { metadata } = displayedConn
  const appVisual = useSingleAppInfo(metadata)
  const hasDestinationInfo = Boolean(
    metadata.host ||
    metadata.sniffHost ||
    metadata.destinationIP ||
    metadata.destinationPort ||
    (metadata.destinationGeoIP && metadata.destinationGeoIP.length > 0) ||
    metadata.destinationIPASN ||
    metadata.remoteDestination
  )
  const hasSourceInfo = Boolean(
    metadata.process ||
    metadata.processPath ||
    metadata.sourceIP ||
    metadata.sourcePort ||
    (metadata.sourceGeoIP && metadata.sourceGeoIP.length > 0) ||
    metadata.sourceIPASN
  )

  return (
    <div className="flex flex-col gap-3 flag-emoji">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Connection inspector view"
          className="inline-flex items-center rounded-lg border border-divider/60 bg-content2/55 p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'details'}
            onClick={() => onTabChange('details')}
            className={`px-2.5 py-1 text-2xs font-medium rounded-md transition-colors ${
              tab === 'details'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Details
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'logs'}
            onClick={() => onTabChange('logs')}
            className={`px-2.5 py-1 text-2xs font-medium rounded-md transition-colors tabular-nums ${
              tab === 'logs'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Logs{totalLogsCount > 0 ? ` (${totalLogsCount})` : ''}
          </button>
        </div>

        {(onReroute || (onCloseConnection && displayedConn.isActive)) && (
          <div className="flex items-center gap-1.5">
            {onReroute && (
              <Button
                size="sm"
                variant="outline"
                className="h-7 gap-1 px-2 text-2xs"
                onClick={() => onReroute(displayedConn)}
              >
                <LuArrowRightLeft className="size-3" />
                <span>Reroute</span>
              </Button>
            )}
            {onCloseConnection && displayedConn.isActive && (
              <Button
                size="sm"
                variant="outline"
                className="h-7 gap-1 border-danger/35 px-2 text-2xs text-danger hover:bg-danger/10 hover:text-danger"
                onClick={() => onCloseConnection(displayedConn)}
              >
                <LuTrash2 className="size-3" />
                <span>Close</span>
              </Button>
            )}
          </div>
        )}
      </div>

      {tab === 'details' && (
        <div className="flex flex-col gap-3">
          <DetailSection
            title="Connection Details"
            action={
              <Badge
                size="sm"
                variant={displayedConn.isActive ? 'success' : 'muted'}
                className="font-mono"
              >
                {displayedConn.isActive ? t('connections.active') : t('connections.closed')}
              </Badge>
            }
          >
            <DetailRow
              label={t('connections.detail.establishTime')}
              value={dayjs(displayedConn.start).fromNow()}
            />
            <DetailRow
              label={t('connections.detail.rule')}
              value={
                onInspectRule && displayedConn.rule && displayedConn.chains.length ? (
                  <button
                    type="button"
                    data-connection-rule=""
                    className="flex items-center min-w-0 gap-1.5 text-primary min-h-7"
                    onClick={() => onInspectRule(displayedConn)}
                  >
                    <span className="truncate">
                      {displayedConn.rule}
                      {displayedConn.rulePayload && '(' + displayedConn.rulePayload + ')'}
                    </span>
                    <span className="text-[11px] shrink-0 font-sans">
                      {i18n.language.startsWith('zh') ? '查看规则' : 'View rule'}
                    </span>
                  </button>
                ) : (
                  [
                    displayedConn.rule,
                    displayedConn.rulePayload ? '(' + displayedConn.rulePayload + ')' : ''
                  ].join('')
                )
              }
            />
            <DetailRow
              label={t('connections.detail.proxyChain')}
              value={[...displayedConn.chains].reverse().join(' >> ')}
            />
            <CopyableDetailRow
              title={t('connections.detail.connectionType')}
              value={[metadata.type, metadata.network]}
              displayName={`${metadata.type}(${metadata.network})`}
              prefix={['IN-TYPE', 'NETWORK']}
              copiedValue={copiedValue}
              onCopied={handleCopied}
              onOpenRuleEditor={onOpenRuleEditor}
            />
          </DetailSection>

          <DetailSection title="Traffic">
            <DetailRow
              label={t('connections.uploadSpeed')}
              value={`${calcTraffic(displayedConn.uploadSpeed || 0)}/s`}
            />
            <DetailRow
              label={t('connections.downloadSpeed')}
              value={`${calcTraffic(displayedConn.downloadSpeed || 0)}/s`}
            />
            <DetailRow
              label={t('connections.uploadAmount')}
              value={calcTraffic(displayedConn.upload)}
            />
            <DetailRow
              label={t('connections.downloadAmount')}
              value={calcTraffic(displayedConn.download)}
            />
          </DetailSection>

          {hasDestinationInfo && (
            <DetailSection title="Destination">
              {metadata.host && (
                <CopyableDetailRow
                  title={t('connections.detail.host')}
                  value={metadata.host}
                  prefix={['DOMAIN', 'DOMAIN-SUFFIX']}
                  copiedValue={copiedValue}
                  onCopied={handleCopied}
                  onOpenRuleEditor={onOpenRuleEditor}
                />
              )}
              {metadata.sniffHost && (
                <CopyableDetailRow
                  title={t('connections.detail.sniffHost')}
                  value={metadata.sniffHost}
                  prefix={['DOMAIN', 'DOMAIN-SUFFIX']}
                  copiedValue={copiedValue}
                  onCopied={handleCopied}
                  onOpenRuleEditor={onOpenRuleEditor}
                />
              )}
              {metadata.destinationIP && (
                <CopyableDetailRow
                  title={t('connections.detail.destinationIP')}
                  value={metadata.destinationIP}
                  prefix={['IP-CIDR']}
                  copiedValue={copiedValue}
                  onCopied={handleCopied}
                  onOpenRuleEditor={onOpenRuleEditor}
                />
              )}
              {metadata.destinationPort && (
                <CopyableDetailRow
                  title={t('connections.detail.destinationPort')}
                  value={metadata.destinationPort}
                  prefix={['DST-PORT']}
                  copiedValue={copiedValue}
                  onCopied={handleCopied}
                  onOpenRuleEditor={onOpenRuleEditor}
                />
              )}
              {metadata.destinationGeoIP && metadata.destinationGeoIP.length > 0 && (
                <CopyableDetailRow
                  title={t('connections.detail.destinationGeoIP')}
                  value={metadata.destinationGeoIP}
                  prefix={['GEOIP']}
                  copiedValue={copiedValue}
                  onCopied={handleCopied}
                  onOpenRuleEditor={onOpenRuleEditor}
                />
              )}
              {metadata.destinationIPASN && (
                <CopyableDetailRow
                  title={t('connections.detail.destinationASN')}
                  value={metadata.destinationIPASN}
                  prefix={['IP-ASN']}
                  copiedValue={copiedValue}
                  onCopied={handleCopied}
                  onOpenRuleEditor={onOpenRuleEditor}
                />
              )}
              {metadata.remoteDestination && (
                <DetailRow
                  label={t('connections.detail.remoteDestination')}
                  value={metadata.remoteDestination}
                />
              )}
            </DetailSection>
          )}

          {hasSourceInfo && (
            <DetailSection
              title="Source & Process"
              action={
                metadata.process ? (
                  <span className="inline-flex items-center gap-1.5 text-2xs font-medium text-foreground">
                    <AppIconBadge
                      icon={appVisual.icon}
                      label={appVisual.label}
                      kind={appVisual.kind}
                      size="md"
                    />
                    <span className="truncate max-w-[140px]">{appVisual.label}</span>
                  </span>
                ) : undefined
              }
            >
              {metadata.process && (
                <CopyableDetailRow
                  title={t('connections.detail.processName')}
                  value={[metadata.process, ...(metadata.uid ? [metadata.uid.toString()] : [])]}
                  displayName={`${metadata.process}${metadata.uid ? `(${metadata.uid})` : ''}`}
                  prefix={['PROCESS-NAME', ...(metadata.uid ? ['UID'] : [])]}
                  copiedValue={copiedValue}
                  onCopied={handleCopied}
                  onOpenRuleEditor={onOpenRuleEditor}
                />
              )}
              {metadata.processPath && (
                <CopyableDetailRow
                  title={t('connections.detail.processPath')}
                  value={metadata.processPath}
                  prefix={['PROCESS-PATH']}
                  copiedValue={copiedValue}
                  onCopied={handleCopied}
                  onOpenRuleEditor={onOpenRuleEditor}
                />
              )}
              {metadata.sourceIP && (
                <CopyableDetailRow
                  title={t('connections.detail.sourceIP')}
                  value={metadata.sourceIP}
                  prefix={['SRC-IP-CIDR']}
                  copiedValue={copiedValue}
                  onCopied={handleCopied}
                  onOpenRuleEditor={onOpenRuleEditor}
                />
              )}
              {metadata.sourcePort && (
                <CopyableDetailRow
                  title={t('connections.detail.sourcePort')}
                  value={metadata.sourcePort}
                  prefix={['SRC-PORT']}
                  copiedValue={copiedValue}
                  onCopied={handleCopied}
                  onOpenRuleEditor={onOpenRuleEditor}
                />
              )}
              {metadata.sourceGeoIP && metadata.sourceGeoIP.length > 0 && (
                <CopyableDetailRow
                  title={t('connections.detail.sourceGeoIP')}
                  value={metadata.sourceGeoIP}
                  prefix={['SRC-GEOIP']}
                  copiedValue={copiedValue}
                  onCopied={handleCopied}
                  onOpenRuleEditor={onOpenRuleEditor}
                />
              )}
              {metadata.sourceIPASN && (
                <CopyableDetailRow
                  title={t('connections.detail.sourceASN')}
                  value={metadata.sourceIPASN}
                  prefix={['SRC-IP-ASN']}
                  copiedValue={copiedValue}
                  onCopied={handleCopied}
                  onOpenRuleEditor={onOpenRuleEditor}
                />
              )}
            </DetailSection>
          )}

          <DetailSection title="Inbound & Metadata">
            {metadata.inboundName && (
              <CopyableDetailRow
                title={t('connections.detail.inboundName')}
                value={metadata.inboundName}
                prefix={['IN-NAME']}
                copiedValue={copiedValue}
                onCopied={handleCopied}
                onOpenRuleEditor={onOpenRuleEditor}
              />
            )}
            {metadata.inboundIP && (
              <CopyableDetailRow
                title={t('connections.detail.inboundIP')}
                value={metadata.inboundIP}
                prefix={['SRC-IP-CIDR']}
                copiedValue={copiedValue}
                onCopied={handleCopied}
                onOpenRuleEditor={onOpenRuleEditor}
              />
            )}
            {metadata.inboundPort && (
              <CopyableDetailRow
                title={t('connections.detail.inboundPort')}
                value={metadata.inboundPort}
                prefix={['IN-PORT']}
                copiedValue={copiedValue}
                onCopied={handleCopied}
                onOpenRuleEditor={onOpenRuleEditor}
              />
            )}
            {metadata.inboundUser && (
              <CopyableDetailRow
                title={t('connections.detail.inboundUser')}
                value={metadata.inboundUser}
                prefix={['IN-USER']}
                copiedValue={copiedValue}
                onCopied={handleCopied}
                onOpenRuleEditor={onOpenRuleEditor}
              />
            )}
            <CopyableDetailRow
              title={t('connections.detail.dscp')}
              value={metadata.dscp.toString()}
              prefix={['DSCP']}
              copiedValue={copiedValue}
              onCopied={handleCopied}
              onOpenRuleEditor={onOpenRuleEditor}
            />
            {metadata.dnsMode && (
              <DetailRow label={t('connections.detail.dnsMode')} value={metadata.dnsMode} />
            )}
            {metadata.specialProxy && (
              <DetailRow
                label={t('connections.detail.specialProxy')}
                value={metadata.specialProxy}
              />
            )}
            {metadata.specialRules && (
              <DetailRow
                label={t('connections.detail.specialRules')}
                value={metadata.specialRules}
              />
            )}
          </DetailSection>
        </div>
      )}

      {tab === 'logs' && (
        <DetailSection title={`Connections & Logs (${groupedLogs.length})`}>
          {groupedLogs.length > 0 ? (
            groupedLogs.map(({ conn: c, logs }) => {
              const isSelected = c.id === displayedConn.id
              return (
                <div
                  key={c.id}
                  className={`border-b border-divider/60 py-1.5 text-xs last:border-b-0 ${
                    isSelected ? 'border-l-2 border-l-primary pl-2.5' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveConnId(c.id)}
                    className="w-full flex items-center justify-between gap-2 text-left"
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                          c.isActive ? 'bg-emerald-500' : 'bg-default-400'
                        }`}
                      />
                      <span className="font-mono text-xs text-foreground">
                        {dayjs(c.start).format('HH:mm:ss')}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">
                        {c.chains[0] || 'DIRECT'}
                      </span>
                    </span>
                    <span className="font-mono text-2xs text-muted-foreground shrink-0">
                      ↓{calcTraffic(c.download)} · ↑{calcTraffic(c.upload)}
                    </span>
                  </button>
                  {logs.length > 0 ? (
                    <div className="mt-1.5 pl-3 border-l border-divider flex flex-col gap-1 max-h-48 overflow-y-auto">
                      {logs.map((log, idx) => (
                        <div
                          key={`${c.id}-log-${idx}`}
                          className="flex items-start gap-1.5 text-xs"
                        >
                          <span
                            className={`shrink-0 px-1 rounded text-2xs font-mono ${
                              log.type === 'error'
                                ? 'bg-danger/15 text-danger'
                                : log.type === 'warning'
                                  ? 'bg-amber-500/15 text-amber-500'
                                  : 'bg-default-200/60 text-default-500'
                            }`}
                          >
                            {log.type}
                          </span>
                          <span className="font-mono text-2xs text-default-400 shrink-0">
                            {log.time}
                          </span>
                          <span className="text-default-600 break-all">{log.payload}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-1 pl-3 text-2xs text-muted-foreground">No logs recorded</div>
                  )}
                </div>
              )
            })
          ) : (
            <div className="py-1.5 text-xs text-muted-foreground">No logs recorded</div>
          )}
        </DetailSection>
      )}
    </div>
  )
}

export default ConnectionInspectorPanel
