import React, { useState } from 'react'
import { Button, Switch, Tab, Tabs } from '@heroui/react'
import { SimpleTooltip } from '@renderer/components/ui/tooltip'
import {
  closeFloatingWindow,
  getFilePath,
  readImageFileDataURL,
  showFloatingWindow,
  startMonitor,
  updateTrayIcon
} from '@renderer/utils/ipc'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import { platform } from '@renderer/utils/init'
import { IoIosHelpCircle } from 'react-icons/io'
import { useTranslation } from 'react-i18next'
import SettingItem from '../base/base-setting-item'
import SettingCard from '../base/base-setting-card'
import TrayIconCropModal from '../settings/tray-icon-crop-modal'

const rasterTrayIconPattern = /\.(png|jpe?g|webp)$/i
const macTrayIconPattern = /\.(ico|icns)$/i

const TrayFloatingConfig: React.FC = () => {
  const { t } = useTranslation()
  const { appConfig, patchAppConfig } = useAppConfig()
  const [trayIconCropDataURL, setTrayIconCropDataURL] = useState('')

  const {
    silentStart = false,
    useDockIcon = true,
    showTraffic = false,
    proxyInTray = true,
    showCurrentProxyInTray = false,
    trayProxyGroupStyle = 'default',
    disableTrayIconColor = false,
    customTrayIcon = '',
    showFloatingWindow: showFloating = false
  } = appConfig || {}

  const getTrayIconDisplayText = (icon?: string): string => {
    if (!icon) return t('common.default')
    return icon.startsWith('data:image/') ? t('settings.customTrayIconBase64') : icon
  }

  const patchTrayIcon = async (icon: string): Promise<void> => {
    await patchAppConfig({ customTrayIcon: icon })
    await updateTrayIcon()
  }

  const selectTrayIcon = async (): Promise<void> => {
    const files = await getFilePath(
      ['png', 'jpg', 'jpeg', 'webp', 'ico', 'icns'],
      t('settings.customTrayIconSelect'),
      t('settings.customTrayIcon')
    )
    if (!files?.[0]) return
    if (
      rasterTrayIconPattern.test(files[0]) ||
      (platform === 'darwin' && macTrayIconPattern.test(files[0]))
    ) {
      setTrayIconCropDataURL(await readImageFileDataURL(files[0]))
      return
    }
    await patchTrayIcon(files[0])
  }

  return (
    <>
      {trayIconCropDataURL && (
        <TrayIconCropModal
          imageDataURL={trayIconCropDataURL}
          onCancel={() => setTrayIconCropDataURL('')}
          onConfirm={async (dataURL) => {
            await patchTrayIcon(dataURL)
            setTrayIconCropDataURL('')
          }}
        />
      )}
      <SettingCard title="Tray & Floating Window">
        <SettingItem title={t('settings.silentStart')} divider>
          <Switch
            size="sm"
            isSelected={silentStart}
            onValueChange={(v) => patchAppConfig({ silentStart: v })}
          />
        </SettingItem>
        <SettingItem title={t('settings.showFloatingWindow')} divider>
          <Switch
            size="sm"
            isSelected={showFloating}
            onValueChange={async (v) => {
              await patchAppConfig({ showFloatingWindow: v })
              if (v) {
                showFloatingWindow()
              } else {
                closeFloatingWindow()
              }
            }}
          />
        </SettingItem>
        {platform !== 'linux' && (
          <>
            <SettingItem title={t('settings.proxyInTray')} divider>
              <Switch
                size="sm"
                isSelected={proxyInTray}
                onValueChange={(v) => patchAppConfig({ proxyInTray: v })}
              />
            </SettingItem>
            {proxyInTray && (
              <>
                <SettingItem title={t('settings.showCurrentProxyInTray')} divider>
                  <Switch
                    size="sm"
                    isSelected={showCurrentProxyInTray}
                    onValueChange={(v) => patchAppConfig({ showCurrentProxyInTray: v })}
                  />
                </SettingItem>
                <SettingItem title={t('settings.trayProxyGroupStyle')} divider>
                  <Tabs
                    size="sm"
                    color="primary"
                    selectedKey={trayProxyGroupStyle}
                    onSelectionChange={(key) => {
                      patchAppConfig({ trayProxyGroupStyle: key as 'default' | 'submenu' })
                    }}
                  >
                    <Tab key="default" title={t('settings.trayProxyGroupStyleDefault')} />
                    <Tab key="submenu" title={t('settings.trayProxyGroupStyleSubmenu')} />
                  </Tabs>
                </SettingItem>
              </>
            )}
            <SettingItem
              title={t('settings.showTraffic', {
                context: platform === 'win32' ? 'windows' : 'mac'
              })}
              divider
            >
              <Switch
                size="sm"
                isSelected={showTraffic}
                onValueChange={async (v) => {
                  await patchAppConfig({ showTraffic: v })
                  await startMonitor()
                }}
              />
            </SettingItem>
          </>
        )}
        <SettingItem title={t('settings.disableTrayIconColor')} divider>
          <Switch
            size="sm"
            isSelected={disableTrayIconColor}
            isDisabled={Boolean(customTrayIcon)}
            onValueChange={async (v) => {
              await patchAppConfig({ disableTrayIconColor: v })
              await updateTrayIcon()
            }}
          />
        </SettingItem>
        <SettingItem
          title={t('settings.customTrayIcon')}
          actions={
            <SimpleTooltip content={t('settings.customTrayIconTooltip')}>
              <Button isIconOnly size="sm" variant="light">
                <IoIosHelpCircle className="text-lg" />
              </Button>
            </SimpleTooltip>
          }
          divider={platform === 'darwin'}
        >
          <div className="flex items-center justify-end gap-2">
            <span
              className="max-w-[180px] truncate text-xs text-default-500"
              title={getTrayIconDisplayText(customTrayIcon)}
            >
              {getTrayIconDisplayText(customTrayIcon)}
            </span>
            <Button size="sm" variant="flat" onPress={selectTrayIcon}>
              {t(customTrayIcon ? 'settings.changeTrayIcon' : 'settings.selectTrayIcon')}
            </Button>
            {customTrayIcon && (
              <Button size="sm" variant="light" onPress={() => patchTrayIcon('')}>
                {t('common.default')}
              </Button>
            )}
          </div>
        </SettingItem>
        {platform === 'darwin' && (
          <SettingItem title={t('settings.showDockIcon')}>
            <Switch
              size="sm"
              isSelected={useDockIcon}
              onValueChange={(v) => patchAppConfig({ useDockIcon: v })}
            />
          </SettingItem>
        )}
      </SettingCard>
    </>
  )
}

export default TrayFloatingConfig
