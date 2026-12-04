import React, { useEffect, useState } from 'react'
import { Button, Input, Switch } from '@heroui/react'
import { SimpleTooltip } from '@renderer/components/ui/tooltip'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import debounce from '@renderer/utils/debounce'
import { IoIosHelpCircle } from 'react-icons/io'
import { version } from '@renderer/utils/init'
import { useTranslation } from 'react-i18next'
import { DEFAULT_YAML_MAX_ALIAS_COUNT } from '../../../../shared/appConfig'
import SettingItem from '../base/base-setting-item'
import SettingCard from '../base/base-setting-card'

const SubscriptionConfig: React.FC = () => {
  const { t } = useTranslation()
  const { appConfig, patchAppConfig } = useAppConfig()
  const {
    autoUpdateProfileOnStart = true,
    userAgent,
    subscriptionTimeout = 30000,
    yamlMaxAliasCount = DEFAULT_YAML_MAX_ALIAS_COUNT
  } = appConfig || {}

  const [ua, setUa] = useState(userAgent)
  const [yamlMaxAliasCountInput, setYamlMaxAliasCountInput] = useState(String(yamlMaxAliasCount))
  const setUaDebounce = debounce((v: string) => {
    patchAppConfig({ userAgent: v })
  }, 500)

  useEffect(() => {
    setYamlMaxAliasCountInput(String(yamlMaxAliasCount))
  }, [yamlMaxAliasCount])

  return (
    <SettingCard title="Subscriptions & Parser">
      <SettingItem title={t('settings.autoUpdateProfileOnStart')} divider>
        <Switch
          size="sm"
          isSelected={autoUpdateProfileOnStart}
          onValueChange={(v) => patchAppConfig({ autoUpdateProfileOnStart: v })}
        />
      </SettingItem>
      <SettingItem title={t('mihomo.userAgent')} divider>
        <Input
          size="sm"
          className="w-[155px] max-w-full"
          value={ua}
          placeholder={t('mihomo.userAgentPlaceholder', { version })}
          onValueChange={(v) => {
            setUa(v)
            setUaDebounce(v)
          }}
        />
      </SettingItem>
      <SettingItem title={t('settings.subscriptionTimeout')} divider>
        <div className="flex items-center gap-2">
          <Input
            size="sm"
            className="w-25"
            type="number"
            value={(subscriptionTimeout / 1000)?.toString()}
            onValueChange={async (v: string) => {
              const num = parseInt(v, 10)
              if (!Number.isFinite(num)) return
              await patchAppConfig({ subscriptionTimeout: num * 1000 })
            }}
            onBlur={async (e) => {
              let num = parseInt(e.target.value, 10)
              if (isNaN(num)) num = 30
              if (num < 30) num = 30
              await patchAppConfig({ subscriptionTimeout: num * 1000 })
            }}
          />
          <span className="text-default-500">{t('common.seconds')}</span>
        </div>
      </SettingItem>
      <SettingItem
        title={t('mihomo.yamlMaxAliasCount')}
        actions={
          <SimpleTooltip content={t('mihomo.yamlMaxAliasCount.tooltip')}>
            <Button isIconOnly size="sm" variant="light">
              <IoIosHelpCircle className="text-lg" />
            </Button>
          </SimpleTooltip>
        }
      >
        <Input
          size="sm"
          className="w-25"
          type="number"
          min={-1}
          value={yamlMaxAliasCountInput}
          aria-label={t('mihomo.yamlMaxAliasCount')}
          onValueChange={setYamlMaxAliasCountInput}
          onBlur={async () => {
            const value = yamlMaxAliasCountInput.trim()
            const next = Number(value)
            if (!value || !Number.isInteger(next) || next < -1) {
              setYamlMaxAliasCountInput(String(yamlMaxAliasCount))
              return
            }
            if (
              (next === -1 || next > DEFAULT_YAML_MAX_ALIAS_COUNT) &&
              !window.confirm(t('mihomo.yamlMaxAliasCount.warning'))
            ) {
              setYamlMaxAliasCountInput(String(yamlMaxAliasCount))
              return
            }
            await patchAppConfig({ yamlMaxAliasCount: next })
          }}
        />
      </SettingItem>
    </SettingCard>
  )
}

export default SubscriptionConfig
