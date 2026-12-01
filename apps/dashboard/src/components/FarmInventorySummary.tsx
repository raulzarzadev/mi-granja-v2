'use client'
import { formatSupplyQuantity } from '@mi-granja/shared/lib/supplies'
import { equipment_status_labels, equipment_statuses } from '@mi-granja/shared/types/equipment'
import { supply_units } from '@mi-granja/shared/types/supplies'
import Link from 'next/link'
import { PiPackage, PiToolbox } from 'react-icons/pi'
import { useEquipment } from '@/hooks/useEquipment'
import { useSupplies } from '@/hooks/useSupplies'

export default function FarmInventorySummary() {
  const supplies = useSupplies(true)
  const equipment = useEquipment(true)
  const cards = [
    {
      title: 'Insumos',
      slug: 'insumos',
      icon: PiPackage,
      source: supplies,
      empty: 'Sin insumos registrados',
      count: `${supplies.items.length} ${supplies.items.length === 1 ? 'producto' : 'productos'}`,
      details: supply_units.flatMap((unit) => {
        const products = supplies.items.filter((item) => item.unit === unit)
        return products.length
          ? [
              formatSupplyQuantity(
                products.reduce((sum, item) => sum + item.stockMilli, 0),
                unit,
              ),
            ]
          : []
      }),
    },
    {
      title: 'Equipamiento',
      slug: 'equipamiento',
      icon: PiToolbox,
      source: equipment,
      empty: 'Sin equipamiento registrado',
      count: `${equipment.items.length} ${equipment.items.length === 1 ? 'equipo' : 'equipos'}`,
      details: equipment_statuses.map(
        (status) =>
          `${equipment_status_labels[status]} · ${equipment.items.filter((item) => item.status === status).length}`,
      ),
    },
  ]
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {cards.map(({ title, slug, icon: Icon, source, empty, count, details }) => (
        <section key={slug} className="rounded-xl border border-gray-200 bg-white p-4">
          <h3>
            <Link
              href={`/?dashboard-main=granja&farm-tabs=${slug}`}
              className="inline-flex items-center gap-2 font-semibold text-green-800 hover:underline"
            >
              <Icon aria-hidden />
              {title}
            </Link>
          </h3>
          {source.error ? (
            <p role="alert">
              {source.error}{' '}
              <button type="button" onClick={source.reload} className="underline">
                Reintentar
              </button>
            </p>
          ) : source.loading ? (
            <p role="status">Cargando…</p>
          ) : !source.items.length ? (
            <p className="mt-2 text-sm text-gray-500">{empty}</p>
          ) : (
            <>
              <p className="mt-2 text-xl font-semibold">{count}</p>
              <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-600">
                {details.map((detail) => (
                  <span key={detail}>{detail}</span>
                ))}
              </p>
            </>
          )}
        </section>
      ))}
    </div>
  )
}
