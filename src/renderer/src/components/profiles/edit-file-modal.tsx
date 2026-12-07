import { Button } from '@heroui/react'
import React, { useCallback } from 'react'
import { getProfileStr, setProfileStr } from '@renderer/utils/ipc'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { BaseEditFileModal } from '../base/base-editor'

interface Props {
  id: string
  onClose: () => void
}

const EditFileModal: React.FC<Props> = ({ id, onClose }) => {
  const navigate = useNavigate()
  const { t } = useTranslation()
  const load = useCallback(() => getProfileStr(id), [id])
  const save = useCallback((content: string) => setProfileStr(id, content), [id])

  return (
    <BaseEditFileModal
      language="yaml"
      headerClassName="flex"
      header={
        <div className="flex justify-start">
          <div className="flex items-center">{t('profiles.editFile.title')}</div>
          <small className="ml-2 text-foreground-500">
            {t('profiles.editFile.notice')}
            <Button
              size="sm"
              color="primary"
              variant="light"
              className="app-nodrag"
              onPress={() => {
                onClose()
                navigate('/override')
              }}
            >
              {t('profiles.editFile.override')}
            </Button>
            {t('profiles.editFile.feature')}
          </small>
        </div>
      }
      load={load}
      save={save}
      onClose={onClose}
    />
  )
}

export default EditFileModal
