import React, { useEffect, useState } from 'react'
import { toast } from '@renderer/components/base/toast'
import { Button, Input, Select, SelectItem, Switch, Tab, Tabs } from '@heroui/react'
import { SimpleTooltip } from '@renderer/components/ui/tooltip'
import useSWR from 'swr'
import { checkAutoRun, disableAutoRun, enableAutoRun } from '@renderer/utils/ipc'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import debounce from '@renderer/utils/debounce'
import { IoIosHelpCircle } from 'react-icons/io'
import { useTranslation } from 'react-i18next'
import SettingItem from '../base/base-setting-item'
import SettingCard from '../base/base-setting-card'

const GITHUB_PROXY_BUILTINS = [
  'https://gh-proxy.org',
  'https://ghfast.top',
  'https://down.clashparty.org',
  'https://download.mihomo.party'
]

const StartupUpdateConfig: React.FC = () => {
  const { t, i18n } = useTranslation()
  const { data: enable = false, mutate: mutateEnable } = useSWR('checkAutoRun', checkAutoRun)
  const { appConfig, patchAppConfig } = useAppConfig()
  const {
    autoCheckUpdate = true,
    silentUpdate = true,
    githubProxy = 'auto',
    language = 'zh-CN',
    autoQuitWithoutCore = false,
    autoQuitWithoutCoreDelay = 60,
    autoQuitWithoutCoreMode = 'core'
  } = appConfig || {}

  const isCustomGithubProxy =
    githubProxy !== 'auto' &&
    githubProxy !== 'direct' &&
    !GITHUB_PROXY_BUILTINS.includes(githubProxy)
  const [customGithubProxy, setCustomGithubProxy] = useState(isCustomGithubProxy ? githubProxy : '')
  const patchGithubProxy = debounce(async (v: string) => {
    await patchAppConfig({ githubProxy: v })
  }, 500)

  useEffect(() => {
    if (isCustomGithubProxy && customGithubProxy !== githubProxy) {
      setCustomGithubProxy(githubProxy)
    }
  }, [githubProxy, isCustomGithubProxy, customGithubProxy])

  return (
    <SettingCard title="Startup & Updates">
      <SettingItem title={t('settings.language')} divider>
        <Select
          classNames={{ trigger: 'data-[hover=true]:bg-default-200' }}
          className="w-37.5"
          size="sm"
          selectedKeys={[language]}
          aria-label={t('settings.language')}
          onSelectionChange={async (v) => {
            const newLang = Array.from(v)[0] as 'zh-CN' | 'zh-TW' | 'en-US' | 'ru-RU' | 'fa-IR'
            await patchAppConfig({ language: newLang })
            i18n.changeLanguage(newLang)
          }}
        >
          <SelectItem key="en-US">English</SelectItem>
          <SelectItem key="zh-CN">简体中文</SelectItem>
          <SelectItem key="zh-TW">繁體中文 (台灣)</SelectItem>
          <SelectItem key="ru-RU">Русский</SelectItem>
          <SelectItem key="fa-IR">فارسی</SelectItem>
        </Select>
      </SettingItem>
      <SettingItem title={t('settings.autoStart')} divider>
        <Switch
          size="sm"
          isSelected={enable}
          onValueChange={async (v) => {
            try {
              const hasAdminPrivileges =
                await window.electron.ipcRenderer.invoke('checkAdminPrivileges')
              if (!hasAdminPrivileges) {
                const notification = new Notification(t('settings.autoStart.permissions'))
                notification.close()
              }
              if (v) {
                await enableAutoRun()
              } else {
                await disableAutoRun()
              }
            } catch (e) {
              toast.error(String(e))
            } finally {
              mutateEnable()
            }
          }}
        />
      </SettingItem>
      <SettingItem title={t('settings.autoCheckUpdate')} divider>
        <Switch
          size="sm"
          isSelected={autoCheckUpdate}
          onValueChange={(v) => patchAppConfig({ autoCheckUpdate: v })}
        />
      </SettingItem>
      {autoCheckUpdate && (
        <SettingItem title={t('settings.silentUpdate')} divider>
          <Switch
            size="sm"
            isSelected={silentUpdate}
            onValueChange={(v) => patchAppConfig({ silentUpdate: v })}
          />
        </SettingItem>
      )}
      <SettingItem title={t('settings.githubProxy')} divider>
        <Select
          classNames={{ trigger: 'data-[hover=true]:bg-default-200' }}
          className="w-[155px] max-w-full"
          size="sm"
          selectedKeys={[isCustomGithubProxy ? 'custom' : githubProxy]}
          aria-label={t('settings.githubProxy')}
          onSelectionChange={(v) => {
            const key = Array.from(v)[0] as string
            patchAppConfig({ githubProxy: key === 'custom' ? customGithubProxy : key })
          }}
        >
          <SelectItem key="auto">{t('settings.githubProxy.auto')}</SelectItem>
          <SelectItem key="direct">{t('settings.githubProxy.direct')}</SelectItem>
          <SelectItem key="custom">{t('settings.githubProxy.custom')}</SelectItem>
          <SelectItem key="https://gh-proxy.org">gh-proxy.org</SelectItem>
          <SelectItem key="https://ghfast.top">ghfast.top</SelectItem>
          <SelectItem key="https://down.clashparty.org">down.clashparty.org</SelectItem>
          <SelectItem key="https://download.mihomo.party">download.mihomo.party</SelectItem>
        </Select>
      </SettingItem>
      {isCustomGithubProxy && (
        <SettingItem title={t('settings.githubProxy.customAddress')} divider>
          <Input
            size="sm"
            className="w-[155px] max-w-full"
            value={customGithubProxy}
            placeholder={t('settings.githubProxy.customPlaceholder')}
            onValueChange={(v) => {
              setCustomGithubProxy(v)
              patchGithubProxy(v)
            }}
          />
        </SettingItem>
      )}
      <SettingItem
        title={t('settings.autoQuitWithoutCore')}
        actions={
          <SimpleTooltip content={t('settings.autoQuitWithoutCoreTooltip')}>
            <Button isIconOnly size="sm" variant="light">
              <IoIosHelpCircle className="text-lg" />
            </Button>
          </SimpleTooltip>
        }
        divider={autoQuitWithoutCore}
      >
        <Switch
          size="sm"
          isSelected={autoQuitWithoutCore}
          onValueChange={(v) => patchAppConfig({ autoQuitWithoutCore: v })}
        />
      </SettingItem>
      {autoQuitWithoutCore && (
        <>
          <SettingItem title={t('settings.autoQuitWithoutCoreMode')} divider>
            <Tabs
              size="sm"
              color="primary"
              selectedKey={autoQuitWithoutCoreMode}
              onSelectionChange={async (key) => {
                const mode = key as 'core' | 'tray'
                await patchAppConfig({ autoQuitWithoutCoreMode: mode })
                if (mode === 'core' && autoQuitWithoutCoreDelay < 5) {
                  await patchAppConfig({ autoQuitWithoutCoreDelay: 5 })
                }
              }}
            >
              <Tab key="core" title={t('settings.autoQuitWithoutCoreModeCore')} />
              <Tab key="tray" title={t('settings.autoQuitWithoutCoreModeTray')} />
            </Tabs>
          </SettingItem>
          <SettingItem title={t('settings.autoQuitWithoutCoreDelay')}>
            <div className="flex items-center gap-2">
              <Input
                size="sm"
                className="w-25"
                type="number"
                value={autoQuitWithoutCoreDelay.toString()}
                onValueChange={async (v: string) => {
                  const num = parseInt(v, 10)
                  if (!isNaN(num)) {
                    await patchAppConfig({ autoQuitWithoutCoreDelay: num })
                  }
                }}
                onBlur={async (e) => {
                  const minDelay = autoQuitWithoutCoreMode === 'core' ? 5 : 0
                  let num = parseInt(e.target.value, 10)
                  if (isNaN(num)) num = minDelay
                  if (num < minDelay) num = minDelay
                  await patchAppConfig({ autoQuitWithoutCoreDelay: num })
                }}
              />
              <span className="text-default-500">{t('common.seconds')}</span>
            </div>
          </SettingItem>
        </>
      )}
    </SettingCard>
  )
}

export default StartupUpdateConfig
