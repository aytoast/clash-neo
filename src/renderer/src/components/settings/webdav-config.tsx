import React, { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from '@renderer/components/base/toast'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select'
import { Switch } from '@heroui/react'
import { listWebdavBackups, webdavBackup, reinitWebdavBackupScheduler } from '@renderer/utils/ipc'
import debounce from '@renderer/utils/debounce'
import InlineSpinner from '@renderer/components/base/inline-spinner'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import { useTranslation } from 'react-i18next'
import { isValidCron } from 'cron-validator'
import SettingItem from '../base/base-setting-item'
import SettingCard from '../base/base-setting-card'
import WebdavRestoreModal from './webdav-restore-modal'

const WebdavConfig: React.FC = () => {
  const { t } = useTranslation()
  const { appConfig, patchAppConfig } = useAppConfig()
  const {
    webdavUrl,
    webdavUsername,
    webdavPassword,
    webdavDir = 'clash-neo',
    webdavMaxBackups = 0,
    webdavBackupCron,
    webdavIgnoreCert = false
  } = appConfig || {}
  const [backuping, setBackuping] = useState(false)
  const [restoring, setRestoring] = useState(false)
  const [filenames, setFilenames] = useState<string[]>([])
  const [restoreOpen, setRestoreOpen] = useState(false)

  const [webdav, setWebdav] = useState({
    webdavUrl,
    webdavUsername,
    webdavPassword,
    webdavDir,
    webdavMaxBackups,
    webdavBackupCron,
    webdavIgnoreCert
  })
  const patchAppConfigRef = useRef(patchAppConfig)
  patchAppConfigRef.current = patchAppConfig
  const setWebdavDebounce = useMemo(
    () =>
      debounce(
        ({
          webdavUrl,
          webdavUsername,
          webdavPassword,
          webdavDir,
          webdavMaxBackups
        }: typeof webdav) => {
          patchAppConfigRef.current({
            webdavUrl,
            webdavUsername,
            webdavPassword,
            webdavDir,
            webdavMaxBackups
          })
        },
        500
      ),
    []
  )
  useEffect(() => () => setWebdavDebounce.cancel(), [setWebdavDebounce])

  const handleBackup = async (): Promise<void> => {
    setBackuping(true)
    try {
      await webdavBackup()
      new window.Notification(t('webdav.notification.backupSuccess.title'), {
        body: t('webdav.notification.backupSuccess.body')
      })
    } catch (e) {
      toast.error(String(e))
    } finally {
      setBackuping(false)
    }
  }

  const handleRestore = async (): Promise<void> => {
    try {
      setRestoring(true)
      const filenames = await listWebdavBackups()
      setFilenames(filenames)
      setRestoreOpen(true)
    } catch (e) {
      toast.error(t('common.error.getBackupListFailed', { error: e }))
    } finally {
      setRestoring(false)
    }
  }
  return (
    <>
      {restoreOpen && (
        <WebdavRestoreModal filenames={filenames} onClose={() => setRestoreOpen(false)} />
      )}
      <SettingCard title={t('webdav.title')}>
        <SettingItem title={t('webdav.url')} divider>
          <Input
            className="w-[155px] max-w-full"
            value={webdav.webdavUrl ?? ''}
            onChange={(e) => {
              const v = e.target.value
              setWebdav({ ...webdav, webdavUrl: v })
              setWebdavDebounce({ ...webdav, webdavUrl: v })
            }}
          />
        </SettingItem>
        <SettingItem title={t('webdav.dir')} divider>
          <Input
            className="w-[155px] max-w-full"
            value={webdav.webdavDir ?? ''}
            onChange={(e) => {
              const v = e.target.value
              setWebdav({ ...webdav, webdavDir: v })
              setWebdavDebounce({ ...webdav, webdavDir: v })
            }}
          />
        </SettingItem>
        <SettingItem title={t('webdav.username')} divider>
          <Input
            className="w-[155px] max-w-full"
            value={webdav.webdavUsername ?? ''}
            onChange={(e) => {
              const v = e.target.value
              setWebdav({ ...webdav, webdavUsername: v })
              setWebdavDebounce({ ...webdav, webdavUsername: v })
            }}
          />
        </SettingItem>
        <SettingItem title={t('webdav.password')} divider>
          <Input
            className="w-[155px] max-w-full"
            type="password"
            value={webdav.webdavPassword ?? ''}
            onChange={(e) => {
              const v = e.target.value
              setWebdav({ ...webdav, webdavPassword: v })
              setWebdavDebounce({ ...webdav, webdavPassword: v })
            }}
          />
        </SettingItem>
        <SettingItem title={t('webdav.maxBackups')} divider>
          <Select
            value={webdav.webdavMaxBackups.toString()}
            onValueChange={(raw) => {
              const value = Number.parseInt(raw, 10)
              setWebdav({ ...webdav, webdavMaxBackups: value })
              setWebdavDebounce({ ...webdav, webdavMaxBackups: value })
            }}
          >
            <SelectTrigger className="w-37.5" aria-label={t('webdav.maxBackups')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="0">{t('webdav.noLimit')}</SelectItem>
              <SelectItem value="1">1</SelectItem>
              <SelectItem value="3">3</SelectItem>
              <SelectItem value="5">5</SelectItem>
              <SelectItem value="10">10</SelectItem>
              <SelectItem value="15">15</SelectItem>
              <SelectItem value="20">20</SelectItem>
            </SelectContent>
          </Select>
        </SettingItem>
        <SettingItem title={t('webdav.ignoreCert')} divider>
          <Switch
            size="sm"
            isSelected={webdav.webdavIgnoreCert}
            onValueChange={(v) => {
              setWebdav({ ...webdav, webdavIgnoreCert: v })
              patchAppConfig({ webdavIgnoreCert: v })
            }}
          />
        </SettingItem>
        <SettingItem title={t('webdav.backup.cron.title')} divider>
          <div className="flex items-center gap-2">
            {webdavBackupCron !== webdav.webdavBackupCron && (
              <Button
                size="sm"
                onClick={async () => {
                  if (!webdav.webdavBackupCron || isValidCron(webdav.webdavBackupCron)) {
                    try {
                      await patchAppConfig({ webdavBackupCron: webdav.webdavBackupCron })
                      // 立即重新初始化调度器
                      await reinitWebdavBackupScheduler()
                      new Notification(t('webdav.notification.cronUpdated'))
                    } catch (error) {
                      console.error('Failed to update cron schedule:', error)
                      new Notification(t('webdav.notification.cronUpdateFailed'))
                    }
                  } else {
                    toast.warning(t('common.error.invalidCron'))
                  }
                }}
              >
                {t('common.confirm')}
              </Button>
            )}
            <Input
              className="w-[155px] max-w-full"
              value={webdav.webdavBackupCron ?? ''}
              placeholder={t('webdav.backup.cron.placeholder')}
              onChange={(e) => {
                setWebdav({ ...webdav, webdavBackupCron: e.target.value })
              }}
            />
          </div>
        </SettingItem>
        <div className="flex gap-2 pt-2">
          <Button
            variant="secondary"
            size="sm"
            className="flex-1"
            disabled={backuping}
            aria-busy={backuping}
            onClick={handleBackup}
          >
            {backuping && <InlineSpinner className="size-3" />}
            {t('webdav.backup')}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className="flex-1"
            disabled={restoring}
            aria-busy={restoring}
            onClick={handleRestore}
          >
            {restoring && <InlineSpinner className="size-3" />}
            {t('webdav.restore.title')}
          </Button>
        </div>
      </SettingCard>
    </>
  )
}

export default WebdavConfig
