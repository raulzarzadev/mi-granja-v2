'use client'
import { formatSupplyQuantity, toSupplyMilli } from '@mi-granja/shared/lib/supplies'
import {
  type FarmSupply,
  type SupplyCategory,
  type SupplyPurchaseInput,
  supply_units,
} from '@mi-granja/shared/types/supplies'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import { PiPackage } from 'react-icons/pi'
import InputIconSelect from '@/components/inputs/InputIconSelect'

function formatQuantity(value: string, fixed = false) {
  const [whole, fraction] = value.replace(/,/g, '').split('.')
  if (!whole && fraction === undefined) return ''
  const grouped = (whole || '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return (
    grouped +
    (fixed ? `.${(fraction || '').padEnd(2, '0')}` : fraction !== undefined ? `.${fraction}` : '')
  )
}

export default function SupplyProductFields({
  value,
  onChange,
  items,
  category,
  allowNew = true,
  disabled = false,
}: {
  value: SupplyPurchaseInput
  onChange: (value: SupplyPurchaseInput) => void
  items: FarmSupply[]
  category: SupplyCategory
  allowNew?: boolean
  disabled?: boolean
}) {
  const id = useId()
  const [quantity, setQuantity] = useState(
    value.quantityMilli ? formatQuantity(String(value.quantityMilli / 1000), true) : '',
  )
  const inputRef = useRef<HTMLInputElement>(null)
  const caret = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (caret.current === null || !inputRef.current) return
    let remaining = caret.current
    let position = 0
    while (position < quantity.length && remaining > 0) {
      if (quantity[position] !== ',') remaining--
      position++
    }
    inputRef.current.setSelectionRange(position, position)
    caret.current = null
  })
  const choices = items.filter((item) => item.category === category)
  return (
    <div className="space-y-3 rounded-lg border border-green-200 bg-green-50/40 p-3">
      <div>
        <label htmlFor={`${id}-product`} className="mb-1 block text-sm font-medium">
          Producto
        </label>
        <InputIconSelect
          id={`${id}-product`}
          disabled={disabled}
          value={value.supplyId || (allowNew ? '__new' : '')}
          placeholder="Seleccionar producto"
          options={[
            ...(allowNew ? [{ value: '__new', label: 'Nuevo producto', icon: PiPackage }] : []),
            ...choices.map((item) => ({
              value: item.id,
              label: item.name,
              description: formatSupplyQuantity(item.stockMilli, item.unit),
              icon: PiPackage,
            })),
          ]}
          onChange={(supplyId) => {
            const item = choices.find((item) => item.id === supplyId)
            onChange(
              item
                ? { ...value, supplyId: item.id, name: item.name, unit: item.unit }
                : {
                    ...value,
                    supplyId: undefined,
                    name: '',
                    unit: category === 'feed' ? 'kg' : 'unidad',
                  },
            )
          }}
        />
      </div>
      {!value.supplyId && allowNew && (
        <div>
          <label htmlFor={`${id}-name`} className="mb-1 block text-sm font-medium">
            Nombre del producto
          </label>
          <input
            id={`${id}-name`}
            required
            maxLength={120}
            value={value.name}
            disabled={disabled}
            onChange={(event) => onChange({ ...value, name: event.target.value })}
            className="min-h-11 w-full rounded-lg border border-gray-300 px-3 py-2 text-base"
            placeholder={category === 'feed' ? 'Ej. Maíz molido' : 'Ej. Desparasitante'}
          />
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={`${id}-quantity`} className="mb-1 block text-sm font-medium">
            Cantidad
          </label>
          <input
            id={`${id}-quantity`}
            ref={inputRef}
            type="text"
            required
            inputMode="decimal"
            value={quantity}
            disabled={disabled}
            onChange={(event) => {
              const input = event.target.value
              const raw = input.replace(/,/g, '')
              if (!/^\d*(?:\.\d{0,2})?$/.test(raw)) return
              caret.current =
                input.slice(0, event.target.selectionStart ?? input.length).replace(/,/g, '')
                  .length + (raw.startsWith('.') ? 1 : 0)
              setQuantity(formatQuantity(raw))
              onChange({
                ...value,
                quantityMilli: toSupplyMilli(raw.replace(/^\./, '0.').replace(/\.$/, '')),
              })
            }}
            onBlur={() => {
              caret.current = null
              setQuantity((current) => formatQuantity(current, true))
            }}
            aria-describedby={`${id}-help`}
            className="min-h-11 w-full rounded-lg border border-gray-300 px-3 py-2 text-base"
            placeholder="0.00"
          />
        </div>
        <div>
          <label htmlFor={`${id}-unit`} className="mb-1 block text-sm font-medium">
            Unidad
          </label>
          <InputIconSelect
            id={`${id}-unit`}
            value={value.unit}
            disabled={disabled || Boolean(value.supplyId)}
            options={supply_units.map((unit) => ({
              value: unit,
              label: unit === 'L' ? 'Litros' : unit === 'kg' ? 'Kilogramos' : 'Unidades',
            }))}
            onChange={(unit) => onChange({ ...value, unit })}
          />
        </div>
      </div>
      <p id={`${id}-help`} className="text-xs text-gray-600">
        Usa la unidad base: por ejemplo, 2 bultos de 40 kg son 80 kg. Hasta 2 decimales; ejemplo:
        10,000.50.
      </p>
    </div>
  )
}
