'use client'

import { type ReactNode, useState } from 'react'
import { useFixedViewport } from '@/hooks/useFixedViewport'

interface DashboardSearchBarProps {
  label: string
  placeholder: string
  value: string
  onChange: (value: string) => void
  type?: 'text' | 'search'
  className?: string
  children: ReactNode
  filters?: ReactNode
}

export default function DashboardSearchBar({
  label,
  placeholder,
  value,
  onChange,
  type = 'search',
  className,
  children,
  filters,
}: DashboardSearchBarProps) {
  const [focused, setFocused] = useState(false)
  const viewport = useFixedViewport(focused)

  return (
    <div data-dashboard-search style={focused ? viewport : undefined} className={className}>
      <div className="flex items-center gap-2">
        <input
          type={type}
          aria-label={label}
          placeholder={placeholder}
          enterKeyHint="search"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.currentTarget.blur()
          }}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-green-500 sm:text-sm"
        />
        {children}
      </div>
      {filters}
    </div>
  )
}
