import InlineSpinner from '@renderer/components/base/inline-spinner'
import RoutePill from '@renderer/components/base/route-pill'
import ScrollableChipStrip from '@renderer/components/base/scrollable-chip-strip'
import BasePage from '@renderer/components/base/base-page'
import BottomSheet from '@renderer/components/mobile/bottom-sheet'
import RuleItem, { getRuleOrigin } from '@renderer/components/rules/rule-item'
import { GroupedVirtuoso, Virtuoso } from 'react-virtuoso'
import {
  buildRoutingTargets,
  getRuleFilterChoices,
  getRuleFilterCounts,
  sortRuleEntriesForDisplay,
  type RuleSortDirection,
  type RuleSortField
} from '@renderer/components/rules/rule-filters'
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { parse, stringify } from 'yaml'
import { Button, Popover, PopoverContent, PopoverTrigger, Spinner, Switch } from '@heroui/react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@renderer/components/ui/tooltip'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import { useRules } from '@renderer/hooks/use-rules'
import { useGroups } from '@renderer/hooks/use-groups'
import { useOverrideConfig } from '@renderer/hooks/use-override-config'
import { useProfileConfig } from '@renderer/hooks/use-profile-config'
import { useProfileProxies } from '@renderer/hooks/use-profile-proxies'
import { cleanNodeName } from '@renderer/utils/clean-nodes'
import { includesIgnoreCase } from '@renderer/utils/includes'
import { useTranslation } from 'react-i18next'
import { useActiveProfile } from '@renderer/hooks/use-active-profile'
import useSWR from 'swr'
import { MdAdd, MdEdit } from 'react-icons/md'
import { LuChevronDown, LuEllipsis, LuPlus, LuRoute, LuScale, LuType } from 'react-icons/lu'
import { HiOutlineAdjustmentsHorizontal } from 'react-icons/hi2'
import { InlineSearchButton } from '@renderer/components/base/inline-search-button'
import {
  NotionFilterBar,
  NotionFilterTriggerButtons,
  useNotionFilterBarState,
  type NotionFilterPropertyDef,
  type NotionSortPropertyDef
} from '@renderer/components/base/notion-filter-bar'
import {
  isNotionRuleActive,
  matchesAllNotionRules,
  type NotionFilterRule,
  type NotionPropertyKind,
  type NotionSortRule
} from '@renderer/components/base/notion-filter-helpers'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy
} from '@dnd-kit/sortable'
import SortableGroup from '@renderer/components/proxies/sortable-group'
import RuleEditorModal from '@renderer/components/rules/rule-editor-modal'
import EditInfoModal from '@renderer/components/profiles/edit-info-modal'
import EditFileModal from '@renderer/components/profiles/edit-file-modal'
import OverrideEditInfoModal from '@renderer/components/override/edit-info-modal'
import OverrideEditFileModal from '@renderer/components/override/edit-file-modal'
import BaseConfirmModal from '@renderer/components/base/base-confirm-modal'
import { DetailRow, DetailSection } from '@renderer/components/base/detail-sheet-rows'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@renderer/components/ui/dialog'
import EditGeoSourceModal from '@renderer/components/rules/edit-geo-source-modal'
import GeoRouteDialog from '@renderer/components/rules/geo-route-dialog'
import { useGeoRows } from '@renderer/hooks/use-geo-rows'
import { geoPageSize, type GeoRow } from '@renderer/components/rules/geo-rows'
import { useSources } from '@renderer/hooks/use-sources'
import {
  getGeoSourceForRuleType,
  matchesGeoSourceRule,
  normalizeSourceRuleKey,
  type AppSource,
  type GeoSourceKey
} from '@renderer/utils/sources'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@renderer/components/ui/dropdown-menu'
import {
  getFilePath,
  getLocalRulesEditor,
  getOverride,
  mihomoHotReloadConfig,
  mihomoRulesDisable,
  mihomoUpgradeGeo,
  readTextFile,
  saveLocalRules,
  setOverride,
  setRoutingRulesDisabled
} from '@renderer/utils/ipc'
import { toast } from '@renderer/components/base/toast'
import {
  classifyRuleOrigin,
  isCustomRulesFile,
  ruleMatchKey,
  sameRule,
  withoutCustomOccurrences
} from '@renderer/components/rules/rule-provenance'
import { normalizeRuleType, parseLocalRule } from '../../../shared/local-rules'
import { type LocalRuleEditor } from '../../../shared/local-config'

const RULES_FILTER_KEY = 'rules-filter'

type RuleOriginFilter = 'all' | string

interface RulesProps {
  embedded?: boolean
}

const Rules: React.FC<RulesProps> = ({ embedded = false }: RulesProps) => {
  const { t } = useTranslation()
  const { rules, mutate } = useRules()
  const { groups } = useGroups()
  const {
    overrideConfig,
    addOverrideItem,
    updateOverrideItem,
    removeOverrideItem,
    mutateOverrideConfig
  } = useOverrideConfig()
  const [showQuickRule, setShowQuickRule] = useState(false)
  const [quickRuleType, setQuickRuleType] = useState('DOMAIN-SUFFIX')
  const [quickRulePayload, setQuickRulePayload] = useState('')
  const [quickRuleTarget, setQuickRuleTarget] = useState('DIRECT')
  const [savingQuickRule, setSavingQuickRule] = useState(false)
  const { proxies: profileProxies } = useProfileProxies()
  const quickRuleTargets = useMemo(
    () => buildRoutingTargets(groups, profileProxies),
    [groups, profileProxies]
  )
  const overrideItems = useMemo(() => overrideConfig?.items ?? [], [overrideConfig?.items])
  const [overrideRevision, setOverrideRevision] = useState(0)
  const [customRuleEntries, setCustomRuleEntries] = useState<IMihomoRulesDetail[]>([])
  const [overrideRuleKeys, setOverrideRuleKeys] = useState<Set<string>>(() => new Set())
  const [overrideRuleSourceMap, setOverrideRuleSourceMap] = useState<Map<string, string>>(
    () => new Map()
  )

  useEffect(() => {
    let cancelled = false
    const activeYamlOverrides = overrideItems.filter((item) => item.global && item.ext === 'yaml')
    if (activeYamlOverrides.length === 0) {
      setCustomRuleEntries([])
      setOverrideRuleKeys(new Set())
      setOverrideRuleSourceMap(new Map())
      return
    }
    const loadOverrideRules = async (): Promise<void> => {
      const keys = new Set<string>()
      const customEntries: IMihomoRulesDetail[] = []
      const sourceMap = new Map<string, string>()
      for (const item of activeYamlOverrides) {
        const label = item.name || item.id || t('rules.origin.override', 'Override')
        try {
          const content = await getOverride(item.id, 'yaml')
          const parsed = parse(content) as Record<string, unknown> | null
          if (!parsed || typeof parsed !== 'object') continue
          for (const field of ['rules', '+rules', 'prepend-rules', 'append-rules']) {
            const list = parsed[field]
            if (!Array.isArray(list)) continue
            for (const entry of list) {
              if (typeof entry !== 'string') continue
              const parsedRule = parseLocalRule(entry)
              const k = ruleMatchKey(parsedRule.type, parsedRule.payload, parsedRule.target)
              if (isCustomRulesFile(item)) {
                keys.add(k)
                if (field === '+rules')
                  customEntries.push({
                    index: -1,
                    type:
                      parsedRule.options.includes('src') &&
                      ['GEOIP', 'IP-ASN', 'IP-CIDR', 'IP-CIDR6'].includes(
                        parsedRule.type.toUpperCase()
                      )
                        ? 'SRC-' + parsedRule.type
                        : parsedRule.type,
                    payload: parsedRule.payload || parsedRule.type,
                    proxy: parsedRule.target,
                    size: 0
                  })
              } else if (!sourceMap.has(k)) sourceMap.set(k, label)
            }
          }
        } catch {
          // ignore unparseable override
        }
      }
      if (!cancelled) {
        setCustomRuleEntries(customEntries)
        setOverrideRuleKeys(keys)
        setOverrideRuleSourceMap(sourceMap)
      }
    }
    void loadOverrideRules()
    return () => {
      cancelled = true
    }
  }, [overrideItems, overrideRevision, t])

  const { appConfig } = useAppConfig()
  const routingRulesEnabled = appConfig?.disableRoutingRules !== true
  const [togglingRoutingRules, setTogglingRoutingRules] = useState(false)
  const [filter, setFilter] = useState(() => localStorage.getItem(RULES_FILTER_KEY) || '')
  const [notionRuleFilters, setNotionRuleFilters] = useState<NotionFilterRule[]>([])
  const {
    isBarOpen: isRuleFilterBarOpen,
    setIsBarOpen: setIsRuleFilterBarOpen,
    pendingOpen: pendingRuleFilterBarOpen,
    requestOpenRule: requestOpenRuleFilterRule,
    requestOpenSortPopover: requestOpenRuleSortPopover,
    consumePendingOpen: consumePendingRuleFilterBarOpen
  } = useNotionFilterBarState()
  const [showRuleSortPill, setShowRuleSortPill] = useState(false)
  const [ruleSortBy, setRuleSortBy] = useState<RuleSortField>('current')
  const [ruleSortDirection, setRuleSortDirection] = useState<RuleSortDirection>('asc')
  const [ruleGroupBy, setRuleGroupBy] = useState<'none' | 'route' | 'type' | 'origin'>('none')
  const [collapsedRuleGroups, setCollapsedRuleGroups] = useState<Set<string>>(() => new Set())
  const [isDisplayMenuOpen, setIsDisplayMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [originFilter, setOriginFilter] = useState<RuleOriginFilter>('all')
  const [geoSelection, setGeoSelection] = useState<GeoRow>()
  const isEditorFiltered =
    Boolean(filter.trim()) || originFilter !== 'all' || notionRuleFilters.some(isNotionRuleActive)
  const { addProfileItem, updateProfileItem, removeProfileItem, mutateProfileConfig } =
    useProfileConfig()
  const { ruleSources, profileRulesMap, mutateCapabilities } = useSources()
  const [importItem, setImportItem] = useState<Partial<IProfileItem>>()
  const [editingFileId, setEditingFileId] = useState<string | null>(null)
  const [editingOverrideInfo, setEditingOverrideInfo] = useState<IOverrideItem | null>(null)
  const [editingOverrideFile, setEditingOverrideFile] = useState<IOverrideItem | null>(null)
  const [deleteConfirmSource, setDeleteConfirmSource] = useState<AppSource | null>(null)
  const [sourceMenuId, setSourceMenuId] = useState<string | null>(null)
  const [editingGeoSource, setEditingGeoSource] = useState<GeoSourceKey | null>(null)
  const [updatingSourceId, setUpdatingSourceId] = useState<string | null>(null)
  const [ruleToInspect, setRuleToInspect] = useState<{
    rule: IMihomoRulesDetail
    isOverride: boolean
    listIndex: number
  } | null>(null)
  const [togglingInspectRule, setTogglingInspectRule] = useState(false)

  const handleToggleRoutingRules = useCallback(
    async (enabled: boolean): Promise<void> => {
      if (togglingRoutingRules) return
      setTogglingRoutingRules(true)
      try {
        await setRoutingRulesDisabled(!enabled)
        mutate()
        toast.success(
          enabled
            ? t('rules.toast.rulesEnabled', 'Routing rules enabled')
            : t(
                'rules.toast.rulesDisabled',
                'All routing rules turned off · traffic uses selected proxy'
              )
        )
      } catch (e) {
        toast.error(String(e))
      } finally {
        setTogglingRoutingRules(false)
      }
    },
    [togglingRoutingRules, mutate, t]
  )

  const handleUpdateSource = useCallback(
    async (source: AppSource): Promise<void> => {
      if (updatingSourceId !== null || !source.canUpdate) return
      setUpdatingSourceId(source.id)
      try {
        if (source.backing === 'geo') {
          await mihomoUpgradeGeo()
          toast.success(t('resources.geoData.updateSuccess', `${source.name} updated`))
        } else if (source.backing === 'profile' && source.profile) {
          await addProfileItem(source.profile)
          mutateProfileConfig()
          mutateCapabilities()
          toast.success(`${source.name} updated`)
        } else if (source.backing === 'override' && source.override) {
          await addOverrideItem(source.override)
          mutateOverrideConfig()
          toast.success(`${source.name} updated`)
        }
        mutate()
      } catch (e) {
        toast.error(String(e))
      } finally {
        setUpdatingSourceId(null)
      }
    },
    [
      updatingSourceId,
      addProfileItem,
      addOverrideItem,
      mutateProfileConfig,
      mutateOverrideConfig,
      mutateCapabilities,
      mutate,
      t
    ]
  )

  const { isLocalActive: localMode } = useActiveProfile()
  const [editMode, setEditMode] = useState(false)
  const editing = localMode && editMode
  const geoSource =
    !editing && originFilter.startsWith('geo:')
      ? (originFilter.slice(4) as GeoSourceKey)
      : undefined
  const isRuleFromOverride = useCallback(
    (rule: IMihomoRulesDetail): boolean => {
      const key = ruleMatchKey(rule.type, rule.payload, rule.proxy)
      const hasSource =
        overrideRuleSourceMap.has(key) ||
        Object.values(profileRulesMap).some((keys) =>
          keys.has(normalizeSourceRuleKey(rule.type, rule.payload))
        )
      return !editing && classifyRuleOrigin(overrideRuleKeys.has(key), hasSource) === 'override'
    },
    [editing, overrideRuleKeys, overrideRuleSourceMap, profileRulesMap]
  )
  const getRuleOriginLabel = useCallback(
    (rule: IMihomoRulesDetail): string | undefined => {
      if (editing) return t('rules.origin.local', 'Local')
      const overrideKey = ruleMatchKey(rule.type, rule.payload, rule.proxy)
      const sourceName = overrideRuleSourceMap.get(overrideKey)
      if (sourceName) return sourceName
      if (isRuleFromOverride(rule)) return undefined
      const geoSource = getGeoSourceForRuleType(rule.type)
      if (geoSource) return geoSource.label
      const normKey = normalizeSourceRuleKey(rule.type, rule.payload)
      for (const source of ruleSources) {
        if (source.backing === 'profile' && source.profile) {
          if (profileRulesMap[source.profile.id]?.has(normKey)) {
            return source.name
          }
        }
      }
      return undefined
    },
    [editing, isRuleFromOverride, overrideRuleSourceMap, profileRulesMap, ruleSources, t]
  )
  const {
    data,
    error,
    mutate: refresh
  } = useSWR(editing ? 'getLocalRulesEditor' : null, getLocalRulesEditor)
  const [editor, setEditor] = useState<{
    index: number | null
    insertAt?: number
    data: LocalRuleEditor
  }>()
  const [savingOrder, setSavingOrder] = useState(false)
  useEffect(() => {
    if (!editing) return
    return window.electron.ipcRenderer.on('localConfigUpdated', () => {
      void refresh()
    })
  }, [editing, refresh])
  const [dragging, setDragging] = useState(false)
  const lastDragEnd = useRef(0)
  const pendingAddRuleRef = useRef(false)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )
  const saved = (): void => {
    void refresh()
    mutate()
  }
  const open = useCallback(
    (index: number | null, insertAt?: number): void => {
      if (data && !error && !savingOrder && !dragging && Date.now() - lastDragEnd.current > 250)
        setEditor({ index, insertAt, data })
    },
    [data, error, savingOrder, dragging]
  )
  useEffect(() => {
    if (editing && data && pendingAddRuleRef.current) {
      pendingAddRuleRef.current = false
      open(null, 0)
    }
  }, [editing, data, open])
  const renderInsertion = (index: number, before = false): React.ReactNode => {
    if (!data || isEditorFiltered || savingOrder || dragging || editor || error) return null
    return (
      <div
        className={`group absolute inset-x-2 ${before ? '-top-1' : '-bottom-1'} z-10 flex h-4 items-center justify-center`}
      >
        <div className="pointer-events-none absolute inset-x-2 h-px bg-primary opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100" />
        <Button
          size="sm"
          color="primary"
          aria-label={
            index === 0
              ? t('rules.editor.insertTop', 'Add rule at top of list')
              : t('rules.editor.insertAfter', {
                  index,
                  defaultValue: `Add rule after rule ${index}`
                })
          }
          className={`h-6 min-w-0 gap-1 px-2 ${data.rules.length ? 'opacity-0' : 'opacity-100'} group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100`}
          startContent={<MdAdd className="text-base" />}
          onPress={() => open(null, index)}
        >
          {t('rules.editor.new', 'New')}
        </Button>
      </div>
    )
  }
  const reorder = async ({ active, over }: DragEndEvent): Promise<void> => {
    setDragging(false)
    lastDragEnd.current = Date.now()
    if (!data || !over || active.id === over.id || isEditorFiltered || savingOrder) return
    const indices = data.rules.map((_, index) => index)
    const from = indices.findIndex((index) => `rule:${index}` === active.id)
    const to = indices.findIndex((index) => `rule:${index}` === over.id)
    if (from < 0 || to < 0) return
    setSavingOrder(true)
    try {
      await saveLocalRules({ action: 'reorder', order: arrayMove(indices, from, to) }, data.rules)
      await refresh()
      mutate()
    } catch (error) {
      toast.error(String(error))
    } finally {
      setSavingOrder(false)
    }
  }
  useEffect(() => {
    if (!localMode) {
      setEditMode(false)
      setEditor(undefined)
    }
  }, [localMode])

  useEffect(() => {
    localStorage.setItem(RULES_FILTER_KEY, filter)
  }, [filter])

  const allRules = useMemo<IMihomoRulesDetail[]>(() => {
    if (editing) {
      return (data?.rules || []).map((rule, index) => {
        const parsed = parseLocalRule(rule)
        return {
          index,
          type: parsed.type,
          payload: parsed.payload || parsed.type,
          proxy: parsed.target,
          size: -1
        }
      })
    }
    return rules?.rules || []
  }, [rules, editing, data])

  const deferredFilter = useDeferredValue(filter)
  const geoQuery = useMemo(
    () => ({
      search: deferredFilter,
      filters: notionRuleFilters,
      sortBy: ruleSortBy,
      direction: ruleSortDirection
    }),
    [deferredFilter, notionRuleFilters, ruleSortBy, ruleSortDirection]
  )
  const geo = useGeoRows(geoSource, allRules, geoQuery)

  const findPrimaryCustomRulesFile = useCallback(
    () =>
      overrideItems.find(
        (item) =>
          item.type === 'local' &&
          item.ext === 'yaml' &&
          (item.id === 'custom-rules' || item.name === 'Custom Rules')
      ),
    [overrideItems]
  )

  const prependCustomRuleWithRollback = async (
    ruleStr: string,
    replaceExisting = false
  ): Promise<() => Promise<void>> => {
    const existing = findPrimaryCustomRulesFile()
    if (existing) {
      let previousRaw: string | null = null
      let doc: Record<string, unknown> = {}
      try {
        previousRaw = await getOverride(existing.id, 'yaml')
        const parsed = parse(previousRaw)
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          doc = parsed as Record<string, unknown>
        }
      } catch {
        // start fresh if unparseable
      }
      const previousGlobal = existing.global
      const currentList = Array.isArray(doc['+rules'])
        ? (doc['+rules'] as unknown[]).filter((x): x is string => typeof x === 'string')
        : []
      const shouldWrite = replaceExisting || !currentList.includes(ruleStr)
      if (shouldWrite) {
        doc['+rules'] = replaceExisting
          ? [ruleStr, ...currentList.filter((r) => r !== ruleStr)]
          : [ruleStr, ...currentList]
        await setOverride(existing.id, 'yaml', stringify(doc))
      }
      if (!previousGlobal) {
        await updateOverrideItem({ ...existing, global: true })
      }
      return async () => {
        if (shouldWrite && previousRaw !== null) {
          await setOverride(existing.id, 'yaml', previousRaw)
        }
        if (!previousGlobal) {
          await updateOverrideItem({ ...existing, global: previousGlobal })
        }
      }
    }

    const newId = Date.now().toString(16)
    await addOverrideItem({
      id: newId,
      name: 'Custom Rules',
      type: 'local',
      ext: 'yaml',
      global: true,
      file: stringify({ '+rules': [ruleStr] })
    })
    return async () => {
      await removeOverrideItem(newId)
    }
  }

  const handleAddQuickRule = async (): Promise<void> => {
    const payload = quickRulePayload.trim()
    const normalizedType = normalizeRuleType(quickRuleType) || 'DOMAIN-SUFFIX'
    if (normalizedType !== 'MATCH' && !payload) return
    const ruleStr =
      normalizedType === 'MATCH'
        ? `MATCH,${quickRuleTarget}`
        : `${normalizedType},${payload},${quickRuleTarget}`
    setSavingQuickRule(true)
    let rollback: (() => Promise<void>) | null = null
    try {
      rollback = await prependCustomRuleWithRollback(ruleStr)
      await mihomoHotReloadConfig()
      setOverrideRevision((r) => r + 1)
      await mutateOverrideConfig()
      mutate()
      setQuickRulePayload('')
      setShowQuickRule(false)
      toast.success(t('rules.toast.overrideAdded', 'Override rule added'))
    } catch (e) {
      if (rollback) {
        await rollback().catch(() => {})
        mutateOverrideConfig()
      }
      toast.error(String(e))
    } finally {
      setSavingQuickRule(false)
    }
  }

  const [ruleToEdit, setRuleToEdit] = useState<{
    rule: IMihomoRulesDetail
    isOverride: boolean
  } | null>(null)
  const [editRuleType, setEditRuleType] = useState('DOMAIN-SUFFIX')
  const [editRulePayload, setEditRulePayload] = useState('')
  const [editRuleTarget, setEditRuleTarget] = useState('DIRECT')
  const [savingEditRule, setSavingEditRule] = useState(false)

  const openEditModal = useCallback((rule: IMihomoRulesDetail, isOverride: boolean) => {
    const normalizedType = normalizeRuleType(rule.type) || 'DOMAIN-SUFFIX'
    setRuleToEdit({ rule, isOverride })
    setEditRuleType(normalizedType)
    setEditRulePayload(normalizedType === 'MATCH' ? '' : rule.payload || '')
    setEditRuleTarget(rule.proxy || 'DIRECT')
  }, [])

  const editRuleTypeOptions = useMemo(() => {
    const list = [
      'DOMAIN-SUFFIX',
      'DOMAIN',
      'DOMAIN-KEYWORD',
      'IP-CIDR',
      'IP-CIDR6',
      'GEOSITE',
      'GEOIP',
      'IP-ASN',
      'PROCESS-NAME',
      'MATCH'
    ]
    const normalizedType = ruleToEdit ? normalizeRuleType(ruleToEdit.rule.type) : ''
    if (normalizedType && !list.includes(normalizedType)) {
      list.unshift(normalizedType)
    }
    return list
  }, [ruleToEdit])

  const handleSaveEditedRule = async (): Promise<void> => {
    if (!ruleToEdit) return
    const payload = editRulePayload.trim()
    const normalizedType = normalizeRuleType(editRuleType) || 'DOMAIN-SUFFIX'
    if (normalizedType !== 'MATCH' && !payload) {
      toast.error(t('rules.toast.payloadRequired', 'Payload cannot be empty'))
      return
    }
    const newRuleStr =
      normalizedType === 'MATCH'
        ? `MATCH,${editRuleTarget}`
        : `${normalizedType},${payload},${editRuleTarget}`

    setSavingEditRule(true)
    let rollback: (() => Promise<void>) | null = null
    try {
      let successMessage = t(
        'rules.toast.overrideCreated',
        'Created override rule to shadow source rule'
      )
      if (ruleToEdit.isOverride) {
        successMessage = t('rules.toast.overrideUpdated', 'Updated override rule')
        let updated = false
        const activeYamlOverrides = overrideItems.filter(
          (item) => item.global && isCustomRulesFile(item)
        )

        for (const item of activeYamlOverrides) {
          try {
            const raw = await getOverride(item.id, 'yaml')
            const doc = parse(raw) as Record<string, unknown> | null
            if (doc && typeof doc === 'object' && Array.isArray(doc['+rules'])) {
              const rulesList = (doc['+rules'] as unknown[]).filter(
                (x): x is string => typeof x === 'string'
              )
              const matchIdx = rulesList.findIndex((entry) =>
                sameRule(parseLocalRule(entry), ruleToEdit.rule)
              )
              if (matchIdx >= 0) {
                rulesList[matchIdx] = newRuleStr
                doc['+rules'] = rulesList
                await setOverride(item.id, 'yaml', stringify(doc))
                rollback = async () => {
                  await setOverride(item.id, 'yaml', raw)
                }
                updated = true
                break
              }
            }
          } catch {
            // ignore
          }
        }
        if (!updated) {
          rollback = await prependCustomRuleWithRollback(newRuleStr, true)
        }
      } else {
        rollback = await prependCustomRuleWithRollback(newRuleStr, true)
      }

      await mihomoHotReloadConfig()
      setOverrideRevision((r) => r + 1)
      await mutateOverrideConfig()
      mutate()
      toast.success(successMessage)
      setRuleToEdit(null)
    } catch (e) {
      if (rollback) {
        await rollback().catch(() => {})
        mutateOverrideConfig()
      }
      toast.error(String(e))
    } finally {
      setSavingEditRule(false)
    }
  }

  const handleDeleteOverrideRule = async (rule: IMihomoRulesDetail): Promise<void> => {
    const activeYamlOverrides = overrideItems.filter(
      (item) => item.global && isCustomRulesFile(item)
    )
    for (const item of activeYamlOverrides) {
      try {
        const raw = await getOverride(item.id, 'yaml')
        const doc = parse(raw) as Record<string, unknown> | null
        if (!doc || typeof doc !== 'object') continue
        let changed = false
        let remainingTotal = 0
        for (const field of ['+rules', 'rules', 'prepend-rules', 'append-rules']) {
          const rawList = doc[field]
          if (!Array.isArray(rawList)) continue
          const rulesList = rawList.filter((x): x is string => typeof x === 'string')
          const filtered = rulesList.filter((entry) => !sameRule(parseLocalRule(entry), rule))
          if (filtered.length !== rulesList.length) {
            doc[field] = filtered
            changed = true
          }
          remainingTotal += filtered.length
        }
        if (changed) {
          if (remainingTotal === 0 && item.name.startsWith('Route: ')) {
            await removeOverrideItem(item.id)
          } else {
            await setOverride(item.id, 'yaml', stringify(doc))
          }
          await mihomoHotReloadConfig()
          setOverrideRevision((r) => r + 1)
          await mutateOverrideConfig()
          mutate()
          toast.success(t('rules.toast.overrideDeleted', 'Deleted override rule'))
          if (ruleToEdit?.rule.payload === rule.payload) {
            setRuleToEdit(null)
          }
          return
        }
      } catch {
        // ignore
      }
    }
  }

  const baseFilteredRules = useMemo<IMihomoRulesDetail[]>(() => {
    if (geoSource) return geo.page?.rows ?? []
    let result = editing ? allRules : withoutCustomOccurrences(allRules, customRuleEntries)

    if (originFilter.startsWith('geo:')) {
      const geoKey = originFilter.slice('geo:'.length) as GeoSourceKey
      result = result.filter((rule) => matchesGeoSourceRule(rule.type, geoKey))
    } else if (originFilter.startsWith('profile:')) {
      const profileId = originFilter.slice('profile:'.length)
      const keys = profileRulesMap[profileId]
      result = keys
        ? result.filter((rule) => keys.has(normalizeSourceRuleKey(rule.type, rule.payload)))
        : []
    } else if (originFilter.startsWith('override:')) {
      const source = overrideItems.find(
        (item) => item.id === originFilter.slice('override:'.length)
      )
      const label = source?.name || source?.id
      result = label
        ? result.filter(
            (rule) =>
              overrideRuleSourceMap.get(ruleMatchKey(rule.type, rule.payload, rule.proxy)) === label
          )
        : []
    }

    if (deferredFilter !== '') {
      result = result.filter((rule) => {
        return (
          includesIgnoreCase(rule.payload, deferredFilter) ||
          includesIgnoreCase(rule.type, deferredFilter) ||
          includesIgnoreCase(rule.proxy, deferredFilter)
        )
      })
    }
    return result
  }, [
    geoSource,
    geo.page,
    allRules,
    customRuleEntries,
    editing,
    originFilter,
    deferredFilter,
    profileRulesMap,
    overrideItems,
    overrideRuleSourceMap
  ])

  const activeRuleFilterCount = useMemo(
    () => notionRuleFilters.filter(isNotionRuleActive).length,
    [notionRuleFilters]
  )
  const activeTypeForCounts = useMemo(
    () =>
      notionRuleFilters.find(
        (r) => r.propertyId === 'type' && r.operator === 'is' && r.value.trim() !== ''
      )?.value ?? '',
    [notionRuleFilters]
  )
  const activeTargetForCounts = useMemo(
    () =>
      notionRuleFilters.find(
        (r) => r.propertyId === 'target' && r.operator === 'is' && r.value.trim() !== ''
      )?.value ?? '',
    [notionRuleFilters]
  )

  const ruleKindMap = useMemo(
    () =>
      new Map<string, NotionPropertyKind>([
        ['payload', 'text'],
        ['type', 'select'],
        ['target', 'select']
      ]),
    []
  )

  const filterByNotionRules = useCallback(
    (list: IMihomoRulesDetail[]) => {
      if (activeRuleFilterCount === 0) return list
      return list.filter((rule) =>
        matchesAllNotionRules(rule, notionRuleFilters, ruleKindMap, (entry, propId) => {
          if (propId === 'payload') return entry.payload
          if (propId === 'type') return entry.type
          if (propId === 'target') return entry.proxy
          return ''
        })
      )
    },
    [activeRuleFilterCount, notionRuleFilters, ruleKindMap]
  )

  const filteredRules = useMemo(
    () => (geoSource ? baseFilteredRules : filterByNotionRules(baseFilteredRules)),
    [filterByNotionRules, baseFilteredRules, geoSource]
  )

  const baseOverrideRules = useMemo<IMihomoRulesDetail[]>(() => {
    const base = editing ? [] : customRuleEntries
    if (deferredFilter === '') return base
    return base.filter(
      (rule) =>
        includesIgnoreCase(rule.payload, deferredFilter) ||
        includesIgnoreCase(rule.type, deferredFilter) ||
        includesIgnoreCase(rule.proxy, deferredFilter)
    )
  }, [customRuleEntries, editing, deferredFilter])

  const overrideRules = useMemo(
    () => filterByNotionRules(baseOverrideRules),
    [filterByNotionRules, baseOverrideRules]
  )
  const filterDataset = useMemo(
    () =>
      originFilter === 'all' ? [...baseOverrideRules, ...baseFilteredRules] : baseFilteredRules,
    [originFilter, baseOverrideRules, baseFilteredRules]
  )
  const filterChoices = useMemo(
    () => geo.page?.choices ?? getRuleFilterChoices(filterDataset),
    [geo.page, filterDataset]
  )
  const filterCounts = useMemo(
    () =>
      geo.page?.counts ??
      getRuleFilterCounts(filterDataset, activeTypeForCounts, activeTargetForCounts),
    [geo.page, filterDataset, activeTypeForCounts, activeTargetForCounts]
  )

  type UnifiedListEntry = {
    kind: 'rule'
    rule: IMihomoRulesDetail
    listIndex: number
    forceOverride?: boolean
  }

  const unifiedListItems = useMemo<UnifiedListEntry[]>(() => {
    const customEntries: UnifiedListEntry[] =
      originFilter === 'all'
        ? overrideRules.map((rule, listIndex) => ({
            kind: 'rule',
            rule,
            listIndex,
            forceOverride: true
          }))
        : []
    const entries = [
      ...customEntries,
      ...filteredRules.map((rule, listIndex) => ({ kind: 'rule' as const, rule, listIndex }))
    ]
    return geoSource ? entries : sortRuleEntriesForDisplay(entries, ruleSortBy, ruleSortDirection)
  }, [filteredRules, overrideRules, originFilter, ruleSortBy, ruleSortDirection, geoSource])

  const groupedRuleSections = useMemo(() => {
    if (ruleGroupBy === 'none') return null
    const map = new Map<
      string,
      { key: string; label: string; items: UnifiedListEntry[]; totalHits: number }
    >()
    for (const entry of unifiedListItems) {
      let label: string
      if (ruleGroupBy === 'route') {
        label = entry.rule.proxy
          ? cleanNodeName(entry.rule.proxy) || entry.rule.proxy
          : 'Unassigned'
      } else if (ruleGroupBy === 'type') {
        label = entry.rule.type || 'Other'
      } else if (geo.label) {
        label = geo.label
      } else {
        const origin = getRuleOrigin(entry.rule.type, Boolean(entry.forceOverride))
        if (origin === 'override') label = t('rules.origin.override', 'Override')
        else if (origin === 'fallback') label = t('rules.origin.fallback', 'Fallback')
        else label = getRuleOriginLabel(entry.rule) || t('rules.origin.source', 'Source')
      }
      const existing = map.get(label)
      const hits = entry.rule.extra?.hitCount ?? 0
      if (existing) {
        existing.items.push(entry)
        existing.totalHits += hits
      } else {
        map.set(label, { key: label, label, items: [entry], totalHits: hits })
      }
    }
    const groupsList = Array.from(map.values())
    const groupCounts = groupsList.map((g) => (collapsedRuleGroups.has(g.key) ? 0 : g.items.length))
    const groupOffsets: number[] = []
    let acc = 0
    for (const count of groupCounts) {
      groupOffsets.push(acc)
      acc += count
    }
    return { groupsList, groupCounts, groupOffsets }
  }, [ruleGroupBy, unifiedListItems, collapsedRuleGroups, getRuleOriginLabel, t, geo.label])

  const toggleRuleGroup = useCallback((key: string) => {
    setCollapsedRuleGroups((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }, [])

  const notionRuleProperties = useMemo<NotionFilterPropertyDef[]>(
    () => [
      {
        id: 'payload',
        label: t('rules.filterBy.payload', 'Rule'),
        kind: 'text',
        icon: <LuType className="size-3.5" />,
        placeholder: 'Type domain, IP, or keyword...'
      },
      {
        id: 'type',
        label: t('rules.filterBy.type', 'Type'),
        kind: 'select',
        icon: <LuScale className="size-3.5" />,
        options: filterChoices.types.map((value) => ({
          value,
          label: value,
          count: filterCounts.types.get(value) ?? 0
        }))
      },
      {
        id: 'target',
        label: t('rules.filterBy.destination', 'Destination'),
        kind: 'select',
        icon: <LuRoute className="size-3.5" />,
        options: filterChoices.targets.map((value) => ({
          value,
          label: cleanNodeName(value),
          count: filterCounts.targets.get(value) ?? 0
        }))
      }
    ],
    [t, filterChoices, filterCounts]
  )

  const notionRuleSortProperties = useMemo<NotionSortPropertyDef[]>(
    () => [
      {
        id: 'payload',
        label: t('rules.sortBy.payload', 'Rule'),
        defaultDirection: 'asc',
        ascLabel: 'Sort A → Z',
        descLabel: 'Sort Z → A'
      },
      {
        id: 'type',
        label: t('rules.sortBy.type', 'Type'),
        defaultDirection: 'asc',
        ascLabel: 'Sort A → Z',
        descLabel: 'Sort Z → A'
      },
      {
        id: 'proxy',
        label: t('rules.sortBy.proxy', 'Destination'),
        defaultDirection: 'asc',
        ascLabel: 'Sort A → Z',
        descLabel: 'Sort Z → A'
      }
    ],
    [t]
  )

  const activeRuleSorts = useMemo<NotionSortRule[]>(
    () =>
      !editing && (showRuleSortPill || ruleSortBy !== 'current')
        ? [
            {
              propertyId: ruleSortBy === 'current' ? 'payload' : ruleSortBy,
              direction: ruleSortDirection
            }
          ]
        : [],
    [editing, showRuleSortPill, ruleSortBy, ruleSortDirection]
  )

  const handleRuleSortsChange = useCallback((next: NotionSortRule[]) => {
    if (next.length === 0) {
      setShowRuleSortPill(false)
      setRuleSortBy('current')
      setRuleSortDirection('asc')
      return
    }
    const rule = next[0]
    setShowRuleSortPill(true)
    setRuleSortBy(rule.propertyId as RuleSortField)
    setRuleSortDirection(rule.direction)
  }, [])

  const routingRulesSwitch = (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="app-nodrag inline-flex shrink-0 items-center">
          <Switch
            size="sm"
            color="success"
            aria-label={t('rules.switch.ariaLabel', 'Enable routing rules')}
            aria-busy={togglingRoutingRules}
            isSelected={routingRulesEnabled}
            isDisabled={togglingRoutingRules}
            thumbIcon={
              togglingRoutingRules ? (
                <InlineSpinner className="size-2.5 text-zinc-700" />
              ) : undefined
            }
            classNames={{
              base: 'm-0',
              wrapper: 'm-0 h-4 w-7 px-0.5',
              thumb: 'size-3 group-data-[selected=true]:ms-3'
            }}
            onValueChange={(next) => void handleToggleRoutingRules(next)}
          />
        </div>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {routingRulesEnabled
          ? t(
              'rules.switch.enabledTooltip',
              'Routing rules active — turn off to route all traffic via selected proxy'
            )
          : t(
              'rules.switch.disabledTooltip',
              'All routing rules turned off — traffic uses selected proxy'
            )}
      </TooltipContent>
    </Tooltip>
  )

  const toolbarHeader = (
    <div className="page-toolbar app-nodrag">
      <InlineSearchButton
        open={searchOpen}
        onOpenChange={setSearchOpen}
        value={filter}
        onChange={setFilter}
        placeholder={t('rules.filter')}
      />
      {!editing && (
        <NotionFilterTriggerButtons
          hasActiveFilters={activeRuleFilterCount > 0}
          isFilterBarOpen={isRuleFilterBarOpen}
          onFilterBarOpenChange={setIsRuleFilterBarOpen}
          properties={notionRuleProperties}
          rules={notionRuleFilters}
          onRulesChange={setNotionRuleFilters}
          onRequestOpenRule={requestOpenRuleFilterRule}
          hasActiveSort={activeRuleSorts.length > 0}
          sortProperties={notionRuleSortProperties}
          onSortsChange={handleRuleSortsChange}
          onRequestOpenSortPopover={requestOpenRuleSortPopover}
          filterLabel={t('rules.toolbar.filter', 'Filter')}
          sortLabel={t('rules.toolbar.sort', 'Sort')}
        />
      )}
      <Popover
        placement="bottom-end"
        isOpen={isDisplayMenuOpen}
        onOpenChange={setIsDisplayMenuOpen}
      >
        <PopoverTrigger>
          <button
            type="button"
            title="Display options"
            aria-label="Display options"
            data-active={ruleGroupBy !== 'none' || editing ? 'true' : undefined}
            className="page-icon-button"
          >
            <HiOutlineAdjustmentsHorizontal className="size-4" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-56 p-2.5 items-stretch justify-start">
          <div className="space-y-2.5">
            {!editing && (
              <div className="space-y-1.5">
                <div className="px-1 text-2xs font-medium text-default-500">Group by</div>
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      { key: 'none', label: 'None' },
                      { key: 'route', label: 'Route' },
                      { key: 'type', label: 'Type' },
                      { key: 'origin', label: 'Origin' }
                    ] as const
                  ).map((opt) => {
                    const selected = ruleGroupBy === opt.key
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => {
                          setRuleGroupBy(opt.key)
                          setCollapsedRuleGroups(new Set())
                        }}
                        className={`min-h-7 px-2.5 rounded-lg text-xs transition-colors ${
                          selected
                            ? 'bg-primary/14 text-primary font-medium'
                            : 'bg-content2/60 text-default-600 hover:bg-default-100 hover:text-foreground'
                        }`}
                      >
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
            {localMode && (
              <button
                type="button"
                disabled={savingOrder}
                onClick={() => {
                  setEditMode(!editing)
                  setEditor(undefined)
                }}
                className={`w-full flex items-center justify-between gap-2 px-1.5 py-1.5 rounded-lg text-xs transition-colors hover:bg-default-100 disabled:opacity-50 ${
                  !editing ? 'border-t border-divider/60 pt-2.5' : ''
                }`}
              >
                <span className="inline-flex items-center gap-2 font-medium text-foreground">
                  <MdEdit className="size-4 text-default-500" />
                  <span>{t('rules.actions.editMode', 'Edit mode')}</span>
                </span>
                <Switch
                  size="sm"
                  aria-label={t('rules.actions.editMode', 'Edit mode')}
                  isSelected={editing}
                  isReadOnly
                  tabIndex={-1}
                  className="pointer-events-none"
                />
              </button>
            )}
          </div>
        </PopoverContent>
      </Popover>
      {localMode && (
        <Button
          size="sm"
          color="primary"
          className="h-8 px-3 text-xs font-medium rounded-[10px]"
          startContent={<MdAdd className="text-sm" />}
          onPress={() => {
            if (!editMode) {
              pendingAddRuleRef.current = true
              setEditMode(true)
            } else {
              open(null, 0)
            }
          }}
        >
          {t('rules.actions.addRule', 'Add Rule')}
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={t('rules.actions.addSourceOrRule', 'Add source or rule')}
            title={t('rules.actions.addSourceOrRule', 'Add source or rule')}
            className="page-icon-button-primary"
          >
            <LuPlus className="size-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setShowQuickRule(true)}>
            {t('rules.actions.addOverrideRule', 'Add Override Rule')}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => {
              setImportItem({
                id: '',
                name: '',
                type: 'remote',
                url: '',
                override: [],
                useProxy: true
              })
            }}
          >
            {t('profiles.import')}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={async () => {
              try {
                const files = await getFilePath(['yml', 'yaml', 'json', 'txt', 'js'])
                if (files?.length) {
                  const content = await readTextFile(files[0])
                  const fileName = files[0].split('/').pop()?.split('\\').pop()
                  if (fileName?.toLowerCase().endsWith('.js')) {
                    await addOverrideItem({
                      name: fileName,
                      type: 'local',
                      file: content,
                      ext: 'js',
                      global: true
                    })
                    await mutateOverrideConfig()
                    mutate()
                    toast.success(
                      t('rules.toast.jsOverrideAdded', {
                        name: fileName,
                        defaultValue: `Added JS override: ${fileName}`
                      })
                    )
                  } else {
                    setImportItem({
                      name: fileName,
                      type: 'local',
                      file: content,
                      sourcePath: files[0]
                    })
                  }
                }
              } catch (e) {
                toast.error(String(e))
              }
            }}
          >
            {t('profiles.open')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )

  const subheaderContent = (
    <div data-review-target="routing-toolbar" className="flex flex-col gap-1.5">
      {!routingRulesEnabled && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-2xs">
          <span className="min-w-0 truncate text-amber-800 dark:text-amber-300">
            {t(
              'rules.banner.disabledNotice',
              'All routing rules turned off · traffic routes via selected proxy'
            )}
          </span>
          <button
            type="button"
            disabled={togglingRoutingRules}
            onClick={() => void handleToggleRoutingRules(true)}
            className="shrink-0 font-medium text-primary hover:underline"
          >
            {t('rules.banner.turnOn', 'Turn on')}
          </button>
        </div>
      )}

      {!editing && (ruleSortBy !== 'current' || ruleGroupBy !== 'none') && (
        <p className="text-2xs text-default-500 truncate">
          {t('rules.banner.sortedNotice', 'Sorted for display; routing order is unchanged.')}
        </p>
      )}

      {/* Unified Routing Rule Sources Filter Strip */}
      {!editing && (
        <ScrollableChipStrip
          ariaLabel={t('rules.originStrip.ariaLabel', 'Source filters')}
          stripClassName="gap-1"
        >
          <button
            type="button"
            data-review-origin="all"
            onClick={() => setOriginFilter('all')}
            data-selected={originFilter === 'all'}
            aria-pressed={originFilter === 'all'}
            className="filter-tab px-2.5"
          >
            {t('rules.all', 'All')}
          </button>
          {ruleSources.map((source) => {
            const active = originFilter === source.id
            const isUpdating = updatingSourceId === source.id
            return (
              <DropdownMenu
                key={source.id}
                open={sourceMenuId === source.id}
                onOpenChange={(open) => setSourceMenuId(open ? source.id : null)}
              >
                <div
                  onContextMenu={(e) => {
                    e.preventDefault()
                    setSourceMenuId(source.id)
                  }}
                  data-selected={active}
                  className={`filter-tab ${!source.enabled ? 'opacity-55' : ''}`}
                >
                  <button
                    type="button"
                    data-review-origin={source.id}
                    aria-pressed={active}
                    onClick={() =>
                      setOriginFilter((prev) => (prev === source.id ? 'all' : source.id))
                    }
                    className="pl-2.5 pr-1 h-full inline-flex items-center gap-1.5 font-medium"
                  >
                    <span title={source.name} className="max-w-36 truncate">
                      {source.name}
                    </span>
                  </button>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      disabled={isUpdating}
                      aria-busy={isUpdating}
                      title={t('rules.originMenu.manage', {
                        name: source.name,
                        defaultValue: `Manage ${source.name}`
                      })}
                      aria-label={t('rules.originMenu.manage', {
                        name: source.name,
                        defaultValue: `Manage ${source.name}`
                      })}
                      className={`px-1.5 h-full inline-flex items-center transition-colors ${
                        active
                          ? 'text-primary-foreground/70 hover:text-primary-foreground'
                          : 'text-default-400 hover:text-foreground'
                      }`}
                    >
                      {isUpdating ? (
                        <InlineSpinner className="size-3" />
                      ) : (
                        <LuEllipsis className="size-3.5" />
                      )}
                    </button>
                  </DropdownMenuTrigger>
                </div>
                <DropdownMenuContent align="start">
                  <DropdownMenuItem
                    onSelect={() => {
                      if (source.backing === 'profile' && source.profile) {
                        setImportItem(source.profile)
                      } else if (source.backing === 'override' && source.override) {
                        setEditingOverrideInfo(source.override)
                      } else if (source.backing === 'geo' && source.geoKey) {
                        setEditingGeoSource(source.geoKey)
                      }
                    }}
                  >
                    {t('profiles.editInfo.title')}
                  </DropdownMenuItem>
                  {source.canUpdate && (
                    <DropdownMenuItem
                      disabled={updatingSourceId !== null}
                      onSelect={() => void handleUpdateSource(source)}
                    >
                      {t('common.update', 'Update')}
                    </DropdownMenuItem>
                  )}
                  {source.canEditFile && (
                    <DropdownMenuItem
                      onSelect={() => {
                        if (source.backing === 'profile' && source.profile) {
                          setEditingFileId(source.profile.id)
                        } else if (source.backing === 'override' && source.override) {
                          setEditingOverrideFile(source.override)
                        }
                      }}
                    >
                      {t('profiles.editFile.title')}
                    </DropdownMenuItem>
                  )}
                  {source.backing === 'override' && source.override && (
                    <DropdownMenuItem
                      onSelect={() => {
                        const target = source.override
                        if (!target) return
                        void updateOverrideItem({ ...target, global: !target.global })
                      }}
                    >
                      {source.enabled
                        ? t('rules.originMenu.disable', 'Disable')
                        : t('rules.originMenu.enable', 'Enable')}
                    </DropdownMenuItem>
                  )}
                  {source.canDelete && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-danger focus:text-danger"
                        onSelect={() => setDeleteConfirmSource(source)}
                      >
                        {t('common.delete')}
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )
          })}
        </ScrollableChipStrip>
      )}

      {!editing && isRuleFilterBarOpen && (
        <NotionFilterBar
          open={isRuleFilterBarOpen}
          properties={notionRuleProperties}
          rules={notionRuleFilters}
          onRulesChange={setNotionRuleFilters}
          sortProperties={editing ? [] : notionRuleSortProperties}
          sorts={activeRuleSorts}
          onSortsChange={handleRuleSortsChange}
          onReset={() => {
            setNotionRuleFilters([])
            setShowRuleSortPill(false)
            setIsRuleFilterBarOpen(false)
            setRuleSortBy('current')
            setRuleSortDirection('asc')
          }}
          pendingOpen={pendingRuleFilterBarOpen}
          onConsumePendingOpen={consumePendingRuleFilterBarOpen}
        />
      )}
    </div>
  )

  const renderTargetSelectOptions = (currentTarget?: string): React.JSX.Element => (
    <>
      <optgroup label={t('rules.form.builtIn', 'Built-in')}>
        {quickRuleTargets.builtIn.map((target) => (
          <option key={target} value={target}>
            {target}
          </option>
        ))}
      </optgroup>
      {quickRuleTargets.groups.length > 0 && (
        <optgroup label={t('rules.form.proxyGroups', 'Proxy Groups')}>
          {quickRuleTargets.groups.map((target) => (
            <option key={target} value={target}>
              {target}
            </option>
          ))}
        </optgroup>
      )}
      {quickRuleTargets.nodes.length > 0 && (
        <optgroup label={t('rules.form.singleNodes', 'Single Nodes')}>
          {quickRuleTargets.nodes.map((target) => (
            <option key={target} value={target}>
              {cleanNodeName(target)}
            </option>
          ))}
        </optgroup>
      )}
      {currentTarget &&
        !quickRuleTargets.builtIn.includes(currentTarget) &&
        !quickRuleTargets.groups.includes(currentTarget) &&
        !quickRuleTargets.nodes.includes(currentTarget) && (
          <option value={currentTarget}>{cleanNodeName(currentTarget)}</option>
        )}
    </>
  )

  const renderRuleRow = (
    entry: UnifiedListEntry,
    striped: boolean,
    grouped = false
  ): React.JSX.Element => {
    const overrideRow = Boolean(entry.forceOverride)
    if (geoSource) {
      const row = entry.rule as GeoRow
      const open = () => setGeoSelection(row)
      return (
        <RuleItem
          {...row}
          striped={striped}
          grouped={grouped}
          originLabel={geo.label}
          database={{ label: row.networkLabel, via: row.via, hits: row.hits }}
          onInspect={open}
          onEdit={open}
        />
      )
    }
    return (
      <RuleItem
        index={entry.rule.index ?? entry.listIndex}
        type={entry.rule.type}
        payload={entry.rule.payload}
        proxy={entry.rule.proxy}
        size={entry.rule.size}
        extra={entry.rule.extra}
        isOverride={overrideRow}
        striped={striped}
        grouped={grouped}
        originLabel={getRuleOriginLabel(entry.rule)}
        onInspect={() =>
          setRuleToInspect({
            rule: entry.rule,
            isOverride: overrideRow,
            listIndex: entry.listIndex
          })
        }
        onEdit={() => openEditModal(entry.rule, overrideRow)}
        onDelete={overrideRow ? () => handleDeleteOverrideRule(entry.rule) : undefined}
      />
    )
  }

  const pageStart = geo.page?.start ?? 0
  const pageTotal = geo.page?.total ?? 0
  const bodyContent = (
    <div className="flex flex-1 min-h-0 flex-col w-full">
      {geoSelection && geo.label && (
        <GeoRouteDialog
          row={geoSelection}
          source={geo.label}
          active={geo.active}
          mode={geo.mode}
          enabled={routingRulesEnabled && rules !== undefined && overrideConfig !== undefined}
          rules={allRules}
          overrides={customRuleEntries}
          targets={renderTargetSelectOptions}
          onClose={() => setGeoSelection(undefined)}
          onChange={() => {
            setOverrideRevision((r) => r + 1)
            mutateOverrideConfig()
            mutate()
          }}
        />
      )}
      {importItem && (
        <EditInfoModal
          item={importItem as IProfileItem}
          updateProfileItem={updateProfileItem}
          addProfileItem={addProfileItem}
          onClose={() => setImportItem(undefined)}
        />
      )}
      {editingFileId && <EditFileModal id={editingFileId} onClose={() => setEditingFileId(null)} />}
      {editingOverrideInfo && (
        <OverrideEditInfoModal
          item={editingOverrideInfo}
          updateOverrideItem={updateOverrideItem}
          onClose={() => setEditingOverrideInfo(null)}
        />
      )}
      {editingOverrideFile && (
        <OverrideEditFileModal
          id={editingOverrideFile.id}
          language={editingOverrideFile.ext === 'yaml' ? 'yaml' : 'javascript'}
          onClose={() => {
            setEditingOverrideFile(null)
            setOverrideRevision((r) => r + 1)
            mutate()
          }}
        />
      )}
      {deleteConfirmSource && (
        <BaseConfirmModal
          isOpen
          title={t('profiles.deleteConfirm.title')}
          content={t('profiles.deleteConfirm.content', {
            name: deleteConfirmSource.name
          })}
          onCancel={() => setDeleteConfirmSource(null)}
          onConfirm={async () => {
            if (originFilter === deleteConfirmSource.id) {
              setOriginFilter('all')
            }
            if (deleteConfirmSource.backing === 'profile' && deleteConfirmSource.profile) {
              await removeProfileItem(deleteConfirmSource.profile.id)
              mutateProfileConfig()
            } else if (deleteConfirmSource.backing === 'override' && deleteConfirmSource.override) {
              await removeOverrideItem(deleteConfirmSource.override.id)
              mutateOverrideConfig()
            }
            mutateCapabilities()
            setDeleteConfirmSource(null)
          }}
        />
      )}
      {editingGeoSource && (
        <EditGeoSourceModal kind={editingGeoSource} onClose={() => setEditingGeoSource(null)} />
      )}
      {/* Rule Details Modal (matching Activity Connection Details bottom sheet) */}
      <Dialog
        open={Boolean(ruleToInspect)}
        onOpenChange={(open) => !open && setRuleToInspect(null)}
      >
        <DialogContent
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            ;(e.currentTarget as HTMLElement | null)?.focus()
          }}
          className="max-w-md gap-3"
        >
          {ruleToInspect &&
            (() => {
              const { rule, isOverride: inspectOverride, listIndex: inspectIdx } = ruleToInspect
              const displayPattern = rule.payload || '*'
              const origin = getRuleOrigin(rule.type, inspectOverride)
              const sourceLabel =
                origin === 'override'
                  ? t('rules.origin.override', 'Override')
                  : origin === 'fallback'
                    ? t('rules.origin.fallback', 'Fallback')
                    : getRuleOriginLabel(rule) || t('rules.origin.source', 'Source')
              const isRuleEnabled = !rule.extra?.disabled
              const ruleIndex = rule.index ?? inspectIdx

              return (
                <>
                  <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 min-w-0 pr-6">
                      <span className="truncate font-mono text-sm">{displayPattern}</span>
                    </DialogTitle>
                  </DialogHeader>

                  <DetailSection
                    title={t('rules.details.title', 'Rule Details')}
                    action={<RoutePill route={rule.proxy} className="max-w-[160px]" />}
                  >
                    <DetailRow
                      label={t('rules.filterBy.type', 'Type')}
                      value={<span className="font-mono">{rule.type}</span>}
                    />
                    <DetailRow
                      label={t('rules.form.payload', 'Pattern')}
                      value={<span className="font-mono break-all">{displayPattern}</span>}
                    />
                    <DetailRow
                      label={t('rules.origin.source', 'Source')}
                      value={
                        origin === 'override' ? (
                          <span className="font-semibold text-amber-700 dark:text-amber-400">
                            {sourceLabel}
                          </span>
                        ) : (
                          sourceLabel
                        )
                      }
                    />
                    <DetailRow
                      label={t('rules.details.status', 'Status')}
                      value={
                        isRuleEnabled
                          ? t('rules.originMenu.enabled', 'Enabled')
                          : t('rules.originMenu.disabled', 'Disabled')
                      }
                    />
                    {rule.extra && (
                      <DetailRow
                        label={t('rules.details.matches', 'Matches')}
                        value={
                          <span className="font-mono tabular-nums">
                            {rule.extra.hitCount.toLocaleString()}
                            {rule.extra.missCount > 0
                              ? ` · ${rule.extra.missCount.toLocaleString()} misses`
                              : ''}
                          </span>
                        }
                      />
                    )}
                    {rule.extra?.hitAt && (
                      <DetailRow
                        label={t('rules.details.lastHit', 'Last Hit')}
                        value={
                          <span className="font-mono tabular-nums">
                            {new Date(rule.extra.hitAt).toLocaleString()}
                          </span>
                        }
                      />
                    )}
                  </DetailSection>

                  <DialogFooter className="border-t border-divider/60 pt-3 sm:justify-between">
                    <div className="flex items-center gap-2">
                      {inspectOverride && (
                        <Button
                          size="sm"
                          color="danger"
                          variant="flat"
                          className="text-xs"
                          onPress={() => {
                            void handleDeleteOverrideRule(rule).then(() => setRuleToInspect(null))
                          }}
                        >
                          {t('common.delete', 'Delete')}
                        </Button>
                      )}
                      {rule.extra && (
                        <Button
                          size="sm"
                          variant="flat"
                          className="text-xs"
                          isDisabled={togglingInspectRule}
                          onPress={() => {
                            if (togglingInspectRule) return
                            setTogglingInspectRule(true)
                            const nextDisabled = isRuleEnabled
                            void mihomoRulesDisable({ [ruleIndex]: nextDisabled })
                              .then(() => {
                                mutate()
                                setRuleToInspect((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        rule: {
                                          ...prev.rule,
                                          extra: prev.rule.extra
                                            ? { ...prev.rule.extra, disabled: nextDisabled }
                                            : prev.rule.extra
                                        }
                                      }
                                    : null
                                )
                              })
                              .catch((err) => {
                                toast.error(String(err))
                              })
                              .finally(() => setTogglingInspectRule(false))
                          }}
                        >
                          {togglingInspectRule && <InlineSpinner className="size-3" />}
                          {isRuleEnabled
                            ? t('rules.item.disable', 'Disable')
                            : t('rules.item.enable', 'Enable')}
                        </Button>
                      )}
                    </div>
                    <Button
                      size="sm"
                      color="primary"
                      className="text-xs font-medium"
                      onPress={() => {
                        setRuleToInspect(null)
                        openEditModal(rule, inspectOverride)
                      }}
                    >
                      {inspectOverride
                        ? t('rules.editSheet.editTitle', 'Edit Override')
                        : t('rules.editSheet.createOverride', 'Create Override')}
                    </Button>
                  </DialogFooter>
                </>
              )
            })()}
        </DialogContent>
      </Dialog>
      {editing && editor && (
        <RuleEditorModal
          index={editor.index}
          insertAt={editor.insertAt}
          data={editor.data}
          onClose={() => setEditor(undefined)}
          onSaved={saved}
        />
      )}
      {/* BottomSheet: Edit / Shadow Rule */}
      <BottomSheet
        open={Boolean(ruleToEdit)}
        onClose={() => setRuleToEdit(null)}
        title={
          ruleToEdit?.isOverride
            ? t('rules.editSheet.editTitle', 'Edit Override Rule')
            : t('rules.editSheet.createTitle', 'Create Override for Rule')
        }
        subtitle={
          ruleToEdit?.isOverride
            ? t('rules.editSheet.editSubtitle', 'Updates top-priority custom override rule')
            : t(
                'rules.editSheet.createSubtitle',
                'Creates top-priority Override rule shadowing source rules'
              )
        }
      >
        {ruleToEdit && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-2xs font-medium text-muted-foreground">
                {t('rules.form.type', 'Type')}
              </label>
              <select
                aria-label={t('rules.form.type', 'Type')}
                value={editRuleType}
                onChange={(e) => setEditRuleType(e.target.value)}
                className="w-full h-9 px-2.5 text-xs font-mono rounded-lg border border-divider bg-background text-foreground outline-none focus:border-primary"
              >
                {editRuleTypeOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            {editRuleType !== 'MATCH' && (
              <div className="space-y-1.5">
                <label className="text-2xs font-medium text-muted-foreground">
                  {t('rules.form.rule', 'Rule')}
                </label>
                {['AND', 'OR', 'NOT'].includes(editRuleType.toUpperCase()) ||
                editRulePayload.length > 48 ? (
                  <textarea
                    rows={3}
                    aria-label={t('rules.form.rule', 'Rule')}
                    value={editRulePayload}
                    onChange={(e) => setEditRulePayload(e.target.value)}
                    placeholder={t(
                      'rules.form.payloadPlaceholder',
                      'Domain, IP CIDR, GeoSite, etc.'
                    )}
                    className="w-full px-3 py-2 text-xs font-mono leading-relaxed rounded-lg border border-divider bg-background text-foreground outline-none focus:border-primary break-words [overflow-wrap:anywhere]"
                  />
                ) : (
                  <input
                    type="text"
                    aria-label={t('rules.form.rule', 'Rule')}
                    value={editRulePayload}
                    onChange={(e) => setEditRulePayload(e.target.value)}
                    placeholder={t(
                      'rules.form.payloadPlaceholder',
                      'Domain, IP CIDR, GeoSite, etc.'
                    )}
                    className="w-full h-9 px-3 text-xs rounded-lg border border-divider bg-background text-foreground outline-none focus:border-primary"
                  />
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-2xs font-medium text-muted-foreground">
                {t('rules.form.route', 'Route')}
              </label>
              <select
                aria-label={t('rules.form.route', 'Route')}
                value={editRuleTarget}
                onChange={(e) => setEditRuleTarget(e.target.value)}
                className="w-full h-9 px-2.5 text-xs font-medium rounded-lg border border-divider bg-background text-foreground outline-none focus:border-primary"
              >
                {renderTargetSelectOptions(editRuleTarget)}
              </select>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              {ruleToEdit.isOverride && (
                <Button
                  size="sm"
                  color="danger"
                  variant="flat"
                  className="mr-auto text-xs"
                  onPress={() => void handleDeleteOverrideRule(ruleToEdit.rule)}
                >
                  {t('rules.editSheet.deleteRule', 'Delete Rule')}
                </Button>
              )}
              <Button
                size="sm"
                variant="light"
                className="text-xs"
                onPress={() => setRuleToEdit(null)}
              >
                {t('common.cancel')}
              </Button>
              <Button
                size="sm"
                color="primary"
                className="text-xs font-medium"
                isLoading={savingEditRule}
                onPress={() => void handleSaveEditedRule()}
              >
                {ruleToEdit.isOverride
                  ? t('rules.editSheet.saveChanges', 'Save Changes')
                  : t('rules.editSheet.createOverride', 'Create Override')}
              </Button>
            </div>
          </div>
        )}
      </BottomSheet>

      {/* BottomSheet: Add Override Rule */}
      <BottomSheet
        open={showQuickRule}
        onClose={() => setShowQuickRule(false)}
        title={t('rules.addSheet.title', 'Add Override Rule')}
        subtitle={t(
          'rules.addSheet.subtitle',
          'Match Order: Override (Top) -> Source -> Database (Geo/Fallback)'
        )}
      >
        <div data-review-target="quick-rule-bar" className="space-y-3">
          <div className="space-y-1.5">
            <label className="text-2xs font-medium text-muted-foreground">
              {t('rules.form.type', 'Type')}
            </label>
            <select
              aria-label={t('rules.form.type', 'Type')}
              value={quickRuleType}
              onChange={(e) => setQuickRuleType(e.target.value)}
              className="w-full h-9 px-2.5 text-xs font-mono rounded-lg border border-divider bg-background text-foreground outline-none focus:border-primary"
            >
              {editRuleTypeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          {quickRuleType !== 'MATCH' && (
            <div className="space-y-1.5">
              <label className="text-2xs font-medium text-muted-foreground">
                {t('rules.form.rule', 'Rule')}
              </label>
              <input
                type="text"
                autoFocus
                aria-label={t('rules.form.rule', 'Rule')}
                placeholder={t(
                  'rules.form.hostPatternPlaceholder',
                  'e.g. openai.com or 192.168.1.0/24'
                )}
                value={quickRulePayload}
                onChange={(e) => setQuickRulePayload(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && quickRulePayload.trim()) void handleAddQuickRule()
                }}
                className="w-full h-9 px-3 text-xs rounded-lg border border-divider bg-background text-foreground outline-none focus:border-primary"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-2xs font-medium text-muted-foreground">
              {t('rules.form.route', 'Route')}
            </label>
            <select
              aria-label={t('rules.form.route', 'Route')}
              value={quickRuleTarget}
              onChange={(e) => setQuickRuleTarget(e.target.value)}
              className="w-full h-9 px-2.5 text-xs font-medium rounded-lg border border-divider bg-background text-foreground outline-none focus:border-primary"
            >
              {renderTargetSelectOptions()}
            </select>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              size="sm"
              variant="light"
              className="text-xs"
              onPress={() => setShowQuickRule(false)}
            >
              {t('common.cancel')}
            </Button>
            <Button
              size="sm"
              color="primary"
              className="text-xs font-medium"
              isDisabled={quickRuleType !== 'MATCH' && !quickRulePayload.trim()}
              isLoading={savingQuickRule}
              onPress={() => void handleAddQuickRule()}
            >
              {t('rules.addSheet.submit', 'Add Override')}
            </Button>
          </div>
        </div>
      </BottomSheet>

      {embedded && (
        <div className="border-b border-divider/45 bg-background/50">
          <div className="page-frame page-gutter py-2 flex items-center justify-between gap-2">
            {routingRulesSwitch}
            {toolbarHeader}
          </div>
          <div className="page-frame page-gutter pb-2">{subheaderContent}</div>
        </div>
      )}
      {editing ? (
        <>
          {!data && !error && (
            <div className="flex justify-center p-6">
              <Spinner aria-label={t('rules.loading', 'Loading rules')} />
            </div>
          )}
          {error && (
            <div role="alert" className="p-3 text-sm text-danger">
              {String(error)}
            </div>
          )}
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            modifiers={[({ transform }) => ({ ...transform, x: 0 })]}
            onDragStart={() => {
              setDragging(true)
            }}
            onDragEnd={reorder}
            onDragCancel={() => {
              setDragging(false)
              lastDragEnd.current = Date.now()
            }}
          >
            <SortableContext
              items={filteredRules.map((rule) => `rule:${rule.index}`)}
              strategy={verticalListSortingStrategy}
            >
              <div className="py-2">
                {data?.rules.length === 0 && (
                  <div className="relative h-8">{renderInsertion(0, true)}</div>
                )}
                {filteredRules.map((rule, position) => (
                  <div key={`rule:${rule.index}`} className="relative">
                    {position === 0 && renderInsertion(0, true)}
                    <SortableGroup
                      name={`rule:${rule.index}`}
                      disabled={savingOrder || !!editor || isEditorFiltered}
                    >
                      <RuleItem
                        {...rule}
                        originLabel={t('rules.origin.local', 'Local')}
                        onEdit={() => open(rule.index)}
                        onDelete={
                          data && !savingOrder
                            ? async () => {
                                await saveLocalRules(
                                  { action: 'remove', index: rule.index },
                                  data.rules
                                )
                                saved()
                              }
                            : undefined
                        }
                      />
                    </SortableGroup>
                    {renderInsertion(rule.index + 1)}
                  </div>
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </>
      ) : (
        <div
          data-review-target="routing-list"
          data-geo-source={geoSource}
          aria-busy={geoSource && geo.loading}
          className={`@container flex flex-1 min-h-0 flex-col border-t border-divider transition-opacity ${
            routingRulesEnabled ? '' : 'opacity-50'
          }`}
        >
          {geoSource && geo.error ? (
            <div className="page-gutter py-10 text-center space-y-1.5">
              <p className="empty-state-title">Cannot read the local {geo.label} database.</p>
              <Button size="sm" variant="flat" onPress={geo.retry}>
                Retry
              </Button>
            </div>
          ) : rules === undefined || (geoSource && geo.loading && !geo.page) ? (
            <div
              className="flex-1 min-h-0 overflow-hidden"
              role="status"
              aria-label={t('rules.loading', 'Loading rules')}
            >
              {Array.from({ length: 10 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex h-[30px] items-center justify-between gap-3 border-b border-divider/35 px-2.5"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span
                      className="skeleton-shimmer h-3 rounded"
                      style={{ width: `${32 + ((idx * 17) % 34)}%` }}
                    />
                    <span className="skeleton-shimmer h-2.5 w-14 rounded opacity-70" />
                  </div>
                  <span className="skeleton-shimmer h-4 w-16 shrink-0 rounded" />
                </div>
              ))}
            </div>
          ) : unifiedListItems.length === 0 ? (
            <div className="page-gutter py-10 text-center space-y-1.5">
              <div className="empty-state-title">
                {t('rules.empty.title', 'No matching rules found')}
              </div>
              <div className="empty-state-copy mx-auto max-w-[260px]">
                {t(
                  'rules.empty.description',
                  'Try clearing the search query or switching rule filters.'
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="flex h-7 shrink-0 items-center gap-2 px-2.5 border-b border-divider/60 bg-content1/50 text-2xs font-medium text-default-500">
                <div className="flex-1 min-w-0 truncate">{t('rules.filterBy.payload', 'Rule')}</div>
                <div className="hidden @[760px]:block w-[112px] shrink-0 truncate">
                  {t('rules.filterBy.type', 'Type')}
                </div>
                <div className="hidden @[540px]:block w-[96px] @[760px]:w-[104px] shrink-0 truncate">
                  {t('rules.origin.source', 'Source')}
                </div>
                <div className="w-[92px] @[540px]:w-[116px] shrink-0 truncate text-right @[540px]:text-left">
                  {t('rules.filterBy.destination', 'Route')}
                </div>
                <div className="hidden @[640px]:block w-[64px] shrink-0 text-left whitespace-nowrap">
                  Hits
                </div>
                <div className="w-6 shrink-0" aria-hidden="true" />
              </div>
              <div className="flex-1 min-h-0">
                {groupedRuleSections ? (
                  <GroupedVirtuoso
                    key={`grouped-${ruleGroupBy}`}
                    className="h-full"
                    groupCounts={groupedRuleSections.groupCounts}
                    defaultItemHeight={30}
                    computeItemKey={(index, groupIndex) => `${ruleGroupBy}-${groupIndex}-${index}`}
                    groupContent={(groupIndex) => {
                      const group = groupedRuleSections.groupsList[groupIndex]
                      if (!group) return null
                      const isExpanded = !collapsedRuleGroups.has(group.key)
                      const hasVisibleChildren = isExpanded && group.items.length > 0
                      return (
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => toggleRuleGroup(group.key)}
                          className={`w-full h-[30px] px-2.5 flex items-center justify-between gap-2 text-left border-b bg-content1/70 hover:bg-content2/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${
                            hasVisibleChildren ? 'border-divider/55' : 'border-divider/45'
                          }`}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
                            <span className="flag-emoji truncate text-xs font-semibold text-foreground">
                              {group.label}
                            </span>
                            <span className="text-2xs font-mono tabular-nums text-default-400 shrink-0">
                              {group.items.length.toLocaleString()}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            {group.totalHits > 0 && (
                              <span className="metric-badge bg-content2 text-default-700 font-mono tabular-nums">
                                {group.totalHits.toLocaleString()} hits
                              </span>
                            )}
                            <span
                              aria-hidden="true"
                              className="inline-flex size-5 items-center justify-center rounded text-default-500"
                            >
                              <LuChevronDown
                                className={`size-3.5 transition-transform duration-150 ease-[var(--ease-out)] ${
                                  isExpanded ? 'rotate-180' : ''
                                }`}
                              />
                            </span>
                          </div>
                        </button>
                      )
                    }}
                    itemContent={(index, groupIndex) => {
                      const group = groupedRuleSections.groupsList[groupIndex]
                      if (!group) return null
                      const innerIndex = index - groupedRuleSections.groupOffsets[groupIndex]
                      const entry = group.items[innerIndex]
                      return entry ? renderRuleRow(entry, innerIndex % 2 === 1, true) : null
                    }}
                  />
                ) : (
                  <Virtuoso
                    key={
                      geoSource ? geoSource + '-' + geo.page?.start + '-' + deferredFilter : 'flat'
                    }
                    className="h-full"
                    data={unifiedListItems}
                    defaultItemHeight={30}
                    itemContent={(i, entry) => renderRuleRow(entry, i % 2 === 1)}
                  />
                )}
              </div>
              <footer className="shrink-0 h-6 px-2.5 border-t border-divider bg-content1/50 flex items-center justify-between gap-2 text-2xs font-mono tabular-nums text-default-500">
                <span className="truncate">
                  {groupedRuleSections ? `${groupedRuleSections.groupsList.length} groups · ` : ''}
                  {geo.page
                    ? geo.page.total.toLocaleString() +
                      (geo.page.total === 1 ? ' entry' : ' entries')
                    : unifiedListItems.length.toLocaleString() + ' rules'}
                  {!geoSource && overrideRules.length > 0
                    ? ` · ${overrideRules.length} overrides`
                    : ''}
                  {geoSource && geo.loading && (
                    <InlineSpinner className="inline-block ml-2 size-3" />
                  )}
                </span>
                {geo.page ? (
                  <div className="flex shrink-0 gap-2 items-center">
                    {geo.page.total > geoPageSize && (
                      <>
                        <button
                          type="button"
                          aria-label="Previous rules"
                          className="px-1 hover:text-primary disabled:opacity-40"
                          disabled={geo.loading || geo.page.start === 0}
                          onClick={() => geo.changePage(pageStart - geoPageSize)}
                        >
                          ←
                        </button>
                        <select
                          aria-label="Rule range"
                          className="bg-background text-2xs"
                          value={geo.page.start}
                          onChange={(e) => geo.changePage(Number(e.target.value))}
                        >
                          {Array.from(
                            { length: Math.ceil(geo.page.total / geoPageSize) },
                            (_, p) => (
                              <option key={p} value={p * geoPageSize}>
                                {(p * geoPageSize + 1).toLocaleString()}–
                                {Math.min((p + 1) * geoPageSize, pageTotal).toLocaleString()}
                              </option>
                            )
                          )}
                        </select>
                        <button
                          type="button"
                          aria-label="Next rules"
                          className="px-1 hover:text-primary disabled:opacity-40"
                          disabled={geo.loading || geo.page.start + geoPageSize >= geo.page.total}
                          onClick={() => geo.changePage(pageStart + geoPageSize)}
                        >
                          →
                        </button>
                      </>
                    )}
                    <span className="hidden @[540px]:inline">
                      {geo.active || !geo.mode ? 'Local database' : 'Inactive for GEOIP'}
                    </span>
                  </div>
                ) : (
                  <span className="shrink-0">
                    {ruleGroupBy !== 'none'
                      ? `Grouped: ${
                          { none: 'None', route: 'Route', type: 'Type', origin: 'Origin' }[
                            ruleGroupBy
                          ]
                        }`
                      : ruleSortBy === 'current'
                        ? 'Match order'
                        : `Sorted: ${
                            {
                              current: 'Match order',
                              payload: 'Rule',
                              type: 'Type',
                              proxy: 'Route',
                              origin: 'Origin'
                            }[ruleSortBy]
                          } (${ruleSortDirection === 'asc' ? 'A→Z' : 'Z→A'})`}
                  </span>
                )}
              </footer>
            </>
          )}
        </div>
      )}
    </div>
  )

  if (embedded) {
    return bodyContent
  }

  return (
    <BasePage
      scrollable={false}
      title={
        <div className="inline-flex max-w-full min-w-0 items-center gap-1.5">
          <span className="truncate">{t('rules.routingTitle', 'Routing')}</span>
          {routingRulesSwitch}
        </div>
      }
      header={toolbarHeader}
      subheader={subheaderContent}
    >
      {bodyContent}
    </BasePage>
  )
}

export default Rules
