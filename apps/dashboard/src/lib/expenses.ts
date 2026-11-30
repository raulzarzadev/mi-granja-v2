import { validateEquipmentPurchase } from '@mi-granja/shared/lib/equipment'
import { validatePhotoUrls } from '@mi-granja/shared/lib/photos'
import { validateSupplyPurchase } from '@mi-granja/shared/lib/supplies'
import {
  type FarmExpense,
  type FarmExpenseCategory,
  type FarmExpenseInput,
  farm_expense_categories,
} from '@mi-granja/shared/types/expenses'
import { toDate } from '@/lib/dates'
import type { Animal, AnimalRecord, AnimalRecordDocument } from '@/types/animals'

export const canManageExpenses = (
  ownerId?: string,
  userId?: string,
  role?: string,
  active = false,
) => Boolean(userId && (ownerId === userId || (active && (role === 'admin' || role === 'manager'))))
export function validateExpense(input: FarmExpenseInput): string | null {
  if (!input.date || Number.isNaN(toDate(input.date).getTime()))
    return 'Selecciona una fecha válida.'
  if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0)
    return 'Ingresa un monto mayor que cero.'
  if (!input.concept.trim() || input.concept.length > 200)
    return 'Escribe un concepto de hasta 200 caracteres.'
  if (!farm_expense_categories.includes(input.category)) return 'Selecciona una categoría válida.'
  const photosError = validatePhotoUrls(input.photoUrls)
  if (photosError) return photosError
  if (input.purchase && !['feed', 'medicine'].includes(input.category))
    return 'Solo alimento y medicamentos pueden ingresar a Insumos.'
  if (input.equipmentPurchase && input.category !== 'machinery')
    return 'La compra de equipo debe registrarse como Equipamiento.'
  if (input.repairEquipmentId && input.category !== 'repairs')
    return 'Selecciona Reparaciones para vincular un equipo.'
  if (input.equipmentPurchase) {
    const error = validateEquipmentPurchase(input.equipmentPurchase)
    if (error) return error
  }
  if (input.purchase) return validateSupplyPurchase(input.purchase)
  return null
}
export interface ExpenseRow {
  id: string
  date: Date
  amountCents: number
  category: FarmExpenseCategory
  concept: string
  animalIds: string[]
  source: 'manual' | 'health' | 'legacy'
  expense?: FarmExpense
  record?: AnimalRecord
}
export function consolidateExpenses(
  expenses: FarmExpense[],
  animals: Animal[],
  documents: AnimalRecordDocument[],
  farmId: string,
): ExpenseRow[] {
  const grouped = new Map<string, { record: AnimalRecord; ids: Set<string> }>()
  const collect = (record: AnimalRecord, ids: string[], authoritative = false) => {
    if (!['expense', 'health'].includes(record.type)) return
    if (record.undoneAt) {
      if (authoritative) grouped.delete(record.id)
      return
    }
    const existing = grouped.get(record.id)
    const allIds = new Set([...(existing?.ids || []), ...ids, ...(record.appliedToAnimals || [])])
    grouped.set(record.id, {
      record: authoritative || !existing ? record : existing.record,
      ids: allIds,
    })
  }
  for (const animal of animals) {
    if (animal.farmId && animal.farmId !== farmId) continue
    for (const record of animal.records || []) collect(record, [animal.id])
  }
  for (const record of documents)
    if (record.farmId === farmId) collect(record, record.animals || [], true)
  const rows: ExpenseRow[] = expenses
    .filter((e) => e.farmId === farmId)
    .map((expense) => ({
      id: `expense-${expense.id}`,
      date: toDate(expense.date),
      amountCents: expense.amountCents,
      category: expense.category,
      concept: expense.concept,
      animalIds: expense.animalIds || [],
      source: 'manual',
      expense,
    }))
  for (const [id, { record, ids }] of grouped) {
    const cents = Math.round((Number(record.cost) || 0) * 100)
    if (cents <= 0) continue
    const health = record.type === 'health'
    const oldCategory =
      (record as AnimalRecord & { expenseCategory?: string }).expenseCategory || 'other_expense'
    const category = health
      ? record.veterinarian || record.category === 'observation' || record.category === 'surgery'
        ? 'vet'
        : 'medicine'
      : ({ maintenance: 'repairs', equipment: 'machinery' } as Record<string, string>)[
          oldCategory
        ] || oldCategory
    rows.push({
      id: `record-${id}`,
      date: toDate(record.date),
      amountCents: cents * (health ? Math.max(ids.size, 1) : 1),
      category: farm_expense_categories.includes(category as FarmExpenseCategory)
        ? (category as FarmExpenseCategory)
        : 'other_expense',
      concept: record.title,
      animalIds: [...ids],
      source: health ? 'health' : 'legacy',
      record: { ...record, date: toDate(record.date), createdAt: toDate(record.createdAt) },
    })
  }
  return rows
    .filter((row) => !Number.isNaN(row.date.getTime()))
    .sort((a, b) => b.date.getTime() - a.date.getTime())
}
export function expenseMonthSummary(rows: ExpenseRow[], month: Date) {
  const start = new Date(month.getFullYear(), month.getMonth(), 1).getTime()
  const end = new Date(month.getFullYear(), month.getMonth() + 1, 1).getTime()
  const previous = new Date(month.getFullYear(), month.getMonth() - 1, 1).getTime()
  const currentRows = rows.filter((row) => row.date.getTime() >= start && row.date.getTime() < end)
  const total = currentRows.reduce((sum, row) => sum + row.amountCents, 0)
  const previousTotal = rows
    .filter((row) => row.date.getTime() >= previous && row.date.getTime() < start)
    .reduce((sum, row) => sum + row.amountCents, 0)
  return {
    rows: currentRows,
    total,
    previousTotal,
    changePercent: previousTotal ? ((total - previousTotal) / previousTotal) * 100 : null,
  }
}
