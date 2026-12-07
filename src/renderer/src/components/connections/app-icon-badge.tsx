import React from 'react'
import { LuMonitor, LuNetwork } from 'react-icons/lu'
import type { AppVisualKind } from '../../hooks/use-app-info'

interface AppIconBadgeProps {
  icon?: string
  label: string
  kind?: AppVisualKind
  size?: 'xs' | 'sm' | 'md'
}

const SIZE_CLASS: Record<NonNullable<AppIconBadgeProps['size']>, string> = {
  xs: 'size-3.5 text-[9px]',
  sm: 'size-4 text-[10px]',
  md: 'size-5 text-[11px]'
}

const ICON_INNER_CLASS: Record<NonNullable<AppIconBadgeProps['size']>, string> = {
  xs: 'size-2.5',
  sm: 'size-3',
  md: 'size-3.5'
}

const MONOGRAM_TONES = [
  'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  'bg-violet-500/15 text-violet-700 dark:text-violet-300',
  'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
]

function hashString(str: string): number {
  let hash = 0
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0
  }
  return Math.abs(hash)
}

export const AppIconBadge: React.FC<AppIconBadgeProps> = ({
  icon,
  label,
  kind = 'app',
  size = 'sm'
}) => {
  const boxClass = SIZE_CLASS[size]
  const innerClass = ICON_INNER_CLASS[size]

  if (icon) {
    return (
      <img
        src={icon}
        alt=""
        aria-hidden="true"
        draggable={false}
        className={`${boxClass} shrink-0 rounded-[4px] object-contain select-none`}
      />
    )
  }

  if (kind === 'system') {
    return (
      <span
        aria-hidden="true"
        className={`${boxClass} inline-flex shrink-0 items-center justify-center rounded-[4px] bg-content2 text-default-500`}
      >
        <LuMonitor className={innerClass} />
      </span>
    )
  }

  if (kind === 'network') {
    return (
      <span
        aria-hidden="true"
        className={`${boxClass} inline-flex shrink-0 items-center justify-center rounded-[4px] bg-content2 text-default-500`}
      >
        <LuNetwork className={innerClass} />
      </span>
    )
  }

  const initial = (label.trim().charAt(0) || '?').toUpperCase()
  const tone = MONOGRAM_TONES[hashString(label.toLowerCase()) % MONOGRAM_TONES.length]
  return (
    <span
      aria-hidden="true"
      className={`${boxClass} ${tone} inline-flex shrink-0 items-center justify-center rounded-[4px] font-semibold leading-none select-none`}
    >
      {initial}
    </span>
  )
}

export default AppIconBadge
