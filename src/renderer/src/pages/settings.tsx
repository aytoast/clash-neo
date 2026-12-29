import React from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@renderer/components/ui/button'
import BasePage from '@renderer/components/base/base-page'
import { IoLogoGithub } from 'react-icons/io5'
import WebdavConfig from '@renderer/components/settings/webdav-config'
import GeneralConfig from '@renderer/components/settings/general-config'
import MihomoConfig from '@renderer/components/settings/mihomo-config'
import Actions from '@renderer/components/settings/actions'
import ShortcutConfig from '@renderer/components/settings/shortcut-config'
import LocalBackupConfig from '@renderer/components/settings/local-backup-config'
import { useTranslation } from 'react-i18next'
import { NEO_GITHUB_URL } from '../../../shared/neo-release'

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
        size="sm"
        variant="ghost"
        className="app-nodrag h-8 w-8 p-0"
        title={t('settings.links.github')}
        aria-label={t('settings.links.github')}
        asChild
      >
        <a href={NEO_GITHUB_URL} target="_blank" rel="noopener noreferrer">
          <IoLogoGithub className="text-base" />
        </a>
      </Button>
    </div>
  )

  const showApp = section === 'all' || section === 'app'
  const showData = section === 'all' || section === 'data'

  const bodyContent = (
    <div className="flex flex-col h-full w-full">
      <div
        className={embedded ? 'w-full flex flex-col gap-2.5' : 'mobile-page flex flex-col gap-2.5'}
      >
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
