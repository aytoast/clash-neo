import { Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button } from '@heroui/react'
import BaseConfirmModal from '@renderer/components/base/base-confirm-modal'
import { toast } from '@renderer/components/base/toast'
import { relaunchApp, webdavDelete, webdavRestore } from '@renderer/utils/ipc'
import React, { useMemo, useState } from 'react'
import { MdDeleteForever } from 'react-icons/md'
import { useTranslation } from 'react-i18next'

interface Props {
  filenames: string[]
  onClose: () => void
}

const WebdavRestoreModal: React.FC<Props> = (props) => {
  const { t } = useTranslation()
  const { filenames: names, onClose } = props
  const [filenames, setFilenames] = useState<string[]>(names)
  const [restoringFile, setRestoringFile] = useState<string | null>(null)
  const [deletingFile, setDeletingFile] = useState<string | null>(null)
  const [pendingAction, setPendingAction] = useState<{
    type: 'restore' | 'delete'
    filename: string
  } | null>(null)

  const sortedFilenames = useMemo(() => [...filenames].sort().reverse(), [filenames])

  return (
    <>
      {pendingAction && (
        <BaseConfirmModal
          isOpen
          title={
            pendingAction.type === 'restore'
              ? t('webdav.restore.title')
              : t('common.delete', 'Delete')
          }
          content={
            pendingAction.type === 'restore'
              ? `Restore "${pendingAction.filename}" and restart Clash Neo?`
              : `Delete remote backup "${pendingAction.filename}"?`
          }
          onCancel={() => setPendingAction(null)}
          onConfirm={async () => {
            const target = pendingAction
            setPendingAction(null)
            if (target.type === 'restore') {
              setRestoringFile(target.filename)
              try {
                await webdavRestore(target.filename)
                await relaunchApp()
              } catch (e) {
                toast.error(t('common.error.restoreFailed', { error: e }))
              } finally {
                setRestoringFile(null)
              }
            } else {
              setDeletingFile(target.filename)
              try {
                await webdavDelete(target.filename)
                setFilenames((prev) => prev.filter((name) => name !== target.filename))
              } catch (e) {
                toast.error(t('common.error.deleteFailed', { error: e }))
              } finally {
                setDeletingFile(null)
              }
            }
          }}
        />
      )}
      <Modal
        backdrop="blur"
        classNames={{ backdrop: 'top-[32px]' }}
        hideCloseButton
        isOpen={true}
        onOpenChange={onClose}
        scrollBehavior="inside"
      >
        <ModalContent>
          <ModalHeader className="flex app-drag">{t('webdav.restore.title')}</ModalHeader>
          <ModalBody>
            {sortedFilenames.length === 0 ? (
              <div className="flex justify-center">{t('webdav.restore.noBackups')}</div>
            ) : (
              sortedFilenames.map((filename) => (
                <div className="flex" key={filename}>
                  <Button
                    size="sm"
                    fullWidth
                    isLoading={restoringFile === filename}
                    isDisabled={restoringFile !== null || deletingFile !== null}
                    variant="flat"
                    onPress={() => setPendingAction({ type: 'restore', filename })}
                  >
                    {filename}
                  </Button>
                  <Button
                    size="sm"
                    color="danger"
                    variant="flat"
                    className="ml-2"
                    isLoading={deletingFile === filename}
                    isDisabled={restoringFile !== null || deletingFile !== null}
                    aria-label={`Delete ${filename}`}
                    onPress={() => setPendingAction({ type: 'delete', filename })}
                  >
                    <MdDeleteForever className="text-lg" />
                  </Button>
                </div>
              ))
            )}
          </ModalBody>
          <ModalFooter>
            <Button size="sm" variant="light" onPress={onClose}>
              {t('common.close')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  )
}

export default WebdavRestoreModal
