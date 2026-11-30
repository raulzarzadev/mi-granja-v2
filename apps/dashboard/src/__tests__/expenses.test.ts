import {
  deserializeFromBackup,
  normalizeBackupFile,
  serializeForBackup,
  validateBackupFile,
} from '@/lib/backup-serialization'
import {
  canManageExpenses,
  consolidateExpenses,
  expenseMonthSummary,
  validateExpense,
} from '@/lib/expenses'

const date = new Date(2026, 10, 15)
const record = {
  id: 'r1',
  type: 'expense',
  category: 'general',
  title: 'Alimento',
  cost: 1000,
  expenseCategory: 'feed',
  date,
  createdAt: date,
  createdBy: 'owner',
} as any
const animals = [
  { id: 'a', farmId: 'f', records: [record] },
  { id: 'b', farmId: 'f', records: [record] },
] as any
it('cuenta una vez el gasto antiguo aunque esté embebido y en la colección, convirtiendo pesos a centavos', () => {
  const rows = consolidateExpenses(
    [],
    animals,
    [{ ...record, farmId: 'f', animals: ['a', 'b'] }],
    'f',
  )
  expect(rows).toHaveLength(1)
  expect(rows[0].amountCents).toBe(100000)
})
it('multiplica el costo unitario de sanidad por animales únicos y omite reversiones', () => {
  const health = {
    ...record,
    type: 'health',
    category: 'treatment',
    cost: 125.5,
    farmId: 'f',
    animals: ['a', 'b'],
    appliedToAnimals: ['a', 'b'],
  }
  const rows = consolidateExpenses([], [{ ...animals[0], records: [health] }], [health], 'f')
  expect(rows[0]).toMatchObject({ amountCents: 25100, source: 'health', category: 'medicine' })
  expect(consolidateExpenses([], animals, [{ ...health, undoneAt: date }], 'f')).toEqual([])
})
it('clasifica costos de veterinario y calcula comparación entre meses en centavos', () => {
  const row = consolidateExpenses(
    [],
    [],
    [{ ...record, type: 'health', veterinarian: 'Vet', farmId: 'f', animals: ['a'] }],
    'f',
  )[0]
  expect(row.category).toBe('vet')
  const summary = expenseMonthSummary(
    [row, { ...row, id: 'prev', date: new Date(2026, 9, 15), amountCents: 50000 }],
    date,
  )
  expect(summary).toMatchObject({ total: 100000, previousTotal: 50000, changePercent: 100 })
  expect(expenseMonthSummary([row], date).changePercent).toBeNull()
})
it('permite dueño, admin y gerente activos; rechaza colaboradores y accesos revocados', () => {
  expect(canManageExpenses('owner', 'owner')).toBe(true)
  expect(canManageExpenses('owner', 'admin-user', 'admin', true)).toBe(true)
  expect(canManageExpenses('owner', 'manager-user', 'manager', true)).toBe(true)
  expect(canManageExpenses('owner', 'admin-user', 'admin', false)).toBe(false)
  expect(canManageExpenses('owner', 'manager-user', 'manager', false)).toBe(false)
})
it('valida monto entero positivo y concepto', () => {
  expect(validateExpense({ date, amountCents: 0, category: 'feed', concept: 'Alimento' })).toMatch(
    /monto/,
  )
  expect(validateExpense({ date, amountCents: 150, category: 'feed', concept: ' ' })).toMatch(
    /concepto/,
  )
})
it('conserva gastos al serializar, normalizar y restaurar fechas; advierte al faltar en respaldos antiguos', () => {
  const expense = {
    id: 'e1',
    farmId: 'f',
    amountCents: 12550,
    date,
    category: 'feed',
    concept: 'Alimento',
    createdAt: date,
    updatedAt: date,
    createdBy: 'owner',
    animalIds: [],
  }
  const backup = {
    _meta: { version: 2, farmId: 'f', exportDate: date.toISOString() },
    farm: {},
    animals: [],
    breedingRecords: [],
    reminders: [],
    sales: [],
    farmInvitations: [],
    expenses: [serializeForBackup(expense)],
  }
  const result = validateBackupFile(backup, 'f')
  expect(result.valid).toBe(true)
  expect(result.data?._meta.counts.expenses).toBe(1)
  expect(deserializeFromBackup('expenses', result.data!.expenses![0]).date).toHaveProperty(
    'seconds',
  )
  expect(normalizeBackupFile(backup).expenses![0].amountCents).toBe(12550)
  const old = { ...backup } as any
  delete old.expenses
  expect(validateBackupFile(old, 'f').warnings).toContainEqual(expect.stringContaining('expenses'))
  expect(
    validateBackupFile(
      { ...backup, expenses: [{ ...(serializeForBackup(expense) as any), amountCents: -1 }] },
      'f',
    ).valid,
  ).toBe(false)
})
