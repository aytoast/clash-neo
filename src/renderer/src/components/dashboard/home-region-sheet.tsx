import React from 'react'
import InlineSpinner from '@renderer/components/base/inline-spinner'
import BottomSheet from '@renderer/components/mobile/bottom-sheet'
import { stripLeadingFlagEmoji } from '@renderer/utils/clean-nodes'
import {
  formatGroupSelectionLabel,
  formatRouteLabel,
  type resolveExitTarget
} from '@renderer/utils/egress'
import { formatLatency, latencyTextClass } from '@renderer/utils/format'
import { LuCheck } from 'react-icons/lu'
import { countryCodeToFlag, inferCountryFromName } from '../../../../shared/proxy-tags'

interface HomeRegionSheetProps {
  swapGroup?: IMihomoMixedGroup
  swapCandidates: readonly (IMihomoProxy | IMihomoGroup)[]
  groups: readonly IMihomoMixedGroup[]
  groupMap: ReadonlyMap<string, IMihomoMixedGroup>
  swappingNode: string | null
  resolveTarget: (targetName?: string) => ReturnType<typeof resolveExitTarget>
  onClose: () => void
  onSelectNode: (groupName: string, nodeName: string) => void
}

export const HomeRegionSheet: React.FC<HomeRegionSheetProps> = ({
  swapGroup,
  swapCandidates,
  groups,
  groupMap,
  swappingNode,
  resolveTarget,
  onClose,
  onSelectNode
}) => (
  <BottomSheet open={Boolean(swapGroup)} onClose={onClose} title="Select region">
    {swapGroup && (
      <div className="divide-y divide-divider/60">
        {swapCandidates.map((node) => {
          const isCurrent = swapGroup.now === node.name
          const upperName = node.name.trim().toUpperCase()
          const flagCode = countryCodeToFlag(node.name)
            ? node.name.trim().toLowerCase()
            : upperName !== 'AUTO' && upperName !== 'DIRECT' && upperName !== 'REJECT'
              ? inferCountryFromName(node.name)?.toLowerCase()
              : undefined
          const subGroup = groupMap.get(node.name)
          const sub = subGroup ? resolveTarget(node.name) : undefined
          const autoSelectionLabel =
            upperName === 'AUTO' && subGroup
              ? formatGroupSelectionLabel(groups, groupMap, subGroup)
              : null
          const delay = sub
            ? sub.delay
            : node.history?.length
              ? node.history[node.history.length - 1].delay
              : -1
          const delayLabel = formatLatency(delay, {
            timeout: 'Timed out',
            untested: 'Untested'
          })
          const delayClass = latencyTextClass(delay)

          return (
            <button
              key={node.name}
              type="button"
              disabled={swappingNode !== null}
              onClick={() => onSelectNode(swapGroup.name, node.name)}
              className={`flex w-full items-center justify-between gap-3 py-2.5 text-left transition-colors ${
                isCurrent ? 'text-primary' : 'text-foreground hover:bg-content2/40'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  {flagCode && (
                    <span
                      className={`fi fi-${flagCode} shrink-0 rounded-xs text-sm`}
                      aria-hidden="true"
                    />
                  )}
                  <span className="flag-emoji truncate text-sm font-medium">
                    {flagCode
                      ? stripLeadingFlagEmoji(formatRouteLabel(node.name))
                      : formatRouteLabel(node.name)}
                  </span>
                  {swappingNode === node.name ? (
                    <InlineSpinner className="size-3.5 text-primary" />
                  ) : (
                    isCurrent && <LuCheck className="size-3.5 shrink-0 text-primary" />
                  )}
                </div>
                {autoSelectionLabel && (
                  <div className="flag-emoji row-secondary truncate mt-0.5">
                    {autoSelectionLabel}
                  </div>
                )}
              </div>
              {!['DIRECT', 'REJECT'].includes(upperName) &&
                (delay < 0 ? (
                  <span
                    title="Testing latency"
                    aria-label="Testing latency"
                    className="inline-flex shrink-0 items-center justify-center text-default-400"
                  >
                    <InlineSpinner className="size-2.5" />
                  </span>
                ) : (
                  <span className={`shrink-0 font-mono text-2xs tabular-nums ${delayClass}`}>
                    {delayLabel}
                  </span>
                ))}
            </button>
          )
        })}
      </div>
    )}
  </BottomSheet>
)
