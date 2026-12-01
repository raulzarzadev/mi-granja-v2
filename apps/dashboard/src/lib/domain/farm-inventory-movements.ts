import { validatePhotoUrls } from '@mi-granja/shared/lib/photos'
import {
  assertSupplyMatches,
  nextSupplyStock,
  SupplyDomainError,
  validateSupplyPurchase,
} from '@mi-granja/shared/lib/supplies'
import type { FarmExpense, FarmExpenseInput } from '@mi-granja/shared/types/expenses'
import type {
  FarmSupply,
  SupplyCategory,
  SupplyPurchaseInput,
} from '@mi-granja/shared/types/supplies'
import { validateExpense } from '@/lib/expenses'

export interface FarmRef {
  id: string
  path: string
}
type Row = Record<string, any>
export interface FarmMovementStore {
  ref(collection: string, id?: string): FarmRef
  now(): unknown
  date(date: Date): unknown
  removeField(): unknown
  run(
    work: (tx: {
      get(ref: FarmRef): Promise<{ exists(): boolean; data(): Row }>
      set(ref: FarmRef, data: Row): void
      update(ref: FarmRef, data: Row): void
      delete(ref: FarmRef): void
    }) => Promise<void>,
  ): Promise<void>
}
export type SupplyMovementInput = SupplyPurchaseInput & {
  category: SupplyCategory
  kind: 'entry' | 'consumption' | 'sale'
  amountCents?: number
  date: Date
  notes: string
  photoUrls?: string[]
}
/** Purchase and expense always commit together; retries re-read the authoritative stock. */
export async function applyFarmExpense(
  store: FarmMovementStore,
  farmId: string,
  userId: string,
  input: FarmExpenseInput | null,
  id?: string,
) {
  if (input) {
    const error = validateExpense(input)
    if (error) throw new SupplyDomainError(error)
  }
  const expenseRef = id ? store.ref('expenses', id) : store.ref('expenses')
  const equipmentPurchase = input?.equipmentPurchase
  if (!id && input?.category === 'machinery' && !equipmentPurchase)
    throw new SupplyDomainError(
      'Captura el nombre y tipo para registrar la compra en Equipamiento.',
    )
  const newEquipmentRef =
    equipmentPurchase && !equipmentPurchase.equipmentId ? store.ref('equipment') : null
  const purchase = input?.purchase
  if (purchase) {
    const error = validateSupplyPurchase(purchase)
    if (error) throw new SupplyDomainError(error)
    if (!['feed', 'medicine'].includes(input!.category))
      throw new SupplyDomainError(
        'Solo alimento y medicamentos pueden generar una compra de insumos.',
      )
  }
  if (!id && input && ['feed', 'medicine'].includes(input.category) && !purchase)
    throw new SupplyDomainError(
      'Selecciona el producto, la cantidad y la unidad para ingresar esta compra a Insumos.',
    )
  const targetRef = purchase
    ? purchase.supplyId
      ? store.ref('supplies', purchase.supplyId)
      : store.ref('supplies')
    : null
  await store.run(async (tx) => {
    const oldSnapshot = id ? await tx.get(expenseRef) : null
    if (id && (!oldSnapshot?.exists() || oldSnapshot.data().farmId !== farmId))
      throw new SupplyDomainError('El gasto ya no está disponible en esta granja.')
    const old = oldSnapshot?.data() as FarmExpense | undefined
    const previous = old?.purchase
    const movementRef = store.ref('supplyMovements', `purchase-${expenseRef.id}`)
    const previousMovement = previous ? await tx.get(movementRef) : null
    if (
      previous &&
      (!previousMovement?.exists() ||
        previousMovement.data().farmId !== farmId ||
        previousMovement.data().supplyId !== previous.supplyId ||
        previousMovement.data().quantityMilli !== previous.quantityMilli)
    )
      throw new SupplyDomainError(
        'La compra y su entrada de insumos no coinciden. Revisa el respaldo antes de modificarla.',
      )
    const previousEquipmentId = old?.equipmentPurchase?.equipmentId
    if (equipmentPurchase?.equipmentId && equipmentPurchase.equipmentId !== previousEquipmentId)
      throw new SupplyDomainError(
        'Esta ficha ya corresponde a otra compra. Registra un equipo nuevo.',
      )
    const equipmentRef = previousEquipmentId
      ? store.ref('equipment', previousEquipmentId)
      : newEquipmentRef
    const equipmentSnapshot = equipmentRef ? await tx.get(equipmentRef) : null
    if (
      previousEquipmentId &&
      (!equipmentSnapshot?.exists() ||
        equipmentSnapshot.data().farmId !== farmId ||
        equipmentSnapshot.data().purchaseExpenseId !== expenseRef.id)
    )
      throw new SupplyDomainError(
        'La ficha y su compra no coinciden. Revisa el respaldo antes de modificarla.',
      )
    if (input?.repairEquipmentId) {
      const repairEquipment = await tx.get(store.ref('equipment', input.repairEquipmentId))
      if (!repairEquipment.exists() || repairEquipment.data().farmId !== farmId)
        throw new SupplyDomainError('El equipo no está disponible en esta granja.')
    }
    const refs = new Map<string, FarmRef>()
    if (previous) refs.set(previous.supplyId, store.ref('supplies', previous.supplyId))
    if (targetRef) refs.set(targetRef.id, targetRef)
    const supplies = new Map<string, FarmSupply>()
    for (const [supplyId, ref] of refs) {
      const snapshot = await tx.get(ref)
      if (snapshot.exists()) {
        const supply = { ...snapshot.data(), id: supplyId } as FarmSupply
        if (supply.farmId !== farmId)
          throw new SupplyDomainError('El producto no pertenece a esta granja.')
        supplies.set(supplyId, supply)
      } else if (supplyId === targetRef?.id && !purchase?.supplyId) {
        supplies.set(supplyId, {
          id: supplyId,
          farmId,
          name: purchase!.name.trim(),
          category: input!.category as SupplyCategory,
          unit: purchase!.unit,
          stockMilli: 0,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
      } else throw new SupplyDomainError('El producto ya no está disponible.')
    }
    if (purchase && targetRef)
      assertSupplyMatches(supplies.get(targetRef.id)!, farmId, purchase.unit, input!.category)
    const deltas = new Map<string, number>()
    if (previous) deltas.set(previous.supplyId, -previous.quantityMilli)
    if (purchase && targetRef)
      deltas.set(targetRef.id, (deltas.get(targetRef.id) || 0) + purchase.quantityMilli)
    const now = store.now()
    if (equipmentRef) {
      if (equipmentPurchase && input) {
        if (previousEquipmentId)
          tx.update(equipmentRef, {
            acquiredAt: store.date(input.date),
            updatedAt: now,
          })
        else
          tx.set(equipmentRef, {
            farmId,
            name: equipmentPurchase.name!.trim(),
            kind: equipmentPurchase.kind!,
            serialNumber: equipmentPurchase.serialNumber?.trim() || '',
            notes: '',
            status: 'active',
            acquiredAt: store.date(input.date),
            purchaseExpenseId: expenseRef.id,
            createdBy: userId,
            createdAt: now,
            updatedAt: now,
          })
      } else if (previousEquipmentId)
        tx.update(equipmentRef, { purchaseExpenseId: store.removeField(), updatedAt: now })
    }
    for (const [supplyId, delta] of deltas) {
      const supply = supplies.get(supplyId)!
      const stockMilli = nextSupplyStock(supply.stockMilli, delta)
      if (supplyId === targetRef?.id && !purchase?.supplyId)
        tx.set(refs.get(supplyId)!, {
          farmId,
          name: supply.name,
          category: supply.category,
          unit: supply.unit,
          stockMilli,
          createdAt: now,
          updatedAt: now,
        })
      else tx.update(refs.get(supplyId)!, { stockMilli, updatedAt: now })
    }
    if (purchase && targetRef && input) {
      tx.set(movementRef, {
        farmId,
        supplyId: targetRef.id,
        kind: 'purchase',
        quantityMilli: purchase.quantityMilli,
        date: store.date(input.date),
        notes: input.concept.trim(),
        expenseId: expenseRef.id,
        createdBy: previousMovement?.data()?.createdBy || userId,
        createdAt: previousMovement?.data()?.createdAt || now,
      })
    } else if (previous) tx.delete(movementRef)
    if (!input) tx.delete(expenseRef)
    else
      tx.set(expenseRef, {
        farmId,
        amountCents: input.amountCents,
        category: input.category,
        date: store.date(input.date),
        concept: input.concept.trim(),
        supplier: input.supplier?.trim() || '',
        notes: input.notes?.trim() || '',
        photoUrls: [...new Set(input.photoUrls || [])],
        animalIds: [...new Set(input.animalIds || [])],
        updatedAt: now,
        createdBy: old?.createdBy || userId,
        createdAt: old?.createdAt || now,
        ...(equipmentPurchase && equipmentRef
          ? { equipmentPurchase: { equipmentId: equipmentRef.id } }
          : {}),
        ...(input.repairEquipmentId ? { repairEquipmentId: input.repairEquipmentId } : {}),
        ...(purchase && targetRef
          ? {
              purchase: {
                supplyId: targetRef.id,
                name: supplies.get(targetRef.id)!.name,
                unit: purchase.unit,
                quantityMilli: purchase.quantityMilli,
              },
            }
          : {}),
      })
  })
}

export async function applySupplyMovement(
  store: FarmMovementStore,
  farmId: string,
  userId: string,
  input: SupplyMovementInput,
) {
  const photosError = validatePhotoUrls(input.photoUrls)
  if (photosError) throw new SupplyDomainError(photosError)
  const error = validateSupplyPurchase(input)
  if (error) throw new SupplyDomainError(error)
  if (!['feed', 'medicine', 'other'].includes(input.category))
    throw new SupplyDomainError('Selecciona una categoría válida.')
  if (
    input.kind === 'sale' &&
    (!Number.isSafeInteger(input.amountCents) || (input.amountCents ?? 0) <= 0)
  )
    throw new SupplyDomainError('Ingresa un importe de venta mayor que cero.')
  if (!input.supplyId && input.kind !== 'entry')
    throw new SupplyDomainError('Selecciona un producto existente para registrar una salida.')
  if (!['entry', 'consumption', 'sale'].includes(input.kind) || Number.isNaN(input.date.getTime()))
    throw new SupplyDomainError('El movimiento no es válido.')
  const ref = input.supplyId ? store.ref('supplies', input.supplyId) : store.ref('supplies')
  const movementRef = store.ref('supplyMovements')
  await store.run(async (tx) => {
    const snapshot = await tx.get(ref)
    if (input.supplyId && !snapshot.exists())
      throw new SupplyDomainError('El producto ya no está disponible.')
    const current = snapshot.exists() ? ({ ...snapshot.data(), id: ref.id } as FarmSupply) : null
    if (current) assertSupplyMatches(current, farmId, input.unit, input.category)
    const stockMilli = nextSupplyStock(
      current?.stockMilli || 0,
      input.quantityMilli * (input.kind === 'entry' ? 1 : -1),
    )
    const now = store.now()
    if (current) tx.update(ref, { stockMilli, updatedAt: now })
    else
      tx.set(ref, {
        farmId,
        name: input.name.trim(),
        unit: input.unit,
        category: input.category,
        stockMilli,
        photoUrls: [...new Set(input.photoUrls || [])],
        createdAt: now,
        updatedAt: now,
      })
    tx.set(movementRef, {
      farmId,
      supplyId: ref.id,
      kind: input.kind,
      quantityMilli: input.quantityMilli,
      date: store.date(input.date),
      notes: input.notes.trim(),
      ...(input.kind === 'sale' ? { amountCents: input.amountCents } : {}),
      createdBy: userId,
      createdAt: now,
    })
  })
}
