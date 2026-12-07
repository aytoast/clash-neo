import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from '@heroui/react'
import { useTranslation } from 'react-i18next'
import { toast } from '@renderer/components/base/toast'
type Language = 'yaml' | 'javascript' | 'css' | 'json' | 'text'

interface Props {
  value: string
  readOnly?: boolean
  language: Language
  onChange?: (value: string) => void
}

export const BaseEditor: React.FC<Props> = ({ value, readOnly = false, language, onChange }) => {
  const gutterRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const lineCount = useMemo(() => {
    if (!value) return 1
    let count = 1
    for (let i = 0; i < value.length; i++) {
      if (value.charCodeAt(i) === 10) count++
    }
    return count
  }, [value])

  const lineNumbers = useMemo(
    () => Array.from({ length: lineCount }, (_, idx) => idx + 1).join('\n'),
    [lineCount]
  )

  const handleScroll = (): void => {
    if (gutterRef.current && textareaRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    if (readOnly || e.key !== 'Tab') return
    e.preventDefault()
    const el = e.currentTarget
    const start = el.selectionStart ?? 0
    const end = el.selectionEnd ?? 0
    const indent = ['yaml', 'javascript', 'json'].includes(language) ? '  ' : '    '

    if (e.shiftKey) {
      const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1
      if (value.slice(lineStart, lineStart + indent.length) === indent) {
        const next = value.slice(0, lineStart) + value.slice(lineStart + indent.length)
        onChange?.(next)
        requestAnimationFrame(() => {
          const delta = indent.length
          el.selectionStart = Math.max(lineStart, start - delta)
          el.selectionEnd = Math.max(lineStart, end - delta)
        })
      }
      return
    }

    const next = value.slice(0, start) + indent + value.slice(end)
    onChange?.(next)
    requestAnimationFrame(() => {
      const caret = start + indent.length
      el.selectionStart = caret
      el.selectionEnd = caret
    })
  }

  return (
    <div
      data-language={language}
      className="flex h-full w-full overflow-hidden rounded-lg border border-divider/60 bg-background font-mono text-xs leading-5 text-foreground"
    >
      <div
        ref={gutterRef}
        aria-hidden="true"
        className="w-11 shrink-0 overflow-hidden border-r border-divider/50 bg-content1/60 py-2.5 pr-2 text-right font-mono text-2xs leading-5 text-default-400 select-none whitespace-pre"
      >
        {lineNumbers}
      </div>
      <textarea
        ref={textareaRef}
        value={value}
        readOnly={readOnly}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        wrap="off"
        onScroll={handleScroll}
        onKeyDown={handleKeyDown}
        onChange={(e) => onChange?.(e.target.value)}
        className="h-full min-w-0 flex-1 resize-none overflow-auto bg-transparent px-3 py-2.5 font-mono text-xs leading-5 text-foreground outline-none select-text custom-scrollbar"
      />
    </div>
  )
}

interface EditFileModalProps {
  language: Language
  header: React.ReactNode
  headerClassName?: string
  load: () => Promise<string>
  save: (content: string) => Promise<void>
  onClose: () => void
}

export const BaseEditFileModal: React.FC<EditFileModalProps> = ({
  language,
  header,
  headerClassName = 'flex pb-0 app-drag',
  load,
  save,
  onClose
}) => {
  const [currData, setCurrData] = useState('')
  const [saving, setSaving] = useState(false)
  const { t } = useTranslation()

  useEffect(() => {
    void load().then(setCurrData)
  }, [load])

  return (
    <Modal
      backdrop="blur"
      classNames={{ backdrop: 'top-[32px]' }}
      size="5xl"
      hideCloseButton
      isOpen={true}
      onOpenChange={onClose}
      scrollBehavior="inside"
    >
      <ModalContent className="h-full w-[calc(100%-100px)]">
        <ModalHeader className={headerClassName}>{header}</ModalHeader>
        <ModalBody className="h-full">
          <BaseEditor language={language} value={currData} onChange={setCurrData} />
        </ModalBody>
        <ModalFooter className="pt-0">
          <Button size="sm" variant="light" isDisabled={saving} onPress={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            size="sm"
            color="primary"
            isLoading={saving}
            onPress={async () => {
              if (saving) return
              setSaving(true)
              try {
                await save(currData)
                onClose()
              } catch (e) {
                toast.error(String(e))
              } finally {
                setSaving(false)
              }
            }}
          >
            {t('common.confirm')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}
