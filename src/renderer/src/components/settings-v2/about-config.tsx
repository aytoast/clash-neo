import React, { useState } from 'react'
import { Button } from '@heroui/react'
import { SimpleTooltip } from '@renderer/components/ui/tooltip'
import { toast } from '@renderer/components/base/toast'
import { checkUpdate, downloadAndInstallUpdate, resetAppConfig } from '@renderer/utils/ipc'
import { platform, version } from '@renderer/utils/init'
import { IoIosHelpCircle } from 'react-icons/io'
import { useTranslation } from 'react-i18next'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import UpdaterModal from '../updater/updater-modal'
import SettingItem from '../base/base-setting-item'
import SettingCard from '../base/base-setting-card'
import BaseConfirmModal from '../base/base-confirm-modal'

const AboutConfig: React.FC = () => {
  const { t } = useTranslation()
  const { appConfig } = useAppConfig()
  const [newVersion, setNewVersion] = useState('')
  const [changelog, setChangelog] = useState('')
  const [openUpdate, setOpenUpdate] = useState(false)
  const [checkingUpdate, setCheckingUpdate] = useState(false)
  const [showResetConfirm, setShowResetConfirm] = useState(false)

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
          onConfirm={() => {
            resetAppConfig()
            setShowResetConfirm(false)
          }}
        />
      )}
      <SettingCard title="About">
        <SettingItem title={t('actions.version.title')} divider>
          <div className="text-xs font-mono text-muted-foreground">
            v{version.replace(/^v/i, '')}
          </div>
        </SettingItem>
        <SettingItem title={t('actions.update.title')} divider>
          <Button
            size="sm"
            isLoading={checkingUpdate}
            onPress={async () => {
              try {
                setCheckingUpdate(true)
                const v = await checkUpdate()
                if (v) {
                  const canSilentlyUpdate = platform === 'win32' || platform === 'darwin'
                  if (appConfig?.silentUpdate !== false && canSilentlyUpdate) {
                    await downloadAndInstallUpdate(v.version)
                  } else {
                    setNewVersion(v.version)
                    setChangelog(v.changelog)
                    setOpenUpdate(true)
                  }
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
        >
          <Button size="sm" color="danger" variant="flat" onPress={() => setShowResetConfirm(true)}>
            {t('actions.reset.button')}
          </Button>
        </SettingItem>
      </SettingCard>
    </>
  )
}

export default AboutConfig
