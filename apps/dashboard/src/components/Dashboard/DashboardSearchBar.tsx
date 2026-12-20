'use client'

import { type CSSProperties, type ReactNode, useState } from 'react'
import { useViewportBounds } from '@/hooks/useFixedViewport'

interface DashboardSearchBarProps {
  label: string
  placeholder: string
  value: string
  onChange: (value: string) => void
  className?: string
  children: ReactNode
  filters?: ReactNode
}

export default function DashboardSearchBar({
  label,
  placeholder,
  value,
  onChange,
  className,
  children,
  filters,
}: DashboardSearchBarProps) {
  const [beforeFocus, setBeforeFocus] = useState<{ height: number; width: number } | null>(null)
  const viewport = useViewportBounds(Boolean(beforeFocus))
  // Android puede redimensionar la ventana completa y cerrar el teclado sin perder el foco.
  // Ignorar cambios pequeños de la barra del navegador y descartar la medida al girar.
  const keyboardOpen =
    beforeFocus &&
    viewport &&
    Math.max(window.innerHeight, beforeFocus.width === window.innerWidth ? beforeFocus.height : 0) -
      viewport.height >
      100

  return (
    <div
      data-dashboard-search
      data-keyboard-open={keyboardOpen || undefined}
      style={
        keyboardOpen
          ? ({ '--fixed-bottom-edge': `${viewport.top + viewport.height}px` } as CSSProperties)
          : undefined
      }
      className={className}
    >
      <div className="flex items-center gap-2">
        <input
          type="search"
          inputMode="search"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-label={label}
          placeholder={placeholder}
          enterKeyHint="search"
          onFocus={() => setBeforeFocus({ height: window.innerHeight, width: window.innerWidth })}
          onBlur={() => setBeforeFocus(null)}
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
