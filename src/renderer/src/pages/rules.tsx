import PageTitleHelp from '@renderer/components/base/page-title-help'
import ScrollableChipStrip from '@renderer/components/base/scrollable-chip-strip'
import BasePage from '@renderer/components/base/base-page'
import BottomSheet from '@renderer/components/mobile/bottom-sheet'
import RuleItem, { getRuleOrigin } from '@renderer/components/rules/rule-item'
import { Virtuoso } from 'react-virtuoso'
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
import { Button, Spinner, Switch } from '@heroui/react'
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
import { MdAdd } from 'react-icons/md'
import { LuEllipsis, LuPlus, LuRoute, LuScale, LuType } from 'react-icons/lu'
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
import EditModeMenu from '@renderer/components/local/edit-mode-menu'
import RuleEditorModal from '@renderer/components/rules/rule-editor-modal'
import EditInfoModal from '@renderer/components/profiles/edit-info-modal'
import EditFileModal from '@renderer/components/profiles/edit-file-modal'
import BaseConfirmModal from '@renderer/components/base/base-confirm-modal'
import GeoData from '@renderer/components/resources/geo-data'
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
  getProfileStr,
  mihomoHotReloadConfig,
  readTextFile,
  saveLocalRules,
  setOverride,
  setRoutingRulesDisabled
} from '@renderer/utils/ipc'
import { toast } from '@renderer/components/base/toast'
import {
  getReviewVersion,
  isProxyKindReview,
  isReviewCurrentVersion
} from '@renderer/review/version'
import {
  classifyRuleOrigin,
  isCustomRulesFile,
  sameRule,
  withoutCustomOccurrences
} from '@renderer/components/rules/rule-provenance'
import { parseLocalRule } from '../../../shared/local-rules'
import { canEditProfileFile, type LocalRuleEditor } from '../../../shared/local-config'

const RULES_FILTER_KEY = 'rules-filter'

type RuleOriginFilter =
  'all' | 'geoip' | 'geosite' | 'mmdb' | 'asn' | `profile:${string}` | `override:${string}`

type GeoDbKind = 'geoip' | 'geosite' | 'mmdb' | 'asn'

const matchesGeoDb = (type: string, db: GeoDbKind): boolean => {
  const norm = type.replace(/[-_]/g, '').toUpperCase()
  if (db === 'geoip') return norm === 'GEOIP' || norm === 'SRCGEOIP'
  if (db === 'geosite') return norm === 'GEOSITE'
  if (db === 'mmdb') return norm === 'MMDB' || norm === 'GEOIP' || norm === 'SRCGEOIP'
  return norm === 'IPASN' || norm === 'SRCIPASN'
}

const normalizeRuleKey = (type: string, payload?: string): string => {
  const normType = type.replace(/[-_]/g, '').toUpperCase()
  const normPayload = (payload ?? '').trim().toLowerCase()
  return normType === 'MATCH' ? 'MATCH' : `${normType}:${normPayload}`
}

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
              const k =
                `${parsedRule.type}|${parsedRule.payload}|${parsedRule.target}`.toLowerCase()
              if (isCustomRulesFile(item)) {
                keys.add(k)
                if (field === '+rules')
                  customEntries.push({
                    index: -1,
                    type: parsedRule.type,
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
  }, [overrideItems, t])

  const { appConfig } = useAppConfig()
  const routingRulesEnabled = appConfig?.disableRoutingRules !== true
  const [togglingRoutingRules, setTogglingRoutingRules] = useState(false)
  const showRuleFilters = getReviewVersion() === null || isProxyKindReview()
  const [filter, setFilter] = useState(() =>
    isProxyKindReview() ? '' : localStorage.getItem(RULES_FILTER_KEY) || ''
  )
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
  const [searchOpen, setSearchOpen] = useState(false)
  const [originFilter, setOriginFilter] = useState<RuleOriginFilter>('all')
  const isEditorFiltered =
    Boolean(filter.trim()) ||
    (showRuleFilters && (originFilter !== 'all' || notionRuleFilters.some(isNotionRuleActive)))
  const {
    profileConfig,
    addProfileItem,
    updateProfileItem,
    removeProfileItem,
    mutateProfileConfig
  } = useProfileConfig()
  const [importItem, setImportItem] = useState<Partial<IProfileItem>>()
  const [editingFileId, setEditingFileId] = useState<string | null>(null)
  const [deleteConfirmItem, setDeleteConfirmItem] = useState<IProfileItem | null>(null)
  const [sourceMenuId, setSourceMenuId] = useState<string | null>(null)
  const [geoMenuKey, setGeoMenuKey] = useState<GeoDbKind | null>(null)
  const [showGeoModal, setShowGeoModal] = useState(false)
  const profileItems = useMemo(() => profileConfig?.items ?? [], [profileConfig?.items])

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
  const profileKeyIds = useMemo(() => profileItems.map((i) => i.id).join(','), [profileItems])
  const { data: profileRulesMap } = useSWR(
    profileItems.length > 0 ? ['profileRulesMap', profileKeyIds] : null,
    async () => {
      const result: Record<string, Set<string>> = {}
      await Promise.all(
        profileItems.map(async (item) => {
          const keys = new Set<string>()
          try {
            const raw = await getProfileStr(item.id)
            const parsed = parse(raw) as Record<string, unknown> | null
            if (parsed && typeof parsed === 'object' && Array.isArray(parsed.rules)) {
              for (const entry of parsed.rules) {
                if (typeof entry !== 'string') continue
                const parsedRule = parseLocalRule(entry)
                keys.add(normalizeRuleKey(parsedRule.type, parsedRule.payload))
              }
            }
          } catch {
            // ignore unparseable profile
          }
          result[item.id] = keys
        })
      )
      return result
    }
  )
  const { isLocalActive: localMode } = useActiveProfile()
  const [editMode, setEditMode] = useState(false)
  const editing = localMode && editMode
  const isRuleFromOverride = useCallback(
    (rule: IMihomoRulesDetail): boolean => {
      const key = `${rule.type}|${rule.payload}|${rule.proxy}`.toLowerCase()
      const hasSource =
        overrideRuleSourceMap.has(key) ||
        Object.values(profileRulesMap ?? {}).some((keys) =>
          keys.has(normalizeRuleKey(rule.type, rule.payload))
        )
      return !editing && classifyRuleOrigin(overrideRuleKeys.has(key), hasSource) === 'override'
    },
    [editing, overrideRuleKeys, overrideRuleSourceMap, profileRulesMap]
  )
  const getRuleOriginLabel = useCallback(
    (rule: IMihomoRulesDetail): string | undefined => {
      if (editing) return t('rules.origin.local', 'Local')
      const overrideKey = `${rule.type}|${rule.payload}|${rule.proxy}`.toLowerCase()
      const sourceName = overrideRuleSourceMap.get(overrideKey)
      if (sourceName) return sourceName
      if (isRuleFromOverride(rule)) return undefined
      if (getRuleOrigin(rule.type, false) === 'database') {
        return undefined
      }
      const normKey = normalizeRuleKey(rule.type, rule.payload)
      if (profileRulesMap) {
        for (const item of profileItems) {
          if (profileRulesMap[item.id]?.has(normKey)) {
            return item.name || item.id
          }
        }
      }
      return undefined
    },
    [editing, isRuleFromOverride, overrideRuleSourceMap, profileRulesMap, profileItems, t]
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
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )
  const saved = (): void => {
    void refresh()
    mutate()
  }
  const open = (index: number | null, insertAt?: number): void => {
    if (data && !error && !savingOrder && !dragging && Date.now() - lastDragEnd.current > 250)
      setEditor({ index, insertAt, data })
  }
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
    if (!isProxyKindReview()) localStorage.setItem(RULES_FILTER_KEY, filter)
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

  const sourceOverrideItems = useMemo(
    () =>
      overrideItems.filter((item) => item.name !== 'Custom Rules' && item.id !== 'custom-rules'),
    [overrideItems]
  )

  const handleAddQuickRule = async (): Promise<void> => {
    const payload = quickRulePayload.trim()
    if (quickRuleType !== 'MATCH' && !payload) return
    const ruleStr =
      quickRuleType === 'MATCH'
        ? `MATCH,${quickRuleTarget}`
        : `${quickRuleType},${payload},${quickRuleTarget}`
    setSavingQuickRule(true)
    try {
      const existing = overrideItems.find((item) => isCustomRulesFile(item))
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
        if (!currentList.includes(ruleStr)) {
          doc['+rules'] = [ruleStr, ...currentList]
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
          file: stringify({ '+rules': [ruleStr] })
        })
      }
      await mihomoHotReloadConfig()
      await mutateOverrideConfig()
      mutate()
      setQuickRulePayload('')
      setShowQuickRule(false)
      toast.success(t('rules.toast.overrideAdded', 'Override rule added'))
    } catch (e) {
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
    setRuleToEdit({ rule, isOverride })
    setEditRuleType(rule.type)
    setEditRulePayload(rule.type === 'MATCH' ? '' : rule.payload || '')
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
    if (ruleToEdit && !list.includes(ruleToEdit.rule.type)) {
      list.unshift(ruleToEdit.rule.type)
    }
    return list
  }, [ruleToEdit])

  const handleSaveEditedRule = async (): Promise<void> => {
    if (!ruleToEdit) return
    const payload = editRulePayload.trim()
    if (editRuleType !== 'MATCH' && !payload) {
      toast.error(t('rules.toast.payloadRequired', 'Payload cannot be empty'))
      return
    }
    const newRuleStr =
      editRuleType === 'MATCH'
        ? `MATCH,${editRuleTarget}`
        : `${editRuleType},${payload},${editRuleTarget}`

    setSavingEditRule(true)
    try {
      const existing = overrideItems.find((item) => isCustomRulesFile(item))
      if (ruleToEdit.isOverride) {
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
                updated = true
                break
              }
            }
          } catch {
            // ignore
          }
        }
        if (!updated) {
          if (existing) {
            const raw = await getOverride(existing.id, 'yaml')
            const doc = (parse(raw) as Record<string, unknown>) || {}
            const currentList = Array.isArray(doc['+rules']) ? (doc['+rules'] as string[]) : []
            doc['+rules'] = [newRuleStr, ...currentList.filter((r) => r !== newRuleStr)]
            await setOverride(existing.id, 'yaml', stringify(doc))
          } else {
            await addOverrideItem({
              name: 'Custom Rules',
              type: 'local',
              ext: 'yaml',
              global: true,
              file: stringify({ '+rules': [newRuleStr] })
            })
          }
        }
        toast.success(t('rules.toast.overrideUpdated', 'Updated override rule'))
      } else {
        if (existing) {
          let doc: Record<string, unknown> = {}
          try {
            const raw = await getOverride(existing.id, 'yaml')
            const parsed = parse(raw)
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
              doc = parsed as Record<string, unknown>
            }
          } catch {
            // ignore
          }
          const currentList = Array.isArray(doc['+rules'])
            ? (doc['+rules'] as unknown[]).filter((x): x is string => typeof x === 'string')
            : []
          doc['+rules'] = [newRuleStr, ...currentList.filter((r) => r !== newRuleStr)]
          await setOverride(existing.id, 'yaml', stringify(doc))
          if (!existing.global) {
            await updateOverrideItem({ ...existing, global: true })
          }
        } else {
          await addOverrideItem({
            name: 'Custom Rules',
            type: 'local',
            ext: 'yaml',
            global: true,
            file: stringify({ '+rules': [newRuleStr] })
          })
        }
        toast.success(
          t('rules.toast.overrideCreated', 'Created override rule to shadow source rule')
        )
      }

      await mihomoHotReloadConfig()
      await mutateOverrideConfig()
      mutate()
      setRuleToEdit(null)
    } catch (e) {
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
        if (doc && typeof doc === 'object' && Array.isArray(doc['+rules'])) {
          const rulesList = (doc['+rules'] as unknown[]).filter(
            (x): x is string => typeof x === 'string'
          )
          const filtered = rulesList.filter((entry) => !sameRule(parseLocalRule(entry), rule))
          if (filtered.length !== rulesList.length) {
            doc['+rules'] = filtered
            await setOverride(item.id, 'yaml', stringify(doc))
            await mihomoHotReloadConfig()
            await mutateOverrideConfig()
            mutate()
            toast.success(t('rules.toast.overrideDeleted', 'Deleted override rule'))
            if (ruleToEdit?.rule.payload === rule.payload) {
              setRuleToEdit(null)
            }
            return
          }
        }
      } catch {
        // ignore
      }
    }
  }

  const baseFilteredRules = useMemo<IMihomoRulesDetail[]>(() => {
    let result = editing ? allRules : withoutCustomOccurrences(allRules, customRuleEntries)

    if (
      originFilter === 'geoip' ||
      originFilter === 'geosite' ||
      originFilter === 'mmdb' ||
      originFilter === 'asn'
    ) {
      result = result.filter((rule) => matchesGeoDb(rule.type, originFilter))
    } else if (originFilter.startsWith('profile:')) {
      const profileId = originFilter.slice('profile:'.length)
      const keys = profileRulesMap?.[profileId]
      result = keys
        ? result.filter((rule) => keys.has(normalizeRuleKey(rule.type, rule.payload)))
        : []
    } else if (originFilter.startsWith('override:')) {
      const source = overrideItems.find(
        (item) => item.id === originFilter.slice('override:'.length)
      )
      const label = source?.name || source?.id
      result = label
        ? result.filter(
            (rule) =>
              overrideRuleSourceMap.get(
                `${rule.type}|${rule.payload}|${rule.proxy}`.toLowerCase()
              ) === label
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
      if (!showRuleFilters || activeRuleFilterCount === 0) return list
      return list.filter((rule) =>
        matchesAllNotionRules(rule, notionRuleFilters, ruleKindMap, (entry, propId) => {
          if (propId === 'payload') return entry.payload
          if (propId === 'type') return entry.type
          if (propId === 'target') return entry.proxy
          return ''
        })
      )
    },
    [showRuleFilters, activeRuleFilterCount, notionRuleFilters, ruleKindMap]
  )

  const filteredRules = useMemo(
    () => filterByNotionRules(baseFilteredRules),
    [filterByNotionRules, baseFilteredRules]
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
    () => (showRuleFilters ? getRuleFilterChoices(filterDataset) : { types: [], targets: [] }),
    [showRuleFilters, filterDataset]
  )
  const filterCounts = useMemo(
    () => getRuleFilterCounts(filterDataset, activeTypeForCounts, activeTargetForCounts),
    [filterDataset, activeTypeForCounts, activeTargetForCounts]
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
    return showRuleFilters
      ? sortRuleEntriesForDisplay(entries, ruleSortBy, ruleSortDirection)
      : entries
  }, [filteredRules, overrideRules, originFilter, showRuleFilters, ruleSortBy, ruleSortDirection])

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
            isSelected={routingRulesEnabled}
            isDisabled={togglingRoutingRules}
            classNames={{
              base: 'm-0',
              wrapper: 'm-0'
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
      {showRuleFilters && (
        <NotionFilterTriggerButtons
          hasActiveFilters={activeRuleFilterCount > 0}
          isFilterBarOpen={isRuleFilterBarOpen}
          onFilterBarOpenChange={setIsRuleFilterBarOpen}
          properties={notionRuleProperties}
          rules={notionRuleFilters}
          onRulesChange={setNotionRuleFilters}
          onRequestOpenRule={requestOpenRuleFilterRule}
          hasActiveSort={!editing && activeRuleSorts.length > 0}
          sortProperties={editing ? [] : notionRuleSortProperties}
          onSortsChange={!editing ? handleRuleSortsChange : undefined}
          onRequestOpenSortPopover={requestOpenRuleSortPopover}
          filterLabel={t('rules.toolbar.filter', 'Filter')}
          sortLabel={t('rules.toolbar.sort', 'Sort')}
        />
      )}
      {localMode && (
        <>
          <Button
            size="sm"
            color="primary"
            className="h-8 px-3 text-xs font-medium rounded-[10px]"
            startContent={<MdAdd className="text-sm" />}
            onPress={() => {
              if (!editMode) setEditMode(true)
              open(null, 0)
            }}
          >
            {t('rules.actions.addRule', 'Add Rule')}
          </Button>
          <EditModeMenu
            enabled={editing}
            disabled={savingOrder}
            onChange={(enabled) => {
              setEditMode(enabled)
              setEditor(undefined)
            }}
          />
        </>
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
          {!isReviewCurrentVersion() && (
            <>
              <DropdownMenuItem onSelect={() => setShowQuickRule(true)}>
                {t('rules.actions.addOverrideRule', 'Add Override Rule')}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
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

  const bodyContent = (
    <div className="flex flex-1 min-h-0 flex-col w-full">
      {importItem && (
        <EditInfoModal
          item={importItem as IProfileItem}
          updateProfileItem={updateProfileItem}
          addProfileItem={addProfileItem}
          onClose={() => setImportItem(undefined)}
        />
      )}
      {editingFileId && <EditFileModal id={editingFileId} onClose={() => setEditingFileId(null)} />}
      {deleteConfirmItem && (
        <BaseConfirmModal
          isOpen
          title={t('profiles.deleteConfirm.title')}
          content={t('profiles.deleteConfirm.content', {
            name: deleteConfirmItem.name || deleteConfirmItem.id
          })}
          onCancel={() => setDeleteConfirmItem(null)}
          onConfirm={async () => {
            if (originFilter === `profile:${deleteConfirmItem.id}`) {
              setOriginFilter('all')
            }
            await removeProfileItem(deleteConfirmItem.id)
            mutateProfileConfig()
            setDeleteConfirmItem(null)
          }}
        />
      )}
      <BottomSheet
        open={showGeoModal}
        onClose={() => setShowGeoModal(false)}
        title={t('rules.geoModal.title', 'Geo Database Settings')}
      >
        <GeoData />
      </BottomSheet>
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
                {t('rules.form.ruleType', 'Rule Type')}
              </label>
              <select
                aria-label={t('rules.form.ruleType', 'Rule Type')}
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
                  {t('rules.form.payload', 'Payload')}
                </label>
                {['AND', 'OR', 'NOT'].includes(editRuleType.toUpperCase()) ||
                editRulePayload.length > 48 ? (
                  <textarea
                    rows={3}
                    aria-label={t('rules.form.payload', 'Payload')}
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
                    aria-label={t('rules.form.payload', 'Payload')}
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
                {t('rules.form.targetProxy', 'Target Proxy')}
              </label>
              <select
                aria-label={t('rules.form.targetProxy', 'Target Proxy')}
                value={editRuleTarget}
                onChange={(e) => setEditRuleTarget(e.target.value)}
                className="w-full h-9 px-2.5 text-xs font-medium rounded-lg border border-divider bg-background text-foreground outline-none focus:border-primary"
              >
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
                {editRuleTarget &&
                  !quickRuleTargets.builtIn.includes(editRuleTarget) &&
                  !quickRuleTargets.groups.includes(editRuleTarget) &&
                  !quickRuleTargets.nodes.includes(editRuleTarget) && (
                    <option value={editRuleTarget}>{cleanNodeName(editRuleTarget)}</option>
                  )}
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
        open={!isReviewCurrentVersion() && showQuickRule}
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
              {t('rules.form.ruleType', 'Rule Type')}
            </label>
            <select
              aria-label={t('rules.form.ruleType', 'Rule Type')}
              value={quickRuleType}
              onChange={(e) => setQuickRuleType(e.target.value)}
              className="w-full h-9 px-2.5 text-xs font-mono rounded-lg border border-divider bg-background text-foreground outline-none focus:border-primary"
            >
              <option value="DOMAIN-SUFFIX">DOMAIN-SUFFIX</option>
              <option value="DOMAIN">DOMAIN</option>
              <option value="DOMAIN-KEYWORD">DOMAIN-KEYWORD</option>
              <option value="IP-CIDR">IP-CIDR</option>
              <option value="PROCESS-NAME">PROCESS-NAME</option>
              <option value="MATCH">MATCH</option>
            </select>
          </div>

          {quickRuleType !== 'MATCH' && (
            <div className="space-y-1.5">
              <label className="text-2xs font-medium text-muted-foreground">
                {t('rules.form.hostPattern', 'Host / Pattern')}
              </label>
              <input
                type="text"
                autoFocus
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
              {t('rules.form.destinationProxyGroup', 'Destination Proxy / Group')}
            </label>
            <select
              aria-label={t('rules.form.targetProxy', 'Target Proxy')}
              value={quickRuleTarget}
              onChange={(e) => setQuickRuleTarget(e.target.value)}
              className="w-full h-9 px-2.5 text-xs font-medium rounded-lg border border-divider bg-background text-foreground outline-none focus:border-primary"
            >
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

      <div data-review-target="routing-toolbar" className="shrink-0 z-30 glass-chrome">
        {embedded && (
          <div className="page-frame page-gutter py-2 flex items-center justify-between gap-2 border-b border-divider/45">
            {routingRulesSwitch}
            {toolbarHeader}
          </div>
        )}

        {/* Unified Filter & Test Area */}
        <div className={`page-frame page-gutter space-y-2 pb-2 ${embedded ? 'pt-2' : ''}`}>
          {!routingRulesEnabled && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs">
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

          {showRuleFilters && !editing && ruleSortBy !== 'current' && (
            <p className="text-xs text-default-500 truncate">
              {t('rules.banner.sortedNotice', 'Sorted for display; routing order is unchanged.')}
            </p>
          )}

          {/* Single Source & Database Filter Strip */}
          <ScrollableChipStrip
            ariaLabel={t('rules.originStrip.ariaLabel', 'Source and database filters')}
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
            {(
              [
                { key: 'geoip', label: 'GeoIP' },
                { key: 'geosite', label: 'GeoSite' },
                { key: 'mmdb', label: 'MMDB' },
                { key: 'asn', label: 'ASN' }
              ] as const
            ).map((db) => {
              const active = originFilter === db.key
              return (
                <DropdownMenu
                  key={db.key}
                  open={geoMenuKey === db.key}
                  onOpenChange={(open) => setGeoMenuKey(open ? db.key : null)}
                >
                  <div
                    onContextMenu={(e) => {
                      e.preventDefault()
                      setGeoMenuKey(db.key)
                    }}
                    data-selected={active}
                    className="filter-tab"
                  >
                    <button
                      type="button"
                      data-review-origin={db.key}
                      aria-pressed={active}
                      onClick={() => setOriginFilter((prev) => (prev === db.key ? 'all' : db.key))}
                      className="pl-2.5 pr-1 h-full inline-flex items-center gap-1 font-medium"
                    >
                      <span>{db.label}</span>
                    </button>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        title={t('rules.originMenu.manage', {
                          name: db.label,
                          defaultValue: `Manage ${db.label}`
                        })}
                        aria-label={t('rules.originMenu.manage', {
                          name: db.label,
                          defaultValue: `Manage ${db.label}`
                        })}
                        className={`px-1.5 h-full inline-flex items-center transition-colors ${
                          active
                            ? 'text-primary-foreground/70 hover:text-primary-foreground'
                            : 'text-default-400 hover:text-foreground'
                        }`}
                      >
                        <LuEllipsis className="size-3.5" />
                      </button>
                    </DropdownMenuTrigger>
                  </div>
                  <DropdownMenuContent align="start">
                    <DropdownMenuItem onSelect={() => setShowGeoModal(true)}>
                      {t('rules.originMenu.configureGeoData', 'Configure GeoData')}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )
            })}
            {profileItems.map((item) => {
              const flagKey: RuleOriginFilter = `profile:${item.id}`
              const active = originFilter === flagKey
              const label = item.name || item.id || 'source'
              return (
                <DropdownMenu
                  key={flagKey}
                  open={sourceMenuId === item.id}
                  onOpenChange={(open) => setSourceMenuId(open ? item.id : null)}
                >
                  <div
                    onContextMenu={(e) => {
                      e.preventDefault()
                      setSourceMenuId(item.id)
                    }}
                    data-selected={active}
                    className="filter-tab"
                  >
                    <button
                      type="button"
                      data-review-origin={flagKey}
                      aria-pressed={active}
                      onClick={() =>
                        setOriginFilter((prev) => (prev === flagKey ? 'all' : flagKey))
                      }
                      className="pl-2.5 pr-1 h-full inline-flex items-center gap-1.5 font-medium"
                    >
                      <span title={label} className="max-w-36 truncate">
                        {label}
                      </span>
                    </button>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        title={t('rules.originMenu.manage', {
                          name: label,
                          defaultValue: `Manage ${label}`
                        })}
                        aria-label={t('rules.originMenu.manage', {
                          name: label,
                          defaultValue: `Manage ${label}`
                        })}
                        className={`px-1.5 h-full inline-flex items-center transition-colors ${
                          active
                            ? 'text-primary-foreground/70 hover:text-primary-foreground'
                            : 'text-default-400 hover:text-foreground'
                        }`}
                      >
                        <LuEllipsis className="size-3.5" />
                      </button>
                    </DropdownMenuTrigger>
                  </div>
                  <DropdownMenuContent align="start">
                    <DropdownMenuItem onSelect={() => setImportItem(item)}>
                      {t('profiles.editInfo.title')}
                    </DropdownMenuItem>
                    {canEditProfileFile(item) && (
                      <DropdownMenuItem onSelect={() => setEditingFileId(item.id)}>
                        {t('profiles.editFile.title')}
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-danger focus:text-danger"
                      onSelect={() => setDeleteConfirmItem(item)}
                    >
                      {t('common.delete')}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )
            })}
            {sourceOverrideItems.map((item) => {
              const flagKey: RuleOriginFilter = `override:${item.id}`
              const active = originFilter === flagKey
              const label = item.name || item.id || 'script'
              return (
                <DropdownMenu
                  key={flagKey}
                  open={sourceMenuId === `ovr:${item.id}`}
                  onOpenChange={(open) => setSourceMenuId(open ? `ovr:${item.id}` : null)}
                >
                  <div
                    onContextMenu={(e) => {
                      e.preventDefault()
                      setSourceMenuId(`ovr:${item.id}`)
                    }}
                    data-selected={active}
                    className="filter-tab"
                  >
                    <button
                      type="button"
                      data-review-origin={flagKey}
                      aria-pressed={active}
                      onClick={() =>
                        setOriginFilter((prev) => (prev === flagKey ? 'all' : flagKey))
                      }
                      className="pl-2.5 pr-1 h-full inline-flex items-center gap-1.5 font-medium"
                    >
                      {item.global && (
                        <span
                          title={t('rules.originMenu.enabled', 'Enabled')}
                          className="size-1.5 rounded-full shrink-0 bg-emerald-500"
                        />
                      )}
                      <span title={label} className="max-w-36 truncate">
                        {label}
                      </span>
                      <span
                        className={`text-2xs ${
                          active ? 'text-primary-foreground/75' : 'text-default-400'
                        }`}
                      >
                        {item.ext || 'js'}
                      </span>
                    </button>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        title={t('rules.originMenu.manage', {
                          name: label,
                          defaultValue: `Manage ${label}`
                        })}
                        aria-label={t('rules.originMenu.manage', {
                          name: label,
                          defaultValue: `Manage ${label}`
                        })}
                        className={`px-1.5 h-full inline-flex items-center transition-colors ${
                          active
                            ? 'text-primary-foreground/70 hover:text-primary-foreground'
                            : 'text-default-400 hover:text-foreground'
                        }`}
                      >
                        <LuEllipsis className="size-3.5" />
                      </button>
                    </DropdownMenuTrigger>
                  </div>
                  <DropdownMenuContent align="start">
                    <DropdownMenuItem
                      onSelect={() => {
                        void updateOverrideItem({ ...item, global: !item.global })
                      }}
                    >
                      {item.global
                        ? t('rules.originMenu.disable', 'Disable')
                        : t('rules.originMenu.enable', 'Enable')}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-danger focus:text-danger"
                      onSelect={async () => {
                        if (originFilter === flagKey) setOriginFilter('all')
                        await removeOverrideItem(item.id)
                        mutateOverrideConfig()
                      }}
                    >
                      {t('common.delete')}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )
            })}
          </ScrollableChipStrip>

          {showRuleFilters && isRuleFilterBarOpen && (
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
      </div>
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
          className={`page-frame flex-1 min-h-0 transition-opacity ${
            routingRulesEnabled ? '' : 'opacity-50'
          }`}
        >
          {unifiedListItems.length === 0 ? (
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
            <Virtuoso
              className="h-full"
              data={unifiedListItems}
              itemContent={(i, entry) => {
                const overrideRow = Boolean(entry.forceOverride)
                return (
                  <div className={isReviewCurrentVersion() && i === 0 ? 'pt-3' : ''}>
                    <RuleItem
                      index={entry.rule.index ?? entry.listIndex}
                      type={entry.rule.type}
                      payload={entry.rule.payload}
                      proxy={entry.rule.proxy}
                      size={entry.rule.size}
                      extra={entry.rule.extra}
                      isOverride={overrideRow}
                      originLabel={getRuleOriginLabel(entry.rule)}
                      onEdit={() => openEditModal(entry.rule, overrideRow)}
                      onDelete={
                        overrideRow ? () => handleDeleteOverrideRule(entry.rule) : undefined
                      }
                    />
                  </div>
                )
              }}
            />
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
          <PageTitleHelp kind="rules" title={t('rules.routingTitle', 'Routing')} />
          {routingRulesSwitch}
        </div>
      }
      header={toolbarHeader}
    >
      {bodyContent}
    </BasePage>
  )
}

export default Rules
