import React, { useState } from 'react'
import { Switch } from '@heroui/react'
import { useTranslation } from 'react-i18next'
import { Button } from '@renderer/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@renderer/components/ui/dialog'
import { Input } from '@renderer/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@renderer/components/ui/tabs'
import InlineSpinner from '@renderer/components/base/inline-spinner'
import { toast } from '@renderer/components/base/toast'
import { useControledMihomoConfig } from '@renderer/hooks/use-controled-mihomo-config'
import { mihomoUpgradeGeo } from '@renderer/utils/ipc'
import { GEO_SOURCE_DEFS, type GeoSourceKey } from '@renderer/utils/sources'

interface EditGeoSourceModalProps {
  kind: GeoSourceKey
  onClose: () => void
}

const EditGeoSourceModal: React.FC<EditGeoSourceModalProps> = ({ kind, onClose }) => {
  const { t, i18n } = useTranslation()
  const zh = i18n.language.startsWith('zh')
  const { controledMihomoConfig, patchControledMihomoConfig } = useControledMihomoConfig()
  const def = GEO_SOURCE_DEFS.find((d) => d.key === kind) ?? GEO_SOURCE_DEFS[0]
  const currentUrls = controledMihomoConfig?.['geox-url'] ?? {}
  const initialUrl = currentUrls[kind] ?? def.defaultUrl
  const initialMode = controledMihomoConfig?.['geodata-mode'] ?? false
  const initialAutoUpdate = controledMihomoConfig?.['geo-auto-update'] ?? false
  const initialInterval = controledMihomoConfig?.['geo-update-interval'] ?? 24
  const [url, setUrl] = useState(initialUrl)
  const [geoMode, setGeoMode] = useState(initialMode)
  const [autoUpdate, setAutoUpdate] = useState(initialAutoUpdate)
  const [updateInterval, setUpdateInterval] = useState(String(initialInterval))
  const [saving, setSaving] = useState(false)
  const [updating, setUpdating] = useState(false)

  const handleSave = async (): Promise<void> => {
    if (saving) return
    const trimmedUrl = url.trim()
    if (!trimmedUrl) {
      toast.error(t('profiles.editInfo.urlRequired', 'Source URL is required'))
      return
    }
    const parsedInterval = Number(updateInterval)
    if (autoUpdate && (!Number.isSafeInteger(parsedInterval) || parsedInterval < 1)) {
      toast.error(zh ? '更新间隔至少为 1 小时' : 'Enter a whole number of hours, at least 1.')
      return
    }
    setSaving(true)
    try {
      const changes: Partial<IMihomoConfig> = {}
      if (trimmedUrl !== initialUrl) changes['geox-url'] = { ...currentUrls, [kind]: trimmedUrl }
      if (geoMode !== initialMode) changes['geodata-mode'] = geoMode
      if (autoUpdate !== initialAutoUpdate) changes['geo-auto-update'] = autoUpdate
      if (autoUpdate && parsedInterval !== initialInterval)
        changes['geo-update-interval'] = parsedInterval
      if (Object.keys(changes).length > 0) {
        await patchControledMihomoConfig(changes, { throwOnError: true })
        toast.success(zh ? '数据库设置已保存' : 'Database settings saved')
      }
      onClose()
    } catch (e) {
      toast.error(String(e))
    } finally {
      setSaving(false)
    }
  }

  const handleUpdateNow = async (): Promise<void> => {
    if (updating) return
    setUpdating(true)
    try {
      await mihomoUpgradeGeo()
      toast.success(t('resources.geoData.updateSuccess', 'GeoData updated'))
    } catch (e) {
      toast.error(String(e))
    } finally {
      setUpdating(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md gap-3">
        <DialogHeader>
          <DialogTitle>
            {zh ? '数据库' : 'Databases'} · {def.label}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3 border-t border-divider/60 pt-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-muted-foreground">
                {t('profiles.editInfo.url', 'URL')}
              </label>
              {url.trim() !== def.defaultUrl && (
                <button
                  type="button"
                  onClick={() => setUrl(def.defaultUrl)}
                  className="text-2xs text-primary hover:underline"
                >
                  {t('common.reset', 'Reset')}
                </button>
              )}
            </div>
            <Input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder={def.defaultUrl}
              className="font-mono text-xs"
            />
          </div>

          <p className="border-t border-divider/60 pt-3 text-xs font-medium">
            {zh ? '数据库共用设置' : 'Shared database settings'}
          </p>
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-muted-foreground">
              {zh ? 'IP 地区数据库' : 'IP region database'}
            </span>
            <Tabs value={geoMode ? 'dat' : 'db'} onValueChange={(v) => setGeoMode(v === 'dat')}>
              <TabsList>
                <TabsTrigger value="db">MMDB</TabsTrigger>
                <TabsTrigger value="dat">DAT</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-muted-foreground">
              {t('resources.geoData.autoUpdate', 'Auto Update')}
            </span>
            <Switch size="sm" isSelected={autoUpdate} onValueChange={setAutoUpdate} />
          </div>

          {autoUpdate && (
            <div className="flex items-center justify-between gap-3">
              <label className="text-xs font-medium text-muted-foreground">
                {t('resources.geoData.updateInterval', 'Update Interval (hours)')}
              </label>
              <Input
                type="number"
                min={1}
                value={updateInterval}
                onChange={(e) => setUpdateInterval(e.target.value)}
                className="w-24 font-mono text-xs text-right"
              />
            </div>
          )}
        </div>

        <DialogFooter className="border-t border-divider/60 pt-3 sm:justify-between">
          <Button
            size="sm"
            variant="outline"
            disabled={updating || saving}
            aria-busy={updating}
            onClick={() => void handleUpdateNow()}
          >
            {updating && <InlineSpinner className="size-3" />}
            {zh ? '更新数据库' : 'Update databases'}
          </Button>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={onClose}>
              {t('common.cancel', 'Cancel')}
            </Button>
            <Button
              size="sm"
              disabled={saving || updating}
              aria-busy={saving}
              onClick={() => void handleSave()}
            >
              {saving && <InlineSpinner className="size-3" />}
              {t('common.save', 'Save')}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default EditGeoSourceModal
