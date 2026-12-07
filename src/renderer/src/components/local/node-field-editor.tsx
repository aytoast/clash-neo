import { Input, Select, SelectItem, Switch } from '@heroui/react'
import { useState } from 'react'
import { IoMdEye, IoMdEyeOff } from 'react-icons/io'
import type { LocalNodeField } from '../../../../shared/local-node'
import { listLocalNodeOptions } from '../../../../shared/local-node'
/* eslint-disable react/prop-types */

interface Props {
  field: LocalNodeField
  value: unknown
  disabled?: boolean
  onChange: (value: unknown) => void
}

const NodeFieldEditor: React.FC<Props> = ({ field, value, disabled, onChange }) => {
  const [revealed, setRevealed] = useState(false)
  if (field.kind === 'bool') {
    return (
      <Switch
        size="sm"
        aria-label={field.label}
        isSelected={value === true}
        isDisabled={disabled}
        onValueChange={onChange}
      />
    )
  }
  if (field.kind === 'select') {
    const options = listLocalNodeOptions(field)
    const current = typeof value === 'string' ? value : ''
    const items = options.some((item) => item.value === current)
      ? options
      : [...options, { value: current, label: current || '未设置' }]
    return (
      <Select
        size="sm"
        aria-label={field.label}
        className="w-48"
        disallowEmptySelection
        selectedKeys={[current]}
        isDisabled={disabled}
        onSelectionChange={(keys) => {
          const selected = Array.from(keys)[0]
          if (selected !== undefined) onChange(String(selected))
        }}
      >
        {items.map((item) => (
          <SelectItem key={item.value}>{item.label}</SelectItem>
        ))}
      </Select>
    )
  }
  if (field.kind === 'list') {
    const items = Array.isArray(value) ? value.map((item) => String(item)) : []
    return (
      <Input
        size="sm"
        aria-label={field.label}
        className="w-72"
        placeholder="逗号分隔"
        value={items.join(', ')}
        isDisabled={disabled}
        onValueChange={(next) =>
          onChange(
            next
              .split(',')
              .map((item) => item.trim())
              .filter(Boolean)
          )
        }
      />
    )
  }
  if (field.kind === 'number') {
    return (
      <Input
        size="sm"
        aria-label={field.label}
        type="number"
        className="w-32"
        placeholder={field.default === undefined ? undefined : String(field.default)}
        value={value === undefined || value === null ? '' : String(value)}
        isDisabled={disabled}
        onValueChange={(next) => onChange(next === '' ? undefined : Number(next))}
      />
    )
  }
  const secret = field.kind === 'password'
  return (
    <Input
      size="sm"
      aria-label={field.label}
      className="w-72"
      type={secret && !revealed ? 'password' : 'text'}
      placeholder={field.default === undefined ? undefined : String(field.default)}
      value={value === undefined || value === null ? '' : String(value)}
      isDisabled={disabled}
      startContent={
        secret ? (
          <button
            type="button"
            tabIndex={-1}
            className="text-foreground-500"
            title={revealed ? '隐藏' : '显示'}
            aria-label={revealed ? '隐藏' : '显示'}
            onClick={() => setRevealed((current) => !current)}
          >
            {revealed ? <IoMdEyeOff className="h-4 w-4" /> : <IoMdEye className="h-4 w-4" />}
          </button>
        ) : null
      }
      onValueChange={(next) => onChange(next === '' ? undefined : next)}
    />
  )
}

export default NodeFieldEditor
