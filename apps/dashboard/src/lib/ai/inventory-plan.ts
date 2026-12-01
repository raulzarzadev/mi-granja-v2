import { formatFarmMoney } from '@mi-granja/shared/lib/currency'
import { toSupplyMilli } from '@mi-granja/shared/lib/supplies'
import { equipment_kind_labels } from '@mi-granja/shared/types/equipment'
import { type FarmExpenseInput, farm_expense_labels } from '@mi-granja/shared/types/expenses'
import type { DocumentData } from 'firebase-admin/firestore'
import {
  applyFarmExpense,
  applySupplyMovement,
  type FarmMovementStore,
} from '@/lib/domain/farm-inventory-movements'
import type { OperationAction } from './operations'

const inventoryTypes = [
  'record_expense',
  'purchase_supply',
  'move_supply',
  'purchase_equipment',
] as const
export function isInventoryAction(type: string) {
  return inventoryTypes.some((item) => item === type)
}
export interface FarmActionPlan {
  href: string
  summary: string
  changes: { path: string; create: boolean; data: DocumentData }[]
}

export async function buildInventoryPlan(
  action: Extract<OperationAction, { type: (typeof inventoryTypes)[number] }>,
  raw: Map<string, DocumentData | null>,
  scope: { farmId: string; userId: string },
  id: string,
  date: Date,
): Promise<FarmActionPlan> {
  const changes: FarmActionPlan['changes'] = []
  const now = new Date()
  const store: FarmMovementStore = {
    ref: (collection, key = id) => ({ id: key, path: `${collection}/${key}` }),
    now: () => now,
    date: (value) => value,
    removeField: () => {
      throw new Error('Operación de edición no admitida.')
    },
    run: (work) =>
      work({
        get: async (ref) => ({
          exists: () => Boolean(raw.get(ref.path)),
          data: () => raw.get(ref.path) ?? {},
        }),
        set: (ref, data) => changes.push({ path: ref.path, create: true, data }),
        update: (ref, data) => changes.push({ path: ref.path, create: false, data }),
        delete: () => {
          throw new Error('Operación de eliminación no admitida.')
        },
      }),
  }
  function lookup(collection: string, name: string) {
    const matches = [...raw].filter(
      ([path, row]) =>
        path.startsWith(collection + '/') &&
        row?.name?.trim().toLocaleLowerCase() === name.trim().toLocaleLowerCase(),
    )
    if (matches.length > 1)
      throw new Error('Hay varios elementos con ese nombre. Aclara el nombre en la granja.')
    return matches[0]?.[0].split('/')[1]
  }
  let summary: string
  let section = 'gastos'
  const { farmId, userId } = scope
  if (action.type === 'move_supply') {
    const p = action.payload
    const amountCents = p.amount === undefined ? undefined : Math.round(p.amount * 100)
    if (amountCents !== undefined && (p.kind !== 'sale' || amountCents / 100 !== p.amount))
      throw new Error('El importe corresponde a una venta y admite hasta dos decimales.')
    const supplyId = lookup('supplies', p.product)
    await applySupplyMovement(store, farmId, userId, {
      ...p,
      amountCents,
      date,
      supplyId,
      name: p.product,
      quantityMilli: toSupplyMilli(String(p.quantity)),
      notes: '',
    })
    section = 'insumos'
    summary = `${p.kind === 'entry' ? 'Entrada' : p.kind === 'sale' ? 'Venta' : 'Consumo'} de ${p.quantity} ${p.unit} de ${p.product}`
    if (amountCents !== undefined)
      summary += ' · ' + formatFarmMoney(amountCents, raw.get('farms/' + farmId)?.currency)
  } else {
    const amount = action.payload.amount
    const amountCents = Math.round(amount * 100)
    if (amountCents / 100 !== amount) throw new Error('Usa un monto con hasta dos decimales.')
    let input: FarmExpenseInput
    if (action.type === 'purchase_supply') {
      const p = action.payload
      input = {
        date,
        amountCents,
        category: p.category,
        concept: p.product,
        purchase: {
          supplyId: lookup('supplies', p.product),
          name: p.product,
          unit: p.unit,
          quantityMilli: toSupplyMilli(String(p.quantity)),
        },
      }
      summary = `Compra y entrada de ${p.quantity} ${p.unit} de ${p.product}`
    } else if (action.type === 'purchase_equipment') {
      const p = action.payload
      input = {
        date,
        amountCents,
        category: 'machinery',
        concept: p.name,
        equipmentPurchase: { name: p.name, kind: p.kind },
      }
      summary = `Compra y alta en ${equipment_kind_labels[p.kind]} · ${p.name}`
    } else {
      const p = action.payload
      const repairEquipmentId = p.equipmentName && lookup('equipment', p.equipmentName)
      if (p.equipmentName && (p.category !== 'repairs' || !repairEquipmentId))
        throw new Error('Selecciona un equipo existente para vincular una reparación.')
      input = { date, amountCents, category: p.category, concept: p.concept, repairEquipmentId }
      summary = [farm_expense_labels[p.category], p.concept, p.equipmentName]
        .filter(Boolean)
        .join(' · ')
    }
    await applyFarmExpense(store, farmId, userId, input)
    summary += ' · ' + formatFarmMoney(amountCents, raw.get('farms/' + farmId)?.currency)
  }
  return {
    changes,
    summary: summary + ' · ' + action.payload.date,
    href: '/?dashboard-main=granja&farm-tabs=' + section,
  }
}
