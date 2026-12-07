import { Button, Input } from '@heroui/react'
import React from 'react'
import { MdDeleteForever } from 'react-icons/md'

interface EditableStringListProps {
  items: string[]
  placeholder: string
  onChange: (next: string[]) => void
}

export const EditableStringList: React.FC<EditableStringListProps> = ({
  items,
  placeholder,
  onChange
}) => {
  const showNewLine = items.every((item) => item.trim() !== '')
  const update = (value: string, index: number): void => {
    const next = [...items]
    if (value.trim()) {
      if (index < next.length) next[index] = value
      else next.push(value)
    } else {
      next.splice(index, 1)
    }
    onChange(next)
  }

  return (
    <>
      {[...items, ...(showNewLine ? [''] : [])].map((item, index) => (
        <div key={index} className="mt-2 flex">
          <Input
            fullWidth
            size="sm"
            placeholder={placeholder}
            value={item}
            onValueChange={(v) => update(v, index)}
          />
          {index < items.length && (
            <Button
              className="ml-2"
              size="sm"
              variant="flat"
              color="warning"
              onPress={() => update('', index)}
            >
              <MdDeleteForever className="text-lg" />
            </Button>
          )}
        </div>
      ))}
    </>
  )
}
