import {
  Button,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
  Switch
} from '@heroui/react'
import React from 'react'
import { useTranslation } from 'react-i18next'
import { HiOutlineAdjustmentsHorizontal } from 'react-icons/hi2'
import { MdEdit } from 'react-icons/md'

interface Props {
  enabled: boolean
  disabled?: boolean
  onChange: (enabled: boolean) => void
}

const EditModeMenu: React.FC<Props> = (props) => {
  const { t } = useTranslation()
  const { enabled, disabled, onChange } = props
  const settingsLabel = t('common.settings', 'Settings')
  const editModeLabel = t('rules.actions.editMode', 'Edit mode')
  return (
    <Dropdown placement="bottom-end">
      <DropdownTrigger>
        <Button
          size="sm"
          isIconOnly
          variant="light"
          className="app-nodrag"
          title={settingsLabel}
          aria-label={settingsLabel}
        >
          <HiOutlineAdjustmentsHorizontal className="text-lg" />
        </Button>
      </DropdownTrigger>
      <DropdownMenu aria-label={settingsLabel} onAction={() => onChange(!enabled)}>
        <DropdownItem
          key="edit"
          isDisabled={disabled}
          startContent={<MdEdit className="text-lg" />}
          endContent={
            <Switch
              size="sm"
              aria-label={editModeLabel}
              isSelected={enabled}
              isReadOnly
              tabIndex={-1}
              className="pointer-events-none"
            />
          }
        >
          {editModeLabel}
        </DropdownItem>
      </DropdownMenu>
    </Dropdown>
  )
}

export default EditModeMenu
