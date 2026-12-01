'use client'
import { parseLocalDateString, toLocalDateString } from '@mi-granja/shared/lib/dateUtils'
import { formatSupplyQuantity } from '@mi-granja/shared/lib/supplies'
import type { EquipmentPurchaseInput } from '@mi-granja/shared/types/equipment'
import { equipment_kind_labels } from '@mi-granja/shared/types/equipment'
import {
  type FarmExpense,
  type FarmExpenseCategory,
  type FarmExpenseInput,
  farm_expense_categories,
  farm_expense_icons,
  farm_expense_labels,
} from '@mi-granja/shared/types/expenses'
import type { SupplyPurchaseInput } from '@mi-granja/shared/types/supplies'
import { useId, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import Button from '@/components/buttons/Button'
import { DatePickerButtons } from '@/components/buttons/date-picker-buttons'
import { EmojiIcon } from '@/components/Icon/emoji-icons'
import AnimalSelector from '@/components/inputs/AnimalSelector'
import EquipmentPurchaseFields from '@/components/inputs/EquipmentPurchaseFields'
import InputIconSelect from '@/components/inputs/InputIconSelect'
import InputRadioChip from '@/components/inputs/InputRadioChip'
import { MoneyInput } from '@/components/inputs/MoneyInput'
import SupplyProductFields from '@/components/inputs/SupplyProductFields'
import { Modal } from '@/components/Modal'
import PhotoAttachments from '@/components/PhotoAttachments'
import type { RootState } from '@/features/store'
import { useEquipment } from '@/hooks/useEquipment'
import { useExpensesCRUD } from '@/hooks/useExpensesCRUD'
import { useSupplies } from '@/hooks/useSupplies'
import { toDate } from '@/lib/dates'
import { validateExpense } from '@/lib/expenses'

const conceptGuides: Record<FarmExpenseCategory, { help: string; example: string }> = {
  labor: {
    help: 'Nombre de la persona y periodo del sueldo.',
    example: 'Juan Pérez · sueldo semanal',
  },
  machinery: { help: 'Nombre del equipo comprado.', example: 'Bomba de agua · compra' },
  repairs: { help: 'Máquina reparada y trabajo realizado.', example: 'Tractor · cambio de aceite' },
  feed: { help: 'Nombre del alimento y cantidad con su unidad.', example: 'Maíz · 100 kg' },
  medicine: {
    help: 'Nombre del medicamento y cantidad con su unidad.',
    example: 'Desparasitante · 2 frascos de 100 ml',
  },
  vet: {
    help: 'Nombre del veterinario y razón de la consulta.',
    example: 'Dra. Ana López · revisión de gestación',
  },
  transport: {
    help: 'Litros de combustible o lugar del traslado. El monto se captura arriba.',
    example: 'Gasolina · 40 litros / traslado a La Paz',
  },
  other_expense: { help: 'Describe brevemente en qué se gastó.', example: 'Material para cercado' },
}

export default function ModalExpense({
  onClose,
  expense,
  initialAnimalIds = [],
  initialCategory = 'other_expense',
  initialEquipmentId,
  supplyPurchaseOnly,
  initialSupply,
}: {
  onClose: () => void
  expense?: FarmExpense
  initialAnimalIds?: string[]
  initialCategory?: FarmExpenseCategory
  supplyPurchaseOnly?: boolean
  initialSupply?: SupplyPurchaseInput
  initialEquipmentId?: string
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
          category: initialCategory,
          concept: '',
          supplier: '',
          notes: '',
          animalIds: initialAnimalIds,
          repairEquipmentId: initialEquipmentId,
        },
  )
  const stockCategory = data.category === 'feed' || data.category === 'medicine'
  const [includePurchase, setIncludePurchase] = useState(!expense || Boolean(expense.purchase))
  const inventory = useSupplies(allowed && stockCategory)
  const [purchase, setPurchase] = useState<SupplyPurchaseInput>(
    expense?.purchase ||
      initialSupply || {
        name: '',
        unit: data.category === 'feed' ? 'kg' : 'unidad',
        quantityMilli: 0,
      },
  )
  const equipmentCategory = data.category === 'machinery'
  const [includeEquipmentPurchase, setIncludeEquipmentPurchase] = useState(
    !expense || Boolean(expense.equipmentPurchase),
  )
  const [equipmentPurchase, setEquipmentPurchase] = useState<EquipmentPurchaseInput>(
    expense?.equipmentPurchase || { name: '', kind: 'machinery', serialNumber: '' },
  )
  const equipment = useEquipment(allowed && (equipmentCategory || data.category === 'repairs'))
  const selectedEquipment = equipment.items.find(
    (item) => item.id === equipmentPurchase.equipmentId,
  )
  const automaticConcept =
    stockCategory && includePurchase
      ? `${purchase.name.trim()} · ${formatSupplyQuantity(purchase.quantityMilli, purchase.unit)}`
      : equipmentCategory && includeEquipmentPurchase
        ? `${equipmentPurchase.name?.trim() || selectedEquipment?.name || ''}`
        : ''
  const optionalConcept =
    (stockCategory && includePurchase) || (equipmentCategory && includeEquipmentPurchase)
  const [showDetails, setShowDetails] = useState(
    Boolean(
      expense?.supplier ||
        expense?.notes ||
        expense?.photoUrls?.length ||
        expense?.animalIds?.length ||
        initialAnimalIds.length,
    ),
  )
  const [photosBusy, setPhotosBusy] = useState(false)
  const formBusy = saving || photosBusy
  const [error, setError] = useState('')
  const busy = useRef(false)
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy.current || photosBusy) return
    const input = {
      ...data,
      concept: data.concept.trim() || automaticConcept,
      purchase: stockCategory && includePurchase ? purchase : undefined,
      equipmentPurchase:
        equipmentCategory && includeEquipmentPurchase ? equipmentPurchase : undefined,
      repairEquipmentId: data.category === 'repairs' ? data.repairEquipmentId : undefined,
    }
    const validation = validateExpense(input)
    if (validation) {
      setError(validation)
      return
    }
    busy.current = true
    setError('')
    try {
      await save(input, expense?.id)
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar el gasto.')
    } finally {
      busy.current = false
    }
  }
  const close = () => {
    if (!formBusy) onClose()
  }
  return (
    <Modal
      isOpen
      onClose={close}
      title={expense ? 'Editar gasto' : 'Nuevo gasto'}
      size="lg"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={close} disabled={formBusy}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form={id}
            color="success"
            disabled={
              formBusy ||
              !allowed ||
              (stockCategory &&
                includePurchase &&
                (inventory.loading || Boolean(inventory.error))) ||
              (((equipmentCategory && includeEquipmentPurchase) ||
                Boolean(data.repairEquipmentId && data.category === 'repairs')) &&
                (equipment.loading || Boolean(equipment.error)))
            }
          >
            {saving ? 'Guardando…' : 'Guardar gasto'}
          </Button>
        </div>
      }
    >
      {!allowed ? (
        <p>Solo el dueño, administradores y gerentes pueden gestionar gastos.</p>
      ) : (
        <form id={id} onSubmit={submit} className="space-y-4">
          <fieldset disabled={formBusy} className="space-y-4">
            <div className="mx-auto w-full max-w-sm text-center">
              <DatePickerButtons
                label="Fecha"
                value={toLocalDateString(data.date)}
                onChange={(value) => {
                  if (value) setData({ ...data, date: parseLocalDateString(value) })
                }}
                showToday
                inline
                disabled={formBusy}
                maxYear={new Date().getFullYear() + 5}
              />
            </div>
            <div className="mx-auto w-full max-w-sm py-2 text-center">
              <MoneyInput
                label="Monto"
                prominent
                value={data.amountCents}
                onChange={(amountCents) => setData({ ...data, amountCents: amountCents || 0 })}
              />
            </div>
            <InputRadioChip
              label="Categoría"
              name={`${id}-category`}
              value={data.category}
              disabled={formBusy}
              onChange={(category) => {
                if (category === data.category) return
                setData({ ...data, category })
                setIncludePurchase(true)
                setIncludeEquipmentPurchase(true)
                setEquipmentPurchase({ name: '', kind: 'machinery', serialNumber: '' })
                setPurchase({
                  name: '',
                  unit: category === 'feed' ? 'kg' : 'unidad',
                  quantityMilli: 0,
                })
              }}
              options={farm_expense_categories
                .filter(
                  (category) =>
                    !supplyPurchaseOnly || category === 'feed' || category === 'medicine',
                )
                .map((value) => ({
                  value,
                  activeBg: 'bg-green-700',
                  label: (
                    <>
                      <EmojiIcon
                        emoji={farm_expense_icons[value]}
                        className="text-lg"
                        aria-hidden
                      />
                      <span>{farm_expense_labels[value]}</span>
                    </>
                  ),
                }))}
            />
            {(equipmentCategory || data.category === 'repairs') && (
              <div className="space-y-2">
                {equipment.error ? (
                  <p role="alert" className="text-sm text-red-700">
                    {equipment.error}{' '}
                    <button type="button" className="underline" onClick={equipment.reload}>
                      Reintentar
                    </button>
                  </p>
                ) : equipment.loading ? (
                  <p role="status" className="text-sm text-gray-500">
                    Cargando equipamiento…
                  </p>
                ) : (
                  <>
                    {equipmentCategory && (
                      <>
                        {expense && !expense.equipmentPurchase && (
                          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              checked={includeEquipmentPurchase}
                              onChange={(event) =>
                                setIncludeEquipmentPurchase(event.target.checked)
                              }
                              className="h-4 w-4 accent-green-700"
                            />
                            Crear ficha de esta compra anterior en Equipamiento
                          </label>
                        )}
                        {includeEquipmentPurchase &&
                          (equipmentPurchase.equipmentId ? (
                            <div className="rounded-lg border border-green-200 bg-green-50/40 p-3 text-sm">
                              <p className="font-medium">
                                {selectedEquipment?.name || 'Equipo vinculado'}
                              </p>
                              <p className="text-gray-600">
                                La compra está vinculada. Sus datos se editan desde Equipamiento.
                              </p>
                            </div>
                          ) : (
                            <EquipmentPurchaseFields
                              value={equipmentPurchase}
                              onChange={setEquipmentPurchase}
                              disabled={formBusy}
                            />
                          ))}
                      </>
                    )}
                    {data.category === 'repairs' && (
                      <div>
                        <label
                          htmlFor={`${id}-repair-equipment`}
                          className="mb-1 block text-sm font-medium"
                        >
                          Equipo reparado (opcional)
                        </label>
                        <InputIconSelect
                          id={`${id}-repair-equipment`}
                          disabled={formBusy}
                          value={data.repairEquipmentId || '__none'}
                          options={[
                            { value: '__none', label: 'Sin equipo vinculado' },
                            ...equipment.items.map((item) => ({
                              value: item.id,
                              label: item.name,
                              description: equipment_kind_labels[item.kind],
                            })),
                          ]}
                          onChange={(value) =>
                            setData({
                              ...data,
                              repairEquipmentId: value === '__none' ? undefined : value,
                            })
                          }
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
            {stockCategory && (
              <div className="space-y-2">
                {expense && !expense.purchase && (
                  <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={includePurchase}
                      onChange={(event) => setIncludePurchase(event.target.checked)}
                      className="h-4 w-4 accent-green-700"
                    />
                    Ingresar esta compra anterior a Insumos
                  </label>
                )}
                {includePurchase && (
                  <>
                    <p className="text-sm text-gray-600">
                      La compra se registra también como entrada en Insumos.
                    </p>
                    {inventory.error ? (
                      <p role="alert" className="text-sm text-red-700">
                        {inventory.error}{' '}
                        <button type="button" className="underline" onClick={inventory.reload}>
                          Reintentar
                        </button>
                      </p>
                    ) : inventory.loading ? (
                      <p role="status" className="text-sm text-gray-500">
                        Cargando productos…
                      </p>
                    ) : (
                      <SupplyProductFields
                        key={data.category}
                        value={purchase}
                        onChange={setPurchase}
                        items={inventory.items}
                        category={data.category as 'feed' | 'medicine'}
                        disabled={formBusy}
                      />
                    )}
                  </>
                )}
              </div>
            )}

            <div>
              <label htmlFor={`${id}-concept`} className="mb-1 block text-sm font-medium">
                Concepto{optionalConcept ? ' (opcional)' : ''}
              </label>
              <input
                id={`${id}-concept`}
                required={!optionalConcept}
                maxLength={200}
                value={data.concept}
                onChange={(e) => setData({ ...data, concept: e.target.value })}
                className="min-h-11 w-full rounded-lg border border-gray-300 px-3 py-2 text-base focus:ring-2 focus:ring-green-700"
                placeholder={`Ej. ${conceptGuides[data.category].example}`}
                aria-describedby={`${id}-concept-help`}
              />
              <p id={`${id}-concept-help`} className="mt-1 text-xs text-gray-500">
                {optionalConcept
                  ? 'Si lo dejas vacío, se genera con los datos de la compra.'
                  : conceptGuides[data.category].help}
              </p>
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
              Agregar detalles (animales, proveedores, notas, fotos)
            </label>
            <div id={`${id}-details`} hidden={!showDetails} className="space-y-4">
              {showDetails && (
                <PhotoAttachments
                  value={data.photoUrls}
                  onChange={(photoUrls) => setData({ ...data, photoUrls })}
                  disabled={saving}
                  onBusyChange={setPhotosBusy}
                />
              )}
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
