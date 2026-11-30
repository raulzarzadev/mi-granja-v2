import { type FarmSupply, type SupplyPurchaseInput, supply_units } from '../types/supplies'

export class SupplyDomainError extends Error {}

export function toSupplyMilli(value: string): number {
  if (!/^\d+(?:[.,]\d{1,3})?$/.test(value.trim())) return 0
  const [whole, fraction = ''] = value.trim().replace(',', '.').split('.')
  const milli = Number(`${whole}${fraction.padEnd(3, '0')}`)
  return Number.isSafeInteger(milli) && milli > 0 ? milli : 0
}
export function formatSupplyQuantity(milli: number, unit: string): string {
  return `${(milli / 1000).toLocaleString('es-MX', { maximumFractionDigits: 3 })} ${unit}`
}
export function validateSupplyPurchase(value: SupplyPurchaseInput): string | null {
  if (!value.name?.trim() || value.name.length > 120)
    return 'Escribe el producto (hasta 120 caracteres).'
  if (!supply_units.includes(value.unit)) return 'Selecciona una unidad válida.'
  if (!Number.isSafeInteger(value.quantityMilli) || value.quantityMilli <= 0)
    return 'Ingresa una cantidad mayor que cero, con hasta tres decimales.'
  return null
}
export function nextSupplyStock(current: number, delta: number): number {
  const next = current + delta
  if (
    !Number.isSafeInteger(current) ||
    current < 0 ||
    !Number.isSafeInteger(delta) ||
    !Number.isSafeInteger(next)
  )
    throw new SupplyDomainError('La cantidad de insumos no es válida.')
  if (next < 0)
    throw new SupplyDomainError(
      'No hay existencias suficientes. Revisa el consumo registrado antes de reducir o eliminar esta compra.',
    )
  return next
}
export function assertSupplyMatches(
  supply: FarmSupply,
  farmId: string,
  unit: string,
  category: string,
) {
  if (supply.farmId !== farmId || supply.unit !== unit || supply.category !== category)
    throw new SupplyDomainError('El producto no corresponde a esta granja, categoría o unidad.')
}
