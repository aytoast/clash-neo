import React from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@heroui/react'
import BasePage from '@renderer/components/base/base-page'
import { CgWebsite } from 'react-icons/cg'
import { IoLogoGithub } from 'react-icons/io5'
import WebdavConfig from '@renderer/components/settings/webdav-config'
import GeneralConfig from '@renderer/components/settings/general-config'
import MihomoConfig from '@renderer/components/settings/mihomo-config'
import Actions from '@renderer/components/settings/actions'
import ShortcutConfig from '@renderer/components/settings/shortcut-config'
import { FaTelegramPlane } from 'react-icons/fa'
import LocalBackupConfig from '@renderer/components/settings/local-backup-config'
import { useTranslation } from 'react-i18next'

interface SettingsProps {
  embedded?: boolean
  section?: 'all' | 'app' | 'data'
}

const Settings: React.FC<SettingsProps> = ({
  embedded = false,
  section = 'all'
}: SettingsProps) => {
  const { t } = useTranslation()
  const navigate = useNavigate()

  const toolbarHeader = (
    <div className="flex items-center gap-1 app-nodrag">
      <Button
        isIconOnly
        size="sm"
        variant="light"
        title={t('settings.links.docs')}
        className="app-nodrag"
        onPress={() => {
          window.open('https://mihomo.party')
        }}
      >
        <CgWebsite className="text-base" />
      </Button>
      <Button
        isIconOnly
        size="sm"
        variant="light"
        className="app-nodrag"
        title={t('settings.links.github')}
        onPress={() => {
          window.open('https://github.com/mihomo-party-org/mihomo-party')
        }}
      >
        <IoLogoGithub className="text-base" />
      </Button>
      <Button
        isIconOnly
        size="sm"
        variant="light"
        className="app-nodrag"
        title={t('settings.links.telegram')}
        onPress={() => {
          window.open('https://t.me/mihomo_party_group')
        }}
      >
        <FaTelegramPlane className="text-base" />
      </Button>
    </div>
  )

  const showApp = section === 'all' || section === 'app'
  const showData = section === 'all' || section === 'data'

  const bodyContent = (
    <div className="flex flex-col h-full w-full">
      <div className={embedded ? 'w-full flex flex-col gap-4' : 'mobile-page flex flex-col gap-4'}>
        {showApp && (
          <>
            <GeneralConfig />
            <MihomoConfig section="app" />
            <ShortcutConfig />
            <Actions />
          </>
        )}
        {showData && (
          <>
            <MihomoConfig section="data" />
            <WebdavConfig />
            <LocalBackupConfig />
          </>
        )}
      </div>
    </div>
  )

  if (embedded) {
    return bodyContent
  }

  return (
    <BasePage
      title={t('settings.title')}
      breadcrumb={{ parentLabel: 'Settings', onBack: () => navigate('/settings') }}
      header={toolbarHeader}
    >
      {bodyContent}
    </BasePage>
  )
}

export default Settings
