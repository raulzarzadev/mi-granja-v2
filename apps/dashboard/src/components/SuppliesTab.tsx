'use client'
import { formatSupplyQuantity } from '@mi-granja/shared/lib/supplies'
import type { FarmSupply } from '@mi-granja/shared/types/supplies'
import { useEffect, useState } from 'react'
import {
  PiArrowDownLeft,
  PiArrowUpRight,
  PiCurrencyDollar,
  PiPackage,
  PiShoppingCart,
} from 'react-icons/pi'
import { useSelector } from 'react-redux'
import Button from '@/components/buttons/Button'
import { Modal } from '@/components/Modal'
import ModalExpense from '@/components/ModalExpense'
import ModalRecordPhotos from '@/components/ModalRecordPhotos'
import ModalSupplyMovement from '@/components/ModalSupplyMovement'
import type { RootState } from '@/features/store'
import { useExpenseAccess } from '@/hooks/useExpenseAccess'
import { useSupplies } from '@/hooks/useSupplies'
import { formatDate } from '@/lib/dates'
import { db } from '@/lib/firebase'
import { updateSupplyPhotos } from '@/lib/supply-transactions'

const categoryLabels = { feed: 'Alimento', medicine: 'Medicamentos', other: 'Otros' }
export default function SuppliesTab() {
  const allowed = useExpenseAccess()
  const farmId = useSelector((state: RootState) => state.farm.currentFarm?.id)
  const { items, movements, loading, error, reload } = useSupplies(allowed, true)
  const [query, setQuery] = useState('')
  const [photoSupply, setPhotoSupply] = useState<FarmSupply | null>(null)
  const [purchase, setPurchase] = useState<{ supply?: FarmSupply } | null>(null)
  const [choice, setChoice] = useState<{ direction: 'in' | 'out'; supply?: FarmSupply } | null>(
    null,
  )
  const [editor, setEditor] = useState<{
    kind: 'entry' | 'consumption' | 'sale'
    supply?: FarmSupply
  } | null>(null)
  const [historyId, setHistoryId] = useState('')
  useEffect(() => {
    setPhotoSupply(null)
    setEditor(null)
    setPurchase(null)
    setChoice(null)
    setHistoryId('')
    setQuery('')
  }, [farmId, allowed])
  if (!allowed) return <p>Solo el dueño, administradores y gerentes pueden gestionar insumos.</p>
  const filtered = items.filter((item) =>
    item.name.toLocaleLowerCase('es').includes(query.toLocaleLowerCase('es')),
  )
  const history = movements.filter((move) => !historyId || move.supplyId === historyId)
  return (
    <section className="space-y-4 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Inventario de insumos</h2>
          <p className="text-sm text-gray-500">
            Existencias y consumo general. Cada producto conserva su propia unidad.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button color="success" onClick={() => setChoice({ direction: 'in' })}>
            <PiArrowDownLeft aria-hidden /> Registrar entrada
          </Button>
          <Button
            variant="outline"
            disabled={!items.some((item) => item.stockMilli > 0)}
            onClick={() => setChoice({ direction: 'out' })}
          >
            <PiArrowUpRight aria-hidden /> Registrar salida
          </Button>
        </div>
      </div>
      {error ? (
        <div role="alert" className="text-sm text-red-700">
          {error}{' '}
          <Button variant="ghost" onClick={reload}>
            Reintentar
          </Button>
        </div>
      ) : loading ? (
        <p role="status">Cargando insumos…</p>
      ) : (
        <>
          <label className="block">
            <span className="sr-only">Buscar insumo</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar producto…"
              className="min-h-11 w-full rounded-lg border border-gray-300 px-3 py-2 text-base sm:max-w-sm"
            />
          </label>
          {items.length === 0 ? (
            <p className="rounded-xl border border-dashed border-gray-300 bg-white p-6 text-center text-gray-500">
              No hay insumos todavía. Registra una compra o las existencias que ya tienes.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
              <table className="w-full text-sm">
                <caption className="sr-only">Existencias por producto</caption>
                <thead className="bg-gray-50 text-left text-gray-500">
                  <tr>
                    <th className="p-3">Producto</th>
                    <th className="p-3">Categoría</th>
                    <th className="p-3">Existencias</th>
                    <th className="p-3">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filtered.map((item) => (
                    <tr key={item.id}>
                      <td className="p-3">
                        <button
                          type="button"
                          className="min-h-11 cursor-pointer text-left font-medium hover:text-green-700"
                          onClick={() => setHistoryId(item.id)}
                        >
                          {item.name}
                        </button>
                        <button
                          type="button"
                          className="block min-h-11 cursor-pointer text-sm text-green-700 hover:underline"
                          onClick={() => setPhotoSupply(item)}
                        >
                          Fotos ({item.photoUrls?.length || 0})
                        </button>
                      </td>
                      <td className="p-3">{categoryLabels[item.category]}</td>
                      <td className="whitespace-nowrap p-3 font-semibold tabular-nums">
                        {formatSupplyQuantity(item.stockMilli, item.unit)}
                      </td>
                      <td className="p-3">
                        <div className="flex gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setChoice({ direction: 'in', supply: item })}
                            aria-label={`Entrada de ${item.name}`}
                          >
                            <PiArrowDownLeft aria-hidden /> Entrada
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={item.stockMilli === 0}
                            onClick={() => setChoice({ direction: 'out', supply: item })}
                            aria-label={`Salida de ${item.name}`}
                          >
                            <PiArrowUpRight aria-hidden /> Salida
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={4} className="p-6 text-center text-gray-500">
                        No hay productos con esa búsqueda.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">
                Movimientos
                {historyId ? ` · ${items.find((item) => item.id === historyId)?.name || ''}` : ''}
              </h3>
              {historyId && (
                <Button variant="ghost" size="sm" onClick={() => setHistoryId('')}>
                  Ver todos
                </Button>
              )}
            </div>
            {history.length === 0 ? (
              <p className="text-sm text-gray-500">No hay movimientos registrados.</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
                <table className="w-full text-sm">
                  <caption className="sr-only">Historial de entradas y consumos</caption>
                  <thead className="bg-gray-50 text-left text-gray-500">
                    <tr>
                      <th className="p-3">Fecha</th>
                      <th className="p-3">Producto</th>
                      <th className="p-3">Movimiento</th>
                      <th className="p-3">Cantidad</th>
                      <th className="p-3">Detalle</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {history.map((move) => {
                      const item = items.find((item) => item.id === move.supplyId)
                      return (
                        <tr key={move.id}>
                          <td className="whitespace-nowrap p-3">{formatDate(move.date)}</td>
                          <td className="p-3">{item?.name || 'Producto'}</td>
                          <td className="p-3">
                            {move.kind === 'purchase'
                              ? 'Compra vinculada'
                              : move.kind === 'entry'
                                ? 'Entrada sin compra'
                                : move.kind === 'sale'
                                  ? 'Venta'
                                  : 'Consumo'}
                          </td>
                          <td className="whitespace-nowrap p-3 tabular-nums">
                            {move.kind === 'consumption' || move.kind === 'sale' ? '−' : '+'}
                            {formatSupplyQuantity(move.quantityMilli, item?.unit || '')}
                          </td>
                          <td className="p-3 text-gray-500">{move.notes || '—'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
      {photoSupply && (
        <ModalRecordPhotos
          title={`Fotos de ${photoSupply.name}`}
          value={photoSupply.photoUrls}
          allowed={allowed}
          onClose={() => setPhotoSupply(null)}
          onSave={async (urls) => {
            if (!allowed || !farmId) throw new Error('Acceso no disponible')
            await updateSupplyPhotos(db, farmId, photoSupply.id, urls)
          }}
        />
      )}
      {choice && (
        <Modal
          isOpen
          onClose={() => setChoice(null)}
          title={choice.direction === 'in' ? 'Registrar entrada' : 'Registrar salida'}
          size="sm"
        >
          <div className="grid gap-2">
            {choice.direction === 'in' &&
              (!choice.supply || choice.supply.category !== 'other') && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setPurchase({ supply: choice.supply })
                    setChoice(null)
                  }}
                >
                  <PiShoppingCart aria-hidden />
                  Compra · registrar gasto
                </Button>
              )}
            {choice.direction === 'out' && (
              <Button
                variant="outline"
                onClick={() => {
                  setEditor({ kind: 'sale', supply: choice.supply })
                  setChoice(null)
                }}
              >
                <PiCurrencyDollar aria-hidden />
                Venta de insumo
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => {
                setEditor({
                  kind: choice.direction === 'in' ? 'entry' : 'consumption',
                  supply: choice.supply,
                })
                setChoice(null)
              }}
            >
              <PiPackage aria-hidden />
              {choice.direction === 'in' ? 'Entrada sin compra' : 'Consumo en la granja'}
            </Button>
          </div>
        </Modal>
      )}
      {purchase && (
        <ModalExpense
          onClose={() => setPurchase(null)}
          supplyPurchaseOnly
          initialCategory={purchase.supply?.category === 'medicine' ? 'medicine' : 'feed'}
          initialSupply={
            purchase.supply
              ? {
                  supplyId: purchase.supply.id,
                  name: purchase.supply.name,
                  unit: purchase.supply.unit,
                  quantityMilli: 0,
                }
              : undefined
          }
        />
      )}
      {editor && <ModalSupplyMovement {...editor} items={items} onClose={() => setEditor(null)} />}
    </section>
  )
}
