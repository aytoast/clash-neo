import { mihomoProxyProviders, getRuntimeConfig } from '@renderer/utils/ipc'
import { Fragment, useEffect, useMemo, useState } from 'react'
import useSWR from 'swr'
import { Badge } from '@renderer/components/ui/badge'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { Tooltip, TooltipContent, TooltipTrigger } from '@renderer/components/ui/tooltip'
import { CgLoadbarDoc } from 'react-icons/cg'
import { LuX } from 'react-icons/lu'
import { MdEditDocument, MdQrCode2 } from 'react-icons/md'
import dayjs from '@renderer/utils/dayjs'
import { calcTraffic } from '@renderer/utils/calc'
import { getHash } from '@renderer/utils/hash'
import { useTranslation } from 'react-i18next'
import { useActiveProfile } from '@renderer/hooks/use-active-profile'
import { includesIgnoreCase } from '@renderer/utils/includes'
import { FaPlus } from 'react-icons/fa6'
import ProviderModal from '../local/provider-modal'
import SettingItem from '../base/base-setting-item'
import SettingCard from '../base/base-setting-card'
import QrCodeModal from '../profiles/qr-code-modal'
import Viewer from './viewer'
/* eslint-disable react/prop-types */
const ProxyProvider: React.FC<{ editing?: boolean }> = ({ editing: editingProp }) => {
  const { t } = useTranslation()
  const { isLocalActive: localMode } = useActiveProfile()
  const editing = !!editingProp && localMode
  const [showDetails, setShowDetails] = useState({
    show: false,
    path: '',
    type: '',
    title: '',
    privderType: ''
  })
  const [qrCode, setQrCode] = useState<{ name: string; url: string } | null>(null)
  const [editorName, setEditorName] = useState<string | undefined>()
  const [editorOpen, setEditorOpen] = useState(false)
  useEffect(() => {
    if (!editing) {
      setEditorOpen(false)
      setEditorName(undefined)
    }
  }, [editing])
  useEffect(() => {
    if (showDetails.title) {
      const fetchProviderPath = async (name: string): Promise<void> => {
        try {
          const providers = await getRuntimeConfig()
          const provider = providers['proxy-providers'][name]
          if (provider) {
            setShowDetails((prev) => ({
              ...prev,
              show: true,
              path: provider?.path || `proxies/${getHash(provider?.url)}`
            }))
          }
        } catch {
          setShowDetails((prev) => ({ ...prev, path: '' }))
        }
      }
      fetchProviderPath(showDetails.title)
    }
  }, [showDetails.title])

  const { data, mutate } = useSWR('mihomoProxyProviders', mihomoProxyProviders)
  const [filter, setFilter] = useState('')
  const providers = useMemo(() => {
    if (!data || !data.providers) return []
    return Object.values(data.providers)
      .filter((provider) => provider.vehicleType !== 'Compatible')
      .sort((a, b) => {
        const order = { File: 1, Inline: 2, HTTP: 3 }
        return (order[a.vehicleType] || 4) - (order[b.vehicleType] || 4)
      })
  }, [data])
  const filteredProviders = useMemo(
    () => providers.filter((provider) => !filter || includesIgnoreCase(provider.name, filter)),
    [filter, providers]
  )

  if (!providers.length && !localMode) {
    return null
  }

  const onShowQrCode = async (name: string): Promise<void> => {
    try {
      const config = await getRuntimeConfig()
      const provider = config?.['proxy-providers']?.[name]
      if (provider?.url) {
        setQrCode({ name, url: provider.url })
      }
    } catch {
      // Ignore providers that are no longer present in the runtime config.
    }
  }

  const headerActions = (
    <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
      <div className="relative w-28 sm:w-40">
        <Input
          value={filter}
          placeholder={t('resources.proxyProviders.filter')}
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
      {editing && (
        <>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setEditorName(undefined)
              setEditorOpen(true)
            }}
          >
            <FaPlus className="size-3" />
            {t('common.add', 'Add')}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={!filteredProviders.length}
            onClick={() => {
              setEditorName(filteredProviders[0]?.name)
              setEditorOpen(true)
            }}
          >
            <MdEditDocument className="size-3.5" />
            {t('common.edit')}
          </Button>
        </>
      )}
    </div>
  )

  return (
    <SettingCard title={t('resources.proxyProviders.title')} actions={headerActions}>
      {editorOpen && (
        <ProviderModal
          kind="proxy-providers"
          name={editorName}
          onClose={() => setEditorOpen(false)}
          onSaved={() => mutate()}
        />
      )}
      {qrCode && (
        <QrCodeModal title={qrCode.name} url={qrCode.url} onClose={() => setQrCode(null)} />
      )}
      {showDetails.show && (
        <Viewer
          path={showDetails.path}
          type={showDetails.type}
          title={showDetails.title}
          privderType={showDetails.privderType}
          onClose={() =>
            setShowDetails({ show: false, path: '', type: '', title: '', privderType: '' })
          }
        />
      )}
      {filteredProviders.map((provider) => {
        const index = providers.indexOf(provider)
        const viewOrEditLabel =
          provider.vehicleType === 'File' ? t('common.editor.edit') : t('common.viewer.view')
        return (
          <Fragment key={provider.name}>
            <SettingItem
              title={provider.name}
              actions={<Badge variant="muted">{provider.proxies?.length || 0}</Badge>}
              divider={!provider.subscriptionInfo && index !== providers.length - 1}
            >
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <span>{dayjs(provider.updatedAt).fromNow()}</span>
                {provider.vehicleType === 'HTTP' && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={t('profiles.qrCode.show')}
                        onClick={() => onShowQrCode(provider.name)}
                      >
                        <MdQrCode2 className="size-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>{t('profiles.qrCode.show')}</TooltipContent>
                  </Tooltip>
                )}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={viewOrEditLabel}
                      onClick={() => {
                        if (editing) {
                          setEditorName(provider.name)
                          setEditorOpen(true)
                        } else {
                          setShowDetails({
                            show: false,
                            privderType: 'proxy-providers',
                            path: provider.name,
                            type: provider.vehicleType,
                            title: provider.name
                          })
                        }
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
            {!localMode && provider.subscriptionInfo && (
              <SettingItem
                divider={index !== providers.length - 1}
                title={
                  <div className="text-muted-foreground">
                    {`${calcTraffic(
                      provider.subscriptionInfo.Upload + provider.subscriptionInfo.Download
                    )} / ${calcTraffic(provider.subscriptionInfo.Total)}`}
                  </div>
                }
              >
                <div className="h-8 leading-8 text-muted-foreground">
                  {provider.subscriptionInfo.Expire
                    ? new Date(provider.subscriptionInfo.Expire * 1000).toLocaleDateString()
                    : t('profiles.neverExpire')}
                </div>
              </SettingItem>
            )}
          </Fragment>
        )
      })}
      {!filteredProviders.length && (
        <div className="py-6 text-center text-sm text-muted-foreground">{t('traffic.noData')}</div>
      )}
    </SettingCard>
  )
}

export default ProxyProvider
