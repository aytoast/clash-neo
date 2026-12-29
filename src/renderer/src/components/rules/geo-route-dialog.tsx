import { useState } from 'react'
import { Button } from '@heroui/react'
import * as ipc from '@renderer/utils/ipc'
import { toast } from '../base/toast'
import RoutePill from '../base/route-pill'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '../ui/dialog'
import { geoRuleKey } from './geo-rule-key'
import type { GeoRow, GeoScope } from './geo-rows'
import { saveGeoRule } from './geosite-override'

interface Props {
  row: GeoRow
  source: string
  active: boolean
  mode?: 'mmdb' | 'geoip'
  enabled: boolean
  rules: IMihomoRulesDetail[]
  overrides: IMihomoRulesDetail[]
  targets: (target?: string) => React.ReactNode
  onChange: () => void
  onClose: () => void
}

function condition(scope: GeoScope) {
  return scope.type + ' · ' + scope.name
}

export default function GeoRouteDialog({
  row,
  source,
  active,
  mode,
  enabled,
  rules,
  overrides,
  targets,
  onClose,
  onChange
}: Props) {
  const single: GeoScope = { name: row.payload, type: row.type, count: 1 }
  const [index, setIndex] = useState(0)
  const scope = index === 0 || !active ? single : row.scopes[index - 1]
  const key = geoRuleKey(scope.type, scope.name)
  const matches = (r: IMihomoRulesDetail) =>
    !r.extra?.disabled && geoRuleKey(r.type, r.payload) === key
  const existing = overrides.find(matches)?.proxy
  const configured = rules.find(matches)?.proxy
  const [choice, setChoice] = useState<string>()
  const selected = choice ?? existing ?? configured ?? ''
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const save = async (target?: string) => {
    if (saving || !enabled || (index > 0 && !active)) return
    setSaving(true)
    setError('')
    try {
      await saveGeoRule(ipc, scope.type, scope.name, target, existing)
      toast.success(target ? 'Saved ' + scope.name + ' → ' + target : 'Override removed')
      onClose()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
    } finally {
      setSaving(false)
      onChange()
    }
  }
  const style =
    'w-full h-10 px-2.5 text-xs rounded-lg border border-divider bg-background text-foreground outline-none focus:border-primary'
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose()
      }}
    >
      <DialogContent data-geosite-editor="" className="max-w-[430px]" showCloseButton={!saving}>
        <DialogHeader>
          <DialogTitle className="break-all pr-7 leading-5">{row.payload}</DialogTitle>
          <DialogDescription>
            {row.type} · {source}
            {row.networkLabel ? ' · ' + row.networkLabel : ''}
          </DialogDescription>
        </DialogHeader>
        {row.proxy && (
          <div className="flex items-center justify-between gap-2 text-xs text-default-500">
            <span className="truncate">{row.via ? 'Via ' + row.via : 'Configured route'}</span>
            <RoutePill route={row.proxy} className="max-w-[50%]" />
          </div>
        )}
        {active ? (
          <label className="flex flex-col gap-1.5 text-xs font-medium">
            Apply to
            <select
              data-geo-scope=""
              value={index}
              disabled={saving}
              className={style}
              onChange={(e) => {
                setIndex(Number(e.target.value))
                setChoice(undefined)
                setError('')
              }}
            >
              <option value={0}>This rule only</option>
              {row.scopes.map((s, i) => (
                <option key={s.name} value={i + 1}>
                  {condition(s)} · {s.count.toLocaleString()} entries
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="text-xs text-default-500">
            {mode ? 'GEOIP uses ' + (mode === 'geoip' ? 'GeoIP DAT' : 'MMDB') + '. ' : ''}This
            override applies only to the selected IP range.
          </p>
        )}
        <label className="flex flex-col gap-1.5 text-xs font-medium">
          Route
          <select
            data-geosite-target=""
            value={selected}
            onChange={(e) => setChoice(e.target.value)}
            disabled={saving}
            className={style}
          >
            <option value="" disabled>
              Choose a route
            </option>
            {targets(selected)}
          </select>
        </label>
        <p className="text-xs text-default-500 break-words">
          {index === 0
            ? 'Saves this rule in Custom Rules across profiles.'
            : 'Applies to all ' +
              scope.count.toLocaleString() +
              ' entries in ' +
              scope.name +
              ' across profiles.'}{' '}
          Earlier matching rules take priority.
        </p>
        {!enabled && (
          <p className="text-xs text-default-500">
            Enable routing and wait for rules to load before saving.
          </p>
        )}
        {error && (
          <p role="alert" className="text-xs text-danger break-words">
            {error}
          </p>
        )}
        <DialogFooter>
          {existing && (
            <Button
              size="sm"
              variant="light"
              color="danger"
              className="mr-auto px-2"
              data-geosite-remove=""
              isDisabled={saving || !enabled}
              onPress={() => void save()}
            >
              Remove override
            </Button>
          )}
          <Button size="sm" variant="light" isDisabled={saving} onPress={onClose}>
            Cancel
          </Button>
          <Button
            size="sm"
            color="primary"
            data-geosite-save=""
            isLoading={saving}
            isDisabled={
              saving ||
              !enabled ||
              (index > 0 && !active) ||
              !selected ||
              selected === (existing ?? configured)
            }
            onPress={() => void save(selected)}
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
