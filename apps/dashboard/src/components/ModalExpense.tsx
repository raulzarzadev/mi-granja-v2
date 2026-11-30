'use client'
import { parseLocalDateString, toLocalDateString } from '@mi-granja/shared/lib/dateUtils'
import {
  type FarmExpense,
  type FarmExpenseInput,
  farm_expense_categories,
  farm_expense_icons,
  farm_expense_labels,
} from '@mi-granja/shared/types/expenses'
import { useId, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import Button from '@/components/buttons/Button'
import { DatePickerButtons } from '@/components/buttons/date-picker-buttons'
import AnimalSelector from '@/components/inputs/AnimalSelector'
import InputIconSelect from '@/components/inputs/InputIconSelect'
import { MoneyInput } from '@/components/inputs/MoneyInput'
import { Modal } from '@/components/Modal'
import type { RootState } from '@/features/store'
import { useExpensesCRUD } from '@/hooks/useExpensesCRUD'
import { toDate } from '@/lib/dates'
import { validateExpense } from '@/lib/expenses'

export default function ModalExpense({
  onClose,
  expense,
  initialAnimalIds = [],
}: {
  onClose: () => void
  expense?: FarmExpense
  initialAnimalIds?: string[]
}) {
  const id = useId()
  const { save, saving, allowed } = useExpensesCRUD(new Date(), false)
  const animals = useSelector((state: RootState) => state.animals.animals)
  const [data, setData] = useState<FarmExpenseInput>(() =>
    expense
      ? { ...expense, date: toDate(expense.date) }
      : {
          date: new Date(),
          amountCents: 0,
          category: 'other_expense',
          concept: '',
          supplier: '',
          notes: '',
          animalIds: initialAnimalIds,
        },
  )
  const [showDetails, setShowDetails] = useState(
    Boolean(
      expense?.supplier || expense?.notes || expense?.animalIds?.length || initialAnimalIds.length,
    ),
  )
  const [error, setError] = useState('')
  const busy = useRef(false)
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy.current) return
    const validation = validateExpense(data)
    if (validation) {
      setError(validation)
      return
    }
    busy.current = true
    setError('')
    try {
      await save(data, expense?.id)
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar el gasto.')
    } finally {
      busy.current = false
    }
  }
  const close = () => {
    if (!saving) onClose()
  }
  return (
    <Modal
      isOpen
      onClose={close}
      title={expense ? 'Editar gasto' : 'Nuevo gasto'}
      size="lg"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={close} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form={id} color="success" disabled={saving || !allowed}>
            {saving ? 'Guardando…' : 'Guardar gasto'}
          </Button>
        </div>
      }
    >
      {!allowed ? (
        <p>Solo el dueño, administradores y gerentes pueden gestionar gastos.</p>
      ) : (
        <form id={id} onSubmit={submit} className="space-y-4">
          <fieldset disabled={saving} className="space-y-4">
            <div className="mx-auto w-full max-w-sm py-2 text-center">
              <MoneyInput
                label="Monto"
                prominent
                value={data.amountCents}
                onChange={(amountCents) => setData({ ...data, amountCents: amountCents || 0 })}
              />
            </div>
            <div>
              <label htmlFor={`${id}-category`} className="mb-1 block text-sm font-medium">
                Categoría
              </label>
              <InputIconSelect
                id={`${id}-category`}
                value={data.category}
                onChange={(category) => setData({ ...data, category })}
                options={farm_expense_categories.map((value) => ({
                  value,
                  label: farm_expense_labels[value],
                  icon: farm_expense_icons[value],
                }))}
              />
            </div>
            <DatePickerButtons
              label="Fecha"
              value={toLocalDateString(data.date)}
              onChange={(value) => {
                if (value) setData({ ...data, date: parseLocalDateString(value) })
              }}
              showToday
              inline
              disabled={saving}
              maxYear={new Date().getFullYear() + 5}
            />
            <div>
              <label htmlFor={`${id}-concept`} className="mb-1 block text-sm font-medium">
                Concepto
              </label>
              <input
                id={`${id}-concept`}
                required
                maxLength={200}
                value={data.concept}
                onChange={(e) => setData({ ...data, concept: e.target.value })}
                className="min-h-11 w-full rounded-lg border border-gray-300 px-3 py-2 text-base focus:ring-2 focus:ring-green-700"
                placeholder="Ej. Sueldo de la semana"
              />
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium text-gray-700">
              <input
                type="checkbox"
                checked={showDetails}
                onChange={(event) => setShowDetails(event.target.checked)}
                aria-controls={`${id}-details`}
                aria-expanded={showDetails}
                className="h-4 w-4 accent-green-700"
              />
              Agregar detalles (animales, proveedores, notas)
            </label>
            <div id={`${id}-details`} hidden={!showDetails} className="space-y-4">
              <div>
                <label htmlFor={`${id}-supplier`} className="mb-1 block text-sm font-medium">
                  Proveedor (opcional)
                </label>
                <input
                  id={`${id}-supplier`}
                  maxLength={200}
                  value={data.supplier}
                  onChange={(e) => setData({ ...data, supplier: e.target.value })}
                  className="min-h-11 w-full rounded-lg border border-gray-300 px-3 py-2 text-base"
                />
              </div>
              <AnimalSelector
                animals={animals}
                mode="multi"
                label="Animales (opcional)"
                selectedIds={data.animalIds || []}
                onAdd={(animalId) =>
                  setData({ ...data, animalIds: [...(data.animalIds || []), animalId] })
                }
                onRemove={(animalId) =>
                  setData({ ...data, animalIds: data.animalIds?.filter((id) => id !== animalId) })
                }
              />
              <div>
                <label htmlFor={`${id}-notes`} className="mb-1 block text-sm font-medium">
                  Notas (opcional)
                </label>
                <textarea
                  id={`${id}-notes`}
                  value={data.notes}
                  maxLength={2000}
                  onChange={(e) => setData({ ...data, notes: e.target.value })}
                  rows={3}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-base"
                />
              </div>
            </div>
          </fieldset>
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
        </form>
      )}
    </Modal>
  )
}
