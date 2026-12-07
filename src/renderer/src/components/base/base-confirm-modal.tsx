import React from 'react'
import { useTranslation } from 'react-i18next'
import BottomSheet from '@renderer/components/mobile/bottom-sheet'
import { Button } from '@renderer/components/ui/button'

interface Props {
  title: string
  content: string
  onCancel: () => void
  onConfirm: () => void
  isOpen: boolean
  cancelText?: string
  confirmText?: string
  isLoading?: boolean
  confirmDisabled?: boolean
}

const BaseConfirmModal: React.FC<Props> = (props) => {
  const { t } = useTranslation()
  const {
    title,
    content,
    onCancel,
    onConfirm,
    isOpen,
    cancelText,
    confirmText,
    isLoading,
    confirmDisabled
  } = props

  return (
    <BottomSheet open={isOpen} onClose={onCancel} title={title} preventDismiss={Boolean(isLoading)}>
      <div className="space-y-3">
        <p className="text-xs leading-relaxed text-default-600">{content}</p>
        <div className="grid grid-cols-2 gap-2">
          <Button size="sm" variant="outline" disabled={isLoading} onClick={onCancel}>
            {cancelText ?? t('common.cancel')}
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={isLoading || confirmDisabled}
            onClick={onConfirm}
          >
            {isLoading ? '...' : (confirmText ?? t('common.confirm'))}
          </Button>
        </div>
      </div>
    </BottomSheet>
  )
}

export default BaseConfirmModal
