import PageTitleHelp from '@renderer/components/base/page-title-help'
import {
  Button,
  Checkbox,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem
} from '@heroui/react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@renderer/components/ui/dropdown-menu'
import BasePage from '@renderer/components/base/base-page'
import { toast } from '@renderer/components/base/toast'
import ProfileItem from '@renderer/components/profiles/profile-item'
import PluginItem from '@renderer/components/plugins/plugin-item'
import PluginInstallModal from '@renderer/components/plugins/plugin-install-modal'
import EditInfoModal from '@renderer/components/profiles/edit-info-modal'
import { isReviewCurrentVersion } from '@renderer/review/version'
import { driver } from 'driver.js'
import { useLocation } from 'react-router-dom'
import { useProfileConfig } from '@renderer/hooks/use-profile-config'
import { usePluginConfig } from '@renderer/hooks/use-plugin-config'
import {
  addProfileItem as addProfileItemIpc,
  convertSubStoreContent,
  getFilePath,
  getLocalConfig,
  getProfileStr,
  readTextFile
} from '@renderer/utils/ipc'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { TbPuzzle } from 'react-icons/tb'
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent
} from '@dnd-kit/core'
import { SortableContext } from '@dnd-kit/sortable'
import { FaPlus } from 'react-icons/fa6'
import useSWR from 'swr'
import { useTranslation } from 'react-i18next'
import { parse } from 'yaml'
import { mergeAndDedupProfiles } from '@renderer/utils/profile-merge'
import { subscribePluginFile, takePendingPluginFile } from '@renderer/utils/plugin-file-open'

const EXPORT_FORMATS = [
  {
    key: 'yaml',
    label: 'Clash / Mihomo (.yaml)',
    target: null,
    ext: 'yaml',
    mime: 'text/yaml;charset=utf-8'
  },
  {
    key: 'sing-box',
    label: 'sing-box (.json)',
    target: 'sing-box',
    ext: 'json',
    mime: 'application/json;charset=utf-8'
  },
  {
    key: 'Surge',
    label: 'Surge (.conf)',
    target: 'Surge',
    ext: 'conf',
    mime: 'text/plain;charset=utf-8'
  },
  {
    key: 'Loon',
    label: 'Loon (.conf)',
    target: 'Loon',
    ext: 'conf',
    mime: 'text/plain;charset=utf-8'
  },
  {
    key: 'QuantumultX',
    label: 'Quantumult X (.txt)',
    target: 'QuantumultX',
    ext: 'txt',
    mime: 'text/plain;charset=utf-8'
  },
  {
    key: 'Shadowrocket',
    label: 'Shadowrocket (.txt)',
    target: 'Shadowrocket',
    ext: 'txt',
    mime: 'text/plain;charset=utf-8'
  },
  {
    key: 'Stash',
    label: 'Stash (.yaml)',
    target: 'Stash',
    ext: 'yaml',
    mime: 'text/yaml;charset=utf-8'
  },
  {
    key: 'Surfboard',
    label: 'Surfboard (.conf)',
    target: 'Surfboard',
    ext: 'conf',
    mime: 'text/plain;charset=utf-8'
  },
  {
    key: 'V2Ray',
    label: 'V2Ray / Base64 (.txt)',
    target: 'V2Ray',
    ext: 'txt',
    mime: 'text/plain;charset=utf-8'
  },
  {
    key: 'URI',
    label: 'URI List (.txt)',
    target: 'URI',
    ext: 'txt',
    mime: 'text/plain;charset=utf-8'
  },
  {
    key: 'JSON',
    label: 'JSON (.json)',
    target: 'JSON',
    ext: 'json',
    mime: 'application/json;charset=utf-8'
  }
] as const

interface ProfilesProps {
  embedded?: boolean
}

const Profiles: React.FC<ProfilesProps> = ({ embedded = false }: ProfilesProps) => {
  const { t } = useTranslation()
  const location = useLocation()
  const {
    profileConfig,
    setProfileConfig,
    addProfileItem,
    updateProfileItem,
    removeProfileItem,
    mutateProfileConfig
  } = useProfileConfig()
  const { current, items = [] } = profileConfig || {}
  const [sortedItems, setSortedItems] = useState(items)
  const useProxy = true
  const [importItem, setImportItem] = useState<Partial<IProfileItem> | null>(null)
  const [addMenuOpen, setAddMenuOpen] = useState(false)
  const [guideDismissed, setGuideDismissed] = useState(false)
  const [updating, setUpdating] = useState(false)
  const [exportModalOpen, setExportModalOpen] = useState(false)
  const [exportSelectedIds, setExportSelectedIds] = useState<string[]>([])
  const [exportFormat, setExportFormat] = useState<string>('yaml')
  const [fileOver, setFileOver] = useState(false)
  const [, setNow] = useState(new Date())
  const { pluginConfig, mutatePluginConfig } = usePluginConfig()
  const { data: localConfig } = useSWR('getLocalConfig', getLocalConfig)
  const localSourceIds = useMemo(
    () =>
      new Set(
        items
          .filter((item) => {
            if (!localConfig) return false
            const providers = parse(localConfig.draft.modules['proxy-providers'])
            const proxies = parse(localConfig.draft.modules.proxies)
            const nodePrefix = `[${item.name}] `
            const isProviderSource =
              providers &&
              typeof providers === 'object' &&
              !Array.isArray(providers) &&
              (Object.hasOwn(providers, item.name) ||
                Object.values(providers).some(
                  (provider) =>
                    provider &&
                    typeof provider === 'object' &&
                    !Array.isArray(provider) &&
                    'url' in provider &&
                    provider.url === item.url
                ))
            const isNodeSource =
              Array.isArray(proxies) &&
              proxies.some(
                (proxy) =>
                  proxy &&
                  typeof proxy === 'object' &&
                  !Array.isArray(proxy) &&
                  typeof proxy.name === 'string' &&
                  proxy.name.startsWith(nodePrefix)
              )
            return Boolean(isProviderSource || isNodeSource)
          })
          .map((item) => item.id)
      ),
    [items, localConfig]
  )
  const [showPluginImport, setShowPluginImport] = useState(false)
  const [pluginDropFile, setPluginDropFile] = useState<File | null>(null)
  const [pluginFileData, setPluginFileData] = useState<IPluginFilePayload | null>(null)
  // bump per .cpx drop -> remount modal so it loads the new file even when open
  const [pluginDropSeq, setPluginDropSeq] = useState(0)
  const sensors = useSensors(useSensor(PointerSensor))

  const handleImportMultiUrls = async (urls: string[]): Promise<void> => {
    setUpdating(true)
    const createdIds: string[] = []
    try {
      const rawProfiles: string[] = []
      for (const targetUrl of urls) {
        const added = await addProfileItemIpc({
          name: '',
          type: 'remote',
          url: targetUrl,
          useProxy
        })
        createdIds.push(added.id)
        const raw = await getProfileStr(added.id)
        if (raw) rawProfiles.push(raw)
      }
      const { yamlStr, proxyCount, dedupedCount } = mergeAndDedupProfiles(rawProfiles, {
        cleanNames: true
      })
      await addProfileItemIpc({
        name: `Merged Subscription (${urls.length})`,
        type: 'local',
        file: yamlStr
      })
      for (const tempId of createdIds) {
        await removeProfileItem(tempId)
      }
      mutateProfileConfig()
      toast.success(`Merged ${proxyCount} proxies (${dedupedCount} duplicates removed)`)
    } catch (e) {
      toast.error(String(e))
    } finally {
      setUpdating(false)
    }
  }

  const openExportModal = (): void => {
    setExportSelectedIds(items.map((item) => item.id))
    setExportModalOpen(true)
  }

  const toggleExportId = (id: string): void => {
    setExportSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleMergeAndExport = async (): Promise<void> => {
    const selectedItems = items.filter((item) => exportSelectedIds.includes(item.id))
    if (selectedItems.length === 0) return
    const fmt = EXPORT_FORMATS.find((f) => f.key === exportFormat) || EXPORT_FORMATS[0]
    setUpdating(true)
    try {
      const rawProfiles = await Promise.all(selectedItems.map((item) => getProfileStr(item.id)))
      const { yamlStr, proxyCount, dedupedCount } = mergeAndDedupProfiles(rawProfiles, {
        cleanNames: true
      })
      const output = fmt.target ? await convertSubStoreContent(yamlStr, fmt.target) : yamlStr
      const blob = new Blob([output], { type: fmt.mime })
      const objectUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = objectUrl
      link.download = `clash-neo-merged.${fmt.ext}`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(objectUrl)
      setExportModalOpen(false)
      toast.success(
        `Exported ${proxyCount} proxies from ${selectedItems.length} profiles as ${fmt.key} (${dedupedCount} duplicates removed)`
      )
    } catch (e) {
      toast.error(String(e))
    } finally {
      setUpdating(false)
    }
  }

  const pageRef = useRef<HTMLDivElement>(null)

  const onDragEnd = async (event: DragEndEvent): Promise<void> => {
    const { active, over } = event
    if (over) {
      if (active.id !== over.id) {
        const newOrder = sortedItems.slice()
        const activeIndex = newOrder.findIndex((item) => item.id === active.id)
        const overIndex = newOrder.findIndex((item) => item.id === over.id)
        const [movedItem] = newOrder.splice(activeIndex, 1)
        newOrder.splice(overIndex, 0, movedItem)
        setSortedItems(newOrder)
        await setProfileConfig({ current, items: newOrder })
      }
    }
  }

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
    const element = pageRef.current
    if (!element) return

    const handleDragOver = (e: DragEvent): void => {
      e.preventDefault()
      e.stopPropagation()
      setFileOver(true)
    }

    const handleDragLeave = (e: DragEvent): void => {
      e.preventDefault()
      e.stopPropagation()
      setFileOver(false)
    }

    const handleDrop = async (event: DragEvent): Promise<void> => {
      event.preventDefault()
      event.stopPropagation()
      if (event.dataTransfer?.files) {
        const file = event.dataTransfer.files[0]
        const name = file?.name.toLowerCase() ?? ''
        if (['.yml', '.yaml', '.json', '.txt'].some((extension) => name.endsWith(extension))) {
          try {
            const path = window.api.webUtils.getPathForFile(file)
            const content = await readTextFile(path)
            const item = {
              name: file.name,
              type: 'local' as const,
              file: content,
              sourcePath: path
            }
            setImportItem(item)
          } catch (e) {
            toast.error(String(e))
          }
        } else if (name.endsWith('.cpx')) {
          // .cpx -> plugin install modal (preview + confirm)
          setPluginFileData(null)
          setPluginDropFile(file)
          setPluginDropSeq((n) => n + 1)
          setShowPluginImport(true)
        } else if (file) {
          toast.warning(t('profiles.error.unsupportedFileType'))
        }
      }
      setFileOver(false)
    }

    element.addEventListener('dragover', handleDragOver)
    element.addEventListener('dragleave', handleDragLeave)
    element.addEventListener('drop', handleDrop)

    return (): void => {
      element.removeEventListener('dragover', handleDragOver)
      element.removeEventListener('dragleave', handleDragLeave)
      element.removeEventListener('drop', handleDrop)
    }
  }, [])

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    setSortedItems(items)
  }, [items])

  useEffect(() => {
    const state = location.state as { onboardingGuide?: boolean } | null
    if (state?.onboardingGuide) {
      setGuideDismissed(false)
    }
  }, [location.state])

  useEffect(() => {
    if (
      isReviewCurrentVersion() ||
      items.length > 0 ||
      Boolean(importItem) ||
      guideDismissed ||
      embedded
    ) {
      return
    }

    let disposed = false
    const guide = driver({
      showProgress: false,
      showButtons: ['close'],
      allowClose: true,
      overlayOpacity: 0.55,
      stagePadding: 6,
      onCloseClick: () => {
        setGuideDismissed(true)
        guide.destroy()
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
                  'Select URL import for a subscription link, or Open File for a local YAML/JSON config.',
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
                title: 'Import your first profile',
                description: 'Click + to add a subscription URL or open a local config file.',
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
  }, [items.length, importItem, addMenuOpen, guideDismissed, embedded])

  const toolbarHeader = (
    <div className="flex items-center gap-1.5 app-nodrag">
      {items.length > 0 && (
        <button
          type="button"
          disabled={updating}
          onClick={openExportModal}
          className="h-7 px-2 sm:px-2.5 text-xs font-medium rounded-[6px] border border-divider bg-content1 hover:bg-content2 text-foreground transition-colors disabled:opacity-50 shrink-0"
        >
          <span className="hidden sm:inline">Merge &amp; Export</span>
          <span className="sm:hidden">Export</span>
        </button>
      )}
      <button
        type="button"
        title={t('plugins.title')}
        aria-label={t('plugins.title')}
        onClick={() => {
          setPluginDropFile(null)
          setPluginFileData(null)
          setShowPluginImport(true)
        }}
        className="h-7 w-7 inline-flex items-center justify-center rounded-[6px] text-default-500 hover:text-foreground hover:bg-default-200/50 transition-colors"
      >
        <TbPuzzle className="text-base" />
      </button>
      <DropdownMenu open={addMenuOpen} onOpenChange={setAddMenuOpen}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Add source"
            className="new-profile h-7 w-7 inline-flex items-center justify-center rounded-[6px] bg-primary text-primary-foreground hover:bg-primary/90 transition-colors shrink-0"
          >
            <FaPlus className="text-xs" />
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
                useProxy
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
                  const item = {
                    name: fileName,
                    type: 'local' as const,
                    file: content,
                    sourcePath: files[0]
                  }
                  setImportItem(item)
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

  const currentView = isReviewCurrentVersion()
  const bodyContent = (
    <div
      className={
        currentView ? 'flex flex-col h-full w-full p-4 space-y-3' : 'flex flex-col h-full w-full'
      }
    >
      {embedded && (
        <div className="flex items-center justify-end px-4 py-2 border-b border-divider bg-background/50">
          {toolbarHeader}
        </div>
      )}
      {importItem && (
        <EditInfoModal
          mode="import"
          item={importItem as IProfileItem}
          addProfileItem={addProfileItem}
          onImportMultiUrls={handleImportMultiUrls}
          onClose={() => {
            setImportItem(null)
          }}
        />
      )}

      {showPluginImport && (
        <PluginInstallModal
          key={pluginDropSeq}
          initialFile={pluginDropFile ?? undefined}
          initialData={pluginFileData ?? undefined}
          onClose={() => {
            setShowPluginImport(false)
            setPluginDropFile(null)
            setPluginFileData(null)
            mutatePluginConfig()
          }}
        />
      )}
      {(pluginConfig?.items?.length ?? 0) > 0 && (
        <div
          className={
            currentView
              ? 'grid grid-cols-1 gap-3'
              : 'divide-y divide-divider/60 border-b border-divider/60'
          }
        >
          {pluginConfig?.items?.map((p) => (
            <PluginItem key={p.id} item={p} onChanged={mutatePluginConfig} />
          ))}
        </div>
      )}
      {!currentView && sortedItems.length === 0 && (
        <div
          data-review-target="onboarding-card"
          className="px-4 py-2.5 flex items-center justify-between gap-3 border-b border-divider/60 bg-content1/30 text-xs"
        >
          <span className="font-medium text-foreground shrink-0">
            Step 1: Import your first profile
          </span>
          <span className="text-muted-foreground truncate">
            Paste a subscription URL, drag a YAML/JSON file here, or click + to open a local file.
          </span>
        </div>
      )}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <div
          className={`${fileOver ? 'blur-sm' : ''} ${
            currentView
              ? 'grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-3'
              : 'divide-y divide-divider/60 border-b border-divider/60'
          }`}
        >
          <SortableContext
            items={sortedItems.map((item) => {
              return item.id
            })}
          >
            {sortedItems.map((item) => (
              <ProfileItem
                key={item.id}
                isCurrent={false}
                isSource={localSourceIds.has(item.id)}
                addProfileItem={addProfileItem}
                removeProfileItem={removeProfileItem}
                mutateProfileConfig={mutateProfileConfig}
                updateProfileItem={updateProfileItem}
                info={item}
                onPress={undefined}
              />
            ))}
          </SortableContext>
        </div>
      </DndContext>
      <Modal isOpen={exportModalOpen} onOpenChange={setExportModalOpen} size="md">
        <ModalContent>
          <ModalHeader>Merge & Export</ModalHeader>
          <ModalBody className="gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-default-500">
                Profiles ({exportSelectedIds.length}/{items.length})
              </span>
              <Button
                size="sm"
                variant="light"
                onPress={() =>
                  setExportSelectedIds(
                    exportSelectedIds.length === items.length ? [] : items.map((item) => item.id)
                  )
                }
              >
                {exportSelectedIds.length === items.length ? 'Clear' : 'Select all'}
              </Button>
            </div>
            <div className="flex flex-col gap-1.5 max-h-56 overflow-y-auto pr-1">
              {items.map((item) => (
                <Checkbox
                  key={item.id}
                  size="sm"
                  isSelected={exportSelectedIds.includes(item.id)}
                  onValueChange={() => toggleExportId(item.id)}
                >
                  <span className="text-sm">{item.name || item.id}</span>
                </Checkbox>
              ))}
            </div>
            <Select
              label="Format"
              size="sm"
              selectedKeys={[exportFormat]}
              onSelectionChange={(keys) => {
                const next = Array.from(keys)[0]
                if (next) setExportFormat(String(next))
              }}
            >
              {EXPORT_FORMATS.map((fmt) => (
                <SelectItem key={fmt.key}>{fmt.label}</SelectItem>
              ))}
            </Select>
          </ModalBody>
          <ModalFooter>
            <Button size="sm" variant="light" onPress={() => setExportModalOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              color="primary"
              isLoading={updating}
              isDisabled={exportSelectedIds.length === 0}
              onPress={handleMergeAndExport}
            >
              Export ({exportSelectedIds.length})
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  )

  if (embedded) {
    return bodyContent
  }

  return (
    <BasePage
      ref={pageRef}
      title={<PageTitleHelp kind="sources" title={t('sources.title')} />}
      header={toolbarHeader}
    >
      {bodyContent}
    </BasePage>
  )
}

export default Profiles
