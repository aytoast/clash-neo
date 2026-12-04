import React from 'react'
import { toast } from '@renderer/components/base/toast'
import { Select, SelectItem } from '@heroui/react'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import { restartCore } from '@renderer/utils/ipc'
import { platform } from '@renderer/utils/init'
import { useTranslation } from 'react-i18next'
import SettingItem from '../base/base-setting-item'
import SettingCard from '../base/base-setting-card'

const CoreOptionsConfig: React.FC = () => {
  const { t } = useTranslation()
  const { appConfig, patchAppConfig } = useAppConfig()
  const { mihomoCpuPriority = 'PRIORITY_NORMAL' } = appConfig || {}

  if (platform !== 'win32') return null

  return (
    <SettingCard title="Core Options">
      <SettingItem title={t('mihomo.cpuPriority.title')}>
        <Select
          classNames={{ trigger: 'data-[hover=true]:bg-default-200' }}
          className="w-37.5"
          size="sm"
          selectedKeys={new Set([mihomoCpuPriority])}
          disallowEmptySelection={true}
          onSelectionChange={async (v) => {
            try {
              await patchAppConfig({
                mihomoCpuPriority: v.currentKey as Priority
              })
              await restartCore()
            } catch (e) {
              toast.error(String(e))
            }
          }}
        >
          <SelectItem key="PRIORITY_HIGHEST">{t('mihomo.cpuPriority.realtime')}</SelectItem>
          <SelectItem key="PRIORITY_HIGH">{t('mihomo.cpuPriority.high')}</SelectItem>
          <SelectItem key="PRIORITY_ABOVE_NORMAL">{t('mihomo.cpuPriority.aboveNormal')}</SelectItem>
          <SelectItem key="PRIORITY_NORMAL">{t('mihomo.cpuPriority.normal')}</SelectItem>
          <SelectItem key="PRIORITY_BELOW_NORMAL">{t('mihomo.cpuPriority.belowNormal')}</SelectItem>
          <SelectItem key="PRIORITY_LOW">{t('mihomo.cpuPriority.low')}</SelectItem>
        </Select>
      </SettingItem>
    </SettingCard>
  )
}

export default CoreOptionsConfig
