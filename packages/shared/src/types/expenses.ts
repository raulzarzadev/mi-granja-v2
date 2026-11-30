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
  animalIds?: string[]
  createdBy: string
  createdAt: Date
  updatedAt: Date
}
export type FarmExpenseInput = Pick<
  FarmExpense,
  'date' | 'amountCents' | 'category' | 'concept' | 'supplier' | 'notes' | 'animalIds'
>
export const farm_expense_labels: Record<FarmExpenseCategory, string> = {
  labor: 'Sueldos',
  machinery: 'Maquinaria',
  repairs: 'Reparaciones',
  feed: 'Alimento',
  medicine: 'Medicamentos',
  vet: 'Veterinario',
  transport: 'Transporte',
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
