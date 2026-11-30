'use client'
import {
  type EquipmentPurchaseInput,
  equipment_kind_labels,
  equipment_kinds,
} from '@mi-granja/shared/types/equipment'
import { useId } from 'react'
import { PiBarn, PiToolbox, PiTractor } from 'react-icons/pi'
import InputRadioChip from '@/components/inputs/InputRadioChip'
export const equipmentKindIcons = { machinery: PiTractor, tool: PiToolbox, infrastructure: PiBarn }
export default function EquipmentPurchaseFields({
  value,
  onChange,
  disabled = false,
}: {
  value: EquipmentPurchaseInput
  onChange: (value: EquipmentPurchaseInput) => void
  disabled?: boolean
}) {
  const id = useId()
  return (
    <div className="space-y-3 rounded-lg border border-green-200 bg-green-50/40 p-3">
      <p className="text-sm text-gray-600">
        La compra crea una ficha en Equipamiento, vinculada a este gasto.
      </p>
      <InputRadioChip
        label="Tipo de equipo"
        name={`${id}-kind`}
        value={value.kind || 'machinery'}
        disabled={disabled}
        options={equipment_kinds.map((kind) => {
          const Icon = equipmentKindIcons[kind]
          return {
            value: kind,
            activeBg: 'bg-green-700',
            label: (
              <>
                <Icon className="text-lg" aria-hidden />
                <span>{equipment_kind_labels[kind]}</span>
              </>
            ),
          }
        })}
        onChange={(kind) => onChange({ ...value, kind })}
      />
      <div>
        <label htmlFor={`${id}-name`} className="mb-1 block text-sm font-medium">
          Nombre del equipo
        </label>
        <input
          id={`${id}-name`}
          value={value.name || ''}
          disabled={disabled}
          required
          maxLength={120}
          onChange={(event) => onChange({ ...value, name: event.target.value })}
          className="min-h-11 w-full rounded-lg border border-gray-300 px-3 py-2 text-base"
          placeholder="Ej. Bomba de agua"
        />
      </div>
      <div>
        <label htmlFor={`${id}-serial`} className="mb-1 block text-sm font-medium">
          Serie o identificador (opcional)
        </label>
        <input
          id={`${id}-serial`}
          value={value.serialNumber || ''}
          disabled={disabled}
          maxLength={120}
          onChange={(event) => onChange({ ...value, serialNumber: event.target.value })}
          className="min-h-11 w-full rounded-lg border border-gray-300 px-3 py-2 text-base"
        />
      </div>
    </div>
  )
}
