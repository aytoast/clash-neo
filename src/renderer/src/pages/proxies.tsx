import PageTitleHelp from '@renderer/components/base/page-title-help'
import ScrollableChipStrip from '@renderer/components/base/scrollable-chip-strip'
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
  Avatar,
  Button,
  Card,
  CardBody,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownSection,
  DropdownTrigger,
  Modal,
  ModalBody,
  ModalContent,
  ModalHeader,
  Switch,
  Spinner
} from '@heroui/react'
import BasePage from '@renderer/components/base/base-page'
import ProxyDetailDialog, {
  type ProxyDetailData
} from '@renderer/components/proxies/proxy-detail-dialog'
import { resolveProxiesEmptyState } from '@renderer/components/proxies/proxy-list-helpers'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import { useActiveProfile } from '@renderer/hooks/use-active-profile'
import { useProfileConfig } from '@renderer/hooks/use-profile-config'
import { usePluginConfig } from '@renderer/hooks/use-plugin-config'
import { useProfileProxies } from '@renderer/hooks/use-profile-proxies'
import {
  getFilePath,
  fetchIPInfo,
  getImageDataURL,
  mihomoChangeProxy,
  mihomoUnfixedProxy,
  mihomoCloseAllConnections,
  mihomoProxyDelay,
  getLocalConfig,
  getProxyHealth,
  probeProxyHealth,
  readTextFile,
  reorderLocalProxyGroups,
  removeLocalProxyGroup
} from '@renderer/utils/ipc'
import { cleanNodeName, isInfoNodeName } from '@renderer/utils/clean-nodes'
import { switchProxyGroup } from '@renderer/utils/switch-proxy-group'
import {
  IP_ENDPOINTS,
  formatGroupSelectionLabel,
  parseIpProvider,
  resolveExitTarget
} from '@renderer/utils/egress'
import { formatLatency, latencyBadgeClass } from '@renderer/utils/format'
import {
  LuActivity,
  LuChevronDown,
  LuDownload,
  LuEllipsis,
  LuLayers,
  LuNetwork,
  LuPlus,
  LuTriangleAlert,
  LuType
} from 'react-icons/lu'
import { TbPuzzle } from 'react-icons/tb'
import { RxLetterCaseCapitalize } from 'react-icons/rx'
import {
  DropdownMenu as ShadcnDropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@renderer/components/ui/dropdown-menu'
import PluginInstallModal from '@renderer/components/plugins/plugin-install-modal'
import PluginItem from '@renderer/components/plugins/plugin-item'
import EditInfoModal from '@renderer/components/profiles/edit-info-modal'
import EditFileModal from '@renderer/components/profiles/edit-file-modal'
import BaseConfirmModal from '@renderer/components/base/base-confirm-modal'
import { isProxyKindReview, isReviewCurrentVersion } from '@renderer/review/version'
import { driver } from 'driver.js'
import { subscribePluginFile, takePendingPluginFile } from '@renderer/utils/plugin-file-open'
import { MdCheck, MdAdd, MdOutlineSpeed, MdEdit, MdVisibilityOff } from 'react-icons/md'
import { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import { motion } from 'motion/react'
import { GroupedVirtuoso, GroupedVirtuosoHandle } from 'react-virtuoso'
import ProxyItem from '@renderer/components/proxies/proxy-item'
import { useGroups } from '@renderer/hooks/use-groups'
import { InlineSearchButton } from '@renderer/components/base/inline-search-button'
import { includesIgnoreCase } from '@renderer/utils/includes'
import { useTranslation } from 'react-i18next'
import { HiOutlineAdjustmentsHorizontal } from 'react-icons/hi2'
import useSWR from 'swr'
import { parse, stringify } from 'yaml'
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type Modifier
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy
} from '@dnd-kit/sortable'
import GroupEditorModal from '@renderer/components/proxies/group-editor-modal'
import DeleteResourceButton from '@renderer/components/local/delete-resource-button'
import SortableGroup from '@renderer/components/proxies/sortable-group'
import { toast } from '@renderer/components/base/toast'
import {
  computeProxyTags,
  countryCodeToFlag,
  inferCountryFromName
} from '../../../shared/proxy-tags'
import { canEditProfileFile, type LocalObject } from '../../../shared/local-config'

const GROUP_EXPAND_STATE_KEY = 'proxy_group_expand_state'
const EMPTY_GROUPS: IMihomoMixedGroup[] = []
const restrictToVerticalAxis: Modifier = ({ transform }) => ({ ...transform, x: 0 })

interface GroupExpandState {
  byName: Record<string, boolean>
  legacy?: boolean[]
}

const loadGroupExpandState = (): GroupExpandState => {
  if (isProxyKindReview()) return { byName: { Auto: true } }
  try {
    const savedState = localStorage.getItem(GROUP_EXPAND_STATE_KEY)
    if (!savedState) return { byName: {} }

    const parsed: unknown = JSON.parse(savedState)
    if (Array.isArray(parsed)) {
      return { byName: {}, legacy: parsed.map((isOpen) => isOpen === true) }
    }
    if (typeof parsed === 'object' && parsed !== null) {
      const byName: Record<string, boolean> = {}
      Object.entries(parsed).forEach(([name, isOpen]) => {
        if (typeof isOpen === 'boolean') {
          byName[name] = isOpen
        }
      })
      return { byName }
    }
  } catch (error) {
    console.error('Failed to load group expand state:', error)
  }
  return { byName: {} }
}

function getProviderName(proxy: IMihomoProxy | IMihomoGroup): string | undefined {
  return 'provider-name' in proxy ? proxy['provider-name'] : undefined
}

// 自定义 hook 用于管理展开状态
const isLeafProxyItem = (item: IMihomoProxy | IMihomoGroup): boolean =>
  !('all' in item && Array.isArray(item.all)) &&
  !['Direct', 'Reject', 'RejectDrop', 'Compatible', 'Pass'].includes(item.type)

const isNonExpandableAutoGroup = (
  group: IMihomoMixedGroup,
  allGroups: IMihomoMixedGroup[],
  editing: boolean
): boolean =>
  !editing &&
  group.name.trim().toLowerCase() === 'auto' &&
  (group.type === 'URLTest' || group.type === 'Fallback') &&
  allGroups.some((candidate) => candidate.name !== group.name)

const useProxyState = (
  groups: IMihomoMixedGroup[] | undefined
): {
  virtuosoRef: React.RefObject<GroupedVirtuosoHandle | null>
  isOpen: boolean[]
  setIsOpen: React.Dispatch<React.SetStateAction<boolean[]>>
} => {
  const virtuosoRef = useRef<GroupedVirtuosoHandle | null>(null)
  const [expandState, setExpandState] = useState<GroupExpandState>(loadGroupExpandState)

  const isOpen = useMemo(
    () =>
      groups?.map(
        (group, index) =>
          expandState.byName[group.name] ??
          expandState.legacy?.[index] ??
          group.name === ALL_PROFILES_GROUP_NAME
      ) ?? [],
    [groups, expandState]
  )

  // 旧数组格式按当前加载的分组顺序迁移一次。
  useEffect(() => {
    if (!groups || expandState.legacy === undefined) return
    setExpandState((prev) => {
      if (prev.legacy === undefined) return prev
      const byName = { ...prev.byName }
      groups.forEach((group, index) => {
        byName[group.name] = prev.legacy?.[index] ?? false
      })
      return { byName }
    })
  }, [groups, expandState.legacy])

  useEffect(() => {
    if (expandState.legacy !== undefined || isProxyKindReview()) return
    try {
      localStorage.setItem(GROUP_EXPAND_STATE_KEY, JSON.stringify(expandState.byName))
    } catch (error) {
      console.error('Failed to save group expand state:', error)
    }
  }, [expandState])

  const setIsOpen = useCallback<React.Dispatch<React.SetStateAction<boolean[]>>>(
    (value) => {
      if (!groups) return
      setExpandState((prev) => {
        const current = groups.map(
          (group, index) => prev.byName[group.name] ?? prev.legacy?.[index] ?? false
        )
        const next = typeof value === 'function' ? value(current) : value
        const byName = { ...prev.byName }
        groups.forEach((group, index) => {
          byName[group.name] = next[index] ?? false
        })
        return { byName }
      })
    },
    [groups]
  )

  return {
    virtuosoRef,
    isOpen,
    setIsOpen
  }
}

interface ProxiesProps {
  embedded?: boolean
}

const GROUP_TYPE_LABELS: Record<string, string> = {
  Selector: 'Manual',
  URLTest: 'By Speed',
  Fallback: 'Failover',
  LoadBalance: 'Load Balance',
  Relay: 'Chain'
}

const ALL_PROFILES_GROUP_NAME = 'All Profiles (Deduped)'

// eslint-disable-next-line react/prop-types
const Proxies: React.FC<ProxiesProps> = ({ embedded = false }) => {
  const { t } = useTranslation()
  const { groups: groupData, mutate } = useGroups()
  const { proxies: allProfileProxies, nameProviders: proxyProvidersMap } = useProfileProxies()
  const proxyServerMap = useMemo(() => {
    const map: Record<string, string> = {}
    for (const p of allProfileProxies) {
      if (!p || typeof p.name !== 'string' || typeof p.server !== 'string') continue
      const server = p.server.trim()
      if (!server) continue
      if (!map[p.name]) map[p.name] = server
      const cleaned = cleanNodeName(p.name)
      if (cleaned && !map[cleaned]) map[cleaned] = server
    }
    return map
  }, [allProfileProxies])
  const { appConfig, patchAppConfig } = useAppConfig()
  const { isLocalActive: localMode } = useActiveProfile()
  const {
    profileConfig,
    addProfileItem,
    updateProfileItem,
    removeProfileItem,
    mutateProfileConfig
  } = useProfileConfig()
  const { pluginConfig, mutatePluginConfig } = usePluginConfig()
  const profileItems = useMemo(() => profileConfig?.items ?? [], [profileConfig?.items])
  const hasProfiles = profileItems.length > 0
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null)
  const selectedSourceLabel = useMemo(() => {
    if (!selectedSourceId) return null
    const item = profileItems.find((i) => i.id === selectedSourceId)
    return item ? item.name || item.id || 'profile' : null
  }, [profileItems, selectedSourceId])
  const [importItem, setImportItem] = useState<Partial<IProfileItem>>()
  const [editingFileId, setEditingFileId] = useState<string | null>(null)
  const [deleteConfirmItem, setDeleteConfirmItem] = useState<IProfileItem | null>(null)
  const [sourceMenuId, setSourceMenuId] = useState<string | null>(null)
  const [addMenuOpen, setAddMenuOpen] = useState(false)
  const [guideDismissed, setGuideDismissed] = useState(false)
  const [showPluginImport, setShowPluginImport] = useState(false)
  const [showPluginsManager, setShowPluginsManager] = useState(false)
  const [pluginDropFile, setPluginDropFile] = useState<File | null>(null)
  const [pluginFileData, setPluginFileData] = useState<IPluginFilePayload | null>(null)
  const [pluginDropSeq, setPluginDropSeq] = useState(0)

  const openPendingPluginFile = useCallback((): void => {
    const payload = takePendingPluginFile()
    if (!payload) return
    setPluginDropFile(null)
    setPluginFileData(payload)
    setPluginDropSeq((n) => n + 1)
    setShowPluginImport(true)
  }, [])

  useEffect(() => {
    openPendingPluginFile()
    return subscribePluginFile(openPendingPluginFile)
  }, [openPendingPluginFile])

  useEffect(() => {
    if (
      embedded ||
      profileItems.length > 0 ||
      importItem ||
      guideDismissed ||
      isReviewCurrentVersion()
    ) {
      return
    }
    let disposed = false
    const guide = driver({
      showProgress: false,
      showButtons: ['close'],
      allowClose: true,
      animate: false,
      overlayOpacity: 0.45,
      stagePadding: 6,
      stageRadius: 8,
      onDestroyStarted: () => {
        if (!disposed) {
          setGuideDismissed(true)
          guide.destroy()
        }
      }
    })

    const timer = window.setTimeout(
      () => {
        if (disposed) return
        if (addMenuOpen) {
          const menuEl = document.querySelector('[data-tour="sources-import-menu"]')
          if (menuEl) {
            guide.highlight({
              element: '[data-tour="sources-import-menu"]',
              popover: {
                title: 'Choose import method',
                description:
                  'Select URL import for a subscription link, Open File for a local config, or AirPort Plugin.',
                side: 'left',
                align: 'start'
              }
            })
          }
        } else {
          const btnEl = document.querySelector('button.new-profile')
          if (btnEl) {
            guide.highlight({
              element: 'button.new-profile',
              popover: {
                title: 'Import your first source',
                description:
                  'Click + to add a subscription URL, local config file, or AirPort plugin.',
                side: 'bottom',
                align: 'end'
              }
            })
          }
        }
      },
      addMenuOpen ? 40 : 60
    )

    return (): void => {
      disposed = true
      window.clearTimeout(timer)
      guide.destroy()
    }
  }, [embedded, profileItems.length, importItem, addMenuOpen, guideDismissed])

  const handleExportAllProxies = useCallback(async (): Promise<void> => {
    try {
      const exported = allProfileProxies
      if (exported.length === 0) {
        toast.warning('No imported proxies to export')
        return
      }
      const yamlStr = stringify({ proxies: exported })
      const blob = new Blob([yamlStr], { type: 'text/yaml;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = 'proxies-export.yaml'
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
      toast.success(`Exported ${exported.length} proxies`)
    } catch (e) {
      toast.error(String(e))
    }
  }, [allProfileProxies])
  const [editMode, setEditMode] = useState(false)
  const editing = localMode && editMode
  const [editingGroup, setEditingGroup] = useState<string>()
  const [creatingGroup, setCreatingGroup] = useState(false)
  const [detailTarget, setDetailTarget] = useState<ProxyDetailData | null>(null)
  const [savingOrder, setSavingOrder] = useState(false)
  const [groupOrder, setGroupOrder] = useState<string[]>()
  const [localHistoryMap, setLocalHistoryMap] = useState<
    Record<string, { time: string; delay: number }[]>
  >({})
  const dragging = useRef(false)
  const lastDragEnd = useRef(0)
  const {
    data: localState,
    error: localError,
    mutate: mutateLocal
  } = useSWR(editing ? 'getLocalConfig' : null, getLocalConfig)
  const { configuredGroups, groupConfigError } = useMemo(() => {
    if (!localState) return { configuredGroups: [] }
    try {
      const parsed: unknown = parse(localState.draft.modules['proxy-groups'])
      if (
        !Array.isArray(parsed) ||
        parsed.some((group) => !group || typeof group.name !== 'string')
      ) {
        throw new Error('代理组配置必须是包含名称的对象列表')
      }
      return { configuredGroups: parsed as LocalObject[] }
    } catch (error) {
      return { configuredGroups: [], groupConfigError: String(error) }
    }
  }, [localState])
  const liveProxyMap = useMemo(() => {
    const map = new Map<string, IMihomoProxy | IMihomoGroup>()
    for (const g of groupData ?? []) {
      for (const p of g.all) {
        if (!('all' in p)) {
          if (!map.has(p.name)) map.set(p.name, p)
          const cleaned = cleanNodeName(p.name)
          if (!map.has(cleaned)) map.set(cleaned, p)
        }
      }
    }
    return map
  }, [groupData])

  const allProfilesGroup = useMemo<IMihomoMixedGroup | null>(() => {
    if (allProfileProxies.length === 0) return null
    const mergedList: (IMihomoProxy | IMihomoGroup)[] = allProfileProxies.map((p) => {
      const live = liveProxyMap.get(p.name)
      if (live) return live
      return {
        id: p.name,
        name: p.name,
        type: String(p.type || 'Unknown') as MihomoProxyType,
        alive: true,
        history: localHistoryMap[p.name] ?? [],
        tfo: Boolean(p.tfo),
        udp: Boolean(p.udp),
        xudp: Boolean(p.xudp),
        uot: false,
        mptcp: false,
        smux: false,
        extra: {}
      }
    })
    const activeSelector = groupData?.find((g) => g.type === 'Selector')
    return {
      name: ALL_PROFILES_GROUP_NAME,
      type: 'Selector',
      now: activeSelector?.now || '',
      all: mergedList,
      alive: true,
      history: [],
      hidden: false,
      tfo: false,
      udp: true,
      xudp: false,
      extra: {},
      icon: ''
    }
  }, [allProfileProxies, liveProxyMap, groupData, localHistoryMap])

  const primarySelectorGroup = useMemo(() => {
    const rawGroups = groupData ?? EMPTY_GROUPS
    return rawGroups.find((g) => g.type === 'Selector' && g.name !== 'GLOBAL')
  }, [groupData])

  const hiddenWrapperGroupName = useMemo(() => {
    if (editing || !primarySelectorGroup) return null
    const rawGroups = groupData ?? EMPTY_GROUPS
    const rawNames = new Set(rawGroups.map((g) => g.name))
    const candidates = (primarySelectorGroup.all ?? []).filter(
      (item) =>
        item &&
        !isInfoNodeName(item.name) &&
        !['DIRECT', 'REJECT', 'PASS'].includes(item.name.toUpperCase())
    )
    if (
      candidates.length > 0 &&
      candidates.every((item) => rawNames.has(item.name) && item.name !== primarySelectorGroup.name)
    ) {
      return primarySelectorGroup.name
    }
    return null
  }, [editing, primarySelectorGroup, groupData])

  const matchesSource = useCallback(
    (
      item: IMihomoProxy | IMihomoGroup | IMihomoMixedGroup,
      visited = new Set<string>()
    ): boolean => {
      if (!selectedSourceLabel) return true
      if (!item || isInfoNodeName(item.name)) return false
      const nested = (groupData ?? EMPTY_GROUPS).find((group) => group.name === item.name)
      if (nested || ('all' in item && Array.isArray(item.all))) {
        if (visited.has(item.name)) return false
        const next = new Set(visited).add(item.name)
        const members = nested?.all ?? ('all' in item ? item.all : [])
        return members.some((member) => {
          if (typeof member === 'string') {
            const child = (groupData ?? EMPTY_GROUPS).find((group) => group.name === member)
            return child
              ? matchesSource(child, next)
              : (proxyProvidersMap[member] ?? []).includes(selectedSourceLabel)
          }
          return matchesSource(member, next)
        })
      }
      const providers =
        proxyProvidersMap[item.name] ?? proxyProvidersMap[cleanNodeName(item.name)] ?? []
      return providers.includes(selectedSourceLabel)
    },
    [groupData, proxyProvidersMap, selectedSourceLabel]
  )

  const groups = useMemo(() => {
    if (!editing) {
      if (!hasProfiles) return EMPTY_GROUPS
      const base = (groupData ?? EMPTY_GROUPS).filter(
        (g) => g.name !== 'GLOBAL' && g.name !== hiddenWrapperGroupName && matchesSource(g)
      )
      const rank = (name: string): number => {
        if (name === 'Proxy') return 0
        if (name === 'Auto') return 1
        const regionOrder = [
          'HK',
          'Hong Kong',
          'TW',
          'JP',
          'Japan',
          'SG',
          'Singapore',
          'US',
          'United States'
        ]
        const idx = regionOrder.indexOf(name)
        return idx >= 0 ? 2 + idx : 100
      }
      const sorted = [...base].sort((a, b) => rank(a.name) - rank(b.name))
      if (sorted.length > 0) return sorted
      if (selectedSourceLabel) return EMPTY_GROUPS
      if (allProfilesGroup) return [allProfilesGroup]
      const fallbackGlobal = (groupData ?? EMPTY_GROUPS).find((g) => g.name === 'GLOBAL')
      return fallbackGlobal ? [fallbackGlobal] : EMPTY_GROUPS
    }
    const entries = configuredGroups.map((group): IMihomoMixedGroup => {
      const runtime = groupData?.find((item) => item.name === group.name)
      return {
        alive: true,
        all: [],
        extra: {},
        hidden: false,
        history: [],
        now: '',
        tfo: false,
        udp: true,
        xudp: false,
        ...runtime,
        name: String(group.name),
        type: String(group.type) as MihomoGroupType,
        icon: typeof group.icon === 'string' ? group.icon : ''
      }
    })
    return groupOrder
      ? [...entries].sort((a, b) => groupOrder.indexOf(a.name) - groupOrder.indexOf(b.name))
      : entries
  }, [
    editing,
    hasProfiles,
    configuredGroups,
    groupData,
    groupOrder,
    allProfilesGroup,
    hiddenWrapperGroupName,
    selectedSourceLabel,
    matchesSource
  ])
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )
  const openGroupEditor = useCallback(
    (name: string): void => {
      if (dragging.current || Date.now() - lastDragEnd.current < 250 || savingOrder) return
      setEditingGroup(name)
    },
    [savingOrder]
  )
  const onGroupDragEnd = async ({ active, over }: DragEndEvent): Promise<void> => {
    dragging.current = false
    lastDragEnd.current = Date.now()
    if (!over || active.id === over.id || savingOrder) return
    const names = groups.map((group) => group.name)
    const from = names.indexOf(String(active.id))
    const to = names.indexOf(String(over.id))
    if (from < 0 || to < 0) return
    const order = arrayMove(names, from, to)
    setGroupOrder(order)
    setSavingOrder(true)
    try {
      await reorderLocalProxyGroups(order)
      await mutateLocal()
      await mutate()
    } catch (error) {
      toast.error(String(error))
    } finally {
      setGroupOrder(undefined)
      setSavingOrder(false)
    }
  }
  useEffect(() => {
    if (!localMode) {
      setEditMode(false)
      setEditingGroup(undefined)
      setCreatingGroup(false)
    }
  }, [localMode])

  const {
    proxyDisplayOrder = 'name',
    autoCloseConnection = true,
    autoCloseConnectionOnlyGroup = false,
    proxyCols = 'auto',
    delayTestConcurrency = 50
  } = appConfig || {}
  const effectiveDisplayOrder = proxyDisplayOrder === 'delay' ? 'delay' : 'name'

  const [cols, setCols] = useState(2)
  const { virtuosoRef, isOpen, setIsOpen } = useProxyState(groups)
  const showProxyKind =
    isProxyKindReview() || new URLSearchParams(window.location.search).get('data') === 'demo'
  const { data: proxyHealthMap = {}, mutate: mutateProxyHealth } = useSWR(
    'getProxyHealth',
    getProxyHealth
  )
  useEffect(() => {
    const refreshHealth = (): void => {
      void mutateProxyHealth()
    }
    const unsubProfile = window.electron.ipcRenderer.on('profileConfigUpdated', refreshHealth)
    const unsubFocused = window.electron.ipcRenderer.on('windowFocused', refreshHealth)
    return () => {
      unsubProfile()
      unsubFocused()
    }
  }, [mutateProxyHealth])
  const proxyHealthMapRef = useRef(proxyHealthMap)
  proxyHealthMapRef.current = proxyHealthMap
  const probingHealthSet = useRef(new Set<string>())
  const handleProbeHealth = useCallback(
    async (name: string): Promise<void> => {
      if (probingHealthSet.current.has(name)) return
      probingHealthSet.current.add(name)
      try {
        await probeProxyHealth(name)
        await mutateProxyHealth()
      } catch (e) {
        console.error('[probeProxyHealth]', name, e)
      } finally {
        probingHealthSet.current.delete(name)
      }
    },
    [mutateProxyHealth]
  )

  const { activeGroupChain, activeLeafName } = useMemo(() => {
    const rawGroups = groupData ?? []
    if (!hasProfiles || rawGroups.length === 0) {
      return { activeGroupChain: new Set<string>(), activeLeafName: '' }
    }
    const rawMap = new Map(rawGroups.map((g) => [g.name, g]))
    const primary =
      rawGroups.find((g) => g.type === 'Selector' && g.name !== 'GLOBAL') ?? rawGroups[0]
    const chain = new Set<string>()
    let curr: string | undefined = primary?.name
    while (curr && !chain.has(curr)) {
      const grp = rawMap.get(curr)
      if (!grp) break
      chain.add(grp.name)
      curr = grp.now
    }
    const resolved = resolveExitTarget(rawGroups, rawMap, primary?.now)
    return {
      activeGroupChain: chain,
      activeLeafName: resolved.leafNode?.name || primary?.now || ''
    }
  }, [groupData, hasProfiles])

  const { data: activeCity } = useSWR(
    activeLeafName && !['DIRECT', 'REJECT'].includes(activeLeafName.toUpperCase())
      ? ['proxy-active-city', activeLeafName]
      : null,
    async () => {
      const data = (await fetchIPInfo(IP_ENDPOINTS['ip.sb'])) as Record<string, unknown>
      return parseIpProvider('ip.sb', data).city
    },
    { revalidateOnFocus: false, dedupingInterval: 60000 }
  )

  useEffect(() => {
    if (editing) setIsOpen((prev) => prev.map(() => false))
  }, [editing, setIsOpen])

  const [delaying, setDelaying] = useState<Set<string>[]>(() =>
    Array.from({ length: groups.length }, () => new Set<string>())
  )
  const [searchValue, setSearchValue] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [notionProxyFilters, setNotionProxyFilters] = useState<NotionFilterRule[]>([])
  const {
    isBarOpen: isProxyFilterBarOpen,
    setIsBarOpen: setIsProxyFilterBarOpen,
    pendingOpen: pendingProxyFilterBarOpen,
    requestOpenRule: requestOpenProxyFilterRule,
    requestOpenSortPopover: requestOpenProxySortPopover,
    consumePendingOpen: consumePendingProxyFilterBarOpen
  } = useNotionFilterBarState()
  const [showProxySortPill, setShowProxySortPill] = useState(false)
  const [proxySortDirection, setProxySortDirection] = useState<'asc' | 'desc'>('asc')

  useEffect(() => {
    setDelaying((prev) => {
      if (prev.length === groups.length) return prev
      return Array.from({ length: groups.length }, (_, i) => prev[i] ?? new Set<string>())
    })
  }, [groups.length])

  // 代理列表排序
  const sortProxies = useCallback(
    (proxies: (IMihomoProxy | IMihomoGroup)[], order: string, dir: 'asc' | 'desc' = 'asc') => {
      const sign = dir === 'desc' ? -1 : 1
      if (order === 'delay') {
        return [...proxies].sort((a, b) => {
          const aHistory = a.history ?? []
          const bHistory = b.history ?? []
          if (aHistory.length === 0) return 1
          if (bHistory.length === 0) return -1
          const aDelay = aHistory[aHistory.length - 1].delay
          const bDelay = bHistory[bHistory.length - 1].delay
          if (aDelay === 0) return 1
          if (bDelay === 0) return -1
          return (aDelay - bDelay) * sign
        })
      }
      if (order === 'name') {
        return [...proxies].sort((a, b) => a.name.localeCompare(b.name) * sign)
      }
      return proxies
    },
    []
  )

  const activeProxyFilterCount = useMemo(
    () => notionProxyFilters.filter(isNotionRuleActive).length,
    [notionProxyFilters]
  )
  const hasActiveProxyNotionFilter = activeProxyFilterCount > 0

  const proxyKindMap = useMemo(
    () =>
      new Map<string, NotionPropertyKind>([
        ['name', 'text'],
        ['group', 'select'],
        ['protocol', 'select'],
        ['availability', 'select']
      ]),
    []
  )

  const { groupCounts, allProxies } = useMemo(() => {
    const groupCounts: number[] = []
    const allProxies: (IMihomoProxy | IMihomoGroup)[][] = []
    const trimmedSearch = searchValue.trim()
    const isSearching = trimmedSearch !== ''
    const hasFilterQuery = isSearching || hasActiveProxyNotionFilter

    groups.forEach((group, index) => {
      if (
        !editing &&
        !isNonExpandableAutoGroup(group, groups, editing) &&
        (isOpen[index] || hasFilterQuery)
      ) {
        const filtered = group.all.filter((proxy) => {
          if (!proxy) return false
          if (isInfoNodeName(proxy.name)) return false
          if (!matchesSource(proxy)) return false
          if (isSearching && !includesIgnoreCase(proxy.name, trimmedSearch)) {
            return false
          }
          if (appConfig?.hideUnavailableProxies) {
            const isGroup = 'all' in proxy
            if (!isGroup && proxy.history && proxy.history.length > 0) {
              const lastDelay = proxy.history[proxy.history.length - 1].delay
              if (lastDelay === 0) {
                return false
              }
            }
          }
          if (hasActiveProxyNotionFilter) {
            const isGroup = 'all' in proxy
            const lastDelay =
              !isGroup && proxy.history && proxy.history.length > 0
                ? proxy.history[proxy.history.length - 1].delay
                : undefined
            const status = lastDelay === 0 ? 'timeout' : 'available'
            const matched = matchesAllNotionRules(
              proxy,
              notionProxyFilters,
              proxyKindMap,
              (node, propId) => {
                if (propId === 'name') return `${cleanNodeName(node.name)} ${node.name}`
                if (propId === 'group') return group.name
                if (propId === 'protocol') return node.type || ''
                if (propId === 'availability') return status
                return ''
              }
            )
            if (!matched) return false
          }
          return true
        })
        const sorted = sortProxies(filtered, effectiveDisplayOrder, proxySortDirection)
        const count = Math.ceil(sorted.length / cols)
        groupCounts.push(count)
        allProxies.push(sorted)
      } else {
        groupCounts.push(0)
        allProxies.push([])
      }
    })
    return { groupCounts, allProxies }
  }, [
    groups,
    isOpen,
    effectiveDisplayOrder,
    proxySortDirection,
    cols,
    searchValue,
    hasActiveProxyNotionFilter,
    notionProxyFilters,
    proxyKindMap,
    sortProxies,
    appConfig?.hideUnavailableProxies,
    editing,
    matchesSource
  ])

  const onChangeProxy = useCallback(
    async (group: string, proxy: string): Promise<void> => {
      let targetGroup = group
      if (group === ALL_PROFILES_GROUP_NAME) {
        const match = groupData?.find(
          (g) => g.type === 'Selector' && g.all.some((p) => p.name === proxy)
        )
        if (!match) {
          toast.info(`"${proxy}" is unavailable in selector groups`)
          return
        }
        targetGroup = match.name
      }
      const targetGroupObj = groupData?.find((g) => g.name === targetGroup)
      if (targetGroupObj && targetGroupObj.type !== 'Selector' && targetGroupObj.fixed === proxy) {
        await mihomoUnfixedProxy(targetGroup)
      } else {
        let nextProxy = proxy
        if (targetGroupObj?.type === 'Selector' && targetGroupObj.now === proxy) {
          const fallback =
            targetGroupObj.all.find((p) => p.name === 'Auto')?.name ??
            targetGroupObj.all.find((p) => p.name === 'DIRECT')?.name
          if (fallback && fallback !== proxy) {
            nextProxy = fallback
          }
        }
        if (targetGroupObj?.type === 'Selector') {
          await switchProxyGroup(groupData ?? [], targetGroupObj, nextProxy)
        } else {
          await mihomoChangeProxy(targetGroup, nextProxy)
        }
        if (
          hiddenWrapperGroupName &&
          primarySelectorGroup &&
          targetGroup !== primarySelectorGroup.name &&
          primarySelectorGroup.now !== targetGroup &&
          primarySelectorGroup.all.some((p) => p.name === targetGroup)
        ) {
          await switchProxyGroup(groupData ?? [], primarySelectorGroup, targetGroup)
          setIsOpen(groups.map((grp) => grp.name === targetGroup))
        }
      }
      if (autoCloseConnection) {
        await mihomoCloseAllConnections(autoCloseConnectionOnlyGroup ? targetGroup : undefined)
      }
      mutate()
      window.electron.ipcRenderer.send('updateTrayMenu')
    },
    [
      autoCloseConnection,
      autoCloseConnectionOnlyGroup,
      mutate,
      groupData,
      hiddenWrapperGroupName,
      primarySelectorGroup,
      groups,
      setIsOpen
    ]
  )

  const handleSelectRegion = useCallback(
    async (groupName: string): Promise<void> => {
      if (!primarySelectorGroup || primarySelectorGroup.now === groupName) return
      if (!primarySelectorGroup.all.some((p) => p.name === groupName)) return
      setIsOpen(groups.map((grp) => grp.name === groupName))
      await switchProxyGroup(groupData ?? [], primarySelectorGroup, groupName)
      if (autoCloseConnection) {
        await mihomoCloseAllConnections(
          autoCloseConnectionOnlyGroup ? primarySelectorGroup.name : undefined
        )
      }
      mutate()
      window.electron.ipcRenderer.send('updateTrayMenu')
    },
    [
      primarySelectorGroup,
      groupData,
      autoCloseConnection,
      autoCloseConnectionOnlyGroup,
      mutate,
      groups,
      setIsOpen
    ]
  )

  const handleSetRegionMode = useCallback(
    async (grp: IMihomoMixedGroup, mode: 'auto' | 'manual'): Promise<void> => {
      if (grp.type !== 'URLTest' && grp.type !== 'Fallback') return
      if (mode === 'auto') {
        if (!grp.fixed) return
        await mihomoUnfixedProxy(grp.name)
      } else {
        const targetNode = grp.fixed || grp.now
        if (!targetNode) return
        await mihomoChangeProxy(grp.name, targetNode)
        if (
          hiddenWrapperGroupName &&
          primarySelectorGroup &&
          primarySelectorGroup.now !== grp.name &&
          primarySelectorGroup.all.some((p) => p.name === grp.name)
        ) {
          await switchProxyGroup(groupData ?? [], primarySelectorGroup, grp.name)
        }
      }
      if (autoCloseConnection) {
        await mihomoCloseAllConnections(autoCloseConnectionOnlyGroup ? grp.name : undefined)
      }
      mutate()
      window.electron.ipcRenderer.send('updateTrayMenu')
    },
    [
      autoCloseConnection,
      autoCloseConnectionOnlyGroup,
      mutate,
      hiddenWrapperGroupName,
      primarySelectorGroup,
      groupData
    ]
  )

  const onProxyDelay = useCallback(
    async (proxy: IMihomoProxy | IMihomoGroup, url?: string): Promise<IMihomoDelay> => {
      let res: IMihomoDelay = { delay: 0 }
      try {
        res = await mihomoProxyDelay(proxy.name, url, getProviderName(proxy))
      } catch {
        res = { delay: 0 }
      }
      if (!liveProxyMap.has(proxy.name)) {
        const entry = { time: new Date().toISOString(), delay: res.delay ?? 0 }
        setLocalHistoryMap((prev) => ({
          ...prev,
          [proxy.name]: [...(prev[proxy.name] || []), entry]
        }))
      }
      if (
        res.delay &&
        res.delay > 0 &&
        isLeafProxyItem(proxy) &&
        !proxyHealthMapRef.current[proxy.name]
      ) {
        void handleProbeHealth(proxy.name)
      }
      return res
    },
    [handleProbeHealth, liveProxyMap]
  )

  // 组测速时逐节点写回会造成 O(N²) 分配与 N 次 allProxies 重算
  const pendingDelayResults = useRef<Map<string, Map<string, { time: string; delay: number }>>>(
    new Map()
  )
  const pendingDelayDone = useRef<Map<number, Set<string>>>(new Map())
  const flushDelayTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const flushDelayResults = useCallback((): void => {
    if (flushDelayTimer.current) {
      clearTimeout(flushDelayTimer.current)
      flushDelayTimer.current = null
    }
    const results = pendingDelayResults.current
    const done = pendingDelayDone.current
    if (results.size === 0 && done.size === 0) return

    // 把 ref 换成新的空容器，updater 只读这份脱离 ref 的快照
    pendingDelayResults.current = new Map()
    pendingDelayDone.current = new Map()

    if (results.size > 0) {
      const allProfilesResults = results.get(ALL_PROFILES_GROUP_NAME)
      if (allProfilesResults && allProfilesResults.size > 0) {
        setLocalHistoryMap((prev) => {
          const next = { ...prev }
          allProfilesResults.forEach((entry, name) => {
            next[name] = [...(next[name] || []), entry]
          })
          return next
        })
      }
      mutate(
        (current) => {
          if (!current) return current
          let changed = false
          const next = current.map((group) => {
            const groupResults = results.get(group.name)
            if (!groupResults || groupResults.size === 0) return group
            let groupChanged = false
            const all = group.all.map((p) => {
              const entry = groupResults.get(p.name)
              if (!entry) return p
              groupChanged = true
              return { ...p, history: [...(p.history ?? []), entry] }
            })
            if (!groupChanged) return group
            changed = true
            return { ...group, all }
          })
          return changed ? next : current
        },
        { revalidate: false }
      )
    }

    if (done.size > 0) {
      setDelaying((prev) => {
        let changed = false
        const next = [...prev]
        done.forEach((names, idx) => {
          const set = next[idx]
          if (!set) return
          const newSet = new Set(set)
          let localChanged = false
          names.forEach((name) => {
            if (newSet.delete(name)) localChanged = true
          })
          if (localChanged) {
            next[idx] = newSet
            changed = true
          }
        })
        return changed ? next : prev
      })
    }
  }, [mutate])

  const scheduleFlushDelayResults = useCallback((): void => {
    if (flushDelayTimer.current) return
    flushDelayTimer.current = setTimeout(flushDelayResults, 200)
  }, [flushDelayResults])

  useEffect(() => {
    return (): void => {
      if (flushDelayTimer.current) {
        clearTimeout(flushDelayTimer.current)
        flushDelayTimer.current = null
      }
    }
  }, [])

  const onGroupDelay = useCallback(
    async (
      index: number,
      onItemDone?: (proxyName: string, delay: number) => void
    ): Promise<void> => {
      const targets =
        allProxies[index].length > 0
          ? allProxies[index]
          : groups[index].all.filter((p) => p && !isInfoNodeName(p.name))
      if (allProxies[index].length === 0) {
        setIsOpen((prev) => {
          const newOpen = [...prev]
          newOpen[index] = true
          return newOpen
        })
      }
      const proxyNames = targets.map((p) => p.name)
      setDelaying((prev) => {
        const next = [...prev]
        next[index] = new Set(proxyNames)
        return next
      })

      // 限制并发数量
      const result: Promise<void>[] = []
      const runningList: Promise<void>[] = []
      for (const proxy of targets) {
        const promise = Promise.resolve().then(async () => {
          let res: IMihomoDelay | undefined
          try {
            res = await mihomoProxyDelay(proxy.name, groups[index].testUrl, getProviderName(proxy))
            if (res?.delay && res.delay > 0 && isLeafProxyItem(proxy)) {
              await handleProbeHealth(proxy.name)
            }
          } catch {
            // ignore
          }
          const groupName = groups[index].name
          let groupResults = pendingDelayResults.current.get(groupName)
          if (!groupResults) {
            groupResults = new Map()
            pendingDelayResults.current.set(groupName, groupResults)
          }
          groupResults.set(proxy.name, {
            time: new Date().toISOString(),
            delay: res?.delay ?? 0
          })

          let groupDone = pendingDelayDone.current.get(index)
          if (!groupDone) {
            groupDone = new Set()
            pendingDelayDone.current.set(index, groupDone)
          }
          groupDone.add(proxy.name)

          onItemDone?.(proxy.name, res?.delay ?? 0)
          scheduleFlushDelayResults()
        })
        result.push(promise)
        const running = promise.then(() => {
          runningList.splice(runningList.indexOf(running), 1)
        })
        runningList.push(running)
        if (runningList.length >= (delayTestConcurrency || 50)) {
          await Promise.race(runningList)
        }
      }
      await Promise.all(result)
      flushDelayResults()
    },
    [
      allProxies,
      groups,
      delayTestConcurrency,
      scheduleFlushDelayResults,
      flushDelayResults,
      setIsOpen,
      handleProbeHealth
    ]
  )

  const autoProbedRef = useRef<Set<string>>(new Set())
  useEffect(() => {
    if (!allProfilesGroup) return
    const candidates = allProfilesGroup.all.filter((p) => {
      if (!p || !isLeafProxyItem(p) || isInfoNodeName(p.name)) return false
      if (autoProbedRef.current.has(p.name)) return false
      const needsDelay = !p.history || p.history.length === 0
      const needsHealth = !proxyHealthMapRef.current[p.name]
      return needsDelay || needsHealth
    })
    if (candidates.length === 0) return

    let cancelled = false
    const run = async (): Promise<void> => {
      const queue = [...candidates]
      const workers = Array.from({ length: Math.min(6, queue.length) }, async () => {
        while (!cancelled && queue.length > 0) {
          const proxy = queue.shift()
          if (!proxy) break
          autoProbedRef.current.add(proxy.name)
          const proxyHistory = proxy.history ?? []
          let delay = proxyHistory.length > 0 ? proxyHistory[proxyHistory.length - 1].delay : -1
          if (proxyHistory.length === 0) {
            try {
              const res = await mihomoProxyDelay(proxy.name, undefined, getProviderName(proxy))
              delay = res?.delay ?? 0
            } catch {
              delay = 0
            }
            if (cancelled) break
            let groupResults = pendingDelayResults.current.get(ALL_PROFILES_GROUP_NAME)
            if (!groupResults) {
              groupResults = new Map()
              pendingDelayResults.current.set(ALL_PROFILES_GROUP_NAME, groupResults)
            }
            groupResults.set(proxy.name, { time: new Date().toISOString(), delay })
            scheduleFlushDelayResults()
          }
          if (!cancelled && delay > 0 && !proxyHealthMapRef.current[proxy.name]) {
            await handleProbeHealth(proxy.name).catch(() => {})
          }
        }
      })
      await Promise.all(workers)
      if (!cancelled) flushDelayResults()
    }
    void run()
    return (): void => {
      cancelled = true
    }
  }, [allProfilesGroup, handleProbeHealth, scheduleFlushDelayResults, flushDelayResults])

  const listContainerRef = useRef<HTMLDivElement>(null)

  const calcCols = useCallback(
    (width?: number): number => {
      if (proxyCols !== 'auto') {
        return parseInt(proxyCols)
      }
      const w =
        width ??
        listContainerRef.current?.clientWidth ??
        (typeof window !== 'undefined' ? window.innerWidth : 410)
      if (w >= 1536) return 5
      if (w >= 1280) return 4
      if (w >= 860) return 3
      if (w >= 540) return 2
      return 1
    },
    [proxyCols]
  )

  useEffect(() => {
    const updateCols = (width?: number): void => {
      setCols(calcCols(width))
    }

    updateCols()
    const el = listContainerRef.current
    if (el && typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver((entries) => {
        const entryWidth = entries[0]?.contentRect.width
        updateCols(entryWidth)
      })
      ro.observe(el)
      return (): void => ro.disconnect()
    }

    const onResize = (): void => updateCols()
    window.addEventListener('resize', onResize)
    return (): void => window.removeEventListener('resize', onResize)
  }, [calcCols])

  const degradedGroups = useMemo(() => {
    if (!hasProfiles || groups.length === 0) return EMPTY_GROUPS
    const rawGroups = groupData ?? EMPTY_GROUPS
    const rawMap = new Map(rawGroups.map((g) => [g.name, g]))
    return groups.filter((grp) => {
      if (grp.name === 'GLOBAL' || !grp.now) return false
      if (!activeGroupChain.has(grp.name)) return false
      // Only flag the active group directly selecting the exit node to avoid duplicate parent alerts.
      if (rawMap.has(grp.now)) return false
      const resolved = resolveExitTarget(rawGroups, rawMap, grp.now)
      return !resolved.isBuiltin && Boolean(resolved.leafNode) && !resolved.alive
    })
  }, [groups, groupData, hasProfiles, activeGroupChain])

  useEffect(() => {
    if (degradedGroups.length === 0) return
    const timer = window.setInterval(() => {
      void mutate()
    }, 3000)
    return () => window.clearInterval(timer)
  }, [degradedGroups.length, mutate])

  const handleAutoPickFastest = useCallback(async (): Promise<void> => {
    for (const grp of degradedGroups) {
      const candidates = grp.all
        .filter((p) => p && !isInfoNodeName(p.name))
        .map((p) => {
          const d = p.history?.length ? p.history[p.history.length - 1].delay : -1
          return { name: p.name, delay: d }
        })
        .filter((c) => c.delay > 0)
        .sort((a, b) => a.delay - b.delay)

      if (candidates.length > 0) {
        await onChangeProxy(grp.name, candidates[0].name)
        toast.success(
          `${grp.name} -> ${cleanNodeName(candidates[0].name)} (${candidates[0].delay} ms)`
        )
      } else {
        const idx = groups.findIndex((g) => g.name === grp.name)
        if (idx >= 0) {
          void onGroupDelay(idx)
        }
      }
    }
  }, [degradedGroups, groups, onChangeProxy, onGroupDelay])

  const renderGroupContent = useCallback(
    (index: number) => {
      if (
        groups[index]?.icon &&
        groups[index].icon.startsWith('http') &&
        !localStorage.getItem(groups[index].icon)
      ) {
        getImageDataURL(groups[index].icon)
          .then((dataURL) => {
            localStorage.setItem(groups[index].icon, dataURL)
            mutate()
          })
          .catch(() => {})
      }
      const grp = groups[index]
      if (!grp) return <div>Never See This</div>

      const activeItem = grp.all.find((p) => p.name === grp.now)
      const rawGroups = groupData ?? []
      const rawMap = new Map(rawGroups.map((g) => [g.name, g]))
      const leafName = resolveExitTarget(rawGroups, rawMap, grp.now).leafNode?.name
      const city = leafName
        ? proxyHealthMap[leafName]?.city || (leafName === activeLeafName ? activeCity : undefined)
        : undefined
      const activeDelay =
        activeItem?.history && activeItem.history.length > 0
          ? activeItem.history[activeItem.history.length - 1].delay
          : -1

      const isAutoSpeedGroup = grp.type === 'URLTest' || grp.type === 'Fallback'
      const isManualPinned = isAutoSpeedGroup && Boolean(grp.fixed)
      const isActiveRouteGroup =
        !editing &&
        (hiddenWrapperGroupName
          ? primarySelectorGroup?.now === grp.name
          : activeGroupChain.has(grp.name))
      const flagCode = countryCodeToFlag(grp.name)
        ? grp.name.trim().toLowerCase()
        : grp.name.toLowerCase() !== 'auto'
          ? inferCountryFromName(grp.name)?.toLowerCase()
          : undefined
      const canSelectRegion =
        !editing &&
        Boolean(
          hiddenWrapperGroupName &&
          primarySelectorGroup &&
          primarySelectorGroup.all.some((p) => p.name === grp.name)
        )
      const isExpandLocked = isNonExpandableAutoGroup(grp, groups, editing)
      const isExpanded =
        !isExpandLocked &&
        (isOpen[index] ||
          ((searchValue.trim() !== '' || hasActiveProxyNotionFilter) &&
            (allProxies[index]?.length ?? 0) > 0))
      const hasVisibleChildren = !editing && isExpanded && (groupCounts[index] ?? 0) > 0
      const autoSelectionLabel =
        !editing && !isExpanded && isAutoSpeedGroup && grp.name.trim().toLowerCase() === 'auto'
          ? formatGroupSelectionLabel(rawGroups, rawMap, grp)
          : null
      const secondaryLabel = autoSelectionLabel ?? (city && !isActiveRouteGroup ? city : undefined)
      const secondaryTitle = autoSelectionLabel ? grp.now || autoSelectionLabel : city

      return (
        <div className={`page-frame px-4 ${hasVisibleChildren ? '' : 'pb-2'}`}>
          <div
            role="button"
            tabIndex={0}
            aria-pressed={canSelectRegion ? isActiveRouteGroup : undefined}
            data-review-group-header={grp.name}
            data-active-route={isActiveRouteGroup ? 'true' : undefined}
            onClick={() => {
              if (editing) {
                openGroupEditor(grp.name)
                return
              }
              if (canSelectRegion && !isActiveRouteGroup) void handleSelectRegion(grp.name)
              else if (!isExpandLocked) {
                setIsOpen((prev) => prev.map((open, i) => (i === index ? !open : open)))
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                if (editing) {
                  openGroupEditor(grp.name)
                  return
                }
                if (canSelectRegion && !isActiveRouteGroup) void handleSelectRegion(grp.name)
                else if (!isExpandLocked) {
                  setIsOpen((prev) => prev.map((open, i) => (i === index ? !open : open)))
                }
              }
            }}
            className={`px-3 min-h-[54px] py-2.5 transition-colors cursor-pointer flex items-center ${
              hasVisibleChildren
                ? 'rounded-t-2xl border-t border-x border-divider/45 border-b border-b-divider/40'
                : 'rounded-2xl border border-divider/45'
            } ${
              isActiveRouteGroup
                ? 'bg-primary/[0.08] hover:bg-primary/[0.12]'
                : 'bg-content1 hover:bg-content2/60'
            }`}
          >
            <div className="flex items-center justify-between gap-2 w-full min-w-0">
              <div className="flex min-w-0 flex-1 items-center overflow-hidden">
                {grp.icon ? (
                  <Avatar
                    className="bg-transparent mr-2.5 shrink-0 size-5"
                    size="sm"
                    radius="sm"
                    src={
                      grp.icon.startsWith('<svg')
                        ? `data:image/svg+xml;utf8,${grp.icon}`
                        : localStorage.getItem(grp.icon) || grp.icon
                    }
                  />
                ) : flagCode ? (
                  <span
                    className={`fi fi-${flagCode} rounded-xs text-sm mr-2.5 shrink-0 select-none`}
                    aria-hidden="true"
                  />
                ) : null}
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
                    <span
                      title={grp.name}
                      className="flag-emoji truncate text-sm font-medium text-foreground"
                    >
                      {grp.name}
                    </span>
                    {!editing && isAutoSpeedGroup ? (
                      isManualPinned ? (
                        <button
                          type="button"
                          data-region-mode="manual"
                          title="Pinned manually — click to switch back to By Speed"
                          onClick={(e) => {
                            e.stopPropagation()
                            void handleSetRegionMode(grp, 'auto')
                          }}
                          onPointerDown={(e) => e.stopPropagation()}
                          className="meta-tag shrink-0 bg-primary/12 font-mono text-primary transition-colors hover:bg-primary/20"
                        >
                          Manual
                        </button>
                      ) : null
                    ) : (
                      <span className="text-xs text-default-500 shrink-0">
                        {GROUP_TYPE_LABELS[grp.type] ?? grp.type}
                      </span>
                    )}
                    {(() => {
                      const { country, tags } = computeProxyTags(grp.name)
                      return tags
                        .filter((tag) => tag !== country)
                        .map((tag) => (
                          <span
                            key={tag}
                            className="meta-tag bg-content2 text-default-600 font-mono shrink-0"
                          >
                            {tag}
                          </span>
                        ))
                    })()}
                  </div>
                  {secondaryLabel && (
                    <span
                      title={secondaryTitle}
                      data-review-group-selection={autoSelectionLabel ?? undefined}
                      className="flag-emoji row-secondary truncate mt-0.5"
                    >
                      {secondaryLabel}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <div
                  className="flex items-center gap-1.5"
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => e.stopPropagation()}
                  onKeyDown={(e) => e.stopPropagation()}
                >
                  {editing ? (
                    <>
                      <Button
                        title="编辑代理组"
                        aria-label={`编辑 ${grp.name}`}
                        variant="light"
                        size="sm"
                        isIconOnly
                        isDisabled={savingOrder}
                        onPress={() => openGroupEditor(grp.name)}
                      >
                        <MdEdit className="text-lg text-foreground-500" />
                      </Button>
                      <DeleteResourceButton
                        label={`代理组 ${grp.name}`}
                        disabled={savingOrder}
                        onDelete={async () => {
                          const group = configuredGroups.find((entry) => entry.name === grp.name)
                          if (!group) throw new Error('代理组已变化，请刷新')
                          await removeLocalProxyGroup(grp.name, group)
                          await mutateLocal()
                          await mutate()
                        }}
                      />
                    </>
                  ) : (
                    <>
                      {canSelectRegion && !isActiveRouteGroup && !showProxyKind && (
                        <button
                          type="button"
                          aria-label={`Select ${grp.name}`}
                          data-review-select-region={grp.name}
                          onClick={() => void handleSelectRegion(grp.name)}
                          className="metric-badge bg-content2 text-default-700 hover:bg-content3"
                        >
                          Select
                        </button>
                      )}
                      {activeDelay >= 0 && (
                        <span
                          className={`metric-badge font-mono tabular-nums ${latencyBadgeClass(activeDelay)}`}
                        >
                          {formatLatency(activeDelay)}
                        </span>
                      )}
                      {!isExpandLocked && (
                        <button
                          type="button"
                          data-review-expand-group={grp.name}
                          title={isExpanded ? 'Collapse servers' : 'Expand servers'}
                          aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${grp.name}`}
                          aria-expanded={isExpanded}
                          onClick={() => {
                            setIsOpen((prev) => {
                              const newOpen = [...prev]
                              newOpen[index] = !prev[index]
                              return newOpen
                            })
                          }}
                          className="page-icon-button-quiet"
                        >
                          <LuChevronDown
                            className={`transition-transform duration-150 ease-[var(--ease-out)] size-3.5 text-default-500 ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )
    },
    [
      groups,
      groupCounts,
      isOpen,
      searchValue,
      hasActiveProxyNotionFilter,
      mutate,
      setIsOpen,
      allProxies,
      editing,
      openGroupEditor,
      configuredGroups,
      mutateLocal,
      savingOrder,
      activeGroupChain,
      hiddenWrapperGroupName,
      primarySelectorGroup,
      handleSelectRegion,
      handleSetRegionMode,
      groupData,
      proxyHealthMap,
      activeLeafName,
      activeCity,
      showProxyKind
    ]
  )

  const openNestedGroup = useCallback(
    (name: string): void => {
      const targetIndex = groups.findIndex((candidate) => candidate.name === name)
      if (targetIndex < 0) {
        toast.info(`Group "${name}" is unavailable`)
        return
      }
      setIsOpen((previous) => previous.map((open, index) => index === targetIndex || open))
      virtuosoRef.current?.scrollToIndex({
        groupIndex: targetIndex,
        align: 'start',
        behavior: 'auto'
      })
    },
    [groups, setIsOpen, virtuosoRef]
  )

  const renderItemContent = useCallback(
    (index: number, groupIndex: number) => {
      let innerIndex = index
      groupCounts.slice(0, groupIndex).forEach((count) => {
        innerIndex -= count
      })

      const isLastRow = innerIndex === groupCounts[groupIndex] - 1

      return allProxies[groupIndex] ? (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: 0.16,
            ease: [0.23, 1, 0.32, 1],
            delay: Math.min(innerIndex * 0.018, 0.072)
          }}
          className={`page-frame px-4 ${isLastRow ? 'pb-2' : ''}`}
        >
          <div
            style={{
              gridTemplateColumns: `repeat(${proxyCols === 'auto' ? cols : parseInt(proxyCols)}, minmax(0, 1fr))`
            }}
            className={`grid overflow-hidden border-x border-divider/45 bg-content1 divide-x divide-divider/40 ${
              isLastRow
                ? 'rounded-b-2xl border-b border-b-divider/45'
                : 'border-b border-b-divider/40'
            }`}
          >
            {Array.from({ length: cols }).map((_, i) => {
              const item = allProxies[groupIndex][innerIndex * cols + i]
              if (!item) return null
              const isLeafProxy = isLeafProxyItem(item)
              const serverAddress = isLeafProxy
                ? proxyServerMap[item.name] || proxyServerMap[cleanNodeName(item.name)]
                : undefined
              const currentGroup = groups[groupIndex]
              const isCurrentGroupActiveRoute = activeGroupChain.has(currentGroup.name)
              const canShowSelection = isCurrentGroupActiveRoute || currentGroup.type === 'Selector'
              return (
                <ProxyItem
                  key={item.name}
                  showProxyKind={showProxyKind}
                  lastInGroup={isLastRow}
                  onOpenGroup={openNestedGroup}
                  mutateProxies={mutate}
                  onProxyDelay={onProxyDelay}
                  onSelect={onChangeProxy}
                  proxy={item}
                  group={currentGroup}
                  proxyDisplayMode="simple"
                  selected={Boolean(canShowSelection && item.name === currentGroup.now)}
                  isActiveExit={Boolean(
                    activeLeafName && item.name === activeLeafName && isCurrentGroupActiveRoute
                  )}
                  isGroupTesting={delaying[groupIndex]?.has(item.name) ?? false}
                  serverAddress={serverAddress}
                  providers={
                    isLeafProxy
                      ? proxyProvidersMap[item.name] || proxyProvidersMap[cleanNodeName(item.name)]
                      : undefined
                  }
                  health={isLeafProxy ? proxyHealthMap[item.name] : undefined}
                  onOpenDetail={(proxyObj, grp, provs, h) => {
                    setDetailTarget({
                      name: proxyObj.name,
                      groupPath: grp.name,
                      server:
                        proxyServerMap[proxyObj.name] ||
                        proxyServerMap[cleanNodeName(proxyObj.name)],
                      proxy: proxyObj,
                      providers: provs,
                      health: h
                    })
                  }}
                />
              )
            })}
          </div>
        </motion.div>
      ) : (
        <div>Never See This</div>
      )
    },
    [
      groupCounts,
      allProxies,
      proxyCols,
      cols,
      groups,
      delaying,
      mutate,
      onProxyDelay,
      onChangeProxy,
      proxyHealthMap,
      proxyProvidersMap,
      proxyServerMap,
      activeGroupChain,
      activeLeafName,
      showProxyKind,
      openNestedGroup
    ]
  )

  const protocolOptions = useMemo(() => {
    const counts = new Map<string, number>()
    for (const grp of groups) {
      for (const item of grp.all ?? []) {
        if (!item?.type || isInfoNodeName(item.name)) continue
        counts.set(item.type, (counts.get(item.type) ?? 0) + 1)
      }
    }
    return Array.from(counts.entries())
      .map(([value, count]) => ({ value, label: value, count }))
      .sort((a, b) => a.label.localeCompare(b.label))
  }, [groups])

  const notionProxyProperties = useMemo<NotionFilterPropertyDef[]>(
    () => [
      {
        id: 'name',
        label: 'Node Name',
        kind: 'text',
        icon: <LuType className="size-3.5" />,
        placeholder: 'Type node or region...'
      },
      {
        id: 'group',
        label: 'Group',
        kind: 'select',
        icon: <LuLayers className="size-3.5" />,
        options: groups.map((g) => ({
          value: g.name,
          label: g.name,
          count: g.all?.filter((item) => item && !isInfoNodeName(item.name)).length ?? 0
        }))
      },
      {
        id: 'protocol',
        label: 'Protocol',
        kind: 'select',
        icon: <LuNetwork className="size-3.5" />,
        options: protocolOptions
      },
      {
        id: 'availability',
        label: 'Status',
        kind: 'select',
        icon: <LuActivity className="size-3.5" />,
        options: [
          { value: 'available', label: 'Available' },
          { value: 'timeout', label: 'Timeout / Unavailable' }
        ]
      }
    ],
    [groups, protocolOptions]
  )

  const notionProxySortProperties = useMemo<NotionSortPropertyDef[]>(
    () => [
      {
        id: 'name',
        label: 'Name',
        defaultDirection: 'asc',
        ascLabel: 'Sort A → Z',
        descLabel: 'Sort Z → A'
      },
      {
        id: 'delay',
        label: 'Latency',
        defaultDirection: 'asc',
        ascLabel: 'Lowest first',
        descLabel: 'Highest first'
      }
    ],
    []
  )

  const activeProxySorts = useMemo<NotionSortRule[]>(
    () =>
      showProxySortPill || effectiveDisplayOrder !== 'name' || proxySortDirection !== 'asc'
        ? [{ propertyId: effectiveDisplayOrder, direction: proxySortDirection }]
        : [],
    [showProxySortPill, effectiveDisplayOrder, proxySortDirection]
  )

  const handleProxySortsChange = useCallback(
    (next: NotionSortRule[]) => {
      if (next.length === 0) {
        setShowProxySortPill(false)
        setProxySortDirection('asc')
        void patchAppConfig({ proxyDisplayOrder: 'name' })
        return
      }
      const rule = next[0]
      setShowProxySortPill(true)
      setProxySortDirection(rule.direction)
      if (rule.propertyId === 'delay' || rule.propertyId === 'name') {
        void patchAppConfig({ proxyDisplayOrder: rule.propertyId })
      }
    },
    [patchAppConfig]
  )

  const toolbarHeader = (
    <div className="page-toolbar app-nodrag">
      <InlineSearchButton
        open={searchOpen}
        onOpenChange={setSearchOpen}
        value={searchValue}
        onChange={setSearchValue}
        placeholder={t('proxies.search.placeholder')}
      />
      <NotionFilterTriggerButtons
        hasActiveFilters={hasActiveProxyNotionFilter}
        isFilterBarOpen={isProxyFilterBarOpen}
        onFilterBarOpenChange={setIsProxyFilterBarOpen}
        properties={notionProxyProperties}
        rules={notionProxyFilters}
        onRulesChange={setNotionProxyFilters}
        onRequestOpenRule={requestOpenProxyFilterRule}
        hasActiveSort={activeProxySorts.length > 0}
        sortProperties={notionProxySortProperties}
        onSortsChange={handleProxySortsChange}
        onRequestOpenSortPopover={requestOpenProxySortPopover}
      />
      <Dropdown placement="bottom-end" closeOnSelect={false}>
        <DropdownTrigger>
          <button
            type="button"
            title={t('proxies.settings')}
            aria-label={t('proxies.settings')}
            className="page-icon-button"
          >
            <HiOutlineAdjustmentsHorizontal className="size-4" />
          </button>
        </DropdownTrigger>
        <DropdownMenu
          aria-label={t('proxies.settings')}
          className="min-w-64 p-1"
          onAction={(key) => {
            switch (key) {
              case 'export-all':
                void handleExportAllProxies()
                break
              case 'edit-groups':
                setEditMode((enabled) => !enabled)
                setEditingGroup(undefined)
                break
              case 'hide-unavailable':
                void patchAppConfig({
                  hideUnavailableProxies: !appConfig?.hideUnavailableProxies
                })
                break
              case 'order-name':
                void patchAppConfig({ proxyDisplayOrder: 'name' })
                break
              case 'order-delay':
                void patchAppConfig({ proxyDisplayOrder: 'delay' })
                break
            }
          }}
        >
          <DropdownSection title="Sort" showDivider>
            <DropdownItem
              key="order-name"
              startContent={<RxLetterCaseCapitalize className="text-lg" />}
              endContent={
                effectiveDisplayOrder === 'name' ? (
                  <MdCheck className="text-lg text-primary" />
                ) : null
              }
            >
              Name
            </DropdownItem>
            <DropdownItem
              key="order-delay"
              startContent={<MdOutlineSpeed className="text-lg" />}
              endContent={
                effectiveDisplayOrder === 'delay' ? (
                  <MdCheck className="text-lg text-primary" />
                ) : null
              }
            >
              Latency
            </DropdownItem>
          </DropdownSection>
          <DropdownSection title="Actions" showDivider={Boolean(localMode)}>
            {profileItems.length > 0 ? (
              <DropdownItem key="export-all" startContent={<LuDownload className="text-base" />}>
                Export all imported proxies
              </DropdownItem>
            ) : null}
            <DropdownItem
              key="hide-unavailable"
              startContent={<MdVisibilityOff className="text-lg" />}
              endContent={
                appConfig?.hideUnavailableProxies ? (
                  <MdCheck className="text-lg text-primary" />
                ) : null
              }
            >
              {t(
                appConfig?.hideUnavailableProxies
                  ? 'proxies.hideUnavailable.enabled'
                  : 'proxies.hideUnavailable.disabled'
              )}
            </DropdownItem>
          </DropdownSection>
          {localMode ? (
            <DropdownSection>
              <DropdownItem
                key="edit-groups"
                startContent={<MdEdit className="text-lg" />}
                isDisabled={savingOrder}
                endContent={
                  <Switch
                    size="sm"
                    aria-label="Edit groups"
                    isSelected={editing}
                    isReadOnly
                    tabIndex={-1}
                    className="pointer-events-none"
                  />
                }
              >
                Edit groups
              </DropdownItem>
            </DropdownSection>
          ) : null}
        </DropdownMenu>
      </Dropdown>
      <ShadcnDropdownMenu open={addMenuOpen} onOpenChange={setAddMenuOpen}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Add source"
            title="Add source"
            className="new-profile page-icon-button-primary"
          >
            <LuPlus className="size-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" data-tour="sources-import-menu">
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
                const files = await getFilePath(['yml', 'yaml', 'json', 'txt'])
                if (files?.length) {
                  const content = await readTextFile(files[0])
                  const fileName = files[0].split('/').pop()?.split('\\').pop()
                  setImportItem({
                    name: fileName,
                    type: 'local',
                    file: content,
                    sourcePath: files[0]
                  })
                }
              } catch (e) {
                toast.error(String(e))
              }
            }}
          >
            {t('profiles.open')}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => {
              setPluginDropFile(null)
              setPluginFileData(null)
              setShowPluginImport(true)
            }}
          >
            <TbPuzzle className="mr-1.5 text-sm" />
            {t('plugins.title')}
          </DropdownMenuItem>
          {(pluginConfig?.items?.length ?? 0) > 0 && (
            <DropdownMenuItem onSelect={() => setShowPluginsManager(true)}>
              Manage Plugins ({pluginConfig?.items?.length ?? 0})
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </ShadcnDropdownMenu>
    </div>
  )

  const showProxyNotionBar = isProxyFilterBarOpen

  const subheaderContent =
    profileItems.length > 0 || showProxyNotionBar ? (
      <div className="flex flex-col gap-1.5">
        {profileItems.length > 0 && (
          <ScrollableChipStrip ariaLabel="Source filters" stripClassName="gap-1">
            <button
              type="button"
              onClick={() => setSelectedSourceId(null)}
              data-selected={selectedSourceId === null}
              aria-pressed={selectedSourceId === null}
              className="filter-tab px-2.5"
            >
              All
            </button>
            {profileItems.map((item) => {
              const label = item.name || item.id || 'source'
              const isSelected = selectedSourceId === item.id
              return (
                <ShadcnDropdownMenu
                  key={item.id}
                  open={sourceMenuId === item.id}
                  onOpenChange={(open) => setSourceMenuId(open ? item.id : null)}
                >
                  <div
                    onContextMenu={(e) => {
                      e.preventDefault()
                      setSourceMenuId(item.id)
                    }}
                    data-selected={isSelected}
                    className="filter-tab"
                  >
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() =>
                        setSelectedSourceId((prev) => (prev === item.id ? null : item.id))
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
                        title={`Manage ${label}`}
                        aria-label={`Manage ${label}`}
                        className={`px-1.5 h-full inline-flex items-center transition-colors ${
                          isSelected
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
                </ShadcnDropdownMenu>
              )
            })}
          </ScrollableChipStrip>
        )}
        <NotionFilterBar
          open={isProxyFilterBarOpen}
          properties={notionProxyProperties}
          rules={notionProxyFilters}
          onRulesChange={setNotionProxyFilters}
          sortProperties={notionProxySortProperties}
          sorts={activeProxySorts}
          onSortsChange={handleProxySortsChange}
          onReset={() => {
            setNotionProxyFilters([])
            setSelectedSourceId(null)
            setShowProxySortPill(false)
            setIsProxyFilterBarOpen(false)
            setProxySortDirection('asc')
            void patchAppConfig({ proxyDisplayOrder: 'name' })
          }}
          pendingOpen={pendingProxyFilterBarOpen}
          onConsumePendingOpen={consumePendingProxyFilterBarOpen}
        />
      </div>
    ) : null

  const bodyContent = (
    <div ref={listContainerRef} className="flex flex-1 min-h-0 flex-col w-full">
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
            if (selectedSourceId === deleteConfirmItem.id) setSelectedSourceId(null)
            await removeProfileItem(deleteConfirmItem.id)
            mutateProfileConfig()
            setDeleteConfirmItem(null)
          }}
        />
      )}
      {showPluginImport && (
        <PluginInstallModal
          key={`plugin-install-${pluginDropSeq}`}
          initialFile={pluginDropFile ?? undefined}
          initialData={pluginFileData ?? undefined}
          onClose={() => {
            setShowPluginImport(false)
            setPluginDropFile(null)
            setPluginFileData(null)
            mutatePluginConfig()
            mutateProfileConfig()
          }}
        />
      )}
      {showPluginsManager && (
        <Modal
          size="2xl"
          scrollBehavior="inside"
          isOpen
          onOpenChange={() => setShowPluginsManager(false)}
        >
          <ModalContent>
            <ModalHeader className="flex items-center justify-between gap-2">
              <span>{t('plugins.title')}</span>
              <Button
                size="sm"
                color="primary"
                variant="flat"
                onPress={() => {
                  setShowPluginsManager(false)
                  setPluginDropFile(null)
                  setPluginFileData(null)
                  setShowPluginImport(true)
                }}
              >
                + Install
              </Button>
            </ModalHeader>
            <ModalBody className="space-y-2">
              {(pluginConfig?.items ?? []).length === 0 ? (
                <div className="text-xs text-muted-foreground py-4 text-center">
                  No plugins installed.
                </div>
              ) : (
                (pluginConfig?.items ?? []).map((plugin) => (
                  <PluginItem
                    key={plugin.id}
                    item={plugin}
                    flat
                    onChanged={() => {
                      mutatePluginConfig()
                      mutateProfileConfig()
                    }}
                  />
                ))
              )}
            </ModalBody>
          </ModalContent>
        </Modal>
      )}
      <ProxyDetailDialog
        detail={
          detailTarget
            ? {
                ...detailTarget,
                health: proxyHealthMap[detailTarget.name] ?? detailTarget.health
              }
            : null
        }
        onClose={() => setDetailTarget(null)}
      />
      {embedded && (
        <div className="border-b border-divider/45 bg-background/50">
          <div className="page-frame page-gutter py-2 flex items-center justify-end">
            {toolbarHeader}
          </div>
          {subheaderContent && (
            <div className="page-frame page-gutter pb-2">{subheaderContent}</div>
          )}
        </div>
      )}
      {degradedGroups.length > 0 && !editing && (
        <div className="page-frame page-gutter pt-2 shrink-0">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-danger/35 bg-danger/[0.07] px-3 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <LuTriangleAlert className="size-3.5 shrink-0 text-danger" />
              <span className="truncate text-xs font-medium text-rose-700 dark:text-rose-400">
                {degradedGroups.length} active {degradedGroups.length === 1 ? 'group' : 'groups'}{' '}
                timed out ({degradedGroups.map((g) => g.name).join(', ')})
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleAutoPickFastest()}
              className="shrink-0 min-h-7 rounded-lg border border-danger/35 bg-danger/10 px-2.5 text-2xs font-medium text-rose-700 dark:text-rose-400 hover:bg-danger/20"
            >
              Auto-Pick Fastest
            </button>
          </div>
        </div>
      )}
      {editing && (editingGroup !== undefined || creatingGroup) && (
        <GroupEditorModal
          key={creatingGroup ? 'new-group' : `edit:${editingGroup}`}
          name={editingGroup}
          onClose={() => {
            setEditingGroup(undefined)
            setCreatingGroup(false)
          }}
          onSaved={() => {
            void mutateLocal()
            void mutate()
          }}
        />
      )}
      {editing ? (
        <>
          {!localState && !localError && (
            <div className="flex justify-center p-6">
              <Spinner aria-label="加载代理组" />
            </div>
          )}
          {(localError || groupConfigError) && (
            <div role="alert" className="p-3 text-danger text-sm">
              {String(localError || groupConfigError)}
            </div>
          )}
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            modifiers={[restrictToVerticalAxis]}
            onDragStart={() => {
              dragging.current = true
            }}
            onDragEnd={onGroupDragEnd}
            onDragCancel={() => {
              dragging.current = false
              lastDragEnd.current = Date.now()
            }}
          >
            <SortableContext
              items={groups.map((group) => group.name)}
              strategy={verticalListSortingStrategy}
            >
              {groups.map((group, index) => (
                <SortableGroup
                  key={group.name}
                  name={group.name}
                  disabled={savingOrder || !!editingGroup || creatingGroup}
                >
                  {renderGroupContent(index)}
                </SortableGroup>
              ))}
            </SortableContext>
          </DndContext>
          <div className="px-4 pb-2">
            <Card
              isPressable
              fullWidth
              isDisabled={savingOrder || !localState || !!localError || !!groupConfigError}
              onPress={() => setCreatingGroup(true)}
            >
              <CardBody className="flex h-14 flex-row items-center justify-center gap-2 text-foreground-500">
                <MdAdd className="text-xl" />
                <span className="text-sm">添加代理组</span>
              </CardBody>
            </Card>
          </div>
        </>
      ) : (
        (() => {
          const emptyState = resolveProxiesEmptyState({
            hasProfiles,
            selectedSourceLabel,
            searchValue,
            groupCount: groups.length,
            visibleRowCounts: groupCounts,
            hideUnavailableProxies: Boolean(appConfig?.hideUnavailableProxies)
          })
          if (emptyState) {
            return (
              <div
                className="flex-1 min-h-0 flex flex-col items-center justify-center px-6 py-12 text-center space-y-3"
                data-review-target="proxy-list"
              >
                <div className="space-y-1.5">
                  <div className="empty-state-title">{emptyState.title}</div>
                  <div className="empty-state-copy mx-auto max-w-[280px]">
                    {emptyState.description}
                  </div>
                </div>
                {(emptyState.showClearSearch || emptyState.showClearSource) && (
                  <div className="flex items-center justify-center gap-2 pt-1">
                    {emptyState.showClearSearch && (
                      <button
                        type="button"
                        onClick={() => setSearchValue('')}
                        className="filter-chip px-3 font-medium"
                      >
                        Clear search
                      </button>
                    )}
                    {emptyState.showClearSource && (
                      <button
                        type="button"
                        onClick={() => setSelectedSourceId(null)}
                        className="filter-chip px-3 font-medium"
                      >
                        Show all sources
                      </button>
                    )}
                  </div>
                )}
              </div>
            )
          }
          return (
            <div className="flex-1 min-h-0" data-review-target="proxy-list">
              {/* Reset Virtuoso's measured sizes after toggling unavailable proxy filtering. */}
              <GroupedVirtuoso
                key={appConfig?.hideUnavailableProxies ? 'hide-unavailable' : 'show-unavailable'}
                ref={virtuosoRef}
                className="h-full"
                groupCounts={groupCounts}
                defaultItemHeight={44}
                increaseViewportBy={{ top: 150, bottom: 150 }}
                overscan={200}
                computeItemKey={(index, groupIndex) => `${groupIndex}-${index}`}
                groupContent={renderGroupContent}
                itemContent={renderItemContent}
              />
            </div>
          )
        })()
      )}
    </div>
  )

  if (embedded) {
    return bodyContent
  }

  return (
    <BasePage
      scrollable={false}
      title={<PageTitleHelp kind="proxies" title={t('proxies.title')} />}
      header={toolbarHeader}
      subheader={subheaderContent}
    >
      {bodyContent}
    </BasePage>
  )
}

export default Proxies
