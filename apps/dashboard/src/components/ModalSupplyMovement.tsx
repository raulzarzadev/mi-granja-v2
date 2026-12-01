'use client'
import { parseLocalDateString, toLocalDateString } from '@mi-granja/shared/lib/dateUtils'
import { SupplyDomainError } from '@mi-granja/shared/lib/supplies'
import type {
  FarmSupply,
  SupplyCategory,
  SupplyPurchaseInput,
} from '@mi-granja/shared/types/supplies'
import { useId, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import Button from '@/components/buttons/Button'
import { DatePickerButtons } from '@/components/buttons/date-picker-buttons'
import InputIconSelect from '@/components/inputs/InputIconSelect'
import { MoneyInput } from '@/components/inputs/MoneyInput'
import SupplyProductFields from '@/components/inputs/SupplyProductFields'
import { Modal } from '@/components/Modal'
import PhotoAttachments from '@/components/PhotoAttachments'
import type { RootState } from '@/features/store'
import { useExpenseAccess } from '@/hooks/useExpenseAccess'
import { db } from '@/lib/firebase'
import { writeSupplyMovement } from '@/lib/supply-transactions'

export default function ModalSupplyMovement({
  kind,
  items,
  supply,
  onClose,
}: {
  kind: 'entry' | 'consumption' | 'sale'
  items: FarmSupply[]
  supply?: FarmSupply
  onClose: () => void
}) {
  const id = useId()
  const farm = useSelector((state: RootState) => state.farm.currentFarm)
  const user = useSelector((state: RootState) => state.auth.user)
  const allowed = useExpenseAccess()
  const [category, setCategory] = useState<SupplyCategory>(supply?.category || 'feed')
  const [product, setProduct] = useState<SupplyPurchaseInput>({
    supplyId: supply?.id,
    name: supply?.name || '',
    unit: supply?.unit || 'kg',
    quantityMilli: 0,
  })
  const [date, setDate] = useState(new Date())
  const [amountCents, setAmountCents] = useState(0)
  const [notes, setNotes] = useState('')
  const [photoUrls, setPhotoUrls] = useState<string[]>([])
  const [photosBusy, setPhotosBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const formBusy = saving || photosBusy
  const [error, setError] = useState('')
  const busy = useRef(false)
  const close = () => {
    if (!busy.current && !photosBusy) onClose()
  }
  return (
    <Modal
      isOpen
      onClose={close}
      title={
        kind === 'entry'
          ? 'Entrada de insumos'
          : kind === 'sale'
            ? 'Venta de insumos'
            : 'Salida por consumo'
      }
      size="lg"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={close} disabled={formBusy}>
            Cancelar
          </Button>
          <Button color="success" type="submit" form={id} disabled={formBusy || !allowed}>
            {saving
              ? 'Guardando…'
              : kind === 'entry'
                ? 'Guardar entrada'
                : kind === 'sale'
                  ? 'Guardar venta'
                  : 'Guardar consumo'}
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
            await writeSupplyMovement(db, farm.id, user.id, {
              ...product,
              category,
              kind,
              amountCents: kind === 'sale' ? amountCents : undefined,
              date,
              notes,
              photoUrls: !product.supplyId ? photoUrls : undefined,
            })
            onClose()
          } catch (error) {
            console.error('Error guardando movimiento de insumos', error)
            setError(
              error instanceof SupplyDomainError
                ? error.message
                : 'No se pudo guardar el movimiento. Conservamos tus datos para reintentar.',
            )
          } finally {
            busy.current = false
            setSaving(false)
          }
        }}
      >
        <p className="text-sm text-gray-600">
          {kind === 'entry'
            ? 'Para existencias iniciales o entradas sin compra. Las compras se registran desde Gastos.'
            : kind === 'sale'
              ? 'La salida se descontará del inventario y el importe aparecerá en Ventas.'
              : 'La cantidad se descuenta del inventario general de la granja.'}
        </p>
        <div>
          <label htmlFor={`${id}-category`} className="mb-1 block text-sm font-medium">
            Categoría
          </label>
          <InputIconSelect
            id={`${id}-category`}
            value={category}
            disabled={formBusy || Boolean(supply)}
            options={[
              { value: 'feed', label: 'Alimento' },
              { value: 'medicine', label: 'Medicamentos' },
              { value: 'other', label: 'Otros insumos' },
            ]}
            onChange={(value) => {
              setCategory(value)
              setProduct({ name: '', unit: value === 'feed' ? 'kg' : 'unidad', quantityMilli: 0 })
            }}
          />
        </div>
        <SupplyProductFields
          key={category}
          value={product}
          onChange={setProduct}
          items={items}
          category={category}
          allowNew={kind === 'entry'}
          disabled={formBusy}
        />
        {kind === 'sale' && (
          <MoneyInput
            label="Importe total de la venta"
            value={amountCents}
            onChange={(value) => setAmountCents(value || 0)}
          />
        )}
        {kind === 'entry' && !product.supplyId && (
          <details className="rounded-lg border border-gray-200 px-3">
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">
              Fotos del producto ({photoUrls.length})
            </summary>
            <div className="pb-3">
              <PhotoAttachments
                value={photoUrls}
                onChange={setPhotoUrls}
                disabled={saving}
                onBusyChange={setPhotosBusy}
              />
            </div>
          </details>
        )}
        <DatePickerButtons
          label="Fecha"
          value={toLocalDateString(date)}
          onChange={(value) => {
            if (value) setDate(parseLocalDateString(value))
          }}
          showToday
          inline
          disabled={formBusy}
          maxYear={new Date().getFullYear() + 5}
        />
        <div>
          <label htmlFor={`${id}-notes`} className="mb-1 block text-sm font-medium">
            Motivo o notas (opcional)
          </label>
          <textarea
            id={`${id}-notes`}
            value={notes}
            disabled={formBusy}
            maxLength={2000}
            onChange={(event) => setNotes(event.target.value)}
            rows={2}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-base"
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
      </form>
    </Modal>
  )
}
