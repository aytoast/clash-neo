import * as React from 'react'
import { Switch as SwitchPrimitive } from 'radix-ui'
import { cn } from '@renderer/lib/utils'

interface SwitchProps extends Omit<
  React.ComponentProps<typeof SwitchPrimitive.Root>,
  'checked' | 'onCheckedChange'
> {
  checked?: boolean
  isSelected?: boolean
  isDisabled?: boolean
  size?: 'sm' | 'md'
  color?: 'primary' | 'success'
  thumbIcon?: React.ReactNode
  onCheckedChange?: (checked: boolean) => void
  onValueChange?: (checked: boolean) => void
}

function Switch({
  className,
  checked,
  isSelected,
  disabled,
  isDisabled,
  size = 'sm',
  color = 'primary',
  thumbIcon,
  onCheckedChange,
  onValueChange,
  ...props
}: SwitchProps): React.ReactElement {
  const isChecked = checked ?? isSelected
  const isOff = disabled ?? isDisabled
  const trackSize = size === 'sm' ? 'h-5 w-9' : 'h-6 w-11'
  const thumbSize =
    size === 'sm'
      ? 'size-4 data-[state=checked]:translate-x-4'
      : 'size-5 data-[state=checked]:translate-x-5'
  const checkedBg =
    color === 'success' ? 'data-[state=checked]:bg-emerald-500' : 'data-[state=checked]:bg-primary'

  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      checked={isChecked}
      disabled={isOff}
      onCheckedChange={(value) => {
        onCheckedChange?.(value)
        onValueChange?.(value)
      }}
      className={cn(
        'peer inline-flex shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent bg-default-300 shadow-xs transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-not-allowed disabled:opacity-50',
        trackSize,
        checkedBg,
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          'pointer-events-none flex items-center justify-center rounded-full bg-white shadow-sm ring-0 transition-transform duration-150 ease-out data-[state=unchecked]:translate-x-0',
          thumbSize
        )}
      >
        {thumbIcon}
      </SwitchPrimitive.Thumb>
    </SwitchPrimitive.Root>
  )
}

export { Switch }
