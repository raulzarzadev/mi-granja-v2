'use client'

import { useAiBenefits } from '@/hooks/useAiBenefits'
import { getVisiblePlanTiers, type PlanTier, type PlanTierId } from '@/types/billing'

interface Props {
  currentTierId: PlanTierId
  requiredTierId?: PlanTierId
  tiers?: PlanTier[]
  isLoading?: boolean
  onSelect: (tierId: PlanTierId) => void
}
export function PlanTierComparison({
  currentTierId,
  requiredTierId = 'free',
  tiers,
  isLoading = false,
  onSelect,
}: Props) {
  const { benefits, error, loadBenefits } = useAiBenefits()
  if (!tiers)
    return (
      <div
        aria-label="Cargando comparativa de planes"
        aria-busy="true"
        className="h-72 animate-pulse rounded-xl bg-gray-100"
      />
    )
  const visible = getVisiblePlanTiers(tiers)
  if (!visible.length) return <p role="status">No hay planes disponibles por el momento.</p>
  const currentIndex = tiers.findIndex((tier) => tier.id === currentTierId)
  const requiredIndex = tiers.findIndex((tier) => tier.id === requiredTierId)
  const cell = (tier: PlanTier) =>
    `px-4 py-4 text-center text-sm ${tier.id === currentTierId ? 'bg-green-50/70' : 'bg-white'}`
  const labelClass =
    'sticky left-0 z-10 w-32 min-w-32 bg-gray-50 px-3 py-4 text-left text-xs font-semibold text-gray-600 sm:w-44 sm:min-w-44 sm:px-4 sm:text-sm'
  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-500 sm:hidden">
        Desliza la tabla para comparar todos los planes.
      </p>
      <div
        className="isolate overflow-x-auto rounded-xl border border-gray-200"
        role="region"
        aria-label="Comparativa de planes"
        tabIndex={0}
      >
        <table className="w-full border-collapse text-gray-900">
          <caption className="sr-only">
            Precios, capacidad y límites de IA de los planes disponibles
          </caption>
          <thead>
            <tr>
              <th scope="col" className={labelClass}>
                Tu plan, a detalle
              </th>
              {visible.map((tier) => (
                <th key={tier.id} scope="col" className={`${cell(tier)} min-w-44 align-top`}>
                  <span className="block text-base font-bold">{tier.label}</span>
                  {tier.id === currentTierId ? (
                    <span className="mt-2 inline-block rounded-full bg-green-700 px-2 py-1 text-xs font-medium text-white">
                      Plan actual
                    </span>
                  ) : tier.id === requiredTierId ? (
                    <span className="mt-2 inline-block text-xs font-medium text-green-700">
                      Para tu inventario
                    </span>
                  ) : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            <tr>
              <th scope="row" className={labelClass}>
                Precio mensual
              </th>
              {visible.map((tier) => (
                <td key={tier.id} className={cell(tier)}>
                  <span className="block text-xl font-bold">
                    {tier.priceUsd === null
                      ? 'A convenir'
                      : `$${tier.priceUsd.toLocaleString('es-MX')} USD`}
                  </span>
                  <span className="text-xs text-gray-500">
                    {tier.priceUsd === null
                      ? 'Cotización personalizada'
                      : tier.priceUsd
                        ? 'por mes'
                        : 'Sin mensualidad'}
                  </span>
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className={labelClass}>
                Animales activos
              </th>
              {visible.map((tier) => (
                <td key={tier.id} className={cell(tier)}>
                  {tier.description}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className={labelClass}>
                IA incluida
              </th>
              {visible.map((tier) => (
                <td key={tier.id} className={cell(tier)}>
                  {benefits ? (
                    <span className="block font-semibold text-green-800">
                      {benefits[tier.id] === 0
                        ? 'Sin IA incluida'
                        : `USD ${benefits[tier.id].toLocaleString('es-MX', { maximumFractionDigits: 6 })} al mes`}
                    </span>
                  ) : (
                    <span className="text-gray-500">
                      {error ? 'No disponible' : 'Cargando límites…'}
                    </span>
                  )}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className={labelClass}>
                Al agotar la IA
              </th>
              {visible.map((tier) => (
                <td key={tier.id} className={cell(tier)}>
                  {benefits?.[tier.id]
                    ? tier.id === 'free'
                      ? 'Se renueva el primer día del mes'
                      : 'Se renueva con el siguiente pago mensual'
                    : '—'}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className={labelClass}>
                Granjas y colaboradores
              </th>
              {visible.map((tier) => (
                <td key={tier.id} className={cell(tier)}>
                  Sin cargos adicionales
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className={labelClass}>
                Elegir plan
              </th>
              {visible.map((tier) => {
                const index = tiers.findIndex((item) => item.id === tier.id),
                  below = index < requiredIndex,
                  downgrade = index < currentIndex
                return (
                  <td key={tier.id} className={cell(tier)}>
                    {tier.id === currentTierId ? (
                      <span className="font-medium text-green-800">Tu plan actual</span>
                    ) : (
                      <button
                        type="button"
                        disabled={isLoading || below}
                        onClick={() => onSelect(tier.id)}
                        className="min-h-11 w-full cursor-pointer rounded-lg bg-green-700 px-3 py-2 text-sm font-semibold text-white hover:bg-green-800 focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-500"
                      >
                        {below
                          ? 'No cubre tu inventario'
                          : tier.id === 'empresarial'
                            ? 'Contactar'
                            : tier.id === 'free'
                              ? 'Cambiar a Gratis'
                              : downgrade
                                ? 'Bajar de plan'
                                : 'Subir de plan'}
                      </button>
                    )}
                  </td>
                )
              })}
            </tr>
          </tbody>
        </table>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-amber-800">
          {error}{' '}
          <button
            type="button"
            onClick={() => void loadBenefits()}
            className="min-h-11 px-2 font-medium underline"
          >
            Reintentar
          </button>
        </p>
      ) : (
        benefits && (
          <p className="text-xs leading-5 text-gray-500">
            Los créditos de IA se consumen según el uso; no equivalen a un número fijo de consultas.
            El saldo no se acumula entre periodos. Las suscripciones de pago se renuevan con el pago
            confirmado.
          </p>
        )
      )}
    </div>
  )
}
