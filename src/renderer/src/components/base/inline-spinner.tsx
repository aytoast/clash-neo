import React from 'react'

interface InlineSpinnerProps {
  className?: string
  label?: string
}

export const InlineSpinner: React.FC<InlineSpinnerProps> = ({ className = 'size-3', label }) => (
  <svg
    viewBox="0 0 16 16"
    fill="none"
    role={label ? 'status' : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : true}
    className={`inline-spinner shrink-0 ${className}`}
  >
    <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.24" strokeWidth="2" />
    <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
)

export default InlineSpinner
