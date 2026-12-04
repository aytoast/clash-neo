import {
  mihomoRuleProviders,
  getRuntimeConfig,
  getLocalRulesEditor,
  saveLocalRuleProvider
} from '@renderer/utils/ipc'
import { getHash } from '@renderer/utils/hash'
import React, { Fragment, useEffect, useMemo, useState } from 'react'
import useSWR from 'swr'
import { Spinner } from '@heroui/react'
import { Badge } from '@renderer/components/ui/badge'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { Tooltip, TooltipContent, TooltipTrigger } from '@renderer/components/ui/tooltip'
import { CgLoadbarDoc } from 'react-icons/cg'
import { LuX } from 'react-icons/lu'
import { MdEdit, MdEditDocument } from 'react-icons/md'
import dayjs from '@renderer/utils/dayjs'
import { useTranslation } from 'react-i18next'
import { includesIgnoreCase } from '@renderer/utils/includes'
import { useActiveProfile } from '@renderer/hooks/use-active-profile'
import { FaPlus } from 'react-icons/fa6'
import SettingItem from '../base/base-setting-item'
import SettingCard from '../base/base-setting-card'
import type { LocalRuleEditor } from '../../../../shared/local-config'
import DeleteResourceButton from '../local/delete-resource-button'
import Viewer from './viewer'
import RuleProviderEditorModal from './rule-provider-editor-modal'

const RuleProvider: React.FC<{ editing?: boolean }> = (props) => {
  const { t } = useTranslation()
  const { isLocalActive } = useActiveProfile()
  const editing = !!props.editing && isLocalActive
  const {
    data: editorData,
    error: editorError,
    mutate: refreshEditor
  } = useSWR(editing ? 'getLocalRulesEditor' : null, getLocalRulesEditor)
  const [filter, setFilter] = useState('')
  const [editor, setEditor] = useState<{ name?: string; data: LocalRuleEditor }>()
  useEffect(() => {
    if (!editing) setEditor(undefined)
  }, [editing])
  const [showDetails, setShowDetails] = useState({
    show: false,
    path: '',
    type: '',
    title: '',
    format: '',
    privderType: '',
    behavior: ''
  })
  useEffect(() => {
    if (showDetails.title) {
      const fetchProviderPath = async (name: string): Promise<void> => {
        try {
          const providers = await getRuntimeConfig()
          const provider = providers['rule-providers'][name]
          if (provider) {
            setShowDetails((prev) => ({
              ...prev,
              show: true,
              path: provider?.path || `rules/${getHash(provider?.url)}`,
              behavior: provider?.behavior || 'domain'
            }))
          }
        } catch {
          setShowDetails((prev) => ({ ...prev, path: '', behavior: '' }))
        }
      }
      fetchProviderPath(showDetails.title)
    }
  }, [showDetails.title])

  const { data, mutate } = useSWR('mihomoRuleProviders', mihomoRuleProviders)
  useEffect(() => {
    return window.electron.ipcRenderer.on('localConfigUpdated', () => {
      void mutate()
      if (editing) void refreshEditor()
    })
  }, [editing, mutate, refreshEditor])
  const allProviders = useMemo(() => {
    if (editing)
      return Object.entries(editorData?.ruleProviders || {}).map(
        ([name, value]): IMihomoRuleProvider => ({
          name,
          type: 'Rule',
          behavior: String(value.behavior || 'domain'),
          format: String(value.format || 'yaml'),
          ruleCount:
            data?.providers?.[name]?.ruleCount ||
            (Array.isArray(value.payload) ? value.payload.length : 0),
          updatedAt: data?.providers?.[name]?.updatedAt || '',
          vehicleType: value.type === 'http' ? 'HTTP' : value.type === 'file' ? 'File' : 'Inline'
        })
      )
    if (!data || !data.providers) return []
    return Object.values(data.providers).sort((a, b) => {
      if (a.vehicleType === 'File' && b.vehicleType !== 'File') {
        return -1
      }
      if (a.vehicleType !== 'File' && b.vehicleType === 'File') {
        return 1
      }
      return 0
    })
  }, [data, editing, editorData])
  const providers = useMemo(() => {
    return allProviders.filter((p) => !filter || includesIgnoreCase(p.name, filter))
  }, [allProviders, filter])
  const view = (provider: IMihomoRuleProvider): void => {
    const current = data?.providers?.[provider.name] || provider
    setShowDetails({
      show: false,
      privderType: 'rule-providers',
      path: provider.name,
      type: current.vehicleType,
      title: provider.name,
      format: current.format,
      behavior: current.behavior || 'domain'
    })
  }

  if (!allProviders.length && !isLocalActive) {
    return null
  }

  const headerActions = (
    <div className="flex min-w-0 items-center gap-2">
      <div className="relative w-28 sm:w-40">
        <Input
          value={filter}
          placeholder={t('resources.ruleProviders.filter')}
          onChange={(e) => setFilter(e.target.value)}
          className={filter ? 'pr-7' : undefined}
        />
        {filter && (
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Clear filter"
            className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            onClick={() => setFilter('')}
          >
            <LuX className="size-3" />
          </Button>
        )}
      </div>
    </div>
  )

  return (
    <SettingCard title={t('resources.ruleProviders.title')} actions={headerActions}>
      {editing && editor && (
        <RuleProviderEditorModal
          name={editor.name}
          data={editor.data}
          onClose={() => setEditor(undefined)}
          onSaved={() => {
            void refreshEditor()
            void mutate()
          }}
        />
      )}
      {showDetails.show && (
        <Viewer
          path={showDetails.path}
          type={showDetails.type}
          title={showDetails.title}
          format={showDetails.format}
          privderType={showDetails.privderType}
          behavior={showDetails.behavior}
          onClose={() =>
            setShowDetails({
              show: false,
              path: '',
              type: '',
              title: '',
              format: '',
              privderType: '',
              behavior: ''
            })
          }
        />
      )}
      {editing && !editorData && !editorError && (
        <div className="flex justify-center p-4" aria-label="Loading rule providers">
          <Spinner size="sm" />
        </div>
      )}
      {editing && editorError && (
        <div role="alert" className="py-3 text-sm text-destructive">
          {String(editorError)}
        </div>
      )}
      {editing ? (
        <>
          {providers.map((provider) => (
            <div
              key={provider.name}
              className="flex min-w-0 items-center gap-2 border-b border-border py-3"
            >
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                onClick={() => editorData && setEditor({ name: provider.name, data: editorData })}
              >
                <div className="truncate text-sm font-medium">{provider.name}</div>
                <div className="mt-1 truncate text-xs text-muted-foreground">
                  {provider.vehicleType} · {provider.behavior} · {provider.format} ·{' '}
                  {provider.ruleCount}
                </div>
              </button>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`${t('common.edit')} ${provider.name}`}
                    onClick={() =>
                      editorData && setEditor({ name: provider.name, data: editorData })
                    }
                  >
                    <MdEdit className="size-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t('common.edit')}</TooltipContent>
              </Tooltip>
              <DeleteResourceButton
                label={`规则集 ${provider.name}`}
                disabled={!editorData}
                onDelete={async () => {
                  if (!editorData) return
                  await saveLocalRuleProvider(
                    provider.name,
                    provider.name,
                    null,
                    editorData.ruleProviders[provider.name]
                  )
                  await refreshEditor()
                  await mutate()
                }}
              />
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`${t('common.viewer.view')} ${provider.name}`}
                    disabled={!data?.providers?.[provider.name]}
                    onClick={() => view(provider)}
                  >
                    <CgLoadbarDoc className="size-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t('common.viewer.view')}</TooltipContent>
              </Tooltip>
            </div>
          ))}
          <Button
            variant="ghost"
            className="mt-2 h-14 w-full text-muted-foreground"
            disabled={!editorData || !!editorError}
            onClick={() => editorData && setEditor({ data: editorData })}
          >
            <FaPlus className="size-3.5" />
            添加规则集
          </Button>
        </>
      ) : providers.length ? (
        providers.map((provider, index) => {
          const viewOrEditLabel =
            provider.vehicleType === 'File' ? t('common.editor.edit') : t('common.viewer.view')
          return (
            <Fragment key={provider.name}>
              <SettingItem
                title={provider.name}
                actions={<Badge variant="muted">{provider.ruleCount}</Badge>}
              >
                <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <span>{dayjs(provider.updatedAt).fromNow()}</span>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={viewOrEditLabel}
                        onClick={() => {
                          view(provider)
                        }}
                      >
                        {provider.vehicleType === 'File' ? (
                          <MdEditDocument className="size-4" />
                        ) : (
                          <CgLoadbarDoc className="size-4" />
                        )}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>{viewOrEditLabel}</TooltipContent>
                  </Tooltip>
                </div>
              </SettingItem>
              <SettingItem
                title={<div className="text-muted-foreground">{provider.format}</div>}
                divider={index !== providers.length - 1}
              >
                <div className="h-8 leading-8 text-muted-foreground">
                  {provider.vehicleType}::{provider.behavior}
                </div>
              </SettingItem>
            </Fragment>
          )
        })
      ) : (
        <div className="py-6 text-center text-sm text-muted-foreground">{t('traffic.noData')}</div>
      )}
    </SettingCard>
  )
}

export default RuleProvider
