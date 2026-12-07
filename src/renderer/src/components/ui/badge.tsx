import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { Slot } from 'radix-ui'
import { cn } from '../../lib/utils'

const badgeVariants = cva(
  'inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden font-medium whitespace-nowrap transition-colors [&>svg]:pointer-events-none [&>svg]:size-3',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground',
        primary: 'bg-primary/12 text-primary',
        secondary: 'bg-content2 text-default-700',
        destructive: 'bg-rose-500/12 text-rose-700 dark:text-rose-400',
        proxy: 'bg-violet-500/12 text-violet-700 dark:text-violet-400',
        success: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400',
        warning: 'bg-amber-500/12 text-amber-700 dark:text-amber-400',
        outline: 'border border-divider/70 bg-transparent text-default-700',
        muted: 'bg-content2 text-default-600'
      },
      size: {
        sm: 'min-h-5 rounded-[6px] px-1.5 py-0.5 text-2xs leading-none',
        default: 'min-h-[22px] rounded-md px-2 py-0.5 text-2xs leading-none',
        md: 'min-h-7 rounded-lg px-2 py-1 text-xs leading-4'
      }
    },
    defaultVariants: {
      variant: 'default',
      size: 'default'
    }
  }
)

function Badge({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  ...props
}: React.ComponentProps<'span'> & VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : 'span'

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      data-size={size}
      className={cn(badgeVariants({ variant, size }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
