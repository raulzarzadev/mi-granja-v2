export const supply_units = ['kg', 'L', 'unidad'] as const
export type SupplyUnit = (typeof supply_units)[number]
export type SupplyCategory = 'feed' | 'medicine' | 'other'
export interface FarmSupply {
  id: string
  farmId: string
  name: string
  category: SupplyCategory
  unit: SupplyUnit
  /** Integer thousandths of the base unit. Never combine units. */
  stockMilli: number
  photoUrls?: string[]
  createdAt: Date
  updatedAt: Date
}
export interface SupplyPurchase {
  supplyId: string
  name: string
  unit: SupplyUnit
  quantityMilli: number
}
export interface SupplyPurchaseInput {
  supplyId?: string
  name: string
  unit: SupplyUnit
  quantityMilli: number
}
export interface SupplyMovement {
  id: string
  farmId: string
  supplyId: string
  kind: 'purchase' | 'entry' | 'consumption' | 'sale'
  /** Total cobrado por una salida por venta, en centésimas. */
  amountCents?: number
  quantityMilli: number
  date: Date
  notes: string
  expenseId?: string
  createdBy: string
  createdAt: Date
}
