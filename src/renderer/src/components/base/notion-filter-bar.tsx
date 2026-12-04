import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Popover, PopoverContent, PopoverTrigger } from '@heroui/react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@renderer/components/ui/tooltip'
import { includesIgnoreCase } from '@renderer/utils/includes'
import {
  LuArrowDown,
  LuArrowUp,
  LuArrowUpDown,
  LuCheck,
  LuChevronDown,
  LuChevronRight,
  LuCircleX,
  LuEllipsis,
  LuListFilter,
  LuPlus,
  LuRotateCcw,
  LuTrash2
} from 'react-icons/lu'
import {
  createNotionFilterRule,
  formatNotionFilterSummary,
  formatNotionOperatorLabel,
  getOperatorsForKind,
  isNotionRuleActive,
  resolveNotionFilterTriggerAction,
  resolveNotionSortTriggerAction,
  type NotionFilterOperator,
  type NotionFilterRule,
  type NotionPropertyKind,
  type NotionSortRule
} from './notion-filter-helpers'

export interface NotionFilterOption {
  value: string
  label: string
  count?: number
}

export interface NotionFilterPropertyDef {
  id: string
  label: string
  kind: NotionPropertyKind
  icon?: React.ReactNode
  placeholder?: string
  options?: NotionFilterOption[]
}

export interface NotionSortPropertyDef {
  id: string
  label: string
  defaultDirection?: 'asc' | 'desc'
  ascLabel?: string
  descLabel?: string
  icon?: React.ReactNode
}

export type NotionBarPendingOpen = { kind: 'rule'; ruleId: string } | { kind: 'sort' } | null

export function useNotionFilterBarState() {
  const [isBarOpen, setIsBarOpen] = useState(false)
  const [pendingOpen, setPendingOpen] = useState<NotionBarPendingOpen>(null)

  return {
    isBarOpen,
    setIsBarOpen,
    pendingOpen,
    requestOpenRule: (ruleId: string) => setPendingOpen({ kind: 'rule', ruleId }),
    requestOpenSortPopover: () => setPendingOpen({ kind: 'sort' }),
    consumePendingOpen: () => setPendingOpen(null)
  }
}

interface FilterPropertyPickerContentProps {
  properties: NotionFilterPropertyDef[]
  search: string
  onSearchChange: (value: string) => void
  onSelect: (prop: NotionFilterPropertyDef) => void
}

const FilterPropertyPickerContent: React.FC<FilterPropertyPickerContentProps> = ({
  properties,
  search,
  onSearchChange,
  onSelect
}) => (
  <div className="w-full flex flex-col gap-1.5 text-xs">
    <input
      type="text"
      autoFocus
      value={search}
      onChange={(e) => onSearchChange(e.target.value)}
      placeholder="Filter by..."
      className="h-7 w-full rounded-md border border-divider bg-background px-2 text-xs text-foreground placeholder:text-default-400 outline-none focus:border-[var(--notion-accent)]"
    />
    <div className="max-h-60 overflow-y-auto custom-scrollbar flex flex-col gap-0.5">
      {properties
        .filter((prop) => (!search.trim() ? true : includesIgnoreCase(prop.label, search)))
        .map((prop) => (
          <button
            key={prop.id}
            type="button"
            data-testid={`notion-filter-prop-${prop.id}`}
            onClick={() => onSelect(prop)}
            className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs text-foreground hover:bg-default-100 transition-colors"
          >
            <span className="flex items-center gap-2 min-w-0">
              {prop.icon && <span className="shrink-0 text-default-500">{prop.icon}</span>}
              <span className="truncate font-medium">{prop.label}</span>
            </span>
            <LuChevronRight className="size-3.5 shrink-0 text-default-400" />
          </button>
        ))}
    </div>
  </div>
)

interface SortPropertyPickerContentProps {
  sortProperties: NotionSortPropertyDef[]
  search: string
  onSearchChange: (value: string) => void
  onSelect: (prop: NotionSortPropertyDef) => void
}

const SortPropertyPickerContent: React.FC<SortPropertyPickerContentProps> = ({
  sortProperties,
  search,
  onSearchChange,
  onSelect
}) => (
  <div className="w-full flex flex-col gap-1.5 text-xs">
    <input
      type="text"
      autoFocus
      value={search}
      onChange={(e) => onSearchChange(e.target.value)}
      placeholder="Sort by..."
      className="h-7 w-full rounded-md border border-divider bg-background px-2 text-xs text-foreground placeholder:text-default-400 outline-none focus:border-[var(--notion-accent)]"
    />
    <div className="max-h-60 overflow-y-auto custom-scrollbar flex flex-col gap-0.5">
      {sortProperties
        .filter((prop) => (!search.trim() ? true : includesIgnoreCase(prop.label, search)))
        .map((prop) => (
          <button
            key={prop.id}
            type="button"
            data-testid={`notion-sort-prop-${prop.id}`}
            onClick={() => onSelect(prop)}
            className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs text-foreground hover:bg-default-100 transition-colors"
          >
            <span className="flex items-center gap-2 min-w-0">
              {prop.icon && <span className="shrink-0 text-default-500">{prop.icon}</span>}
              <span className="truncate font-medium">{prop.label}</span>
            </span>
            <LuChevronRight className="size-3.5 shrink-0 text-default-400" />
          </button>
        ))}
    </div>
  </div>
)

export interface NotionFilterTriggerButtonsProps {
  hasActiveFilters: boolean
  isFilterBarOpen: boolean
  onFilterBarOpenChange: (open: boolean) => void
  properties: NotionFilterPropertyDef[]
  rules: NotionFilterRule[]
  onRulesChange: (rules: NotionFilterRule[]) => void
  onRequestOpenRule: (ruleId: string) => void
  hasActiveSort?: boolean
  sortProperties?: NotionSortPropertyDef[]
  onSortsChange?: (sorts: NotionSortRule[]) => void
  onRequestOpenSortPopover?: () => void
  filterLabel?: string
  sortLabel?: string
}

export const NotionFilterTriggerButtons: React.FC<NotionFilterTriggerButtonsProps> = ({
  hasActiveFilters,
  isFilterBarOpen,
  onFilterBarOpenChange,
  properties,
  rules,
  onRulesChange,
  onRequestOpenRule,
  hasActiveSort = false,
  sortProperties = [],
  onSortsChange,
  onRequestOpenSortPopover,
  filterLabel = 'Filter',
  sortLabel = 'Sort'
}) => {
  const filterBtnRef = useRef<HTMLButtonElement>(null)
  const sortBtnRef = useRef<HTMLButtonElement>(null)
  const [toolbarFilterPickerOpen, setToolbarFilterPickerOpen] = useState(false)
  const [toolbarSortPickerOpen, setToolbarSortPickerOpen] = useState(false)
  const [filterSearch, setFilterSearch] = useState('')
  const [sortSearch, setSortSearch] = useState('')

  const handleFilterClick = (): void => {
    setToolbarSortPickerOpen(false)
    if (toolbarFilterPickerOpen) {
      setToolbarFilterPickerOpen(false)
      return
    }
    const action = resolveNotionFilterTriggerAction({
      isBarOpen: isFilterBarOpen,
      hasFilterPills: rules.length > 0,
      hasActiveFilters,
      hasActiveSort
    })
    switch (action.type) {
      case 'close-bar':
        onFilterBarOpenChange(false)
        break
      case 'open-bar':
        onFilterBarOpenChange(true)
        break
      case 'open-filter-picker':
        setFilterSearch('')
        setToolbarFilterPickerOpen(true)
        break
    }
  }

  const handleSortClick = (): void => {
    setToolbarFilterPickerOpen(false)
    if (toolbarSortPickerOpen) {
      setToolbarSortPickerOpen(false)
      return
    }
    const action = resolveNotionSortTriggerAction({
      isBarOpen: isFilterBarOpen,
      hasFilterPills: rules.length > 0,
      hasActiveFilters,
      hasActiveSort
    })
    switch (action.type) {
      case 'close-bar':
        onFilterBarOpenChange(false)
        break
      case 'open-bar-and-sort-rule':
        onFilterBarOpenChange(true)
        onRequestOpenSortPopover?.()
        break
      case 'open-sort-picker':
        onFilterBarOpenChange(action.ensureBarOpen)
        setSortSearch('')
        setToolbarSortPickerOpen(true)
        break
    }
  }

  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            ref={filterBtnRef}
            type="button"
            aria-label={filterLabel}
            aria-pressed={hasActiveFilters || isFilterBarOpen}
            aria-expanded={toolbarFilterPickerOpen}
            data-active={hasActiveFilters ? 'true' : undefined}
            onClick={handleFilterClick}
            className="page-icon-button relative"
          >
            <LuListFilter className="size-4" />
          </button>
        </TooltipTrigger>
        <TooltipContent>{filterLabel}</TooltipContent>
      </Tooltip>

      <Popover
        triggerRef={filterBtnRef as React.RefObject<HTMLElement>}
        placement="bottom-end"
        shouldBlockScroll={false}
        isOpen={toolbarFilterPickerOpen}
        onOpenChange={(isOpen) => {
          setToolbarFilterPickerOpen(isOpen)
          if (isOpen) setFilterSearch('')
        }}
      >
        <span className="hidden" aria-hidden="true" />
        <PopoverContent className="w-56 max-w-[calc(100vw-24px)] p-2 overflow-hidden items-stretch justify-start">
          <FilterPropertyPickerContent
            properties={properties}
            search={filterSearch}
            onSearchChange={setFilterSearch}
            onSelect={(prop) => {
              const nextRule = createNotionFilterRule(prop.id, prop.kind)
              onRulesChange([...rules, nextRule])
              setToolbarFilterPickerOpen(false)
              setFilterSearch('')
              onFilterBarOpenChange(true)
              onRequestOpenRule(nextRule.id)
            }}
          />
        </PopoverContent>
      </Popover>

      {onSortsChange && sortProperties.length > 0 && (
        <>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                ref={sortBtnRef}
                type="button"
                aria-label={sortLabel}
                aria-pressed={hasActiveSort}
                aria-expanded={toolbarSortPickerOpen}
                data-active={hasActiveSort ? 'true' : undefined}
                onClick={handleSortClick}
                className="page-icon-button relative"
              >
                <LuArrowUpDown className="size-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent>{sortLabel}</TooltipContent>
          </Tooltip>

          <Popover
            triggerRef={sortBtnRef as React.RefObject<HTMLElement>}
            placement="bottom-end"
            shouldBlockScroll={false}
            isOpen={toolbarSortPickerOpen}
            onOpenChange={(isOpen) => {
              setToolbarSortPickerOpen(isOpen)
              if (isOpen) setSortSearch('')
            }}
          >
            <span className="hidden" aria-hidden="true" />
            <PopoverContent className="w-56 max-w-[calc(100vw-24px)] p-2 overflow-hidden items-stretch justify-start">
              <SortPropertyPickerContent
                sortProperties={sortProperties}
                search={sortSearch}
                onSearchChange={setSortSearch}
                onSelect={(prop) => {
                  onSortsChange([
                    { propertyId: prop.id, direction: prop.defaultDirection ?? 'asc' }
                  ])
                  setToolbarSortPickerOpen(false)
                  setSortSearch('')
                  onFilterBarOpenChange(true)
                  onRequestOpenSortPopover?.()
                }}
              />
            </PopoverContent>
          </Popover>
        </>
      )}
    </>
  )
}

export interface NotionFilterBarProps {
  open: boolean
  properties: NotionFilterPropertyDef[]
  rules: NotionFilterRule[]
  onRulesChange: (rules: NotionFilterRule[]) => void
  sortProperties?: NotionSortPropertyDef[]
  sorts?: NotionSortRule[]
  onSortsChange?: (sorts: NotionSortRule[]) => void
  onReset: () => void
  pendingOpen?: NotionBarPendingOpen
  onConsumePendingOpen?: () => void
  trailingContent?: React.ReactNode
}

export const NotionFilterBar: React.FC<NotionFilterBarProps> = ({
  open,
  properties,
  rules,
  onRulesChange,
  sortProperties = [],
  sorts = [],
  onSortsChange,
  onReset,
  pendingOpen = null,
  onConsumePendingOpen,
  trailingContent
}) => {
  const [openRuleId, setOpenRuleId] = useState<string | null>(null)
  const [addPickerOpen, setAddPickerOpen] = useState(false)
  const [sortPopoverOpen, setSortPopoverOpen] = useState(false)
  const [propertySearch, setPropertySearch] = useState('')
  const [optionSearch, setOptionSearch] = useState('')
  const [operatorMenuRuleId, setOperatorMenuRuleId] = useState<string | null>(null)
  const [actionMenuRuleId, setActionMenuRuleId] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !pendingOpen) return
    let raf2 = 0
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        if (pendingOpen.kind === 'rule') {
          setSortPopoverOpen(false)
          setAddPickerOpen(false)
          setOptionSearch('')
          setOperatorMenuRuleId(null)
          setActionMenuRuleId(null)
          setOpenRuleId(pendingOpen.ruleId)
        } else if (pendingOpen.kind === 'sort') {
          setOpenRuleId(null)
          setAddPickerOpen(false)
          setSortPopoverOpen(true)
        }
        onConsumePendingOpen?.()
      })
    })
    return () => {
      window.cancelAnimationFrame(raf1)
      window.cancelAnimationFrame(raf2)
    }
  }, [open, pendingOpen, onConsumePendingOpen])

  useEffect(() => {
    if (!open) {
      setOpenRuleId(null)
      setAddPickerOpen(false)
      setSortPopoverOpen(false)
      setOperatorMenuRuleId(null)
      setActionMenuRuleId(null)
    }
  }, [open])

  const propById = useMemo(() => {
    const map = new Map<string, NotionFilterPropertyDef>()
    for (const p of properties) map.set(p.id, p)
    return map
  }, [properties])

  const sortPropById = useMemo(() => {
    const map = new Map<string, NotionSortPropertyDef>()
    for (const p of sortProperties) map.set(p.id, p)
    return map
  }, [sortProperties])

  const hasAnyItem = rules.length > 0 || sorts.length > 0
  if (!open) return null

  const createRuleForProperty = (prop: NotionFilterPropertyDef): void => {
    const nextRule = createNotionFilterRule(prop.id, prop.kind)
    onRulesChange([...rules, nextRule])
    setAddPickerOpen(false)
    setPropertySearch('')
    setOptionSearch('')
    setOperatorMenuRuleId(null)
    setActionMenuRuleId(null)
    setOpenRuleId(nextRule.id)
  }

  const updateRule = (ruleId: string, patch: Partial<NotionFilterRule>): void => {
    onRulesChange(rules.map((r) => (r.id === ruleId ? { ...r, ...patch } : r)))
  }

  const deleteRule = (ruleId: string): void => {
    onRulesChange(rules.filter((r) => r.id !== ruleId))
    if (openRuleId === ruleId) setOpenRuleId(null)
    setOperatorMenuRuleId(null)
    setActionMenuRuleId(null)
  }

  const primarySort = sorts[0]
  const primarySortProp = primarySort ? sortPropById.get(primarySort.propertyId) : undefined

  return (
    <div
      data-testid="notion-filter-bar"
      className="flex items-center justify-between gap-2 py-0.5 min-w-0"
    >
      <div className="flex items-center gap-1 min-w-0 flex-1 overflow-x-auto no-scrollbar py-0.5">
        {sortProperties.length > 0 && sorts.length > 0 && onSortsChange && (
          <>
            <Popover
              placement="bottom-start"
              shouldBlockScroll={false}
              isOpen={sortPopoverOpen}
              onOpenChange={(isOpen) => {
                setSortPopoverOpen(isOpen)
                if (isOpen) {
                  setOpenRuleId(null)
                  setAddPickerOpen(false)
                }
              }}
            >
              <PopoverTrigger>
                <button
                  type="button"
                  data-testid="notion-sort-pill"
                  data-selected="true"
                  aria-pressed={true}
                  className="notion-pill gap-1 px-2.5"
                >
                  {primarySort.direction === 'asc' ? (
                    <LuArrowUp className="size-3 shrink-0" />
                  ) : (
                    <LuArrowDown className="size-3 shrink-0" />
                  )}
                  <span className="truncate max-w-[140px]">
                    {primarySortProp?.label ?? primarySort.propertyId}
                    {sorts.length > 1 ? ` +${sorts.length - 1}` : ''}
                  </span>
                  <LuChevronDown className="size-3 shrink-0 opacity-75" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-56 max-w-[calc(100vw-24px)] p-1.5 overflow-hidden items-stretch justify-start">
                <div className="w-full flex flex-col gap-1.5 text-xs">
                  <div className="grid grid-cols-2 gap-1 rounded-lg bg-content2/70 p-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        onSortsChange([{ propertyId: primarySort.propertyId, direction: 'asc' }])
                      }
                      className={`inline-flex h-7 items-center justify-center gap-1 rounded-md px-2 text-2xs font-medium transition-colors ${
                        primarySort.direction === 'asc'
                          ? 'bg-background text-foreground shadow-sm'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <LuArrowUp className="size-3 shrink-0" />
                      <span className="truncate">{primarySortProp?.ascLabel ?? 'Ascending'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSortsChange([{ propertyId: primarySort.propertyId, direction: 'desc' }])
                      }
                      className={`inline-flex h-7 items-center justify-center gap-1 rounded-md px-2 text-2xs font-medium transition-colors ${
                        primarySort.direction === 'desc'
                          ? 'bg-background text-foreground shadow-sm'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <LuArrowDown className="size-3 shrink-0" />
                      <span className="truncate">{primarySortProp?.descLabel ?? 'Descending'}</span>
                    </button>
                  </div>

                  <div className="border-t border-divider/60 pt-1 flex flex-col gap-0.5">
                    {sortProperties.map((prop) => {
                      const isSelected = primarySort.propertyId === prop.id
                      return (
                        <button
                          key={prop.id}
                          type="button"
                          onClick={() => {
                            if (isSelected) {
                              onSortsChange([
                                {
                                  propertyId: prop.id,
                                  direction: primarySort.direction === 'asc' ? 'desc' : 'asc'
                                }
                              ])
                            } else {
                              onSortsChange([
                                {
                                  propertyId: prop.id,
                                  direction: prop.defaultDirection ?? primarySort.direction
                                }
                              ])
                            }
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors ${
                            isSelected
                              ? 'bg-[var(--notion-accent-bg)] text-[var(--notion-accent)] font-medium'
                              : 'text-foreground hover:bg-default-100'
                          }`}
                        >
                          <span className="truncate">{prop.label}</span>
                          {isSelected && <LuCheck className="size-3.5 shrink-0" />}
                        </button>
                      )
                    })}
                  </div>

                  <div className="border-t border-divider/60 pt-1 flex flex-col gap-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        onSortsChange([])
                        setSortPopoverOpen(false)
                      }}
                      className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-muted-foreground hover:bg-danger/10 hover:text-danger transition-colors"
                    >
                      <LuTrash2 className="size-3.5 shrink-0" />
                      <span>Delete sort</span>
                    </button>
                  </div>
                </div>
              </PopoverContent>
            </Popover>

            {rules.length > 0 && (
              <span aria-hidden="true" className="h-3.5 w-px shrink-0 bg-divider/80 mx-0.5" />
            )}
          </>
        )}

        {rules.map((rule) => {
          const prop = propById.get(rule.propertyId)
          if (!prop) return null
          const isRuleOpen = openRuleId === rule.id
          const active = isNotionRuleActive(rule)
          const selectedOptLabel =
            prop.kind === 'select'
              ? prop.options?.find((opt) => opt.value.toLowerCase() === rule.value.toLowerCase())
                  ?.label
              : undefined
          const summary = formatNotionFilterSummary(rule, selectedOptLabel)
          const operators = getOperatorsForKind(prop.kind)
          const filteredOptions = (prop.options ?? []).filter((opt) =>
            !optionSearch.trim() ? true : includesIgnoreCase(opt.label, optionSearch)
          )

          return (
            <Popover
              key={rule.id}
              placement="bottom-start"
              shouldBlockScroll={false}
              isOpen={isRuleOpen}
              onOpenChange={(isOpen) => {
                setOpenRuleId(isOpen ? rule.id : null)
                if (isOpen) {
                  setAddPickerOpen(false)
                  setSortPopoverOpen(false)
                  setOptionSearch('')
                  setOperatorMenuRuleId(null)
                  setActionMenuRuleId(null)
                }
              }}
            >
              <PopoverTrigger>
                <button
                  type="button"
                  data-testid={`notion-filter-pill-${rule.propertyId}`}
                  data-selected={active}
                  aria-pressed={active}
                  className="notion-pill gap-1 px-2.5"
                >
                  {prop.icon && <span className="shrink-0 opacity-80">{prop.icon}</span>}
                  <span className="truncate max-w-[180px]">
                    {prop.label}
                    {summary ? `: ${summary}` : ''}
                  </span>
                  <LuChevronDown className="size-3 shrink-0 opacity-70" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-64 max-w-[calc(100vw-24px)] p-2.5 overflow-visible items-stretch justify-start">
                <div className="w-full flex flex-col gap-2 text-xs">
                  {/* Top Header Row: Property + Operator + Actions */}
                  <div className="relative flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="truncate text-2xs font-medium text-default-500">
                        {prop.label}
                      </span>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => {
                            setOperatorMenuRuleId((prev) => (prev === rule.id ? null : rule.id))
                            setActionMenuRuleId(null)
                          }}
                          className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-2xs font-semibold text-foreground hover:bg-default-100 transition-colors"
                        >
                          <span>{formatNotionOperatorLabel(rule.operator)}</span>
                          <LuChevronDown className="size-3 opacity-70" />
                        </button>
                        {operatorMenuRuleId === rule.id && (
                          <div className="absolute left-0 top-full mt-1 z-30 min-w-36 rounded-lg border border-divider bg-content1 p-1 shadow-lg">
                            {operators.map((op) => {
                              const selectedOp = rule.operator === op.value
                              return (
                                <button
                                  key={op.value}
                                  type="button"
                                  onClick={() => {
                                    const nextOp = op.value as NotionFilterOperator
                                    updateRule(rule.id, {
                                      operator: nextOp,
                                      ...(nextOp === 'is_empty' || nextOp === 'is_not_empty'
                                        ? { value: '' }
                                        : {})
                                    })
                                    setOperatorMenuRuleId(null)
                                  }}
                                  className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs transition-colors ${
                                    selectedOp
                                      ? 'bg-[var(--notion-accent-bg)] text-[var(--notion-accent)] font-medium'
                                      : 'text-foreground hover:bg-default-100'
                                  }`}
                                >
                                  <span>{op.label}</span>
                                  {selectedOp && <LuCheck className="size-3 shrink-0" />}
                                </button>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="relative shrink-0">
                      <button
                        type="button"
                        aria-label="Filter options"
                        onClick={() => {
                          setActionMenuRuleId((prev) => (prev === rule.id ? null : rule.id))
                          setOperatorMenuRuleId(null)
                        }}
                        className="inline-flex size-6 items-center justify-center rounded text-default-400 hover:bg-default-100 hover:text-foreground transition-colors"
                      >
                        <LuEllipsis className="size-3.5" />
                      </button>
                      {actionMenuRuleId === rule.id && (
                        <div className="absolute right-0 top-full mt-1 z-30 min-w-36 rounded-lg border border-divider bg-content1 p-1 shadow-lg">
                          {rule.value !== '' && (
                            <button
                              type="button"
                              onClick={() => {
                                updateRule(rule.id, { value: '' })
                                setActionMenuRuleId(null)
                              }}
                              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-foreground hover:bg-default-100 transition-colors"
                            >
                              <LuRotateCcw className="size-3.5 text-default-400" />
                              <span>Clear value</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => deleteRule(rule.id)}
                            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-danger hover:bg-danger/10 transition-colors"
                          >
                            <LuTrash2 className="size-3.5" />
                            <span>Delete filter</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Body: Text input OR searchable Select checklist */}
                  {rule.operator === 'is_empty' || rule.operator === 'is_not_empty' ? (
                    <div className="rounded-md bg-default-100/70 px-2.5 py-2 text-2xs text-default-500">
                      Matches entries where {prop.label.toLowerCase()}{' '}
                      {rule.operator === 'is_empty' ? 'is empty' : 'has a value'}.
                    </div>
                  ) : prop.kind === 'text' ? (
                    <div className="relative flex items-center">
                      <input
                        type="text"
                        autoFocus
                        value={rule.value}
                        onChange={(e) => updateRule(rule.id, { value: e.target.value })}
                        placeholder={prop.placeholder ?? 'Type a value...'}
                        className="h-8 w-full rounded-md border border-primary/60 bg-background pl-2.5 pr-7 text-xs text-foreground placeholder:text-default-400 outline-none ring-2 ring-primary/15"
                      />
                      {rule.value !== '' && (
                        <button
                          type="button"
                          aria-label="Clear filter value"
                          onClick={() => updateRule(rule.id, { value: '' })}
                          className="absolute right-1.5 inline-flex size-5 items-center justify-center rounded text-default-400 hover:text-foreground"
                        >
                          <LuCircleX className="size-3.5" />
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {(prop.options?.length ?? 0) > 6 && (
                        <input
                          type="text"
                          autoFocus
                          value={optionSearch}
                          onChange={(e) => setOptionSearch(e.target.value)}
                          placeholder={`Filter ${prop.label.toLowerCase()}...`}
                          className="h-7 w-full rounded-md border border-divider bg-background px-2 text-xs text-foreground placeholder:text-default-400 outline-none focus:border-primary/60"
                        />
                      )}
                      <div className="max-h-56 overflow-y-auto custom-scrollbar flex flex-col gap-0.5">
                        {filteredOptions.length > 0 ? (
                          filteredOptions.map((opt) => {
                            const selected = rule.value.toLowerCase() === opt.value.toLowerCase()
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() =>
                                  updateRule(rule.id, { value: selected ? '' : opt.value })
                                }
                                className={`flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors ${
                                  selected
                                    ? 'bg-[var(--notion-accent-bg)] text-[var(--notion-accent)] font-medium'
                                    : 'text-foreground hover:bg-default-100'
                                }`}
                              >
                                <span className="truncate">{opt.label}</span>
                                <span className="flex items-center gap-1.5 shrink-0">
                                  {opt.count !== undefined && (
                                    <span className="font-mono text-2xs text-default-400 tabular-nums">
                                      {opt.count}
                                    </span>
                                  )}
                                  {selected && <LuCheck className="size-3.5 shrink-0" />}
                                </span>
                              </button>
                            )
                          })
                        ) : (
                          <div className="px-2 py-2 text-center text-2xs text-default-400">
                            No options
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </PopoverContent>
            </Popover>
          )
        })}

        {/* + Filter Button & Property Picker */}
        <Popover
          placement="bottom-start"
          shouldBlockScroll={false}
          isOpen={addPickerOpen}
          onOpenChange={(isOpen) => {
            setAddPickerOpen(isOpen)
            if (isOpen) {
              setOpenRuleId(null)
              setSortPopoverOpen(false)
              setPropertySearch('')
            }
          }}
        >
          <PopoverTrigger>
            <button type="button" data-testid="notion-add-filter" className="filter-tab gap-1 px-2">
              <LuPlus className="size-3" />
              <span>Filter</span>
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-56 max-w-[calc(100vw-24px)] p-2 overflow-hidden items-stretch justify-start">
            <FilterPropertyPickerContent
              properties={properties}
              search={propertySearch}
              onSearchChange={setPropertySearch}
              onSelect={createRuleForProperty}
            />
          </PopoverContent>
        </Popover>
      </div>

      {/* Right side: Reset & optional trailing actions */}
      {(hasAnyItem || trailingContent) && (
        <div className="flex shrink-0 items-center gap-1.5">
          {trailingContent}
          {hasAnyItem && (
            <button
              type="button"
              data-testid="notion-filter-reset"
              onClick={() => {
                setOpenRuleId(null)
                setAddPickerOpen(false)
                setSortPopoverOpen(false)
                onReset()
              }}
              className="filter-tab px-2"
            >
              Reset
            </button>
          )}
        </div>
      )}
    </div>
  )
}
