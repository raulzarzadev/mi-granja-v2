'use client'
import { formatSupplyQuantity } from '@mi-granja/shared/lib/supplies'
import type { FarmSupply } from '@mi-granja/shared/types/supplies'
import { useEffect, useState } from 'react'
import { PiMinus, PiPlus, PiShoppingCart } from 'react-icons/pi'
import { useSelector } from 'react-redux'
import Button from '@/components/buttons/Button'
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
  const [purchase, setPurchase] = useState(false)
  const [editor, setEditor] = useState<{
    kind: 'entry' | 'consumption'
    supply?: FarmSupply
  } | null>(null)
  const [historyId, setHistoryId] = useState('')
  useEffect(() => {
    setPhotoSupply(null)
    setEditor(null)
    setPurchase(false)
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
          <Button onClick={() => setEditor({ kind: 'entry' })} variant="outline">
            <PiPlus aria-hidden /> Entrada sin compra
          </Button>
          <Button color="success" onClick={() => setPurchase(true)}>
            <PiShoppingCart aria-hidden /> Registrar compra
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
                            onClick={() => setEditor({ kind: 'entry', supply: item })}
                            aria-label={`Entrada de ${item.name}`}
                          >
                            <PiPlus aria-hidden /> Entrada
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={item.stockMilli === 0}
                            onClick={() => setEditor({ kind: 'consumption', supply: item })}
                            aria-label={`Consumo de ${item.name}`}
                          >
                            <PiMinus aria-hidden /> Consumo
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
                                : 'Consumo'}
                          </td>
                          <td className="whitespace-nowrap p-3 tabular-nums">
                            {move.kind === 'consumption' ? '−' : '+'}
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
      {purchase && <ModalExpense onClose={() => setPurchase(false)} initialCategory="feed" />}
      {editor && <ModalSupplyMovement {...editor} items={items} onClose={() => setEditor(null)} />}
    </section>
  )
}
