import React, { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from '@renderer/components/base/toast'
import { Button, Input, Select, SelectItem, Switch, Tab, Tabs, useDisclosure } from '@heroui/react'
import { SimpleTooltip } from '@renderer/components/ui/tooltip'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import debounce from '@renderer/utils/debounce'
import {
  exportGistAgeSecretKey,
  exportLocalBackup,
  generateGistAgeKeyPair,
  getGistUrl,
  importLocalBackup,
  listWebdavBackups,
  reinitWebdavBackupScheduler,
  restartCore,
  webdavBackup
} from '@renderer/utils/ipc'
import { BiCopy, BiDownload, BiKey } from 'react-icons/bi'
import { IoIosHelpCircle } from 'react-icons/io'
import { useTranslation } from 'react-i18next'
import { isValidCron } from 'cron-validator'
import SettingItem from '../base/base-setting-item'
import SettingCard from '../base/base-setting-card'
import BaseConfirmModal from '../base/base-confirm-modal'
import WebdavRestoreModal from '../settings/webdav-restore-modal'

type BackupTab = 'local' | 'webdav' | 'gist'

const BackupSyncConfig: React.FC = () => {
  const { t } = useTranslation()
  const { appConfig, patchAppConfig } = useAppConfig()
  const [activeTab, setActiveTab] = useState<BackupTab>('local')

  // Local backup state
  const { isOpen, onOpen, onClose } = useDisclosure()
  const [importing, setImporting] = useState(false)
  const [exporting, setExporting] = useState(false)

  // WebDAV state
  const {
    webdavUrl,
    webdavUsername,
    webdavPassword,
    webdavDir = 'clash-party',
    webdavMaxBackups = 0,
    webdavBackupCron,
    webdavIgnoreCert = false,
    githubToken = '',
    gistAgeEncrypt = false,
    gistAgeRecipient = '',
    gistAgeSecretKey = ''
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
          webdavMaxBackups,
          webdavBackupCron
        }: typeof webdav) => {
          patchAppConfigRef.current({
            webdavUrl,
            webdavUsername,
            webdavPassword,
            webdavDir,
            webdavMaxBackups,
            webdavBackupCron
          })
        },
        500
      ),
    []
  )
  useEffect(() => () => setWebdavDebounce.cancel(), [setWebdavDebounce])

  // Gist state
  const [isGeneratingGistAgeKey, setIsGeneratingGistAgeKey] = useState(false)
  const [isExportingGistAgeKey, setIsExportingGistAgeKey] = useState(false)

  const handleExport = async (): Promise<void> => {
    setExporting(true)
    try {
      const success = await exportLocalBackup()
      if (success) {
        new window.Notification(t('localBackup.notification.exportSuccess.title'), {
          body: t('localBackup.notification.exportSuccess.body')
        })
      }
    } catch (e) {
      toast.error(String(e))
    } finally {
      setExporting(false)
    }
  }

  const handleImport = async (): Promise<void> => {
    onClose()
    setImporting(true)
    try {
      const success = await importLocalBackup()
      if (success) {
        window.electron.ipcRenderer.send('updateAppConfig')
        window.electron.ipcRenderer.send('updateTrayMenu')
        window.electron.ipcRenderer.send('appConfigUpdated')
        window.electron.ipcRenderer.send('controledMihomoConfigUpdated')
        window.electron.ipcRenderer.send('profileConfigUpdated')
        try {
          await restartCore()
        } catch (error) {
          toast.error(t('common.error.restartCoreFailed', { error }))
        }
        new window.Notification(t('localBackup.notification.importSuccess.title'), {
          body: t('localBackup.notification.importSuccess.body')
        })
      }
    } catch (e) {
      toast.error(t('common.error.importFailed', { error: e }))
    } finally {
      setImporting(false)
    }
  }

  const handleWebdavBackup = async (): Promise<void> => {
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

  const handleWebdavRestore = async (): Promise<void> => {
    try {
      setRestoring(true)
      const list = await listWebdavBackups()
      setFilenames(list)
      setRestoreOpen(true)
    } catch (e) {
      toast.error(t('common.error.getBackupListFailed', { error: e }))
    } finally {
      setRestoring(false)
    }
  }

  const handleGenerateGistAgeKeyPair = async (): Promise<void> => {
    if (gistAgeSecretKey && !window.confirm(t('mihomo.gist.ageGenerateConfirm'))) return
    setIsGeneratingGistAgeKey(true)
    try {
      const { secretKey, recipient } = await generateGistAgeKeyPair()
      await patchAppConfig({
        gistAgeEncrypt: true,
        gistAgeRecipient: recipient,
        gistAgeSecretKey: secretKey
      })
      toast.success(t('mihomo.gist.generateKeyPairSuccess'))
    } catch (e) {
      toast.error(String(e))
    } finally {
      setIsGeneratingGistAgeKey(false)
    }
  }

  const handleExportGistAgeSecretKey = async (): Promise<void> => {
    setIsExportingGistAgeKey(true)
    try {
      const exported = await exportGistAgeSecretKey()
      if (exported) toast.success(t('mihomo.gist.exportPrivateKeySuccess'))
    } catch (e) {
      toast.error(String(e))
    } finally {
      setIsExportingGistAgeKey(false)
    }
  }

  const handleCopyGistAgeSecretKey = async (): Promise<void> => {
    if (!gistAgeSecretKey) return
    await navigator.clipboard.writeText(gistAgeSecretKey)
    toast.success(t('mihomo.gist.copyPrivateKeySuccess'))
  }

  return (
    <>
      <BaseConfirmModal
        isOpen={isOpen}
        onCancel={onClose}
        onConfirm={handleImport}
        title={t('localBackup.import.confirm.title')}
        content={t('localBackup.import.confirm.body')}
      />
      {restoreOpen && (
        <WebdavRestoreModal filenames={filenames} onClose={() => setRestoreOpen(false)} />
      )}
      <SettingCard title="Backup & Sync">
        <div className="mb-3">
          <Tabs
            size="sm"
            color="primary"
            selectedKey={activeTab}
            onSelectionChange={(k) => setActiveTab(k as BackupTab)}
          >
            <Tab key="local" title={t('localBackup.title')} />
            <Tab key="webdav" title={t('webdav.title')} />
            <Tab key="gist" title="GitHub Gist" />
          </Tabs>
        </div>

        {activeTab === 'local' && (
          <>
            <SettingItem title={t('localBackup.export.title')} divider>
              <Button isLoading={exporting} size="sm" onPress={handleExport}>
                {t('localBackup.export.button')}
              </Button>
            </SettingItem>
            <SettingItem title={t('localBackup.import.title')}>
              <Button isLoading={importing} size="sm" onPress={onOpen}>
                {t('localBackup.import.button')}
              </Button>
            </SettingItem>
          </>
        )}

        {activeTab === 'webdav' && (
          <>
            <SettingItem title={t('webdav.url')} divider>
              <Input
                size="sm"
                className="w-[155px] max-w-full"
                value={webdav.webdavUrl ?? ''}
                onValueChange={(v) => {
                  setWebdav({ ...webdav, webdavUrl: v })
                  setWebdavDebounce({ ...webdav, webdavUrl: v })
                }}
              />
            </SettingItem>
            <SettingItem title={t('webdav.dir')} divider>
              <Input
                size="sm"
                className="w-[155px] max-w-full"
                value={webdav.webdavDir ?? ''}
                onValueChange={(v) => {
                  setWebdav({ ...webdav, webdavDir: v })
                  setWebdavDebounce({ ...webdav, webdavDir: v })
                }}
              />
            </SettingItem>
            <SettingItem title={t('webdav.username')} divider>
              <Input
                size="sm"
                className="w-[155px] max-w-full"
                value={webdav.webdavUsername ?? ''}
                onValueChange={(v) => {
                  setWebdav({ ...webdav, webdavUsername: v })
                  setWebdavDebounce({ ...webdav, webdavUsername: v })
                }}
              />
            </SettingItem>
            <SettingItem title={t('webdav.password')} divider>
              <Input
                size="sm"
                className="w-[155px] max-w-full"
                type="password"
                value={webdav.webdavPassword ?? ''}
                onValueChange={(v) => {
                  setWebdav({ ...webdav, webdavPassword: v })
                  setWebdavDebounce({ ...webdav, webdavPassword: v })
                }}
              />
            </SettingItem>
            <SettingItem title={t('webdav.maxBackups')} divider>
              <Select
                size="sm"
                className="w-37.5"
                aria-label={t('webdav.maxBackups')}
                selectedKeys={[webdav.webdavMaxBackups.toString()]}
                onSelectionChange={(v) => {
                  const value = Number.parseInt(Array.from(v)[0] as string, 10)
                  setWebdav({ ...webdav, webdavMaxBackups: value })
                  setWebdavDebounce({ ...webdav, webdavMaxBackups: value })
                }}
              >
                <SelectItem key="0">{t('webdav.noLimit')}</SelectItem>
                <SelectItem key="1">1</SelectItem>
                <SelectItem key="3">3</SelectItem>
                <SelectItem key="5">5</SelectItem>
                <SelectItem key="10">10</SelectItem>
                <SelectItem key="15">15</SelectItem>
                <SelectItem key="20">20</SelectItem>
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
                    color="primary"
                    onPress={async () => {
                      if (!webdav.webdavBackupCron || isValidCron(webdav.webdavBackupCron)) {
                        try {
                          await patchAppConfig({ webdavBackupCron: webdav.webdavBackupCron })
                          await reinitWebdavBackupScheduler()
                          new Notification(t('webdav.notification.cronUpdated'))
                        } catch {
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
                  size="sm"
                  className="w-[155px] max-w-full"
                  value={webdav.webdavBackupCron ?? ''}
                  placeholder={t('webdav.backup.cron.placeholder')}
                  onValueChange={(v) => setWebdav({ ...webdav, webdavBackupCron: v })}
                />
              </div>
            </SettingItem>
            <div className="flex gap-2 pt-2">
              <Button
                variant="flat"
                size="sm"
                className="flex-1"
                isLoading={backuping}
                onPress={handleWebdavBackup}
              >
                {t('webdav.backup')}
              </Button>
              <Button
                variant="flat"
                size="sm"
                className="flex-1"
                isLoading={restoring}
                onPress={handleWebdavRestore}
              >
                {t('webdav.restore.title')}
              </Button>
            </div>
          </>
        )}

        {activeTab === 'gist' && (
          <>
            <SettingItem
              title={t('mihomo.gist.title')}
              actions={
                <Button
                  title={t('mihomo.gist.copyUrl')}
                  isIconOnly
                  size="sm"
                  variant="light"
                  onPress={async () => {
                    try {
                      const url = await getGistUrl()
                      if (url !== '') {
                        await navigator.clipboard.writeText(`${url}/raw/clash-party.yaml`)
                      }
                    } catch (e) {
                      toast.error(String(e))
                    }
                  }}
                >
                  <BiCopy className="text-lg" />
                </Button>
              }
              divider
            >
              <Input
                type="password"
                size="sm"
                className="w-[155px] max-w-full"
                value={githubToken}
                placeholder={t('mihomo.gist.token')}
                onValueChange={(v) => patchAppConfig({ githubToken: v })}
              />
            </SettingItem>
            <SettingItem
              title={t('mihomo.gist.ageEncrypt')}
              actions={
                <SimpleTooltip content={t('mihomo.gist.ageEncryptTooltip')}>
                  <Button isIconOnly size="sm" variant="light">
                    <IoIosHelpCircle className="text-lg" />
                  </Button>
                </SimpleTooltip>
              }
              divider
            >
              <Switch
                size="sm"
                isSelected={gistAgeEncrypt}
                onValueChange={(v) => patchAppConfig({ gistAgeEncrypt: v })}
              />
            </SettingItem>
            <SettingItem title={t('mihomo.gist.ageRecipient')} divider>
              <Input
                size="sm"
                className="w-[155px] max-w-full"
                value={gistAgeRecipient}
                placeholder={t('mihomo.gist.ageRecipientPlaceholder')}
                isDisabled={!gistAgeEncrypt}
                onValueChange={(v) => patchAppConfig({ gistAgeRecipient: v })}
              />
            </SettingItem>
            <SettingItem title={t('mihomo.gist.ageKeys')}>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="flat"
                  isLoading={isGeneratingGistAgeKey}
                  startContent={<BiKey className="text-base" />}
                  onPress={handleGenerateGistAgeKeyPair}
                >
                  {t('mihomo.gist.generateKeyPair')}
                </Button>
                <Button
                  size="sm"
                  variant="flat"
                  isDisabled={!gistAgeSecretKey}
                  isLoading={isExportingGistAgeKey}
                  startContent={<BiDownload className="text-base" />}
                  onPress={handleExportGistAgeSecretKey}
                >
                  {t('mihomo.gist.exportPrivateKey')}
                </Button>
                <SimpleTooltip content={t('mihomo.gist.copyPrivateKey')}>
                  <Button
                    aria-label={t('mihomo.gist.copyPrivateKey')}
                    isIconOnly
                    size="sm"
                    variant="light"
                    isDisabled={!gistAgeSecretKey}
                    onPress={handleCopyGistAgeSecretKey}
                  >
                    <BiCopy className="text-lg" />
                  </Button>
                </SimpleTooltip>
              </div>
            </SettingItem>
          </>
        )}
      </SettingCard>
    </>
  )
}

export default BackupSyncConfig
