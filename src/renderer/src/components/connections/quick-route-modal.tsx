import React, { useEffect, useState, useMemo } from 'react'
import { parse, stringify } from 'yaml'
import { Button } from '@renderer/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@renderer/components/ui/dialog'
import { Input } from '@renderer/components/ui/input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select'
import { toast } from '@renderer/components/base/toast'
import InlineSpinner from '@renderer/components/base/inline-spinner'
import { buildRoutingTargets } from '@renderer/components/rules/rule-filters'
import { useGroups } from '@renderer/hooks/use-groups'
import { useOverrideConfig } from '@renderer/hooks/use-override-config'
import { useProfileProxies } from '@renderer/hooks/use-profile-proxies'
import { useRules } from '@renderer/hooks/use-rules'
import { cleanNodeName } from '@renderer/utils/clean-nodes'
import {
  getOverride,
  mihomoCloseConnection,
  mihomoHotReloadConfig,
  setOverride
} from '@renderer/utils/ipc'

interface QuickRouteModalProps {
  connection: IMihomoConnectionDetail
  isOpen: boolean
  onClose: () => void
  onSuccess?: () => void
}

const RULE_TYPES = [
  { key: 'DOMAIN-SUFFIX', label: 'DOMAIN-SUFFIX (Match domain & all subdomains)' },
  { key: 'DOMAIN', label: 'DOMAIN (Exact host match)' },
  { key: 'DOMAIN-KEYWORD', label: 'DOMAIN-KEYWORD (Keyword match)' },
  { key: 'IP-CIDR', label: 'IP-CIDR (Destination IP block)' }
]

export const QuickRouteModal: React.FC<QuickRouteModalProps> = ({
  connection,
  isOpen,
  onClose,
  onSuccess
}) => {
  const { groups = [] } = useGroups()
  const { proxies: profileProxies } = useProfileProxies()
  const { overrideConfig, addOverrideItem, updateOverrideItem, mutateOverrideConfig } =
    useOverrideConfig()
  const { mutate: mutateRules } = useRules()

  // Extract base domain and default payload
  const rawHost =
    connection.metadata.host ||
    connection.metadata.sniffHost ||
    connection.metadata.destinationIP ||
    ''

  const initialPayload = useMemo(() => {
    if (!rawHost) return ''
    if (rawHost.includes(':') || /^\d+\.\d+\.\d+\.\d+$/.test(rawHost)) {
      return rawHost.includes(':') ? `${rawHost}/128` : `${rawHost}/32`
    }
    const parts = rawHost.split('.')
    if (parts.length > 2) {
      return parts.slice(-2).join('.')
    }
    return rawHost
  }, [rawHost])

  const initialRuleType = useMemo(() => {
    if (!rawHost) return 'DOMAIN-SUFFIX'
    if (rawHost.includes(':') || /^\d+\.\d+\.\d+\.\d+$/.test(rawHost)) {
      return 'IP-CIDR'
    }
    return 'DOMAIN-SUFFIX'
  }, [rawHost])

  const [ruleType, setRuleType] = useState<string>(initialRuleType)
  const [payload, setPayload] = useState<string>(initialPayload)
  const [targetGroup, setTargetGroup] = useState<string>(() => {
    if (groups.length > 0) return groups[0].name
    return 'DIRECT'
  })
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    setRuleType(initialRuleType)
    setPayload(initialPayload)
  }, [connection.id, initialRuleType, initialPayload])

  const routingTargets = useMemo(
    () => buildRoutingTargets(groups, profileProxies),
    [groups, profileProxies]
  )

  const handleSave = async (): Promise<void> => {
    const cleanPayload = payload.trim()
    if (!cleanPayload) {
      toast.error('Rule payload required')
      return
    }

    setSubmitting(true)
    const ruleString = `${ruleType},${cleanPayload},${targetGroup}`

    try {
      const overrideItems = overrideConfig?.items ?? []
      const existing = overrideItems.find(
        (item) =>
          item.type === 'local' &&
          item.ext === 'yaml' &&
          (item.id === 'custom-rules' || item.name === 'Custom Rules')
      )
      if (existing) {
        let doc: Record<string, unknown> = {}
        try {
          const raw = await getOverride(existing.id, 'yaml')
          const parsed = parse(raw)
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            doc = parsed as Record<string, unknown>
          }
        } catch {
          // start fresh if unparseable
        }
        const currentList = Array.isArray(doc['+rules'])
          ? (doc['+rules'] as unknown[]).filter((x): x is string => typeof x === 'string')
          : []
        if (!currentList.includes(ruleString)) {
          doc['+rules'] = [ruleString, ...currentList]
          await setOverride(existing.id, 'yaml', stringify(doc))
        }
        if (!existing.global) {
          await updateOverrideItem({ ...existing, global: true })
        }
      } else {
        await addOverrideItem({
          name: 'Custom Rules',
          type: 'local',
          ext: 'yaml',
          global: true,
          file: stringify({ '+rules': [ruleString] })
        })
      }
      await mihomoHotReloadConfig()
      mutateOverrideConfig()
      mutateRules()

      try {
        await mihomoCloseConnection(connection.id)
      } catch {
        // ignore
      }

      toast.success(`Routing applied: ${ruleString}`)
      onSuccess?.()
      onClose()
    } catch (e) {
      toast.error(String(e))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md gap-3">
        <DialogHeader>
          <DialogTitle>Quick Routing Rule</DialogTitle>
          <DialogDescription className="font-mono">
            {connection.metadata.process || 'Process'} → {rawHost}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 border-t border-divider/60 pt-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Rule Match Type</label>
            <Select value={ruleType} onValueChange={setRuleType}>
              <SelectTrigger aria-label="Rule match type" className="font-mono">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RULE_TYPES.map((t) => (
                  <SelectItem key={t.key} value={t.key} className="font-mono">
                    {t.key}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Target Host / Pattern
            </label>
            <Input
              value={payload}
              onChange={(e) => setPayload(e.target.value)}
              placeholder="example.com"
              className="font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Route To Destination
            </label>
            <Select value={targetGroup} onValueChange={setTargetGroup}>
              <SelectTrigger aria-label="Target destination">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                <SelectGroup>
                  <SelectLabel>Built-in</SelectLabel>
                  {routingTargets.builtIn.map((target) => (
                    <SelectItem key={target} value={target}>
                      {target}
                    </SelectItem>
                  ))}
                </SelectGroup>
                {routingTargets.groups.length > 0 && (
                  <>
                    <SelectSeparator />
                    <SelectGroup>
                      <SelectLabel>Proxy Groups</SelectLabel>
                      {routingTargets.groups.map((target) => (
                        <SelectItem key={target} value={target}>
                          {target}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </>
                )}
                {routingTargets.nodes.length > 0 && (
                  <>
                    <SelectSeparator />
                    <SelectGroup>
                      <SelectLabel>Single Nodes</SelectLabel>
                      {routingTargets.nodes.map((target) => (
                        <SelectItem key={target} value={target}>
                          {cleanNodeName(target)}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </>
                )}
              </SelectContent>
            </Select>
          </div>
        </div>

        <DialogFooter className="border-t border-divider/60 pt-3">
          <Button size="sm" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            size="sm"
            disabled={submitting}
            aria-busy={submitting}
            onClick={() => void handleSave()}
          >
            {submitting && <InlineSpinner className="size-3" />}
            Apply Route
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default QuickRouteModal
