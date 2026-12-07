import React, { useEffect, useState } from 'react'
import { toast } from '@renderer/components/base/toast'
import { Button, Select, SelectItem, Switch, Tab, Tabs } from '@heroui/react'
import { SimpleTooltip } from '@renderer/components/ui/tooltip'
import { BiSolidFileImport } from 'react-icons/bi'
import {
  applyTheme,
  fetchThemes,
  getFilePath,
  importThemes,
  relaunchApp,
  resolveThemes,
  writeTheme
} from '@renderer/utils/ipc'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import { useTheme } from '@renderer/hooks/use-theme'
import { IoIosHelpCircle, IoMdCloudDownload } from 'react-icons/io'
import { MdEditDocument } from 'react-icons/md'
import { useTranslation } from 'react-i18next'
import SettingItem from '../base/base-setting-item'
import SettingCard from '../base/base-setting-card'
import BaseConfirmModal from '../base/base-confirm-modal'
import CSSEditorModal from '../settings/css-editor-modal'

const AppearanceConfig: React.FC = () => {
  const { t } = useTranslation()
  const { appConfig, patchAppConfig } = useAppConfig()
  const [customThemes, setCustomThemes] = useState<{ key: string; label: string }[]>()
  const [openCSSEditor, setOpenCSSEditor] = useState(false)
  const [fetching, setFetching] = useState(false)
  const [isRelaunching, setIsRelaunching] = useState(false)
  const [showWindowFrameConfirm, setShowWindowFrameConfirm] = useState(false)
  const [pendingWindowFrameValue, setPendingWindowFrameValue] = useState(false)
  const [showHardwareAccelConfirm, setShowHardwareAccelConfirm] = useState(false)
  const [pendingHardwareAccelValue, setPendingHardwareAccelValue] = useState(false)
  const { setTheme } = useTheme()

  const {
    appTheme = 'system',
    customTheme = 'default.css',
    proxyCols = 'auto',
    useWindowFrame = false,
    disableHardwareAcceleration = false
  } = appConfig || {}

  useEffect(() => {
    resolveThemes().then((themes) => {
      setCustomThemes(themes)
    })
  }, [])

  return (
    <>
      {openCSSEditor && (
        <CSSEditorModal
          theme={customTheme}
          onCancel={() => setOpenCSSEditor(false)}
          onConfirm={async (css: string) => {
            await writeTheme(customTheme, css)
            await applyTheme(customTheme)
            setOpenCSSEditor(false)
          }}
        />
      )}
      {showHardwareAccelConfirm && (
        <BaseConfirmModal
          isOpen={showHardwareAccelConfirm}
          title={t('settings.hardwareAcceleration.confirm.title')}
          content={t('settings.hardwareAcceleration.confirm.content')}
          onCancel={() => {
            setShowHardwareAccelConfirm(false)
            setPendingHardwareAccelValue(false)
          }}
          onConfirm={async () => {
            setShowHardwareAccelConfirm(false)
            setIsRelaunching(true)
            try {
              await patchAppConfig({ disableHardwareAcceleration: pendingHardwareAccelValue })
              await relaunchApp()
            } catch (e) {
              toast.error(String(e))
              setIsRelaunching(false)
            }
          }}
        />
      )}
      {showWindowFrameConfirm && (
        <BaseConfirmModal
          isOpen={showWindowFrameConfirm}
          title={t('settings.windowFrame.confirm.title')}
          content={t('settings.windowFrame.confirm.content')}
          onCancel={() => {
            setShowWindowFrameConfirm(false)
            setPendingWindowFrameValue(false)
          }}
          onConfirm={async () => {
            setShowWindowFrameConfirm(false)
            setIsRelaunching(true)
            try {
              await patchAppConfig({ useWindowFrame: pendingWindowFrameValue })
              await relaunchApp()
            } catch (e) {
              toast.error(String(e))
              setIsRelaunching(false)
            }
          }}
        />
      )}
      <SettingCard title="Appearance & Window">
        <SettingItem title={t('settings.backgroundColor')} divider>
          <Tabs
            size="sm"
            color="primary"
            selectedKey={appTheme}
            onSelectionChange={(key) => {
              setTheme(key.toString())
              patchAppConfig({ appTheme: key as AppTheme })
            }}
          >
            <Tab key="system" title={t('settings.backgroundAuto')} />
            <Tab key="dark" title={t('settings.backgroundDark')} />
            <Tab key="light" title={t('settings.backgroundLight')} />
          </Tabs>
        </SettingItem>
        <SettingItem
          title={t('settings.theme')}
          actions={
            <>
              <Button
                size="sm"
                isLoading={fetching}
                isIconOnly
                title={t('settings.fetchTheme')}
                variant="light"
                onPress={async () => {
                  setFetching(true)
                  try {
                    await fetchThemes()
                    setCustomThemes(await resolveThemes())
                  } catch (e) {
                    toast.error(String(e))
                  } finally {
                    setFetching(false)
                  }
                }}
              >
                <IoMdCloudDownload className="text-lg" />
              </Button>
              <Button
                size="sm"
                isIconOnly
                title={t('settings.importTheme')}
                variant="light"
                onPress={async () => {
                  const files = await getFilePath(['css'])
                  if (!files) return
                  try {
                    await importThemes(files)
                    setCustomThemes(await resolveThemes())
                  } catch (e) {
                    toast.error(String(e))
                  }
                }}
              >
                <BiSolidFileImport className="text-lg" />
              </Button>
              <Button
                size="sm"
                isIconOnly
                title={t('settings.editTheme')}
                variant="light"
                onPress={() => setOpenCSSEditor(true)}
              >
                <MdEditDocument className="text-lg" />
              </Button>
            </>
          }
          divider
        >
          {customThemes && (
            <Select
              classNames={{ trigger: 'data-[hover=true]:bg-default-200' }}
              className="w-[155px] max-w-full"
              size="sm"
              selectedKeys={new Set([customTheme])}
              aria-label={t('settings.selectTheme')}
              disallowEmptySelection={true}
              onSelectionChange={async (v) => {
                try {
                  await patchAppConfig({ customTheme: v.currentKey as string })
                } catch (e) {
                  toast.error(String(e))
                }
              }}
            >
              {customThemes.map((theme) => (
                <SelectItem key={theme.key}>{theme.label}</SelectItem>
              ))}
            </Select>
          )}
        </SettingItem>
        <SettingItem title={t('mihomo.proxyColumns.title')} divider>
          <Select
            classNames={{ trigger: 'data-[hover=true]:bg-default-200' }}
            className="w-[130px] max-w-full"
            size="sm"
            selectedKeys={new Set([proxyCols])}
            aria-label={t('mihomo.proxyColumns.title')}
            disallowEmptySelection={true}
            onSelectionChange={async (v) => {
              await patchAppConfig({ proxyCols: v.currentKey as 'auto' | '1' | '2' | '3' | '4' })
            }}
          >
            <SelectItem key="auto">{t('mihomo.proxyColumns.auto')}</SelectItem>
            <SelectItem key="1">{t('mihomo.proxyColumns.one')}</SelectItem>
            <SelectItem key="2">{t('mihomo.proxyColumns.two')}</SelectItem>
            <SelectItem key="3">{t('mihomo.proxyColumns.three')}</SelectItem>
            <SelectItem key="4">{t('mihomo.proxyColumns.four')}</SelectItem>
          </Select>
        </SettingItem>
        <SettingItem title={t('settings.useWindowFrame')} divider>
          <Switch
            size="sm"
            isSelected={useWindowFrame}
            isDisabled={isRelaunching}
            onValueChange={(v) => {
              if (isRelaunching) return
              setPendingWindowFrameValue(v)
              setShowWindowFrameConfirm(true)
            }}
          />
        </SettingItem>
        <SettingItem
          title={t('settings.disableHardwareAcceleration')}
          actions={
            <SimpleTooltip content={t('settings.disableHardwareAccelerationTooltip')}>
              <Button isIconOnly size="sm" variant="light">
                <IoIosHelpCircle className="text-lg" />
              </Button>
            </SimpleTooltip>
          }
        >
          <Switch
            size="sm"
            isSelected={disableHardwareAcceleration}
            isDisabled={isRelaunching}
            onValueChange={(v) => {
              if (isRelaunching) return
              setPendingHardwareAccelValue(v)
              setShowHardwareAccelConfirm(true)
            }}
          />
        </SettingItem>
      </SettingCard>
    </>
  )
}

export default AppearanceConfig
