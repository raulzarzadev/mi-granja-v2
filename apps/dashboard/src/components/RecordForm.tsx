'use client'

import React, { useMemo, useState } from 'react'
import InputIconSelect from '@/components/inputs/InputIconSelect'
import { getRecordCategories } from '@/lib/records'
import {
  AnimalRecord,
  expense_categories,
  expense_category_icons,
  expense_category_labels,
  RecordType,
  record_categories,
  record_type_icons,
  record_type_labels,
} from '@/types/animals'
import { RecordFormState } from '@/types/records'
import DateTimeInput from './inputs/DateTimeInput'
import { MoneyInput } from './inputs/MoneyInput'
import RecordCategoryPicker from './inputs/RecordCategoryPicker'
import RecordMedicationsInput from './inputs/RecordMedicationsInput'

export type { RecordFormState }

interface Props {
  value: RecordFormState
  onChange: (next: RecordFormState) => void
  mode?: 'single' | 'bulk'
  onNewExpense?: () => void
}

const clinicalCategories: ReadonlyArray<AnimalRecord['category']> = [
  'illness',
  'injury',
  'treatment',
  'surgery',
]

const editableTypes: RecordType[] = ['note', 'health', 'weight', 'birth', 'expense']

export const RecordForm: React.FC<Props> = ({ value, onChange, mode = 'single', onNewExpense }) => {
  const noteCategories = useMemo(() => ['general', 'observation', 'other'] as const, [])

  const healthCategories = useMemo(
    () =>
      record_categories.filter(
        (c) => c !== 'general' && c !== 'observation',
      ) as AnimalRecord['category'][],
    [],
  )

  const availableCategories: ReadonlyArray<AnimalRecord['category']> =
    value.type === 'note' ? noteCategories : healthCategories

  const isClinicalCategory = getRecordCategories(value).some((c) => clinicalCategories.includes(c))
  const isWeight = value.type === 'weight'
  const isExpense = value.type === 'expense'
  const _isBirth = value.type === 'birth'
  const isNoteOrHealth = value.type === 'note' || value.type === 'health'

  // Auto-expand health details if any health field has a value (editing mode)
  const hasHealthValues =
    !!value.severity ||
    !!value.treatment ||
    !!value.nextDueDate ||
    !!value.batch ||
    !!value.veterinarian ||
    !!value.cost ||
    value.isResolved

  const [healthDetailsOpen, setHealthDetailsOpen] = useState(hasHealthValues)

  return (
    <div className="space-y-3">
      {/* Core fields */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Tipo */}
        <div>
          <label className="block text-sm font-medium">Tipo</label>
          <InputIconSelect
            aria-label="Tipo"
            value={value.type}
            onChange={(t) => {
              if (t === 'expense' && onNewExpense) {
                onNewExpense()
                return
              }
              if (t === 'weight' || t === 'birth' || t === 'expense') {
                onChange({ ...value, type: t, category: 'general', categories: undefined })
              } else {
                const firstCat = (
                  t === 'note' ? noteCategories[0] : healthCategories[0]
                ) as AnimalRecord['category']
                onChange({ ...value, type: t, category: firstCat, categories: [firstCat] })
              }
            }}
            className="min-h-9 px-2 py-1.5 text-sm"
            options={editableTypes.map((t) => ({
              value: t,
              label: record_type_labels[t],
              icon: record_type_icons[t],
            }))}
          />
        </div>

        {/* Categorías — solo para nota/sanidad */}
        {isNoteOrHealth && (
          <div className="sm:col-span-2">
            <RecordCategoryPicker
              options={availableCategories}
              value={getRecordCategories(value)}
              onChange={(categories) => onChange({ ...value, category: categories[0], categories })}
            />
          </div>
        )}

        {value.type === 'health' && (
          <div className="sm:col-span-2">
            <RecordMedicationsInput
              value={value.medications ?? []}
              onChange={(medications) => onChange({ ...value, medications })}
            />
          </div>
        )}

        {/* Fecha */}
        <div>
          <DateTimeInput
            value={value.date ? new Date(value.date) : null}
            onChange={(date) => {
              onChange({
                ...value,
                date: date ? date.toISOString().split('T')[0] : '',
              })
            }}
            label={mode === 'bulk' ? 'Fecha de aplicacion' : 'Fecha'}
            type="date"
          />
        </div>

        {/* Peso — solo para tipo weight */}
        {isWeight && (
          <div>
            <label className="block text-sm font-medium">Peso *</label>
            <div className="flex gap-2">
              <input
                type="number"
                step="0.1"
                min="0"
                value={value.weight}
                onChange={(e) => onChange({ ...value, weight: e.target.value })}
                className="flex-1 border rounded-lg px-2 py-1.5 text-sm"
                placeholder="Ej: 32.5"
                required
              />
              <select
                value={value.weightUnit}
                onChange={(e) => onChange({ ...value, weightUnit: e.target.value as 'kg' | 'lb' })}
                className="w-16 border rounded-lg px-1 py-1.5 text-sm"
              >
                <option value="kg">kg</option>
                <option value="lb">lb</option>
              </select>
            </div>
          </div>
        )}

        {/* Titulo — para nota/sanidad/parto */}
        {!isWeight && (
          <div className={isNoteOrHealth ? '' : 'sm:col-span-2'}>
            <label className="block text-sm font-medium">Titulo *</label>
            <input
              type="text"
              value={value.title}
              onChange={(e) => onChange({ ...value, title: e.target.value })}
              className="w-full border rounded-lg px-2 py-1.5 text-sm"
              required
            />
          </div>
        )}

        {/* Recordatorio */}
        <div className="sm:col-span-2 space-y-2">
          <div className="flex items-center gap-2">
            <input
              id="createReminder"
              type="checkbox"
              checked={value.createReminder}
              onChange={(e) =>
                onChange({
                  ...value,
                  createReminder: e.target.checked,
                  reminderDate: e.target.checked ? value.reminderDate || value.date : '',
                })
              }
            />
            <label htmlFor="createReminder" className="text-sm">
              Activar recordatorio
            </label>
          </div>
          {value.createReminder && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-sm font-medium">Titulo del recordatorio</label>
                <input
                  type="text"
                  value={value.reminderTitle}
                  onChange={(e) => onChange({ ...value, reminderTitle: e.target.value })}
                  className="w-full border rounded-lg px-2 py-1.5 text-sm"
                  placeholder="Ej: Pesar de nuevo, Revision..."
                />
              </div>
              <DateTimeInput
                value={value.reminderDate ? new Date(value.reminderDate) : null}
                onChange={(date) =>
                  onChange({
                    ...value,
                    reminderDate: date ? date.toISOString().split('T')[0] : '',
                  })
                }
                label="Fecha del recordatorio"
                type="date"
              />
            </div>
          )}
        </div>

        {/* Descripcion / Notas */}
        <div className="sm:col-span-2">
          <label className="block text-sm font-medium">{isWeight ? 'Notas' : 'Descripcion'}</label>
          <textarea
            value={value.description}
            onChange={(e) => onChange({ ...value, description: e.target.value })}
            className="w-full border rounded-lg px-2 py-1.5 text-sm resize-none field-sizing-content"
            rows={2}
            placeholder={
              isWeight
                ? 'Notas sobre el pesaje...'
                : 'Describe los detalles para agregar contexto...'
            }
          />
        </div>
      </div>

      {/* Expense fields */}
      {isExpense && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium">Categoría de gasto *</label>
            <InputIconSelect
              aria-label="Categoría de gasto"
              value={value.expenseCategory}
              onChange={(expenseCategory) => onChange({ ...value, expenseCategory })}
              className="min-h-9 px-2 py-1.5 text-sm"
              options={expense_categories.map((c) => ({
                value: c,
                label: expense_category_labels[c],
                icon: expense_category_icons[c],
              }))}
            />
          </div>
          <MoneyInput
            label="Monto *"
            value={value.cost ? Math.round(Number.parseFloat(value.cost) * 100) : null}
            onChange={(centavos) =>
              onChange({ ...value, cost: centavos ? (centavos / 100).toString() : '' })
            }
          />
          <div>
            <label className="block text-sm font-medium">Proveedor</label>
            <input
              type="text"
              value={value.supplier}
              onChange={(e) => onChange({ ...value, supplier: e.target.value })}
              className="w-full border rounded-lg px-2 py-1.5 text-sm"
              placeholder="Nombre del proveedor..."
            />
          </div>
        </div>
      )}

      {/* Collapsible health details */}
      {value.type === 'health' && (
        <div className="border border-gray-200 rounded-lg">
          <button
            type="button"
            onClick={() => setHealthDetailsOpen((v) => !v)}
            className="w-full flex items-center justify-between px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 rounded-lg transition-colors"
          >
            <span>
              Detalles de sanidad
              {hasHealthValues && (
                <span className="ml-2 inline-flex w-2 h-2 rounded-full bg-blue-500" />
              )}
            </span>
            <svg
              className={`w-4 h-4 text-gray-400 transition-transform ${healthDetailsOpen ? 'rotate-180' : ''}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 9l-7 7-7-7"
              />
            </svg>
          </button>

          {healthDetailsOpen && (
            <div className="px-3 pb-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {isClinicalCategory && (
                  <>
                    <div>
                      <label className="block text-sm font-medium">Severidad</label>
                      <select
                        value={value.severity}
                        onChange={(e) => onChange({ ...value, severity: e.target.value as any })}
                        className="w-full border rounded-lg px-2 py-1.5 text-sm"
                      >
                        <option value="">Sin especificar</option>
                        <option value="low">Leve</option>
                        <option value="medium">Moderada</option>
                        <option value="high">Alta</option>
                        <option value="critical">Critica</option>
                      </select>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        id="resolved"
                        type="checkbox"
                        checked={value.isResolved}
                        onChange={(e) => onChange({ ...value, isResolved: e.target.checked })}
                      />
                      <label htmlFor="resolved" className="text-sm">
                        Caso resuelto
                      </label>
                    </div>
                    {value.isResolved && (
                      <div>
                        <DateTimeInput
                          value={value.resolvedDate ? new Date(value.resolvedDate) : null}
                          onChange={(date) =>
                            onChange({
                              ...value,
                              resolvedDate: date ? date.toISOString().split('T')[0] : '',
                            })
                          }
                          label="Fecha de resolucion"
                          type="date"
                        />
                      </div>
                    )}
                    <div className="sm:col-span-2">
                      <label className="block text-sm font-medium">Tratamiento</label>
                      <input
                        type="text"
                        value={value.treatment}
                        onChange={(e) => onChange({ ...value, treatment: e.target.value })}
                        className="w-full border rounded-lg px-2 py-1.5 text-sm"
                      />
                    </div>
                  </>
                )}

                <div>
                  <DateTimeInput
                    value={value.nextDueDate ? new Date(value.nextDueDate) : null}
                    onChange={(date) =>
                      onChange({
                        ...value,
                        nextDueDate: date ? date.toISOString().split('T')[0] : '',
                      })
                    }
                    label="Proximo vencimiento"
                    type="date"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium">Lote / Batch</label>
                  <input
                    type="text"
                    value={value.batch}
                    onChange={(e) => onChange({ ...value, batch: e.target.value })}
                    className="w-full border rounded-lg px-2 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium">Veterinario</label>
                  <input
                    type="text"
                    value={value.veterinarian}
                    onChange={(e) => onChange({ ...value, veterinarian: e.target.value })}
                    className="w-full border rounded-lg px-2 py-1.5 text-sm"
                  />
                </div>
                <MoneyInput
                  label={mode === 'bulk' ? 'Costo por animal' : 'Costo'}
                  value={value.cost ? Math.round(Number.parseFloat(value.cost) * 100) : null}
                  onChange={(centavos) =>
                    onChange({ ...value, cost: centavos ? (centavos / 100).toString() : '' })
                  }
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default RecordForm
