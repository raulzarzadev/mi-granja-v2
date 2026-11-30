'use client'
import {
  equipment_kind_labels,
  equipment_kinds,
  equipment_status_labels,
  type FarmEquipment,
} from '@mi-granja/shared/types/equipment'
import type { FarmExpense } from '@mi-granja/shared/types/expenses'
import { useEffect, useState } from 'react'
import { PiPlus, PiShoppingCart } from 'react-icons/pi'
import { useSelector } from 'react-redux'
import Button from '@/components/buttons/Button'
import { equipmentKindIcons } from '@/components/inputs/EquipmentPurchaseFields'
import ModalEquipment from '@/components/ModalEquipment'
import ModalExpense from '@/components/ModalExpense'
import type { RootState } from '@/features/store'
import { useEquipment } from '@/hooks/useEquipment'
import { useExpenseAccess } from '@/hooks/useExpenseAccess'

export default function EquipmentTab() {
  const allowed = useExpenseAccess()
  const farmId = useSelector((state: RootState) => state.farm.currentFarm?.id)
  const inventory = useEquipment(allowed, true)
  const [kind, setKind] = useState('')
  const [search, setSearch] = useState('')
  const [editor, setEditor] = useState<{ equipment?: FarmEquipment } | null>(null)
  const [expenseEditor, setExpenseEditor] = useState<{
    expense?: FarmExpense
    repairEquipmentId?: string
    category: 'machinery' | 'repairs'
  } | null>(null)
  useEffect(() => {
    setEditor(null)
    setExpenseEditor(null)
    setKind('')
    setSearch('')
  }, [farmId, allowed])
  if (!allowed)
    return <p>Solo el dueño, administradores y gerentes pueden gestionar equipamiento.</p>
  const filtered = inventory.items.filter(
    (item) =>
      (!kind || item.kind === kind) &&
      `${item.name} ${item.serialNumber}`
        .toLocaleLowerCase('es')
        .includes(search.toLocaleLowerCase('es')),
  )
  return (
    <section className="space-y-4 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Equipamiento</h2>
          <p className="text-sm text-gray-500">
            Maquinaria, herramientas e infraestructura de la granja.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setEditor({})}>
            <PiPlus aria-hidden /> Registrar existente
          </Button>
          <Button color="success" onClick={() => setExpenseEditor({ category: 'machinery' })}>
            <PiShoppingCart aria-hidden /> Registrar compra
          </Button>
        </div>
      </div>
      {inventory.error ? (
        <p role="alert" className="text-sm text-red-700">
          {inventory.error}{' '}
          <Button variant="ghost" onClick={inventory.reload}>
            Reintentar
          </Button>
        </p>
      ) : inventory.loading ? (
        <p role="status">Cargando equipamiento…</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              aria-pressed={!kind}
              className={`min-h-11 cursor-pointer rounded-full border px-3 text-sm focus-visible:ring-2 focus-visible:ring-green-700 ${!kind ? 'border-green-700 bg-green-700 text-white' : 'border-gray-300 bg-white'}`}
              onClick={() => setKind('')}
            >
              Todos · {inventory.items.length}
            </button>
            {equipment_kinds.map((value) => {
              const Icon = equipmentKindIcons[value]
              return (
                <button
                  type="button"
                  key={value}
                  aria-pressed={kind === value}
                  onClick={() => setKind(value)}
                  className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm focus-visible:ring-2 focus-visible:ring-green-700 ${kind === value ? 'border-green-700 bg-green-700 text-white' : 'border-gray-300 bg-white hover:bg-gray-50'}`}
                >
                  <Icon aria-hidden />
                  {equipment_kind_labels[value]} ·{' '}
                  {inventory.items.filter((item) => item.kind === value).length}
                </button>
              )
            })}
          </div>
          <label className="block">
            <span className="sr-only">Buscar equipo</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar nombre o identificador…"
              className="min-h-11 w-full rounded-lg border border-gray-300 px-3 py-2 text-base sm:max-w-sm"
            />
          </label>
          {inventory.items.length === 0 ? (
            <p className="rounded-xl border border-dashed border-gray-300 bg-white p-6 text-center text-gray-500">
              Aún no hay equipamiento. Registra lo que ya tienes o una nueva compra.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
              <table className="w-full text-sm">
                <caption className="sr-only">Equipamiento de la granja</caption>
                <thead className="bg-gray-50 text-left text-gray-500">
                  <tr>
                    <th className="p-3">Nombre</th>
                    <th className="p-3">Tipo</th>
                    <th className="p-3">Estado</th>
                    <th className="p-3">Compra</th>
                    <th className="p-3">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filtered.map((item) => (
                    <tr key={item.id}>
                      <td className="p-3">
                        <button
                          type="button"
                          onClick={() => setEditor({ equipment: item })}
                          className="min-h-11 cursor-pointer text-left font-medium hover:text-green-700"
                        >
                          {item.name}
                        </button>
                        {item.serialNumber && (
                          <p className="text-sm text-gray-500">{item.serialNumber}</p>
                        )}
                      </td>
                      <td className="p-3">{equipment_kind_labels[item.kind]}</td>
                      <td className="p-3">{equipment_status_labels[item.status]}</td>
                      <td className="p-3 text-gray-500">
                        {item.purchaseExpenseId ? 'Gasto vinculado' : 'Sin compra vinculada'}
                      </td>
                      <td className="p-3">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setEditor({ equipment: item })}
                          aria-label={`Ver ficha de ${item.name}`}
                        >
                          Ver ficha
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-gray-500">
                        No hay equipos con esos filtros.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      {editor && (
        <ModalEquipment
          {...editor}
          expenses={inventory.expenses}
          loading={inventory.loading}
          historyError={inventory.error}
          onClose={() => setEditor(null)}
          onExpense={(expense) => {
            setEditor(null)
            setExpenseEditor({
              expense,
              category: expense.category === 'repairs' ? 'repairs' : 'machinery',
            })
          }}
          onRepair={(repairEquipmentId) => {
            setEditor(null)
            setExpenseEditor({ category: 'repairs', repairEquipmentId })
          }}
        />
      )}
      {expenseEditor && (
        <ModalExpense
          expense={expenseEditor.expense}
          initialCategory={expenseEditor.category}
          initialEquipmentId={expenseEditor.repairEquipmentId}
          onClose={() => setExpenseEditor(null)}
        />
      )}
    </section>
  )
}
