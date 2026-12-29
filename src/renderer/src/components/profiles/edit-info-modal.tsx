import { Checkbox, Switch, Tab, Tabs } from '@heroui/react'
import { Badge } from '@renderer/components/ui/badge'
import { Button } from '@renderer/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@renderer/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@renderer/components/ui/dropdown-menu'
import { Input } from '@renderer/components/ui/input'
import { toast } from '@renderer/components/base/toast'
import React, { useEffect, useState } from 'react'
import { useOverrideConfig } from '@renderer/hooks/use-override-config'
import { useProfileConfig } from '@renderer/hooks/use-profile-config'
import { useSWRConfig } from 'swr'
import {
  mihomoHotReloadConfig,
  addProfileUpdater,
  getFilePath,
  readTextFile,
  getProfileImportInfo,
  getLocalConfig,
  previewLocalConfig,
  addProfileItem as importProfile,
  updateProfileItem as saveProfile
} from '@renderer/utils/ipc'
import { LuChevronDown, LuChevronRight, LuPlus, LuTrash2 } from 'react-icons/lu'
import { useTranslation } from 'react-i18next'
import { parse } from 'yaml'
import type { LocalObject, LocalSubscriptionOptions } from '../../../../shared/local-config'
import { DetailRow, DetailSection } from '../base/detail-sheet-rows'
import ProviderOptions from '../local/provider-options'
import type { HeaderRow } from '../local/provider-fields'

const DEFAULT_AUTO_UPDATE_INTERVAL_MINUTES = 1440

interface Props {
  item: IProfileItem
  mode?: 'edit' | 'import'
  updateProfileItem?: (item: IProfileItem) => Promise<void>
  addProfileItem?: (item: IProfileItem) => Promise<void>
  onImported?: (item: IProfileItem) => void
  onImportMultiUrls?: (urls: string[]) => Promise<void>
  onClose: () => void
}
const EditInfoModal: React.FC<Props> = (props) => {
  const {
    item,
    mode = 'edit',
    updateProfileItem,
    addProfileItem,
    onImported,
    onImportMultiUrls,
    onClose
  } = props
  const { mutateProfileConfig } = useProfileConfig()
  const { mutate } = useSWRConfig()
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [localOptions, setLocalOptions] = useState<LocalSubscriptionOptions>({
    mode: 'group'
  })
  const [localGroupNames, setLocalGroupNames] = useState<string[]>([])
  const [sourceGroupsLoaded, setSourceGroupsLoaded] = useState(false)
  const [isSourceProfile, setIsSourceProfile] = useState(mode === 'import')
  const [providerHeaders, setProviderHeaders] = useState<HeaderRow[]>([])
  const [outbounds, setOutbounds] = useState<string[]>(['DIRECT'])
  const [optionsLoaded, setOptionsLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const { overrideConfig } = useOverrideConfig()
  const { items: overrideItems = [] } = overrideConfig || {}
  const [values, setValues] = useState<IProfileItem>(() => ({
    ...item,
    ...(item.type === 'remote' ? { useProxy: true } : {})
  }))
  const isImportMode = mode === 'import'
  const asSource = isImportMode || isSourceProfile
  const { t } = useTranslation()
  useEffect(() => {
    const url = values.url?.trim()
    if (!isImportMode || values.type !== 'remote' || !url || !/^https?:\/\//i.test(url)) return
    let active = true
    const timer = setTimeout(() => {
      getProfileImportInfo({
        url,
        useProxy: true,
        userAgent: values.userAgent,
        authToken: values.authToken,
        substore: values.substore,
        allowFixedInterval: values.allowFixedInterval
      })
        .then((info) => {
          if (!active) return
          setValues((current) => {
            if (current.url?.trim() !== url) return current
            const next = { ...current }
            if (
              info.name &&
              info.name !== 'Remote File' &&
              (!next.name || next.name === 'Remote File')
            )
              next.name = info.name
            if (info.interval && !next.interval) {
              next.interval = info.interval
              next.autoUpdate = true
            }
            if (info.extra && !next.extra) next.extra = info.extra
            return next
          })
        })
        .catch(() => {
          // HEAD metadata is optional; the subscription can still be imported manually.
        })
    }, 300)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [
    isImportMode,
    values.type,
    values.url,
    values.userAgent,
    values.authToken,
    values.substore,
    values.allowFixedInterval
  ])
  useEffect(() => {
    if (isImportMode) return
    let active = true
    getLocalConfig()
      .then((state) => {
        if (!active) return
        const providers = parse(state.draft.modules['proxy-providers'])
        const providerEntries: [string, Record<string, unknown>][] =
          providers && typeof providers === 'object' && !Array.isArray(providers)
            ? Object.entries(providers).filter(
                (entry): entry is [string, Record<string, unknown>] =>
                  entry[1] !== null && typeof entry[1] === 'object' && !Array.isArray(entry[1])
              )
            : []
        const providerEntry = providerEntries.find(
          ([name, value]) =>
            name === item.name ||
            (value && typeof value === 'object' && value.url === item.url && Boolean(item.url))
        )
        const prefix = `[${item.name}] `
        const localProxies = parse(state.draft.modules.proxies)
        const nodeSource = Array.isArray(localProxies)
          ? localProxies.filter(
              (node): node is Record<string, unknown> =>
                node !== null &&
                typeof node === 'object' &&
                !Array.isArray(node) &&
                typeof node.name === 'string' &&
                node.name.startsWith(prefix)
            )
          : []
        const linkedSource = state.draft.sources.find((source) => source.profileId === item.id)
        const source =
          linkedSource ||
          (providerEntry
            ? {
                name: providerEntry[0],
                mode:
                  providerEntry[1] && typeof providerEntry[1] === 'object'
                    ? providerEntry[1].type === 'inline'
                      ? 'inline'
                      : 'http'
                    : 'http',
                prefix:
                  providerEntry[1] && typeof providerEntry[1] === 'object'
                    ? String(
                        (providerEntry[1].override as Record<string, unknown> | undefined)?.[
                          'additional-prefix'
                        ] || `[${providerEntry[0]}] `
                      )
                    : `[${providerEntry[0]}] `,
                proxies: []
              }
            : nodeSource.length
              ? {
                  name: item.name,
                  mode: 'extract',
                  prefix,
                  proxies: nodeSource.map((node) => ({
                    ...node,
                    name: String(node.name).slice(prefix.length)
                  }))
                }
              : undefined)
        setIsSourceProfile(Boolean(source))
        const groups = parse(state.draft.modules['proxy-groups'])
        const names = Array.isArray(groups)
          ? groups
              .filter(
                (group): group is Record<string, unknown> =>
                  group !== null && typeof group === 'object' && !Array.isArray(group)
              )
              .map((group) => group.name)
              .filter((name): name is string => typeof name === 'string' && name.trim().length > 0)
          : []
        setLocalGroupNames(names)
        if (source) {
          const entries =
            source.mode === 'extract'
              ? source.proxies.map((node) => `${source.prefix}${node.name}`)
              : [source.name]
          const selected = Array.isArray(groups)
            ? groups
                .filter(
                  (group): group is Record<string, unknown> =>
                    group !== null && typeof group === 'object' && !Array.isArray(group)
                )
                .filter((group) => {
                  const use = Array.isArray(group.use) ? group.use : []
                  const proxies = Array.isArray(group.proxies) ? group.proxies : []
                  return (
                    use.includes(source.name) || entries.some((entry) => proxies.includes(entry))
                  )
                })
                .map((group) => group.name)
                .filter((name): name is string => typeof name === 'string')
            : []
          setLocalOptions((current) => ({
            ...current,
            mode: source.mode === 'extract' ? 'nodes' : 'group',
            prefix: source.prefix,
            providerName: source.name,
            targetGroups: selected
          }))
          setSourceGroupsLoaded(true)
        } else {
          setSourceGroupsLoaded(false)
        }
        const providerOptions = structuredClone(
          linkedSource?.providerOptions || providerEntry?.[1] || {}
        )
        const header = (providerOptions.header || {}) as Record<string, string[]>
        const customHeaders: HeaderRow[] = []
        for (const [name, values] of Object.entries(header)) {
          const lower = name.toLowerCase()
          if (lower === 'user-agent' || lower === 'authorization') {
            setValues((current) => ({
              ...current,
              [lower === 'user-agent' ? 'userAgent' : 'authToken']: values.join(' ')
            }))
          } else customHeaders.push({ name, values: values.join('\n') })
        }
        delete providerOptions.header
        if (typeof providerOptions['age-secret-key'] === 'string')
          setValues((current) => ({
            ...current,
            ageSecretKey: providerOptions['age-secret-key'] as string
          }))
        delete providerOptions['age-secret-key']
        setProviderHeaders(customHeaders)
        setLocalOptions((current) => ({
          ...current,
          mode: source?.mode === 'extract' ? 'nodes' : 'group',
          prefix: source?.prefix,
          providerName: source?.name,
          providerOptions
        }))
      })
      .catch((error) => {
        if (active) toast.error(String(error))
      })
      .finally(() => {
        if (active) setOptionsLoaded(true)
      })
    return () => {
      active = false
    }
  }, [isImportMode, item.id, item.name, item.url])
  useEffect(() => {
    if (!asSource) return
    let active = true
    previewLocalConfig()
      .then((preview) => {
        if (active) setOutbounds(preview.references.outbounds)
      })
      .catch(() => {
        // Basic subscription edits must remain available if previewing another source fails.
      })
    return () => {
      active = false
    }
  }, [asSource])
  const detectedUrls = React.useMemo(() => {
    if (!isImportMode || values.type !== 'remote' || !values.url) return []
    return values.url.match(/https?:\/\/[^\s,]+/gi) || []
  }, [isImportMode, values.type, values.url])

  const canSave =
    (!asSource || isImportMode || optionsLoaded) &&
    (!isImportMode ||
      (values.type === 'remote' ? Boolean(values.url?.trim()) : values.file != null))

  const onSave = async (): Promise<void> => {
    setSaving(true)
    try {
      if (
        isImportMode &&
        values.type === 'remote' &&
        detectedUrls.length > 1 &&
        onImportMultiUrls
      ) {
        await onImportMultiUrls(detectedUrls)
        onClose()
        return
      }
      const autoUpdate = values.autoUpdate ?? false
      const normalizedValues: IProfileItem =
        values.type === 'remote'
          ? {
              ...values,
              useProxy: true,
              autoUpdate,
              interval: autoUpdate
                ? values.interval || DEFAULT_AUTO_UPDATE_INTERVAL_MINUTES
                : values.interval,
              updateTimeout: undefined
            }
          : values
      const updatedItem = asSource
        ? normalizedValues
        : {
            ...normalizedValues,
            override: normalizedValues.override?.filter(
              (i) =>
                overrideItems.find((t) => t.id === i) &&
                !overrideItems.find((t) => t.id === i)?.global
            )
          }
      if (asSource) {
        const providerOptions: LocalObject = { ...localOptions.providerOptions }
        const header: Record<string, string[]> = {}
        for (const row of providerHeaders) {
          if (!row.name.trim() && !row.values) continue
          const name = row.name.trim()
          if (['user-agent', 'authorization'].includes(name.toLowerCase()))
            throw new Error('User-Agent 和 Authorization 请在订阅信息中设置')
          if (Object.keys(header).some((key) => key.toLowerCase() === name.toLowerCase()))
            throw new Error('请求头名称不能重复')
          header[name] = row.values.split('\n')
        }
        if (Object.keys(header).length) providerOptions.header = header
        else delete providerOptions.header
        const options = {
          ...localOptions,
          providerOptions,
          ...(sourceGroupsLoaded && !isImportMode
            ? { targetGroups: localOptions.targetGroups || [] }
            : {})
        }
        if (isImportMode) {
          const imported = await importProfile(updatedItem, options)
          onImported?.(imported)
        } else {
          await saveProfile(updatedItem, options)
          await addProfileUpdater(updatedItem)
        }
        await mutate('getLocalConfig')
      } else if (isImportMode) {
        if (!addProfileItem) throw new Error('Missing profile import handler')
        await addProfileItem(updatedItem)
      } else {
        if (!updateProfileItem) throw new Error('Missing profile update handler')
        await updateProfileItem(updatedItem)
        await addProfileUpdater(updatedItem)
        if (isSourceProfile) await mutate('getLocalConfig')
        await mihomoHotReloadConfig()
      }
      onClose()
    } catch (e) {
      toast.detailedError(
        String(e),
        t(isImportMode ? 'common.error.addProfileFailed' : 'common.error.updateProfileFailed')
      )
    } finally {
      if (asSource) mutateProfileConfig()
      setSaving(false)
    }
  }

  const selectLocalFile = async (): Promise<void> => {
    const files = await getFilePath(['yml', 'yaml', 'json', 'txt'])
    if (!files?.length) return

    const file = await readTextFile(files[0])
    const fileName = files[0].split('/').pop()?.split('\\').pop()
    setValues({
      ...values,
      type: 'local',
      file,
      sourcePath: files[0],
      name: values.name || fileName || values.name
    })
  }

  const fieldInputClass =
    'h-8 rounded-lg border border-divider/70 bg-background px-2.5 text-xs font-mono'

  const subscriptionFields = (
    <div className="flex flex-col gap-3">
      <DetailSection title="General" className={asSource && !isImportMode ? 'border-t-0 pt-0' : ''}>
        {isImportMode && (
          <DetailRow
            label={t('profiles.editInfo.type')}
            value={
              <select
                aria-label={t('profiles.editInfo.type')}
                value={values.type}
                onChange={(e) =>
                  setValues({
                    ...values,
                    type: e.target.value as 'remote' | 'local'
                  })
                }
                className="h-7 rounded-lg border border-divider/70 bg-background px-2 text-xs text-foreground outline-none focus:border-primary"
              >
                <option value="remote">{t('profiles.remote')}</option>
                <option value="local">{t('profiles.local')}</option>
              </select>
            }
          />
        )}

        <div className="space-y-1 py-0.5">
          <label className="block text-xs text-muted-foreground">
            {t('profiles.editInfo.name')}
          </label>
          <Input
            className={fieldInputClass}
            value={values.name}
            onChange={(e) => setValues({ ...values, name: e.target.value })}
          />
        </div>

        {(isImportMode || isSourceProfile) && (
          <DetailRow
            label={t('profiles.editInfo.source.title')}
            value={
              <Tabs
                size="sm"
                aria-label={t('profiles.editInfo.source.title')}
                selectedKey={localOptions.mode}
                onSelectionChange={(key) => {
                  setLocalOptions({
                    ...localOptions,
                    mode: key as LocalSubscriptionOptions['mode']
                  })
                }}
              >
                <Tab key="group" title={t('profiles.editInfo.source.group')} />
                <Tab key="nodes" title={t('profiles.editInfo.source.nodes')} />
              </Tabs>
            }
          />
        )}

        {asSource && localOptions.mode === 'group' && (
          <div className="space-y-1 py-0.5">
            <label className="block text-xs text-muted-foreground">引用名称</label>
            <Input
              className={fieldInputClass}
              value={localOptions.providerName ?? ''}
              placeholder={values.name}
              onChange={(e) => setLocalOptions({ ...localOptions, providerName: e.target.value })}
            />
          </div>
        )}

        {asSource && !isImportMode && sourceGroupsLoaded && (
          <div className="space-y-1.5 py-1">
            <span className="block text-xs text-muted-foreground">关联代理组</span>
            <div className="flex flex-wrap gap-x-3 gap-y-1.5">
              {localGroupNames.length ? (
                localGroupNames.map((name) => (
                  <Checkbox
                    key={name}
                    size="sm"
                    isSelected={localOptions.targetGroups?.includes(name) ?? false}
                    onValueChange={(selected) =>
                      setLocalOptions((current) => ({
                        ...current,
                        targetGroups: selected
                          ? [...new Set([...(current.targetGroups || []), name])]
                          : (current.targetGroups || []).filter((item) => item !== name)
                      }))
                    }
                  >
                    <span className="text-xs">{name}</span>
                  </Checkbox>
                ))
              ) : (
                <span className="text-xs text-muted-foreground">暂无代理组</span>
              )}
            </div>
          </div>
        )}

        <div className="space-y-1 py-0.5">
          <label className="block text-xs text-muted-foreground">
            {t('profiles.editInfo.ageSecretKey')}
          </label>
          <Input
            type="password"
            className={fieldInputClass}
            value={values.ageSecretKey || ''}
            onChange={(e) => setValues({ ...values, ageSecretKey: e.target.value || undefined })}
            placeholder={t('profiles.editInfo.ageSecretKeyPlaceholder')}
          />
        </div>

        {isImportMode && values.type === 'local' && (
          <DetailRow
            label={t('profiles.editInfo.file')}
            value={
              <Button
                size="sm"
                variant={values.file ? 'secondary' : 'default'}
                className="h-7 px-2.5 text-xs"
                onClick={() => void selectLocalFile()}
              >
                {values.file
                  ? values.name || t('profiles.editInfo.selectFile')
                  : t('profiles.editInfo.selectFile')}
              </Button>
            }
          />
        )}
      </DetailSection>

      {values.type === 'remote' && (
        <DetailSection title="Subscription">
          <div className="space-y-1 py-0.5">
            <label className="block text-xs text-muted-foreground">
              {t('profiles.editInfo.url')}
            </label>
            <Input
              className={fieldInputClass}
              value={values.url}
              onChange={(e) => setValues({ ...values, url: e.target.value })}
            />
          </div>
          <div className="space-y-1 py-0.5">
            <label className="block text-xs text-muted-foreground">
              {t('profiles.editInfo.authToken')}
            </label>
            <Input
              type="password"
              className={fieldInputClass}
              value={values.authToken || ''}
              onChange={(e) => setValues({ ...values, authToken: e.target.value })}
              placeholder={t('profiles.editInfo.authTokenPlaceholder')}
            />
          </div>
          <div className="space-y-1 py-0.5">
            <label className="block text-xs text-muted-foreground">
              {t('profiles.editInfo.userAgent')}
            </label>
            <Input
              className={fieldInputClass}
              value={values.userAgent || ''}
              onChange={(e) => setValues({ ...values, userAgent: e.target.value || undefined })}
              placeholder={t('profiles.editInfo.userAgentPlaceholder')}
            />
          </div>
          <DetailRow
            label={t('profiles.editInfo.autoUpdate')}
            value={
              <Switch
                size="sm"
                isSelected={values.autoUpdate ?? false}
                onValueChange={(v) => {
                  setValues({
                    ...values,
                    autoUpdate: v,
                    interval: v
                      ? values.interval || DEFAULT_AUTO_UPDATE_INTERVAL_MINUTES
                      : values.interval
                  })
                }}
              />
            }
          />
        </DetailSection>
      )}

      {!asSource && values.type !== undefined && (
        <DetailSection
          title={t('profiles.editInfo.override.title')}
          action={
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 gap-1 px-2 text-2xs"
                  aria-label="Add override"
                >
                  <LuPlus className="size-3" />
                  <span>Add</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {overrideItems.filter((i) => !values.override?.includes(i.id) && !i.global)
                  .length === 0 ? (
                  <div className="px-2 py-1.5 text-2xs text-muted-foreground">
                    {t('profiles.editInfo.override.noAvailable')}
                  </div>
                ) : (
                  overrideItems
                    .filter((i) => !values.override?.includes(i.id) && !i.global)
                    .map((i) => (
                      <DropdownMenuItem
                        key={i.id}
                        onSelect={() => {
                          setValues({
                            ...values,
                            override: Array.from(values.override || []).concat(i.id)
                          })
                        }}
                      >
                        {i.name}
                      </DropdownMenuItem>
                    ))
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          }
        >
          <div className="flex flex-wrap gap-1.5 py-1">
            {overrideItems
              .filter((i) => i.global)
              .map((i) => (
                <Badge key={i.id} size="sm" variant="secondary">
                  {i.name} ({t('profiles.editInfo.override.global')})
                </Badge>
              ))}
            {values.override?.map((i) => {
              const target = overrideItems.find((entry) => entry.id === i)
              if (!target || target.global) return null
              return (
                <Badge key={i} size="sm" variant="outline" className="gap-1 pr-1">
                  <span>{target.name}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${target.name}`}
                    onClick={() => {
                      setValues({
                        ...values,
                        override: values.override?.filter((entry) => entry !== i)
                      })
                    }}
                    className="rounded p-0.5 text-muted-foreground hover:bg-danger/15 hover:text-danger transition-colors"
                  >
                    <LuTrash2 className="size-3" />
                  </button>
                </Badge>
              )
            })}
            {overrideItems.filter((i) => i.global).length === 0 &&
              (!values.override || values.override.length === 0) && (
                <span className="text-xs text-muted-foreground">None</span>
              )}
          </div>
        </DetailSection>
      )}
    </div>
  )

  const importPrimaryFields = (
    <DetailSection title="Source" className="space-y-2.5">
      {values.type === 'remote' ? (
        <div className="space-y-1">
          <label className="block text-xs text-muted-foreground">
            {t('profiles.editInfo.url')}
          </label>
          <Input
            autoFocus
            className={fieldInputClass}
            value={values.url || ''}
            placeholder={t('profiles.input.placeholder')}
            onChange={(e) => setValues({ ...values, url: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && canSave && !saving) void onSave()
            }}
          />
          {detectedUrls.length > 1 && (
            <div className="flex justify-end">
              <span className="text-xs font-semibold text-primary px-2 py-0.5 rounded bg-primary/10">
                {detectedUrls.length} links detected (auto-merge &amp; dedup)
              </span>
            </div>
          )}
        </div>
      ) : (
        <DetailRow
          label={t('profiles.editInfo.file')}
          value={
            <Button
              size="sm"
              variant={values.file ? 'secondary' : 'default'}
              className="h-7 px-2.5 text-xs"
              onClick={() => void selectLocalFile()}
            >
              {values.file
                ? values.name || t('profiles.editInfo.selectFile')
                : t('profiles.editInfo.selectFile')}
            </Button>
          }
        />
      )}
      {detectedUrls.length <= 1 && (
        <div className="space-y-1">
          <label className="block text-xs text-muted-foreground">
            {t('profiles.editInfo.name')}
          </label>
          <Input
            className={fieldInputClass}
            value={values.name || ''}
            placeholder="Auto-detected from URL if left empty"
            onChange={(e) => setValues({ ...values, name: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && canSave && !saving) void onSave()
            }}
          />
        </div>
      )}
      <button
        type="button"
        onClick={() => setShowAdvanced((v) => !v)}
        className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors w-fit py-0.5"
      >
        {showAdvanced ? (
          <LuChevronDown className="size-3.5" />
        ) : (
          <LuChevronRight className="size-3.5" />
        )}
        <span>Advanced options</span>
      </button>
    </DetailSection>
  )

  return (
    <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          ;(e.currentTarget as HTMLElement | null)?.focus()
        }}
        className="max-w-md gap-3"
      >
        <DialogHeader>
          <DialogTitle className="pr-6">
            {isImportMode ? t('profiles.import') : t('profiles.editInfo.title')}
          </DialogTitle>
        </DialogHeader>

        {isImportMode ? (
          <>
            {importPrimaryFields}
            {showAdvanced && (
              <div className="border-t border-divider/60 pt-3">
                <ProviderOptions
                  values={localOptions.providerOptions || {}}
                  prefix={
                    localOptions.prefix ??
                    `[${localOptions.providerName || values.name || '订阅'}] `
                  }
                  onPrefixChange={(prefix) => setLocalOptions({ ...localOptions, prefix })}
                  remote={values.type === 'remote'}
                  group={localOptions.mode === 'group'}
                  outbounds={outbounds}
                  headers={providerHeaders}
                  disabled={saving}
                  onChange={(providerOptions) =>
                    setLocalOptions({ ...localOptions, providerOptions })
                  }
                  onHeadersChange={setProviderHeaders}
                >
                  {subscriptionFields}
                </ProviderOptions>
              </div>
            )}
          </>
        ) : asSource ? (
          <div className="border-t border-divider/60 pt-3">
            <ProviderOptions
              values={localOptions.providerOptions || {}}
              prefix={
                localOptions.prefix ?? `[${localOptions.providerName || values.name || '订阅'}] `
              }
              onPrefixChange={(prefix) => setLocalOptions({ ...localOptions, prefix })}
              remote={values.type === 'remote'}
              group={localOptions.mode === 'group'}
              outbounds={outbounds}
              headers={providerHeaders}
              disabled={saving || !optionsLoaded}
              onChange={(providerOptions) => setLocalOptions({ ...localOptions, providerOptions })}
              onHeadersChange={setProviderHeaders}
            >
              {subscriptionFields}
            </ProviderOptions>
          </div>
        ) : (
          subscriptionFields
        )}

        <DialogFooter className="border-t border-divider/60 pt-3">
          <Button size="sm" variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button size="sm" disabled={!canSave || saving} onClick={() => void onSave()}>
            {saving ? '...' : isImportMode ? t('profiles.import') : t('common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default EditInfoModal
