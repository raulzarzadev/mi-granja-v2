'use client'

import { type ReactNode, useId } from 'react'

export interface SegmentedOption<T extends string> {
  value: T
  label: string
  icon?: ReactNode
  count?: number
  disabled?: boolean
}

interface SegmentedControlProps<T extends string> {
  label: string
  value: T
  options: readonly SegmentedOption<T>[]
  onChange: (value: T) => void
  disabled?: boolean
  fullWidth?: boolean
}

/** Selección única con apariencia de cápsula y navegación nativa con teclado. */
export default function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled = false,
  fullWidth = false,
}: SegmentedControlProps<T>) {
  const name = useId()
  return (
    <fieldset
      disabled={disabled}
      className={`min-w-0 ${fullWidth ? 'w-full' : 'w-fit max-w-full'}`}
    >
      <legend className="sr-only">{label}</legend>
      <div className="flex flex-wrap gap-1 rounded-2xl border border-gray-200 bg-gray-100/80 p-1">
        {options.map((option) => (
          <label key={option.value} className={`relative min-w-0 ${fullWidth ? 'flex-1' : ''}`}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              disabled={option.disabled}
              className="peer sr-only"
            />
            <span className="flex min-h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium text-gray-600 transition-colors hover:bg-white/80 peer-checked:bg-green-700 peer-checked:text-white peer-checked:shadow-sm peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-green-700 peer-disabled:cursor-not-allowed peer-disabled:opacity-40 peer-disabled:hover:bg-transparent motion-reduce:transition-none sm:px-4">
              {option.icon && (
                <span aria-hidden="true" className="flex shrink-0 items-center text-lg">
                  {option.icon}
                </span>
              )}
              {option.label}
              {option.count !== undefined && (
                <span className="rounded-full bg-current/10 px-1.5 text-xs tabular-nums">
                  {option.count}
                </span>
              )}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
