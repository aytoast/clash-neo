import React, { useCallback } from 'react'
import { getOverride, mihomoHotReloadConfig, setOverride } from '@renderer/utils/ipc'
import { useTranslation } from 'react-i18next'
import { BaseEditFileModal } from '../base/base-editor'

interface Props {
  id: string
  language: 'javascript' | 'yaml'
  onClose: () => void
}

const EditFileModal: React.FC<Props> = ({ id, language, onClose }) => {
  const { t } = useTranslation()
  const ext = language === 'javascript' ? 'js' : 'yaml'
  const load = useCallback(() => getOverride(id, ext), [id, ext])
  const save = useCallback(
    async (content: string) => {
      await setOverride(id, ext, content)
      await mihomoHotReloadConfig()
    },
    [id, ext]
  )

  return (
    <BaseEditFileModal
      language={language}
      header={t('override.editFile.title', {
        type:
          language === 'javascript' ? t('override.editFile.script') : t('override.editFile.config')
      })}
      load={load}
      save={save}
      onClose={onClose}
    />
  )
}

export default EditFileModal
