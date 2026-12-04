import React, { useState } from 'react'
import { Button, Input, Select, SelectItem, Switch } from '@heroui/react'
import { SimpleTooltip } from '@renderer/components/ui/tooltip'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import { useProfileConfig } from '@renderer/hooks/use-profile-config'
import debounce from '@renderer/utils/debounce'
import { MdDeleteForever } from 'react-icons/md'
import { IoIosArrowDown, IoIosHelpCircle } from 'react-icons/io'
import { useTranslation } from 'react-i18next'
import SettingItem from '../base/base-setting-item'
import SettingCard from '../base/base-setting-card'

interface SsidProfileEntry {
  ssid: string
  profileId: string
}

const TrafficBehaviorConfig: React.FC = () => {
  const { t } = useTranslation()
  const { appConfig, patchAppConfig } = useAppConfig()
  const { profileConfig } = useProfileConfig()
  const { items: profileItems = [] } = profileConfig || {}
  const {
    useHotReloadProfile = false,
    hotReloadProfileAutoCloseConnection = false,
    delayTestConcurrency,
    delayTestTimeout,
    autoCloseConnection = true,
    autoCloseConnectionOnlyGroup = false,
    pauseSSID = [],
    disableDnsOnPauseSSID = false,
    delayTestUrl,
    ssidProfileMap = {},
    ssidProfileRestore = false
  } = appConfig || {}

  const [url, setUrl] = useState(delayTestUrl)
  const [wifiOpen, setWifiOpen] = useState(false)
  const [pauseSSIDInput, setPauseSSIDInput] = useState(pauseSSID)
  const [ssidProfileEntriesInput, setSsidProfileEntriesInput] = useState<SsidProfileEntry[]>(() =>
    Object.entries(ssidProfileMap).map(([ssid, profileId]) => ({
      ssid,
      profileId
    }))
  )

  const setUrlDebounce = debounce((v: string) => {
    patchAppConfig({ delayTestUrl: v })
  }, 500)

  const handleSaveSsidProfileMap = (entries: SsidProfileEntry[]): void => {
    const map: Record<string, string> = {}
    entries.forEach((entry) => {
      if (entry.ssid.trim()) {
        map[entry.ssid.trim()] = entry.profileId
      }
    })
    setSsidProfileEntriesInput(entries)
    patchAppConfig({ ssidProfileMap: map })
  }

  const hasSsidProfileChanges = (): boolean => {
    const currentMap: Record<string, string> = {}
    ssidProfileEntriesInput.forEach((entry) => {
      if (entry.ssid.trim()) {
        currentMap[entry.ssid.trim()] = entry.profileId
      }
    })
    if (Object.keys(currentMap).length !== Object.keys(ssidProfileMap).length) return true
    return Object.entries(currentMap).some(
      ([ssid, profileId]) => ssidProfileMap[ssid] !== profileId
    )
  }

  const wifiRuleCount = pauseSSID.length + Object.keys(ssidProfileMap).length

  return (
    <>
      <SettingCard title="Delay Test & Connections">
        <SettingItem title={t('mihomo.delayTest.url')} divider>
          <Input
            size="sm"
            className="w-[155px] max-w-full"
            value={url}
            placeholder={t('mihomo.delayTest.urlPlaceholder')}
            onValueChange={(v) => {
              setUrl(v)
              setUrlDebounce(v)
            }}
          />
        </SettingItem>
        <SettingItem title={t('mihomo.delayTest.concurrency')} divider>
          <Input
            type="number"
            size="sm"
            className="w-[155px] max-w-full"
            value={delayTestConcurrency?.toString()}
            placeholder={t('mihomo.delayTest.concurrencyPlaceholder')}
            onValueChange={(v) => {
              const num = parseInt(v, 10)
              if (!Number.isFinite(num)) return
              patchAppConfig({ delayTestConcurrency: num })
            }}
          />
        </SettingItem>
        <SettingItem title={t('mihomo.delayTest.timeout')} divider>
          <Input
            type="number"
            size="sm"
            className="w-[155px] max-w-full"
            value={delayTestTimeout?.toString()}
            placeholder={t('mihomo.delayTest.timeoutPlaceholder')}
            onValueChange={(v) => {
              const num = parseInt(v, 10)
              if (!Number.isFinite(num)) return
              patchAppConfig({ delayTestTimeout: num })
            }}
          />
        </SettingItem>
        <SettingItem
          title={t('mihomo.hotReloadProfile.title')}
          actions={
            <SimpleTooltip content={t('mihomo.hotReloadProfile.tooltip')}>
              <Button isIconOnly size="sm" variant="light">
                <IoIosHelpCircle className="text-lg" />
              </Button>
            </SimpleTooltip>
          }
          divider
        >
          <Switch
            size="sm"
            isSelected={useHotReloadProfile}
            onValueChange={(v) => patchAppConfig({ useHotReloadProfile: v })}
          />
        </SettingItem>
        {useHotReloadProfile && (
          <SettingItem
            title={t('mihomo.hotReloadProfile.autoCloseConnection')}
            actions={
              <SimpleTooltip content={t('mihomo.hotReloadProfile.autoCloseConnectionTooltip')}>
                <Button isIconOnly size="sm" variant="light">
                  <IoIosHelpCircle className="text-lg" />
                </Button>
              </SimpleTooltip>
            }
            divider
          >
            <Switch
              size="sm"
              isSelected={hotReloadProfileAutoCloseConnection}
              onValueChange={(v) => patchAppConfig({ hotReloadProfileAutoCloseConnection: v })}
            />
          </SettingItem>
        )}
        <SettingItem title={t('mihomo.autoCloseConnection')} divider={autoCloseConnection}>
          <Switch
            size="sm"
            isSelected={autoCloseConnection}
            onValueChange={(v) => patchAppConfig({ autoCloseConnection: v })}
          />
        </SettingItem>
        {autoCloseConnection && (
          <SettingItem
            title={t('mihomo.autoCloseConnectionOnlyGroup')}
            actions={
              <SimpleTooltip content={t('mihomo.autoCloseConnectionOnlyGroupTooltip')}>
                <Button isIconOnly size="sm" variant="light">
                  <IoIosHelpCircle className="text-lg" />
                </Button>
              </SimpleTooltip>
            }
          >
            <Switch
              size="sm"
              isSelected={autoCloseConnectionOnlyGroup}
              onValueChange={(v) => patchAppConfig({ autoCloseConnectionOnlyGroup: v })}
            />
          </SettingItem>
        )}
      </SettingCard>

      <SettingCard title="Wi-Fi Automation">
        <SettingItem title={`SSID Rules (${wifiRuleCount})`} divider={wifiOpen}>
          <Button
            size="sm"
            variant="flat"
            endContent={
              <IoIosArrowDown
                className={`text-sm transition-transform ${wifiOpen ? 'rotate-180' : ''}`}
              />
            }
            onPress={() => setWifiOpen((v) => !v)}
          >
            {wifiOpen ? 'Collapse' : 'Configure'}
          </Button>
        </SettingItem>
        {wifiOpen && (
          <>
            <SettingItem title={t('mihomo.pauseSSID.title')}>
              {pauseSSIDInput.join('') !== pauseSSID.join('') && (
                <Button
                  size="sm"
                  color="primary"
                  onPress={() => patchAppConfig({ pauseSSID: pauseSSIDInput })}
                >
                  {t('common.confirm')}
                </Button>
              )}
            </SettingItem>
            <div className="flex flex-col items-stretch mt-2">
              {[...pauseSSIDInput, ''].map((ssid, index) => (
                <div key={index} className="flex mb-2">
                  <Input
                    size="sm"
                    fullWidth
                    placeholder="SSID"
                    value={ssid || ''}
                    onValueChange={(v) => {
                      if (index === pauseSSIDInput.length) {
                        setPauseSSIDInput([...pauseSSIDInput, v])
                      } else {
                        setPauseSSIDInput(pauseSSIDInput.map((a, i) => (i === index ? v : a)))
                      }
                    }}
                  />
                  {index < pauseSSIDInput.length && (
                    <Button
                      className="ml-2"
                      size="sm"
                      variant="flat"
                      color="warning"
                      onPress={() =>
                        setPauseSSIDInput(pauseSSIDInput.filter((_, i) => i !== index))
                      }
                    >
                      <MdDeleteForever className="text-lg" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
            <SettingItem title={t('mihomo.disableDnsOnPauseSSID')} divider>
              <Switch
                size="sm"
                isSelected={disableDnsOnPauseSSID}
                onValueChange={(v) => patchAppConfig({ disableDnsOnPauseSSID: v })}
              />
            </SettingItem>
            <SettingItem title={t('mihomo.ssidProfile.title')}>
              {hasSsidProfileChanges() && (
                <Button
                  size="sm"
                  color="primary"
                  onPress={() => handleSaveSsidProfileMap(ssidProfileEntriesInput)}
                >
                  {t('common.confirm')}
                </Button>
              )}
            </SettingItem>
            <div className="flex flex-col items-stretch mt-2">
              {[...ssidProfileEntriesInput, { ssid: '', profileId: '' }].map((entry, index) => (
                <div key={index} className="flex mb-2 gap-2">
                  <Input
                    size="sm"
                    className="flex-1"
                    placeholder="SSID"
                    value={entry.ssid}
                    onValueChange={(v) => {
                      if (index === ssidProfileEntriesInput.length) {
                        setSsidProfileEntriesInput([
                          ...ssidProfileEntriesInput,
                          { ssid: v, profileId: '' }
                        ])
                      } else {
                        setSsidProfileEntriesInput(
                          ssidProfileEntriesInput.map((e, i) =>
                            i === index ? { ...e, ssid: v } : e
                          )
                        )
                      }
                    }}
                  />
                  <Select
                    classNames={{ trigger: 'data-[hover=true]:bg-default-200' }}
                    className="flex-1"
                    size="sm"
                    aria-label={t('mihomo.ssidProfile.selectProfile')}
                    selectedKeys={entry.profileId ? new Set([entry.profileId]) : new Set()}
                    placeholder={t('mihomo.ssidProfile.selectProfile')}
                    disallowEmptySelection
                    onSelectionChange={(v) => {
                      const profileId = v.currentKey || ''
                      if (index === ssidProfileEntriesInput.length) {
                        setSsidProfileEntriesInput([
                          ...ssidProfileEntriesInput,
                          { ssid: '', profileId }
                        ])
                      } else {
                        setSsidProfileEntriesInput(
                          ssidProfileEntriesInput.map((e, i) =>
                            i === index ? { ...e, profileId } : e
                          )
                        )
                      }
                    }}
                  >
                    {profileItems.map((item) => (
                      <SelectItem key={item.id}>{item.name}</SelectItem>
                    ))}
                  </Select>
                  {index < ssidProfileEntriesInput.length && (
                    <Button
                      size="sm"
                      variant="flat"
                      color="warning"
                      onPress={() =>
                        setSsidProfileEntriesInput(
                          ssidProfileEntriesInput.filter((_, i) => i !== index)
                        )
                      }
                    >
                      <MdDeleteForever className="text-lg" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
            <SettingItem title={t('mihomo.ssidProfile.restore')}>
              <Switch
                size="sm"
                isSelected={ssidProfileRestore}
                onValueChange={(v) => patchAppConfig({ ssidProfileRestore: v })}
              />
            </SettingItem>
          </>
        )}
      </SettingCard>
    </>
  )
}

export default TrafficBehaviorConfig
