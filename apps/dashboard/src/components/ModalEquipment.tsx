'use client'
import { parseLocalDateString, toLocalDateString } from '@mi-granja/shared/lib/dateUtils'
import { SupplyDomainError } from '@mi-granja/shared/lib/supplies'
import {
  type EquipmentInput,
  equipment_kind_labels,
  equipment_kinds,
  equipment_status_labels,
  equipment_statuses,
  type FarmEquipment,
} from '@mi-granja/shared/types/equipment'
import type { FarmExpense } from '@mi-granja/shared/types/expenses'
import { useId, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import Button from '@/components/buttons/Button'
import { DatePickerButtons } from '@/components/buttons/date-picker-buttons'
import { equipmentKindIcons } from '@/components/inputs/EquipmentPurchaseFields'
import InputIconSelect from '@/components/inputs/InputIconSelect'
import InputRadioChip from '@/components/inputs/InputRadioChip'
import { Modal } from '@/components/Modal'
import PhotoAttachments from '@/components/PhotoAttachments'
import type { RootState } from '@/features/store'
import { useExpenseAccess } from '@/hooks/useExpenseAccess'
import { useFarmCurrency } from '@/hooks/useFarmCurrency'
import { formatDate } from '@/lib/dates'
import { saveFarmEquipment } from '@/lib/equipment-transactions'
import { db } from '@/lib/firebase'

export default function ModalEquipment({
  equipment,
  expenses,
  loading,
  historyError,
  onExpense,
  onRepair,
  onClose,
}: {
  equipment?: FarmEquipment
  expenses: FarmExpense[]
  loading: boolean
  historyError: string
  onExpense: (expense: FarmExpense) => void
  onRepair: (equipmentId: string) => void
  onClose: () => void
}) {
  const id = useId()
  const allowed = useExpenseAccess()
  const farm = useSelector((state: RootState) => state.farm.currentFarm)
  const user = useSelector((state: RootState) => state.auth.user)
  const { money } = useFarmCurrency()
  const [data, setData] = useState<EquipmentInput>({
    name: equipment?.name || '',
    kind: equipment?.kind || 'machinery',
    status: equipment?.status || 'active',
    serialNumber: equipment?.serialNumber || '',
    notes: equipment?.notes || '',
    photoUrls: equipment?.photoUrls || [],
    acquiredAt: equipment?.acquiredAt,
  })
  const [photosBusy, setPhotosBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const formBusy = saving || photosBusy
  const [error, setError] = useState('')
  const busy = useRef(false)
  const close = () => {
    if (!busy.current && !photosBusy) onClose()
  }
  const related = equipment
    ? expenses.filter(
        (expense) =>
          expense.id === equipment?.purchaseExpenseId ||
          expense.repairEquipmentId === equipment?.id,
      )
    : []
  const repairsTotal = related
    .filter((expense) => expense.repairEquipmentId === equipment?.id)
    .reduce((sum, expense) => sum + expense.amountCents, 0)
  return (
    <Modal
      isOpen
      title={equipment ? 'Ficha de equipamiento' : 'Registrar equipamiento existente'}
      size="lg"
      onClose={close}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" disabled={formBusy} onClick={close}>
            Cancelar
          </Button>
          <Button type="submit" form={id} color="success" disabled={formBusy || !allowed}>
            {saving ? 'Guardando…' : 'Guardar ficha'}
          </Button>
        </div>
      }
    >
      <form
        id={id}
        className="space-y-4"
        onSubmit={async (event) => {
          event.preventDefault()
          if (busy.current || photosBusy || !allowed || !farm || !user) return
          busy.current = true
          setSaving(true)
          setError('')
          try {
            await saveFarmEquipment(db, farm.id, user.id, data, equipment?.id)
            onClose()
          } catch (error) {
            console.error('Error guardando equipamiento', error)
            setError(
              error instanceof SupplyDomainError
                ? error.message
                : 'No se pudo guardar la ficha. Conservamos tus datos para reintentar.',
            )
          } finally {
            busy.current = false
            setSaving(false)
          }
        }}
      >
        {!equipment && (
          <p className="text-sm text-gray-600">
            Para lo que ya tiene la granja. Esta alta no genera un gasto.
          </p>
        )}
        <div>
          <label htmlFor={`${id}-name`} className="mb-1 block text-sm font-medium">
            Nombre
          </label>
          <input
            id={`${id}-name`}
            required
            maxLength={120}
            disabled={formBusy}
            value={data.name}
            onChange={(event) => setData({ ...data, name: event.target.value })}
            className="min-h-11 w-full rounded-lg border border-gray-300 px-3 py-2 text-base"
            placeholder="Ej. Bomba de agua"
          />
        </div>
        <InputRadioChip
          label="Tipo"
          name={`${id}-kind`}
          value={data.kind}
          disabled={formBusy}
          options={equipment_kinds.map((kind) => {
            const Icon = equipmentKindIcons[kind]
            return {
              value: kind,
              activeBg: 'bg-green-700',
              label: (
                <>
                  <Icon aria-hidden className="text-lg" />
                  <span>{equipment_kind_labels[kind]}</span>
                </>
              ),
            }
          })}
          onChange={(kind) => setData({ ...data, kind })}
        />
        <div>
          <label htmlFor={`${id}-status`} className="mb-1 block text-sm font-medium">
            Estado
          </label>
          <InputIconSelect
            id={`${id}-status`}
            value={data.status}
            disabled={formBusy}
            options={equipment_statuses.map((status) => ({
              value: status,
              label: equipment_status_labels[status],
            }))}
            onChange={(status) => setData({ ...data, status })}
          />
        </div>
        <div>
          <label htmlFor={`${id}-serial`} className="mb-1 block text-sm font-medium">
            Serie o identificador (opcional)
          </label>
          <input
            id={`${id}-serial`}
            maxLength={120}
            disabled={formBusy}
            value={data.serialNumber}
            onChange={(event) => setData({ ...data, serialNumber: event.target.value })}
            className="min-h-11 w-full rounded-lg border border-gray-300 px-3 py-2 text-base"
          />
        </div>
        {equipment?.purchaseExpenseId ? (
          <p className="text-sm text-gray-600">
            Compra vinculada ·{' '}
            {equipment.acquiredAt ? formatDate(equipment.acquiredAt) : 'Sin fecha'}. La fecha e
            importe se corrigen desde el gasto.
          </p>
        ) : (
          <div className="space-y-2">
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={Boolean(data.acquiredAt)}
                disabled={formBusy}
                onChange={(event) =>
                  setData({ ...data, acquiredAt: event.target.checked ? new Date() : undefined })
                }
                className="h-4 w-4 accent-green-700"
              />
              Conozco la fecha de adquisición
            </label>
            {data.acquiredAt && (
              <DatePickerButtons
                label="Fecha de adquisición"
                value={toLocalDateString(data.acquiredAt)}
                onChange={(value) => {
                  if (value) setData({ ...data, acquiredAt: parseLocalDateString(value) })
                }}
                inline
                showToday
                disabled={formBusy}
              />
            )}
          </div>
        )}
        <div>
          <label htmlFor={`${id}-notes`} className="mb-1 block text-sm font-medium">
            Notas (opcional)
          </label>
          <textarea
            id={`${id}-notes`}
            value={data.notes}
            disabled={formBusy}
            rows={2}
            maxLength={2000}
            onChange={(event) => setData({ ...data, notes: event.target.value })}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-base"
          />
        </div>
        <details className="rounded-lg border border-gray-200 px-3">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">
            Fotos ({data.photoUrls?.length || 0})
          </summary>
          <div className="pb-3">
            <PhotoAttachments
              value={data.photoUrls}
              onChange={(photoUrls) => setData({ ...data, photoUrls })}
              disabled={saving}
              onBusyChange={setPhotosBusy}
            />
          </div>
        </details>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
      </form>
      {equipment && (
        <section className="mt-5 space-y-3 border-t border-gray-200 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Compra y mantenimiento</h3>
            <Button
              size="sm"
              variant="outline"
              disabled={formBusy || !allowed}
              onClick={() => onRepair(equipment.id)}
            >
              Registrar reparación
            </Button>
          </div>
          {historyError ? (
            <p role="alert" className="text-sm text-red-700">
              No se pudo cargar el historial de gastos.
            </p>
          ) : loading ? (
            <p role="status" className="text-sm text-gray-500">
              Cargando historial…
            </p>
          ) : (
            <>
              <p className="text-sm text-gray-600">
                Reparaciones registradas: <strong>{money(repairsTotal)}</strong>
              </p>
              {related.length === 0 ? (
                <p className="text-sm text-gray-500">Sin gastos vinculados.</p>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {related.map((expense) => (
                    <li key={expense.id}>
                      <button
                        type="button"
                        disabled={formBusy}
                        onClick={() => onExpense(expense)}
                        className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 py-3 text-left hover:text-green-700 focus-visible:ring-2 focus-visible:ring-green-700"
                      >
                        <span className="min-w-0">
                          <span className="block font-medium">{expense.concept}</span>
                          <span className="text-sm text-gray-500">
                            {expense.id === equipment.purchaseExpenseId ? 'Compra' : 'Reparación'} ·{' '}
                            {formatDate(expense.date)}
                          </span>
                        </span>
                        <span className="whitespace-nowrap text-sm font-medium">
                          {money(expense.amountCents)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>
      )}
    </Modal>
  )
}
