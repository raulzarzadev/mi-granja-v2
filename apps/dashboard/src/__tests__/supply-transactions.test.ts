import {
  formatSupplyQuantity,
  nextSupplyStock,
  toSupplyMilli,
} from '@mi-granja/shared/lib/supplies'
import {
  deserializeFromBackup,
  remapEquipmentReferences,
  remapInventoryReferences,
  serializeForBackup,
  validateBackupFile,
} from '@/lib/backup-serialization'
import { saveFarmEquipment } from '@/lib/equipment-transactions'
import {
  updateSupplyPhotos,
  writeExpenseWithSupply,
  writeSupplyMovement,
} from '@/lib/supply-transactions'

const records = new Map<string, any>()
let sequence = 0
jest.mock('firebase/firestore', () => {
  const actual = jest.requireActual('firebase/firestore')
  const deleted = Symbol('delete')
  return {
    ...actual,
    deleteField: () => deleted,
    collection: (_db: any, path: string) => ({ path }),
    doc: (dbOrCollection: any, collection?: string, id?: string) => {
      const path = id ? `${collection}/${id}` : `${dbOrCollection.path}/id-${++sequence}`
      return { path, id: path.split('/').pop() }
    },
    runTransaction: async (_db: any, fn: any) => {
      const pending = new Map(records)
      let writes = false
      const result = await fn({
        get: async (ref: any) => {
          if (writes) throw new Error('Transaction read after write')
          const data = pending.get(ref.path)
          return { exists: () => Boolean(data), data: () => data }
        },
        set: (ref: any, data: any) => {
          writes = true
          pending.set(ref.path, data)
        },
        update: (ref: any, data: any) => {
          writes = true
          const next = { ...pending.get(ref.path) }
          for (const [key, value] of Object.entries(data)) {
            if (value === deleted) delete next[key]
            else next[key] = value
          }
          pending.set(ref.path, next)
        },
        delete: (ref: any) => {
          writes = true
          pending.delete(ref.path)
        },
      })
      records.clear()
      for (const [key, value] of pending) records.set(key, value)
      return result
    },
  }
})
const db = {} as any
const date = new Date(2026, 10, 30)
const input = {
  date,
  amountCents: 100000,
  category: 'feed' as const,
  concept: 'Maíz · 100 kg',
  purchase: { name: 'Maíz', unit: 'kg' as const, quantityMilli: 100000 },
}
const collectionItems = (name: string) =>
  [...records].filter(([path]) => path.startsWith(`${name}/`))
beforeEach(() => {
  records.clear()
  sequence = 0
})

it('crea compra, producto y entrada juntos; editar cambia el saldo sin duplicar entrada', async () => {
  await writeExpenseWithSupply(db, 'f', 'u', input)
  const [expensePath, expense] = collectionItems('expenses')[0]
  const supplyId = expense.purchase.supplyId
  expect(records.get(`supplies/${supplyId}`).stockMilli).toBe(100000)
  await writeExpenseWithSupply(
    db,
    'f',
    'u',
    { ...input, purchase: { ...input.purchase, supplyId, quantityMilli: 120000 } },
    expensePath.split('/')[1],
  )
  expect(records.get(`supplies/${supplyId}`).stockMilli).toBe(120000)
  expect(collectionItems('supplyMovements')).toHaveLength(1)
  expect(collectionItems('expenses')).toHaveLength(1)
})
it('registra consumo y bloquea saldo negativo o eliminar una compra ya consumida sin escrituras parciales', async () => {
  await writeExpenseWithSupply(db, 'f', 'u', input)
  const [expensePath, expense] = collectionItems('expenses')[0]
  const product = { ...input.purchase, supplyId: expense.purchase.supplyId, quantityMilli: 25000 }
  await writeSupplyMovement(db, 'f', 'u', {
    ...product,
    category: 'feed',
    kind: 'consumption',
    date,
    notes: 'Ración diaria',
  })
  expect(records.get(`supplies/${product.supplyId}`).stockMilli).toBe(75000)
  const before = [...records]
  await expect(
    writeSupplyMovement(db, 'f', 'u', {
      ...product,
      quantityMilli: 80000,
      category: 'feed',
      kind: 'consumption',
      date,
      notes: '',
    }),
  ).rejects.toThrow(/existencias/)
  await expect(
    writeExpenseWithSupply(db, 'f', 'u', null, expensePath.split('/')[1]),
  ).rejects.toThrow(/existencias/)
  await expect(
    writeExpenseWithSupply(
      db,
      'f',
      'u',
      { ...input, purchase: { ...product, quantityMilli: 20000 } },
      expensePath.split('/')[1],
    ),
  ).rejects.toThrow(/existencias/)
  expect([...records]).toEqual(before)
})
it('una entrada inicial no crea gasto y rechaza unidad o granja incorrecta', async () => {
  await writeSupplyMovement(db, 'f', 'u', {
    ...input.purchase,
    category: 'feed',
    kind: 'entry',
    date,
    notes: 'Existencia inicial',
  })
  expect(collectionItems('expenses')).toHaveLength(0)
  const [path] = collectionItems('supplies')[0]
  const supplyId = path.split('/')[1]
  await expect(
    writeSupplyMovement(db, 'other', 'u', {
      ...input.purchase,
      supplyId,
      category: 'feed',
      kind: 'entry',
      date,
      notes: '',
    }),
  ).rejects.toThrow(/granja/)
  await expect(
    writeSupplyMovement(db, 'f', 'u', {
      ...input.purchase,
      supplyId,
      unit: 'L',
      category: 'feed',
      kind: 'entry',
      date,
      notes: '',
    }),
  ).rejects.toThrow(/unidad/)
  expect(records.get(path).stockMilli).toBe(100000)
})
it('elimina una compra no consumida y retira su entrada y existencias', async () => {
  await writeExpenseWithSupply(db, 'f', 'u', input)
  const [path, expense] = collectionItems('expenses')[0]
  await writeExpenseWithSupply(db, 'f', 'u', null, path.split('/')[1])
  expect(collectionItems('expenses')).toHaveLength(0)
  expect(collectionItems('supplyMovements')).toHaveLength(0)
  expect(records.get(`supplies/${expense.purchase.supplyId}`).stockMilli).toBe(0)
})
it('mantiene saldos, enlaces y fechas en respaldo y detecta vínculos rotos o cantidades alteradas', async () => {
  await writeExpenseWithSupply(db, 'f', 'u', input)
  const extract = (collection: string) =>
    collectionItems(collection).map(([path, value]) =>
      serializeForBackup({ ...value, id: path.split('/')[1] }),
    )
  const backup = {
    _meta: { version: 2, farmId: 'f', exportDate: date.toISOString() },
    farm: {},
    animals: [],
    breedingRecords: [],
    reminders: [],
    sales: [],
    farmInvitations: [],
    expenses: extract('expenses'),
    supplies: extract('supplies'),
    supplyMovements: extract('supplyMovements'),
  }
  const validated = validateBackupFile(backup, 'f')
  expect(validated.errors).toEqual([])
  expect(validated.data?._meta.counts.supplies).toBe(1)
  expect(
    (
      deserializeFromBackup('supplyMovements', validated.data!.supplyMovements![0]).date as any
    ).toDate(),
  ).toEqual(new Date(date.getFullYear(), date.getMonth(), date.getDate()))
  const supply = backup.supplies[0] as any
  expect(
    validateBackupFile({ ...backup, supplies: [{ ...supply, stockMilli: 1 }] }, 'f').valid,
  ).toBe(false)
  expect(validateBackupFile({ ...backup, expenses: [] }, 'f').valid).toBe(false)
  expect(validateBackupFile({ ...backup, supplyMovements: [] }, 'f').valid).toBe(false)
})
it('cantidades se calculan con milésimas enteras, sin redondear entradas inválidas', () => {
  expect(toSupplyMilli('1,125')).toBe(1125)
  expect(toSupplyMilli('1.1234')).toBe(0)
  expect(toSupplyMilli('-5')).toBe(0)
  expect(toSupplyMilli('Infinity')).toBe(0)
  expect(formatSupplyQuantity(1250, 'kg')).toBe('1.25 kg')
  expect(nextSupplyStock(1125, -125)).toBe(1000)
})

it('restaurar remapea las dos referencias de compra y el identificador del movimiento', () => {
  const supplies = new Map([['s-old', 's-new']])
  const expenses = new Map([['e-old', 'e-new']])
  expect(
    remapInventoryReferences(
      { purchase: { supplyId: 's-old', name: 'Maíz', quantityMilli: 1000, unit: 'kg' } },
      'expense',
      supplies,
      expenses,
    ).purchase,
  ).toEqual({ supplyId: 's-new', name: 'Maíz', quantityMilli: 1000, unit: 'kg' })
  expect(
    remapInventoryReferences(
      { id: 'purchase-e-old', kind: 'purchase', supplyId: 's-old', expenseId: 'e-old' },
      'movement',
      supplies,
      expenses,
    ),
  ).toEqual({ id: 'purchase-e-new', kind: 'purchase', supplyId: 's-new', expenseId: 'e-new' })
  expect(() =>
    remapInventoryReferences(
      { kind: 'purchase', supplyId: 's-old', expenseId: 'missing' },
      'movement',
      supplies,
      expenses,
    ),
  ).toThrow(/gasto/)
})

it('compra de equipamiento crea una sola ficha, preserva metadatos y vincula reparaciones sin duplicar importes', async () => {
  const purchase = {
    date,
    category: 'machinery' as const,
    concept: 'Bomba de agua',
    amountCents: 120000,
    equipmentPurchase: { name: 'Bomba de agua', kind: 'machinery' as const, serialNumber: 'A-12' },
    photoUrls: ['https://photos/receipt.jpg'],
  }
  await writeExpenseWithSupply(db, 'f', 'u', purchase)
  const [expensePath, expense] = collectionItems('expenses')[0]
  const equipmentId = expense.equipmentPurchase.equipmentId
  const id = expensePath.split('/')[1]
  expect(records.get(`equipment/${equipmentId}`).purchaseExpenseId).toBe(id)
  await saveFarmEquipment(
    db,
    'f',
    'u',
    {
      name: 'Bomba del pozo',
      kind: 'machinery',
      serialNumber: 'A-12',
      notes: 'Pozo principal',
      status: 'maintenance',
      photoUrls: ['https://photos/pump.jpg'],
    },
    equipmentId,
  )
  await writeExpenseWithSupply(
    db,
    'f',
    'u',
    { ...purchase, amountCents: 130000, equipmentPurchase: { equipmentId } },
    id,
  )
  expect(collectionItems('equipment')).toHaveLength(1)
  expect(records.get(`equipment/${equipmentId}`).name).toBe('Bomba del pozo')
  expect(records.get(`equipment/${equipmentId}`).photoUrls).toEqual(['https://photos/pump.jpg'])
  await writeExpenseWithSupply(db, 'f', 'u', {
    date,
    category: 'repairs',
    concept: 'Reparación de bomba',
    amountCents: 20000,
    repairEquipmentId: equipmentId,
  })
  expect(collectionItems('expenses')).toHaveLength(2)
  expect(collectionItems('expenses').reduce((sum, [, item]) => sum + item.amountCents, 0)).toBe(
    150000,
  )
  const extract = (collection: string) =>
    collectionItems(collection).map(([path, value]) =>
      serializeForBackup({ ...value, id: path.split('/')[1] }),
    )
  const backup = {
    _meta: { version: 2, farmId: 'f', exportDate: date.toISOString() },
    farm: {},
    animals: [],
    breedingRecords: [],
    reminders: [],
    sales: [],
    farmInvitations: [],
    expenses: extract('expenses'),
    equipment: extract('equipment'),
  }
  expect(validateBackupFile(backup, 'f').errors).toEqual([])
  expect(validateBackupFile({ ...backup, equipment: [] }, 'f').valid).toBe(false)
  await writeExpenseWithSupply(db, 'f', 'u', null, id)
  expect(collectionItems('equipment')).toHaveLength(1)
  expect(records.get(`equipment/${equipmentId}`).purchaseExpenseId).toBeUndefined()
  expect(collectionItems('expenses')).toHaveLength(1)
  expect(
    validateBackupFile(
      { ...backup, expenses: extract('expenses'), equipment: extract('equipment') },
      'f',
    ).errors,
  ).toEqual([])
})
it('alta de equipo existente no crea gasto y bloquea reparaciones a otras granjas', async () => {
  await saveFarmEquipment(db, 'f', 'u', {
    name: 'Corral',
    kind: 'infrastructure',
    serialNumber: '',
    notes: '',
    status: 'active',
  })
  const [path] = collectionItems('equipment')[0]
  expect(collectionItems('expenses')).toHaveLength(0)
  const before = [...records]
  await expect(
    writeExpenseWithSupply(db, 'other', 'u', {
      date,
      category: 'repairs',
      concept: 'Cerco',
      amountCents: 100,
      repairEquipmentId: path.split('/')[1],
    }),
  ).rejects.toThrow(/granja/)
  await expect(
    writeExpenseWithSupply(db, 'f', 'u', {
      date,
      category: 'machinery',
      concept: 'Compra incompleta',
      amountCents: 100,
    }),
  ).rejects.toThrow(/nombre/)
  expect([...records]).toEqual(before)
})
it('restauración de equipamiento remapea compra y reparación, y las fotos no cambian existencias', async () => {
  const equipmentIds = new Map([['old-equipment', 'new-equipment']])
  const expenseIds = new Map([['old-expense', 'new-expense']])
  expect(
    remapEquipmentReferences(
      { purchaseExpenseId: 'old-expense' },
      'equipment',
      equipmentIds,
      expenseIds,
    ),
  ).toEqual({ purchaseExpenseId: 'new-expense' })
  expect(
    remapEquipmentReferences(
      { equipmentPurchase: { equipmentId: 'old-equipment' } },
      'expense',
      equipmentIds,
      expenseIds,
    ),
  ).toEqual({ equipmentPurchase: { equipmentId: 'new-equipment' } })
  expect(
    remapEquipmentReferences(
      { repairEquipmentId: 'old-equipment' },
      'expense',
      equipmentIds,
      expenseIds,
    ),
  ).toEqual({ repairEquipmentId: 'new-equipment' })
  await writeSupplyMovement(db, 'f', 'u', {
    ...input.purchase,
    category: 'feed',
    kind: 'entry',
    date,
    notes: '',
    photoUrls: ['https://photos/corn.jpg'],
  })
  const [path] = collectionItems('supplies')[0]
  await updateSupplyPhotos(db, 'f', path.split('/')[1], ['https://photos/new.jpg'])
  expect(records.get(path).stockMilli).toBe(100000)
  expect(records.get(path).photoUrls).toEqual(['https://photos/new.jpg'])
  await expect(updateSupplyPhotos(db, 'f', path.split('/')[1], ['javascript:bad'])).rejects.toThrow(
    /enlace/,
  )
})

it('registra la venta y el descuento juntos y rechaza ventas sin importe o sin saldo', async () => {
  await writeExpenseWithSupply(db, 'f', 'u', input)
  const supplyId = collectionItems('supplies')[0][0].split('/')[1]
  const sale = {
    kind: 'sale' as const,
    category: 'feed' as const,
    supplyId,
    name: 'Maíz',
    unit: 'kg' as const,
    quantityMilli: 30000,
    amountCents: 45000,
    date,
    notes: '',
  }
  await writeSupplyMovement(db, 'f', 'u', sale)
  expect(records.get('supplies/' + supplyId).stockMilli).toBe(70000)
  await expect(writeSupplyMovement(db, 'f', 'u', { ...sale, amountCents: 0 })).rejects.toThrow()
  await expect(
    writeSupplyMovement(db, 'f', 'u', { ...sale, quantityMilli: 71000 }),
  ).rejects.toThrow()
  expect(
    collectionItems('supplyMovements')
      .filter(([, v]) => v.kind === 'sale')
      .map(([, v]) => v.amountCents),
  ).toEqual([45000])
})
