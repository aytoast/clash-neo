import React from 'react'
import { toast } from '@renderer/components/base/toast'
import { Button, Select, SelectItem } from '@heroui/react'
import { BiCopy } from 'react-icons/bi'
import { copyEnv } from '@renderer/utils/ipc'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import { platform } from '@renderer/utils/init'
import { useTranslation } from 'react-i18next'
import SettingItem from '../base/base-setting-item'
import SettingCard from '../base/base-setting-card'

const ShellEnvConfig: React.FC = () => {
  const { t } = useTranslation()
  const { appConfig, patchAppConfig } = useAppConfig()
  const { envType = [platform === 'win32' ? 'powershell' : 'bash'] } = appConfig || {}

  return (
    <SettingCard title="Shell Environment">
      <SettingItem
        title={t('settings.envType')}
        actions={envType.map((type) => (
          <Button
            key={type}
            title={type}
            isIconOnly
            size="sm"
            variant="light"
            onPress={() => copyEnv(type)}
          >
            <BiCopy className="text-lg" />
          </Button>
        ))}
      >
        <Select
          classNames={{ trigger: 'data-[hover=true]:bg-default-200' }}
          className="w-37.5"
          size="sm"
          selectionMode="multiple"
          selectedKeys={new Set(envType)}
          aria-label={t('settings.envType')}
          disallowEmptySelection={true}
          onSelectionChange={async (v) => {
            try {
              await patchAppConfig({
                envType: Array.from(v) as ('bash' | 'cmd' | 'powershell' | 'fish' | 'nushell')[]
              })
            } catch (e) {
              toast.error(String(e))
            }
          }}
        >
          <SelectItem key="bash">Bash</SelectItem>
          <SelectItem key="cmd">CMD</SelectItem>
          <SelectItem key="powershell">PowerShell</SelectItem>
          <SelectItem key="fish">Fish</SelectItem>
          <SelectItem key="nushell">Nushell</SelectItem>
        </Select>
      </SettingItem>
    </SettingCard>
  )
}

export default ShellEnvConfig
