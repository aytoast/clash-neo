import { Button } from '@heroui/react'
import { SimpleTooltip } from '@renderer/components/ui/tooltip'
import { toast } from '@renderer/components/base/toast'
import {
  checkUpdate,
  createHeapSnapshot,
  downloadAndInstallUpdate,
  quitApp,
  quitWithoutCore,
  resetAppConfig,
  restartCore
} from '@renderer/utils/ipc'
import { useState } from 'react'
import { platform, version } from '@renderer/utils/init'
import { IoIosHelpCircle } from 'react-icons/io'
import { getDriver } from '@renderer/App'
import { useTranslation } from 'react-i18next'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import UpdaterModal from '../updater/updater-modal'
import SettingItem from '../base/base-setting-item'
import SettingCard from '../base/base-setting-card'
import BaseConfirmModal from '../base/base-confirm-modal'

const Actions: React.FC = () => {
  const { t } = useTranslation()
  const { appConfig } = useAppConfig()
  const [newVersion, setNewVersion] = useState('')
  const [changelog, setChangelog] = useState('')
  const [openUpdate, setOpenUpdate] = useState(false)
  const [checkingUpdate, setCheckingUpdate] = useState(false)
  const [showResetConfirm, setShowResetConfirm] = useState(false)
  const [restartingCore, setRestartingCore] = useState(false)
  const [resettingConfig, setResettingConfig] = useState(false)
  const [creatingHeap, setCreatingHeap] = useState(false)

  return (
    <>
      {openUpdate && (
        <UpdaterModal
          onClose={() => setOpenUpdate(false)}
          version={newVersion}
          changelog={changelog}
        />
      )}
      {showResetConfirm && (
        <BaseConfirmModal
          isOpen={showResetConfirm}
          title={t('actions.reset.confirm.title')}
          content={t('actions.reset.confirm.content')}
          onCancel={() => setShowResetConfirm(false)}
          onConfirm={async () => {
            setResettingConfig(true)
            try {
              await resetAppConfig()
              toast.success('Settings reset')
              setShowResetConfirm(false)
            } catch (e) {
              toast.error(String(e))
            } finally {
              setResettingConfig(false)
            }
          }}
        />
      )}
      <SettingCard title="About & Diagnostics">
        <SettingItem title="Proxy engine" divider>
          <Button
            size="sm"
            isLoading={restartingCore}
            onPress={async () => {
              setRestartingCore(true)
              try {
                await restartCore()
                toast.success('Core restarted')
              } catch (error) {
                toast.error(String(error))
              } finally {
                setRestartingCore(false)
              }
            }}
          >
            Restart core
          </Button>
        </SettingItem>
        <SettingItem title={t('actions.guide.title')} divider>
          <Button size="sm" onPress={() => getDriver()?.drive()}>
            {t('actions.guide.button')}
          </Button>
        </SettingItem>
        <SettingItem title={t('actions.update.title')} divider>
          <Button
            size="sm"
            isLoading={checkingUpdate}
            onPress={async () => {
              try {
                setCheckingUpdate(true)
                const version = await checkUpdate()
                if (version) {
                  const canSilentlyUpdate = platform === 'win32' || platform === 'darwin'
                  if (appConfig?.silentUpdate !== false && canSilentlyUpdate) {
                    await downloadAndInstallUpdate(version.version)
                  } else {
                    setNewVersion(version.version)
                    setChangelog(version.changelog)
                    setOpenUpdate(true)
                  }
                } else if (platform === 'android') {
                  toast.success(t('actions.update.upToDate.title'))
                } else {
                  new window.Notification(t('actions.update.upToDate.title'), {
                    body: t('actions.update.upToDate.body')
                  })
                }
              } catch (e) {
                toast.error(String(e))
              } finally {
                setCheckingUpdate(false)
              }
            }}
          >
            {t('actions.update.button')}
          </Button>
        </SettingItem>
        <SettingItem
          title={t('actions.reset.title')}
          actions={
            <SimpleTooltip content={t('actions.reset.tooltip')}>
              <Button isIconOnly size="sm" variant="light">
                <IoIosHelpCircle className="text-lg" />
              </Button>
            </SimpleTooltip>
          }
          divider
        >
          <Button size="sm" isLoading={resettingConfig} onPress={() => setShowResetConfirm(true)}>
            {t('actions.reset.button')}
          </Button>
        </SettingItem>
        <SettingItem
          title={t('actions.heapSnapshot.title')}
          actions={
            <SimpleTooltip content={t('actions.heapSnapshot.tooltip')}>
              <Button isIconOnly size="sm" variant="light">
                <IoIosHelpCircle className="text-lg" />
              </Button>
            </SimpleTooltip>
          }
          divider
        >
          <Button
            size="sm"
            isLoading={creatingHeap}
            onPress={async () => {
              setCreatingHeap(true)
              try {
                await createHeapSnapshot()
                toast.success('Heap snapshot saved')
              } catch (e) {
                toast.error(String(e))
              } finally {
                setCreatingHeap(false)
              }
            }}
          >
            {t('actions.heapSnapshot.button')}
          </Button>
        </SettingItem>
        <SettingItem
          title={t('actions.lightMode.title')}
          actions={
            <SimpleTooltip content={t('actions.lightMode.tooltip')}>
              <Button isIconOnly size="sm" variant="light">
                <IoIosHelpCircle className="text-lg" />
              </Button>
            </SimpleTooltip>
          }
          divider
        >
          <Button size="sm" onPress={quitWithoutCore}>
            {t('actions.lightMode.button')}
          </Button>
        </SettingItem>
        <SettingItem title={t('actions.quit.title')} divider>
          <Button size="sm" onPress={quitApp}>
            {t('actions.quit.button')}
          </Button>
        </SettingItem>
        <SettingItem title={t('actions.version.title')}>
          <div className="text-xs font-mono text-muted-foreground">
            v{version.replace(/^v/i, '')}
          </div>
        </SettingItem>
      </SettingCard>
    </>
  )
}

export default Actions
