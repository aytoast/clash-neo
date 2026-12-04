import {
  Button,
  Card,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
  Modal,
  ModalBody,
  ModalContent,
  ModalHeader
} from '@heroui/react'
import { IoMdMore } from 'react-icons/io'
import React, { Key, useMemo, useState } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { exportLocalConfig, getProfileStr, openFile, setProfileStr } from '@renderer/utils/ipc'
import { toast } from '@renderer/components/base/toast'
import { useProfileConfig } from '@renderer/hooks/use-profile-config'
import { useTranslation } from 'react-i18next'
import { parse, stringify } from 'yaml'
import { cleanProxiesList } from '@renderer/utils/clean-nodes'
import { calcTraffic } from '@renderer/utils/calc'
import dayjs from '@renderer/utils/dayjs'
import { isReviewCurrentVersion } from '@renderer/review/version'
import BaseConfirmModal from '../base/base-confirm-modal'
import LocalNodes from '../local/local-nodes'
import { canEditProfileFile, isLocalProfile } from '../../../../shared/local-config'
import EditTunnelsModal from './edit-tunnels-modal'
import EditInfoModal from './edit-info-modal'
import EditFileModal from './edit-file-modal'
import QrCodeModal from './qr-code-modal'
import ProfileCardContent from './profile-card-content'

interface Props {
  info: IProfileItem
  isCurrent: boolean
  isSource?: boolean
  addProfileItem: (item: Partial<IProfileItem>) => Promise<void>
  updateProfileItem: (item: IProfileItem) => Promise<void>
  removeProfileItem: (id: string) => Promise<void>
  mutateProfileConfig: () => void
  onPress?: () => Promise<void>
}

interface MenuItem {
  key: string
  label: string
  showDivider: boolean
  color: 'default' | 'danger'
  className: string
}
const ProfileItem: React.FC<Props> = (props) => {
  const { t } = useTranslation()
  const { changeCurrentProfile } = useProfileConfig()
  const {
    info,
    isSource = false,
    removeProfileItem,
    mutateProfileConfig,
    updateProfileItem,
    onPress,
    isCurrent
  } = props
  const [openInfoEditor, setOpenInfoEditor] = useState(false)
  const [openFileEditor, setOpenFileEditor] = useState(false)
  const [openTunnelsEditor, setOpenTunnelsEditor] = useState(false)
  const [openQrCode, setOpenQrCode] = useState(false)
  const [openLocalNodes, setOpenLocalNodes] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const {
    attributes,
    listeners,
    setNodeRef,
    transform: tf,
    transition,
    isDragging
  } = useSortable({
    id: info.id
  })
  const transform = tf ? { x: tf.x, y: tf.y, scaleX: 1, scaleY: 1 } : null
  const [isActuallyDragging, setIsActuallyDragging] = useState(false)
  const [clickStartPos, setClickStartPos] = useState<{ x: number; y: number } | null>(null)

  const menuItems: MenuItem[] = useMemo(() => {
    const editableProfile = canEditProfileFile(info)
    const list: MenuItem[] = []
    if (editableProfile) {
      list.push({
        key: 'clean-nodes',
        label: 'Auto-clean node names',
        showDivider: false,
        color: 'default',
        className: ''
      } as MenuItem)
    }
    list.push({
      key: 'edit-info',
      label: t('profiles.editInfo.title'),
      showDivider: false,
      color: 'default',
      className: ''
    } as MenuItem)
    if (editableProfile) {
      list.push(
        {
          key: 'edit-file',
          label: t('profiles.editFile.title'),
          showDivider: false,
          color: 'default',
          className: ''
        } as MenuItem,
        {
          key: 'edit-tunnels',
          label: t('profiles.editTunnels.title'),
          showDivider: false,
          color: 'default',
          className: ''
        } as MenuItem
      )
    }
    list.push(
      {
        key: 'open-file',
        label: t('profiles.openFile'),
        showDivider: true,
        color: 'default',
        className: ''
      } as MenuItem,
      {
        key: 'delete',
        label: t('common.delete'),
        showDivider: false,
        color: 'danger',
        className: 'text-danger'
      } as MenuItem
    )
    if (info.type === 'remote' && info.url) {
      list.unshift({
        key: 'show-qrcode',
        label: t('profiles.qrCode.show'),
        showDivider: false,
        color: 'default',
        className: ''
      } as MenuItem)
    }
    if (info.customHome || info.home) {
      list.unshift({
        key: 'home',
        label: t('profiles.home'),
        showDivider: false,
        color: 'default',
        className: ''
      } as MenuItem)
    }
    if (isLocalProfile(info)) {
      list.splice(
        3,
        0,
        {
          key: 'local-nodes',
          label: t('profiles.localNodes'),
          showDivider: false,
          color: 'default',
          className: ''
        },
        {
          key: 'local-export',
          label: t('profiles.exportLocal'),
          showDivider: true,
          color: 'default',
          className: ''
        }
      )
    }
    return isSource ? list.filter((item) => item.key !== 'edit-tunnels') : list
  }, [info, t, isSource])

  const onMenuAction = async (key: Key): Promise<void> => {
    switch (key) {
      case 'clean-nodes': {
        if (!canEditProfileFile(info)) break
        try {
          const str = await getProfileStr(info.id)
          const parsed = parse(str)
          if (parsed && Array.isArray(parsed.proxies) && parsed.proxies.length > 0) {
            parsed.proxies = cleanProxiesList(parsed.proxies)
            await setProfileStr(info.id, stringify(parsed))
            toast.success(`Cleaned ${parsed.proxies.length} node names`)
            mutateProfileConfig()
          } else {
            toast.warning('No proxies found to clean in this profile')
          }
        } catch (e) {
          toast.error(String(e))
        }
        break
      }
      case 'edit-info': {
        setOpenInfoEditor(true)
        break
      }
      case 'edit-file': {
        if (canEditProfileFile(info)) setOpenFileEditor(true)
        break
      }
      case 'edit-tunnels': {
        if (canEditProfileFile(info)) setOpenTunnelsEditor(true)
        break
      }
      case 'open-file': {
        openFile('profile', info.id)
        break
      }
      case 'delete': {
        setShowDeleteConfirm(true)
        break
      }

      case 'show-qrcode': {
        setOpenQrCode(true)
        break
      }
      case 'home': {
        open(info.customHome || info.home)
        break
      }
      case 'local-nodes': {
        if (!isCurrent && !(await changeCurrentProfile(info.id))) break
        setOpenLocalNodes(true)
        break
      }
      case 'local-export': {
        if (!isCurrent && !(await changeCurrentProfile(info.id))) break
        try {
          const result = await exportLocalConfig()
          if (result.path) toast.success(result.path)
          else if (result.errors.length) toast.error(result.errors.join('\n'))
        } catch (error) {
          toast.error(String(error))
        }
        break
      }
    }
  }

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDropdownOpen(true)
  }

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button === 0) {
      setClickStartPos({ x: e.clientX, y: e.clientY })
      setIsActuallyDragging(false)
    }
  }

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!clickStartPos) return

    const dx = e.clientX - clickStartPos.x
    const dy = e.clientY - clickStartPos.y
    if (dx * dx + dy * dy > 25) {
      setIsActuallyDragging(true)
    }
  }

  const handleMouseUp = (e: React.MouseEvent) => {
    const cleanup = () => {
      setClickStartPos(null)
      setTimeout(() => setIsActuallyDragging(false), 100)
    }

    // 只处理左键点击
    if (e.button !== 0) return cleanup()

    // 检查功能按钮点击
    const target = e.target as Element
    if (target?.closest('button, [role="menu"], [role="menuitem"], [data-slot="trigger"]')) {
      return cleanup()
    }

    // 处理卡片选中
    if (!isActuallyDragging && !isDragging && clickStartPos) {
      onPress?.()
    }

    cleanup()
  }

  const currentView = isReviewCurrentVersion()
  const usage = (info.extra?.upload ?? 0) + (info.extra?.download ?? 0)
  const total = info.extra?.total ?? 0

  return (
    <div
      className={currentView ? 'grid col-span-1' : 'w-full'}
      style={{
        position: 'relative',
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 'calc(infinity)' : undefined
      }}
    >
      {openFileEditor && canEditProfileFile(info) && (
        <EditFileModal id={info.id} onClose={() => setOpenFileEditor(false)} />
      )}
      {openLocalNodes && (
        <Modal
          size="3xl"
          scrollBehavior="inside"
          isOpen
          onOpenChange={() => setOpenLocalNodes(false)}
        >
          <ModalContent>
            <ModalHeader>{t('profiles.localNodes')}</ModalHeader>
            <ModalBody>
              <LocalNodes />
            </ModalBody>
          </ModalContent>
        </Modal>
      )}
      {!isSource && openTunnelsEditor && (
        <EditTunnelsModal id={info.id} onClose={() => setOpenTunnelsEditor(false)} />
      )}
      {openQrCode && info.url && (
        <QrCodeModal title={info.name} url={info.url} onClose={() => setOpenQrCode(false)} />
      )}
      {openInfoEditor && (
        <EditInfoModal
          item={info}
          onClose={() => setOpenInfoEditor(false)}
          updateProfileItem={updateProfileItem}
        />
      )}
      {showDeleteConfirm && (
        <BaseConfirmModal
          isOpen={showDeleteConfirm}
          title={t('profiles.deleteConfirm.title')}
          content={t('profiles.deleteConfirm.content', { name: info.name })}
          onCancel={() => setShowDeleteConfirm(false)}
          onConfirm={async () => {
            await removeProfileItem(info.id)
            mutateProfileConfig()
            setShowDeleteConfirm(false)
          }}
        />
      )}

      {!currentView ? (
        <div
          ref={setNodeRef}
          {...attributes}
          {...listeners}
          onContextMenu={handleContextMenu}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          className={`w-full px-4 h-10 flex items-center justify-between gap-3 transition-colors hover:bg-content2/40 ${
            onPress ? 'cursor-pointer' : 'cursor-default'
          } ${isCurrent ? 'bg-primary/10' : ''}`}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <span
              className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                isCurrent ? 'bg-primary' : 'bg-default-300'
              }`}
            />
            <span
              title={info?.name}
              className="text-xs font-medium text-foreground truncate min-w-0"
            >
              {info?.name}
            </span>
            <span className="text-2xs font-mono px-1.5 py-0.5 rounded-sm bg-muted text-muted-foreground shrink-0">
              {info.type}
            </span>
            {info.extra && (
              <span className="text-2xs font-mono text-muted-foreground tabular-nums shrink-0 hidden sm:inline">
                {`${calcTraffic(usage)} / ${calcTraffic(total)}`}
              </span>
            )}
            {info.updated && (
              <span className="text-2xs text-muted-foreground shrink-0 hidden md:inline">
                {dayjs(info.updated).fromNow()}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <Dropdown isOpen={dropdownOpen} onOpenChange={setDropdownOpen}>
              <DropdownTrigger>
                <Button
                  isIconOnly
                  size="sm"
                  variant="light"
                  color="default"
                  className="h-7 w-7 min-w-0"
                >
                  <IoMdMore color="default" className="text-base text-foreground" />
                </Button>
              </DropdownTrigger>
              <DropdownMenu onAction={onMenuAction}>
                {menuItems.map((item) => (
                  <DropdownItem
                    showDivider={item.showDivider}
                    key={item.key}
                    color={item.color}
                    className={item.className}
                  >
                    {item.label}
                  </DropdownItem>
                ))}
              </DropdownMenu>
            </Dropdown>
          </div>
        </div>
      ) : (
        <Card
          as="div"
          fullWidth
          isPressable={false}
          onContextMenu={handleContextMenu}
          className={`${isCurrent ? 'bg-primary' : ''} ${onPress ? 'cursor-pointer' : 'cursor-default'} transition-colors duration-150`}
        >
          <div
            ref={setNodeRef}
            {...attributes}
            {...listeners}
            className="w-full h-full"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
          >
            <ProfileCardContent
              info={info}
              isCurrent={isCurrent}
              actions={
                <div className="flex">
                  <Dropdown isOpen={dropdownOpen} onOpenChange={setDropdownOpen}>
                    <DropdownTrigger>
                      <Button isIconOnly size="sm" variant="light" color="default">
                        <IoMdMore
                          color="default"
                          className={`text-[24px] ${isCurrent ? 'text-primary-foreground' : 'text-foreground'}`}
                        />
                      </Button>
                    </DropdownTrigger>
                    <DropdownMenu onAction={onMenuAction}>
                      {menuItems.map((item) => (
                        <DropdownItem
                          showDivider={item.showDivider}
                          key={item.key}
                          color={item.color}
                          className={item.className}
                        >
                          {item.label}
                        </DropdownItem>
                      ))}
                    </DropdownMenu>
                  </Dropdown>
                </div>
              }
            />
          </div>
        </Card>
      )}
    </div>
  )
}

export default ProfileItem
