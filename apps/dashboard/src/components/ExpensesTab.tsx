'use client'
import { formatSupplyQuantity } from '@mi-granja/shared/lib/supplies'
import {
  type FarmExpense,
  type FarmExpenseCategory,
  farm_expense_categories,
  farm_expense_icons,
  farm_expense_labels,
} from '@mi-granja/shared/types/expenses'
import { collection, onSnapshot, query, where } from 'firebase/firestore'
import { useEffect, useMemo, useState } from 'react'
import { PiCaretLeft, PiCaretRight, PiPencilSimple, PiTrash } from 'react-icons/pi'
import { useSelector } from 'react-redux'
import { useAppFeedback } from '@/components/AppFeedbackProvider'
import Button from '@/components/buttons/Button'
import { EmojiIcon } from '@/components/Icon/emoji-icons'
import ModalExpense from '@/components/ModalExpense'
import ModalRecordDetail from '@/components/ModalRecordDetail'
import type { RootState } from '@/features/store'
import { useExpensesCRUD } from '@/hooks/useExpensesCRUD'
import { useFarmCurrency } from '@/hooks/useFarmCurrency'
import { consolidateExpenses, type ExpenseRow, expenseMonthSummary } from '@/lib/expenses'
import { db } from '@/lib/firebase'
import type { AnimalRecordDocument } from '@/types/animals'

export default function ExpensesTab() {
  const { money } = useFarmCurrency()
  const [month, setMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  )
  const { allowed, expenses, isLoading, error, saving, remove, reload } = useExpensesCRUD(month)
  const farm = useSelector((state: RootState) => state.farm.currentFarm)
  const animals = useSelector((state: RootState) => state.animals.animals)
  const { confirmAction, notify } = useAppFeedback()
  const [category, setCategory] = useState<FarmExpenseCategory | ''>('')
  const [editor, setEditor] = useState<{ expense?: FarmExpense } | null>(null)
  const [detail, setDetail] = useState<ExpenseRow | null>(null)
  const [legacy, setLegacy] = useState({
    farmId: '',
    rows: [] as AnimalRecordDocument[],
    loading: true,
    error: '',
  })
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!allowed || !farm?.id) return
    setLegacy({ farmId: farm.id, rows: [], loading: true, error: '' })
    return onSnapshot(
      query(collection(db, 'animalRecords'), where('farmId', '==', farm.id)),
      (snapshot) => {
        setLegacy({
          farmId: farm.id,
          rows: snapshot.docs.map(
            (item) => ({ ...item.data(), id: item.id }) as AnimalRecordDocument,
          ),
          loading: false,
          error: '',
        })
      },
      (error) => {
        console.error('Error leyendo costos de registros', error)
        setLegacy({
          farmId: farm.id,
          rows: [],
          loading: false,
          error: 'No se pudieron cargar los costos del historial.',
        })
      },
    )
  }, [allowed, farm?.id, retry])
  useEffect(() => {
    setEditor(null)
    setDetail(null)
  }, [farm?.id, allowed])
  const rows = useMemo(
    () =>
      consolidateExpenses(
        expenses,
        animals,
        legacy.farmId === farm?.id ? legacy.rows : [],
        farm?.id || '',
      ),
    [expenses, animals, legacy, farm?.id],
  )
  const summary = useMemo(() => expenseMonthSummary(rows, month), [rows, month])
  const filtered = summary.rows.filter((row) => !category || row.category === category)
  const loading = isLoading || legacy.farmId !== farm?.id || legacy.loading
  const failed = error || legacy.error
  const changeMonth = (offset: number) => {
    setMonth((current) => new Date(current.getFullYear(), current.getMonth() + offset, 1))
    setCategory('')
  }
  const deleteExpense = async (expense: FarmExpense) => {
    if (
      !(await confirmAction({
        title: 'Eliminar gasto',
        message: `¿Eliminar «${expense.concept}» por ${money(expense.amountCents)}? Se quitará de los totales de la granja. Esta acción no se puede deshacer.${expense.purchase ? ` También se retirará la entrada de ${formatSupplyQuantity(expense.purchase.quantityMilli, expense.purchase.unit)} de ${expense.purchase.name}; se impedirá si ya no hay existencias suficientes.` : ''}${expense.equipmentPurchase ? ' Se conservará la ficha de equipamiento sin esta compra vinculada.' : ''}`,
        confirmLabel: 'Eliminar gasto',
        danger: true,
      }))
    )
      return
    try {
      await remove(expense.id)
    } catch (e) {
      notify(e instanceof Error ? e.message : 'No se pudo eliminar el gasto.')
    }
  }
  if (!allowed)
    return (
      <p className="rounded-xl bg-gray-50 p-4 text-sm text-gray-600">
        Solo el dueño, administradores y gerentes pueden ver los gastos de la granja.
      </p>
    )
  return (
    <div className="space-y-4 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Mes anterior"
            onClick={() => changeMonth(-1)}
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-green-700"
          >
            <PiCaretLeft />
          </button>
          <h2 className="min-w-36 text-center text-base font-semibold capitalize">
            {month.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' })}
          </h2>
          <button
            type="button"
            aria-label="Mes siguiente"
            onClick={() => changeMonth(1)}
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-green-700"
          >
            <PiCaretRight />
          </button>
        </div>
        <Button color="success" icon="add" onClick={() => setEditor({})}>
          Nuevo gasto
        </Button>
      </div>
      {failed ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {failed}
          <Button
            variant="ghost"
            onClick={() => {
              reload()
              setRetry((n) => n + 1)
            }}
          >
            Reintentar
          </Button>
        </div>
      ) : loading ? (
        <p role="status" className="py-8 text-center text-gray-500">
          Cargando gastos…
        </p>
      ) : (
        <>
          <div className="rounded-xl border border-gray-200 bg-white p-5">
            <p className="text-sm text-gray-500">Total del mes</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{money(summary.total)}</p>
            <p
              className={`mt-2 text-sm ${summary.changePercent !== null && summary.changePercent > 0 ? 'text-red-700' : 'text-gray-600'}`}
            >
              {summary.changePercent === null
                ? 'Sin gastos en el mes anterior'
                : `${Math.abs(summary.changePercent).toFixed(1)} % ${summary.changePercent > 0 ? 'más' : summary.changePercent < 0 ? 'menos' : 'de cambio'} que el mes anterior`}{' '}
              · {money(summary.previousTotal)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2" aria-label="Filtrar gastos por categoría">
            <button
              type="button"
              aria-pressed={!category}
              onClick={() => setCategory('')}
              className={`min-h-11 cursor-pointer rounded-full border px-3 text-sm ${!category ? 'border-green-700 bg-green-700 text-white' : 'border-gray-200 bg-white hover:bg-gray-50'}`}
            >
              Todas · {summary.rows.length}
            </button>
            {farm_expense_categories.map((value) => {
              const list = summary.rows.filter((row) => row.category === value)
              if (!list.length) return null
              return (
                <button
                  type="button"
                  key={value}
                  aria-pressed={category === value}
                  onClick={() => setCategory(category === value ? '' : value)}
                  className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm ${category === value ? 'border-green-700 bg-green-700 text-white' : 'border-gray-200 bg-white hover:bg-gray-50'}`}
                >
                  <EmojiIcon emoji={farm_expense_icons[value]} />
                  {farm_expense_labels[value]} ·{' '}
                  {money(list.reduce((sum, row) => sum + row.amountCents, 0))}{' '}
                  <span className="text-xs">({list.length})</span>
                </button>
              )
            })}
          </div>
          {!filtered.length ? (
            <div className="rounded-xl border border-dashed border-gray-300 py-10 text-center">
              <p className="font-medium">
                {category ? 'No hay gastos en esta categoría' : 'No hay gastos en este mes'}
              </p>
              <p className="mt-1 text-sm text-gray-500">
                Puedes registrar gastos generales sin elegir animales.
              </p>
              <Button variant="ghost" onClick={() => (category ? setCategory('') : setEditor({}))}>
                {category ? 'Limpiar filtro' : 'Registrar gasto'}
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Gastos del mes</caption>
                <thead className="bg-gray-50 text-xs text-gray-600">
                  <tr>
                    {['Fecha', 'Concepto', 'Categoría', 'Monto', 'Origen', 'Acciones'].map(
                      (label) => (
                        <th key={label} scope="col" className="whitespace-nowrap px-3 py-3">
                          {label}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filtered.map((row) => (
                    <tr key={row.id} className="hover:bg-gray-50">
                      <td className="whitespace-nowrap px-3 py-3">
                        {row.date.toLocaleDateString('es-MX')}
                      </td>
                      <td className="min-w-40 px-3 py-3">
                        <button
                          type="button"
                          className="min-h-11 cursor-pointer text-left font-medium hover:text-green-700"
                          onClick={() =>
                            row.expense ? setEditor({ expense: row.expense }) : setDetail(row)
                          }
                        >
                          {row.concept}
                        </button>
                        {Boolean(row.expense?.photoUrls?.length) && (
                          <p className="text-xs text-gray-500">
                            Fotos ({row.expense?.photoUrls?.length})
                          </p>
                        )}
                        {row.expense?.equipmentPurchase && (
                          <p className="text-xs text-green-700">Compra vinculada a Equipamiento</p>
                        )}
                        {row.expense?.repairEquipmentId && (
                          <p className="text-xs text-green-700">
                            Reparación vinculada a Equipamiento
                          </p>
                        )}
                        {row.expense?.purchase && (
                          <p className="text-xs text-green-700">Compra vinculada a Insumos</p>
                        )}
                      </td>
                      <td className="px-3 py-3">{farm_expense_labels[row.category]}</td>
                      <td className="whitespace-nowrap px-3 py-3 font-semibold tabular-nums">
                        {money(row.amountCents)}
                      </td>
                      <td className="px-3 py-3 text-xs text-gray-500">
                        {row.source === 'manual'
                          ? 'Gasto de granja'
                          : row.source === 'health'
                            ? 'Desde sanidad'
                            : 'Registro de animal'}
                      </td>
                      <td className="px-3 py-1">
                        {row.expense ? (
                          <div className="flex">
                            <button
                              type="button"
                              aria-label={`Editar ${row.concept}`}
                              disabled={saving}
                              onClick={() => setEditor({ expense: row.expense })}
                              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg hover:bg-green-50 disabled:opacity-50"
                            >
                              <PiPencilSimple />
                            </button>
                            <button
                              type="button"
                              aria-label={`Eliminar ${row.concept}`}
                              disabled={saving}
                              onClick={() => deleteExpense(row.expense!)}
                              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-red-700 hover:bg-red-50 disabled:opacity-50"
                            >
                              <PiTrash />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="min-h-11 cursor-pointer whitespace-nowrap text-green-800 hover:underline"
                            onClick={() => setDetail(row)}
                          >
                            Ver registro
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      {editor && <ModalExpense expense={editor.expense} onClose={() => setEditor(null)} />}
      {detail?.record && (
        <ModalRecordDetail
          isOpen
          record={{
            ...detail.record,
            animalId: detail.animalIds[0] || '',
            animalNumber:
              animals.find((animal) => animal.id === detail.animalIds[0])?.animalNumber || '',
            ...(detail.animalIds.length > 1
              ? {
                  __isGrouped: true as const,
                  __animals: detail.animalIds.map((id) => ({
                    id,
                    number: animals.find((animal) => animal.id === id)?.animalNumber || id,
                  })),
                }
              : { __isGrouped: false as const }),
          }}
          animals={animals}
          onClose={() => setDetail(null)}
        />
      )}
    </div>
  )
}
