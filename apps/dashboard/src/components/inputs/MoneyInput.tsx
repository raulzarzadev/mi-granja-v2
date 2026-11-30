'use client'

import { getFarmCurrencySymbol } from '@mi-granja/shared/lib/currency'
import React from 'react'
import { useFarmCurrency } from '@/hooks/useFarmCurrency'

// ── Helpers ──

const sanitizeDecimal = (raw: string, maxDecimals = 2): string | null => {
  if (raw.includes('-')) return null
  const val = raw.replace(/[^0-9.]/g, '')
  const parts = val.split('.')
  if (parts.length > 2) return null
  if (parts[1] && parts[1].length > maxDecimals) return null
  return val
}

const formatFixed = (val: string, decimals = 2): string => {
  const raw = val.replace(/,/g, '')
  if (!raw || raw === '.') return ''
  const [whole, fraction = ''] = raw.split('.')
  return `${whole || '0'}.${fraction.padEnd(decimals, '0')}`
}

const groupMoney = (value: string): string => {
  const [whole, fraction] = value.replace(/,/g, '').split('.')
  if (!whole && fraction === undefined) return ''
  return (
    (whole || '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',') +
    (fraction !== undefined ? `.${fraction}` : '')
  )
}
const moneyString = (cents: number): string => {
  const digits = String(cents).padStart(3, '0')
  return `${digits.slice(0, -2)}.${digits.slice(-2)}`
}
const parseCents = (value: string): number | null => {
  if (!value || value === '.') return null
  const [whole, fraction = ''] = value.split('.')
  const result = Number(`${whole || '0'}${fraction.padEnd(2, '0')}`)
  return Number.isSafeInteger(result) ? result : null
}
function useMoneyCaret(display: string) {
  const inputRef = React.useRef<HTMLInputElement>(null)
  const pending = React.useRef<number | null>(null)
  React.useLayoutEffect(() => {
    if (pending.current === null || !inputRef.current) return
    let count = pending.current
    let position = 0
    while (position < display.length && count > 0) {
      if (display[position] !== ',') count--
      position++
    }
    inputRef.current.setSelectionRange(position, position)
    pending.current = null
  })
  const remember = (input: HTMLInputElement) => {
    const raw = input.value.replace(/[^0-9.]/g, '')
    pending.current =
      input.value.slice(0, input.selectionStart ?? input.value.length).replace(/[^0-9.]/g, '')
        .length + (raw.startsWith('.') ? 1 : 0)
  }
  return { inputRef, remember }
}

// ── Standalone (controlled) ──

export interface MoneyInputProps {
  /** Valor en centavos */
  value: number | null | undefined
  /** Callback con valor en centavos */
  onChange: (centavos: number | null) => void
  label?: string
  /** Texto a la derecha del input (e.g. "/kg", "MXN") */
  suffix?: string
  placeholder?: string
  disabled?: boolean
  className?: string
  prominent?: boolean
}

/**
 * Input monetario: símbolo de la granja, miles agrupados y dos decimales; guarda centésimas.
 * Convierte unidades monetarias ↔ centésimas.
 */
export const MoneyInput: React.FC<MoneyInputProps> = ({
  value,
  onChange,
  label,
  suffix,
  placeholder = '0.00',
  disabled = false,
  className = '',
  prominent = false,
}) => {
  const { currency } = useFarmCurrency()
  const inputId = React.useId()
  const [display, setDisplay] = React.useState(() =>
    value != null && value > 0 ? groupMoney(moneyString(value)) : '',
  )

  const { inputRef, remember } = useMoneyCaret(display)

  React.useEffect(() => {
    const expected = value != null && value > 0 ? groupMoney(moneyString(value)) : ''
    const current = parseCents(display.replace(/,/g, '')) || 0
    const incoming = value || 0
    if (current !== incoming || (display === '' && expected !== '')) {
      setDisplay(expected)
    }
  }, [value])

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const sanitized = sanitizeDecimal(e.target.value)
    if (sanitized === null) return
    const cents = parseCents(sanitized)
    if (cents === null && sanitized && sanitized !== '.') return
    remember(e.target)
    setDisplay(groupMoney(sanitized))
    onChange(cents !== null && cents > 0 ? cents : null)
  }

  const handleBlur = () => {
    if (display) setDisplay(groupMoney(formatFixed(display.replace(/,/g, ''))))
  }

  return (
    <div className={className}>
      {label && (
        <label htmlFor={inputId} className="block text-sm font-medium text-gray-700 mb-1">
          {label}
        </label>
      )}
      <div className="flex items-stretch border border-gray-300 rounded-lg overflow-hidden focus-within:ring-2 focus-within:ring-green-500 focus-within:border-green-500">
        <span className="flex items-center px-3 bg-gray-50 border-r border-gray-300 text-gray-500 text-sm select-none">
          <span title={currency}>{getFarmCurrencySymbol(currency)}</span>
        </span>
        <input
          id={inputId}
          ref={inputRef}
          aria-describedby={`${inputId}-currency`}
          type="text"
          inputMode="decimal"
          value={display}
          onChange={handleChange}
          onBlur={handleBlur}
          placeholder={placeholder}
          disabled={disabled}
          className={`min-w-0 w-full px-3 outline-none disabled:bg-gray-100 ${prominent ? 'py-3 text-center text-2xl font-semibold tabular-nums sm:text-3xl' : 'py-2 text-sm'}`}
        />
        <span id={`${inputId}-currency`} className="sr-only">
          Moneda: {currency}
        </span>
        <span className="flex items-center px-3 bg-gray-50 border-l border-gray-300 text-gray-500 text-xs whitespace-nowrap select-none">
          {currency}
          {suffix && suffix !== currency ? ` ${suffix}` : ''}
        </span>
      </div>
    </div>
  )
}

// ── react-hook-form version ──

import { FieldPath, FieldValues, useFormContext } from 'react-hook-form'

export interface MoneyFieldProps<TFieldValues extends FieldValues> {
  /** Nombre del campo en el formulario (almacena string sin separadores, se convierte en submit) */
  name: FieldPath<TFieldValues>
  label?: string
  suffix?: string
  placeholder?: string
  disabled?: boolean
}

/**
 * MoneyField para react-hook-form.
 * El valor en el form es un string monetario sin separadores (e.g. "150.00").
 * La conversión a centavos se hace al hacer submit (Math.round(Number(val) * 100)).
 */
export function MoneyField<TFieldValues extends FieldValues>({
  name,
  label,
  suffix,
  placeholder = '0.00',
  disabled,
}: MoneyFieldProps<TFieldValues>) {
  const { currency } = useFarmCurrency()
  const { register, setValue, watch, formState } = useFormContext<TFieldValues>()
  const val = watch(name) as string
  const { inputRef, remember } = useMoneyCaret(groupMoney(val || ''))
  const registered = register(name)

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const sanitized = sanitizeDecimal(e.target.value)
    if (sanitized === null) return
    if (parseCents(sanitized) === null && sanitized && sanitized !== '.') return
    remember(e.target)
    setValue(name, sanitized as any, { shouldValidate: true })
  }

  const handleBlur = () => {
    if (val) {
      const formatted = formatFixed(val)
      setValue(name, formatted as any)
    }
  }

  const isDisabled = disabled ?? formState.isSubmitting
  const error = formState.errors[name]

  return (
    <div className="space-y-1">
      {label && (
        <label htmlFor={name} className="block text-sm font-medium text-gray-700">
          {label}
        </label>
      )}
      <div
        className={`flex items-stretch border rounded-lg overflow-hidden focus-within:ring-2 focus-within:ring-green-500 focus-within:border-green-500 ${
          error ? 'border-red-500' : 'border-gray-300'
        }`}
      >
        <span className="flex items-center px-3 bg-gray-50 border-r border-gray-300 text-gray-500 text-sm select-none">
          <span title={currency}>{getFarmCurrencySymbol(currency)}</span>
        </span>
        <input
          id={name}
          type="text"
          inputMode="decimal"
          {...registered}
          ref={(node) => {
            inputRef.current = node
            registered.ref(node)
          }}
          aria-describedby={`${name}-currency`}
          value={groupMoney(val || '')}
          onChange={handleChange}
          onBlur={handleBlur}
          placeholder={placeholder}
          disabled={isDisabled}
          className="w-full px-3 py-2 text-sm outline-none disabled:bg-gray-100"
        />
        <span id={`${name}-currency`} className="sr-only">
          Moneda: {currency}
        </span>
        <span className="flex items-center px-3 bg-gray-50 border-l border-gray-300 text-gray-500 text-xs whitespace-nowrap select-none">
          {currency}
          {suffix && suffix !== currency ? ` ${suffix}` : ''}
        </span>
      </div>
      {error?.message && <p className="text-xs text-red-600">{String(error.message)}</p>}
    </div>
  )
}

export default MoneyInput
