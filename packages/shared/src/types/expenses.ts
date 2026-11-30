import type { EquipmentPurchaseInput } from './equipment'
import type { SupplyPurchase, SupplyPurchaseInput } from './supplies'

export const farm_expense_categories = [
  'labor',
  'machinery',
  'repairs',
  'feed',
  'medicine',
  'vet',
  'transport',
  'other_expense',
] as const
export type FarmExpenseCategory = (typeof farm_expense_categories)[number]
export interface FarmExpense {
  id: string
  farmId: string
  date: Date
  amountCents: number
  category: FarmExpenseCategory
  concept: string
  supplier?: string
  notes?: string
  photoUrls?: string[]
  animalIds?: string[]
  purchase?: SupplyPurchase
  equipmentPurchase?: { equipmentId: string }
  repairEquipmentId?: string
  createdBy: string
  createdAt: Date
  updatedAt: Date
}
export type FarmExpenseInput = Pick<
  FarmExpense,
  'date' | 'amountCents' | 'category' | 'concept' | 'supplier' | 'notes' | 'animalIds' | 'photoUrls'
> & {
  purchase?: SupplyPurchaseInput
  equipmentPurchase?: EquipmentPurchaseInput
  repairEquipmentId?: string
}
export const farm_expense_labels: Record<FarmExpenseCategory, string> = {
  labor: 'Sueldos',
  machinery: 'Equipamiento',
  repairs: 'Reparaciones',
  feed: 'Alimento',
  medicine: 'Medicamentos',
  vet: 'Veterinario',
  transport: 'Transporte / gasolina',
  other_expense: 'Otro',
}
export const farm_expense_icons: Record<FarmExpenseCategory, string> = {
  labor: '👷',
  machinery: '🚜',
  repairs: '🔧',
  feed: '🌾',
  medicine: '💊',
  vet: '🏥',
  transport: '🚚',
  other_expense: '💰',
}
