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

const DEFAULT_GEOX_URLS: Record<GeoSourceKey, string> = {
  geoip: GEO_SOURCE_DEFS[0].defaultUrl,
  geosite: GEO_SOURCE_DEFS[1].defaultUrl,
  mmdb: GEO_SOURCE_DEFS[2].defaultUrl,
  asn: GEO_SOURCE_DEFS[3].defaultUrl
}

interface EditGeoSourceModalProps {
  kind: GeoSourceKey
  onClose: () => void
}

const EditGeoSourceModal: React.FC<EditGeoSourceModalProps> = ({ kind, onClose }) => {
  const { t } = useTranslation()
  const { controledMihomoConfig, patchControledMihomoConfig } = useControledMihomoConfig()
  const def = GEO_SOURCE_DEFS.find((d) => d.key === kind) ?? GEO_SOURCE_DEFS[0]
  const currentUrls = {
    ...DEFAULT_GEOX_URLS,
    ...(controledMihomoConfig?.['geox-url'] ?? {})
  }

  const [url, setUrl] = useState(currentUrls[kind] ?? def.defaultUrl)
  const [geoMode, setGeoMode] = useState(controledMihomoConfig?.['geodata-mode'] ?? true)
  const [autoUpdate, setAutoUpdate] = useState(controledMihomoConfig?.['geo-auto-update'] ?? true)
  const [updateInterval, setUpdateInterval] = useState(
    String(controledMihomoConfig?.['geo-update-interval'] ?? 24)
  )
  const [saving, setSaving] = useState(false)
  const [updating, setUpdating] = useState(false)

  const handleSave = async (): Promise<void> => {
    if (saving) return
    const trimmedUrl = url.trim()
    if (!trimmedUrl) {
      toast.error(t('profiles.editInfo.urlRequired', 'Source URL is required'))
      return
    }
    const parsedInterval = Number.parseInt(updateInterval, 10)
    setSaving(true)
    try {
      await patchControledMihomoConfig({
        'geox-url': { ...currentUrls, [kind]: trimmedUrl },
        'geodata-mode': geoMode,
        'geo-auto-update': autoUpdate,
        ...(!Number.isNaN(parsedInterval) && parsedInterval > 0
          ? { 'geo-update-interval': parsedInterval }
          : {})
      })
      toast.success(`${def.label} updated`)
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
            {t('profiles.editInfo.title', 'Edit Info')} · {def.label}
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

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-muted-foreground">
              {t('resources.geoData.mode', 'Format')}
            </span>
            <Tabs value={geoMode ? 'dat' : 'db'} onValueChange={(v) => setGeoMode(v === 'dat')}>
              <TabsList>
                <TabsTrigger value="db">db</TabsTrigger>
                <TabsTrigger value="dat">dat</TabsTrigger>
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
            {t('common.update', 'Update')}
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
