import { toast } from '@renderer/components/base/toast'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import React, { KeyboardEvent, useEffect, useState } from 'react'
import { LuX } from 'react-icons/lu'
import { platform } from '@renderer/utils/init'
import { registerShortcut } from '@renderer/utils/ipc'
import { useTranslation } from 'react-i18next'
import SettingItem from '../base/base-setting-item'
import SettingCard from '../base/base-setting-card'

const keyMap = {
  Backquote: '`',
  Backslash: '\\',
  BracketLeft: '[',
  BracketRight: ']',
  Comma: ',',
  Equal: '=',
  Minus: '-',
  Plus: 'PLUS',
  Period: '.',
  Quote: "'",
  Semicolon: ';',
  Slash: '/',
  Backspace: 'Backspace',
  CapsLock: 'Capslock',
  ContextMenu: 'Contextmenu',
  Space: 'Space',
  Tab: 'Tab',
  Convert: 'Convert',
  Delete: 'Delete',
  End: 'End',
  Help: 'Help',
  Home: 'Home',
  PageDown: 'Pagedown',
  PageUp: 'Pageup',
  Escape: 'Esc',
  PrintScreen: 'Printscreen',
  ScrollLock: 'Scrolllock',
  Pause: 'Pause',
  Insert: 'Insert',
  Suspend: 'Suspend'
}

const ShortcutConfig: React.FC = () => {
  const { t } = useTranslation()
  const { appConfig, patchAppConfig } = useAppConfig()
  const {
    showWindowShortcut = '',
    showFloatingWindowShortcut = '',
    triggerTunShortcut = '',
    quitWithoutCoreShortcut = '',
    restartAppShortcut = '',
    copyEnvShortcut = ''
  } = appConfig || {}

  return (
    <SettingCard title={t('shortcuts.title')}>
      <SettingItem title={t('shortcuts.toggleWindow')} divider>
        <ShortcutInput
          value={showWindowShortcut}
          patchAppConfig={patchAppConfig}
          action="showWindowShortcut"
        />
      </SettingItem>
      <SettingItem title={t('shortcuts.toggleFloatingWindow')} divider>
        <ShortcutInput
          value={showFloatingWindowShortcut}
          patchAppConfig={patchAppConfig}
          action="showFloatingWindowShortcut"
        />
      </SettingItem>
      <SettingItem title={t('shortcuts.toggleTun')} divider>
        <ShortcutInput
          value={triggerTunShortcut}
          patchAppConfig={patchAppConfig}
          action="triggerTunShortcut"
        />
      </SettingItem>
      <SettingItem title={t('shortcuts.toggleLightMode')} divider>
        <ShortcutInput
          value={quitWithoutCoreShortcut}
          patchAppConfig={patchAppConfig}
          action="quitWithoutCoreShortcut"
        />
      </SettingItem>
      <SettingItem title={t('shortcuts.restartApp')} divider>
        <ShortcutInput
          value={restartAppShortcut}
          patchAppConfig={patchAppConfig}
          action="restartAppShortcut"
        />
      </SettingItem>
      <SettingItem title={t('shortcuts.copyEnv')}>
        <ShortcutInput
          value={copyEnvShortcut}
          patchAppConfig={patchAppConfig}
          action="copyEnvShortcut"
        />
      </SettingItem>
    </SettingCard>
  )
}

const ShortcutInput: React.FC<{
  value: string
  action: string
  patchAppConfig: (value: Partial<IAppConfig>) => Promise<void>
}> = (props) => {
  const { t } = useTranslation()
  const { value, action, patchAppConfig } = props
  const [inputValue, setInputValue] = useState(value)

  useEffect(() => {
    setInputValue(value)
  }, [value])

  const parseShortcut = (
    event: KeyboardEvent<HTMLInputElement>,
    setKey: { (value: React.SetStateAction<string>): void; (arg0: string): void }
  ): void => {
    event.preventDefault()
    let code = event.code
    const key = event.key
    if (code === 'Backspace') {
      setKey('')
    } else {
      let newValue = ''
      if (event.ctrlKey) {
        newValue = 'Ctrl'
      }
      if (event.shiftKey) {
        newValue = `${newValue}${newValue.length > 0 ? '+' : ''}Shift`
      }
      if (event.metaKey) {
        newValue = `${newValue}${newValue.length > 0 ? '+' : ''}${platform === 'darwin' ? 'Command' : 'Super'}`
      }
      if (event.altKey) {
        newValue = `${newValue}${newValue.length > 0 ? '+' : ''}Alt`
      }
      if (code.startsWith('Key')) {
        code = code.substring(3)
      } else if (code.startsWith('Digit')) {
        code = code.substring(5)
      } else if (code.startsWith('Arrow')) {
        code = code.substring(5)
      } else if (key.startsWith('Arrow')) {
        code = key.substring(5)
      } else if (code.startsWith('Intl')) {
        code = code.substring(4)
      } else if (code.startsWith('Numpad')) {
        // Electron 加速键表只接受 num0-num9/numdec/numadd/numsub/nummult/numdiv，
        // 解析时整体转小写，'NumSubtract' 这类驼峰名匹配不上会导致注册失败
        if (code === 'NumpadAdd') code = 'numadd'
        else if (code === 'NumpadSubtract') code = 'numsub'
        else if (code === 'NumpadMultiply') code = 'nummult'
        else if (code === 'NumpadDivide') code = 'numdiv'
        else if (code === 'NumpadDecimal') code = 'numdec'
        else if (key.length === 1) code = 'Num' + code.substring(6)
        else code = key
      } else if (/F\d+/.test(code)) {
        // f1-f12
      } else if (keyMap[code] !== undefined) {
        code = keyMap[code]
      } else {
        code = ''
      }
      setKey(`${newValue}${newValue.length > 0 && code.length > 0 ? '+' : ''}${code}`)
    }
  }
  return (
    <div className="flex items-center justify-end gap-2">
      {inputValue !== value && (
        <Button
          size="sm"
          onClick={async () => {
            try {
              if (await registerShortcut(value, inputValue, action)) {
                await patchAppConfig({ [action]: inputValue })
                window.electron.ipcRenderer.send('updateTrayMenu')
              } else {
                toast.error(t('common.error.shortcutRegistrationFailed'))
              }
            } catch (e) {
              toast.error(t('common.error.shortcutRegistrationFailedWithError', { error: e }))
            }
          }}
        >
          {t('common.confirm')}
        </Button>
      )}
      <div className="relative w-[155px] max-w-full">
        <Input
          readOnly
          placeholder={t('shortcuts.input.placeholder')}
          onKeyDown={(e) => {
            parseShortcut(e, setInputValue)
          }}
          value={inputValue}
          className={inputValue ? 'pr-7' : undefined}
        />
        {inputValue && (
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Clear shortcut"
            className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            onClick={() => setInputValue('')}
          >
            <LuX className="size-3" />
          </Button>
        )}
      </div>
    </div>
  )
}

export default ShortcutConfig
