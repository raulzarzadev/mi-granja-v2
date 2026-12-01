import { validatePhotoUrls } from '@mi-granja/shared/lib/photos'
import { SupplyDomainError } from '@mi-granja/shared/lib/supplies'
import type { FarmExpenseInput } from '@mi-granja/shared/types/expenses'
import {
  collection,
  type DocumentReference,
  deleteField,
  doc,
  type Firestore,
  runTransaction,
  Timestamp,
} from 'firebase/firestore'
import { toLocalDateStart } from '@/lib/dates'
import {
  applyFarmExpense,
  applySupplyMovement,
  type FarmMovementStore,
  type SupplyMovementInput,
} from '@/lib/domain/farm-inventory-movements'

function inventoryStore(db: Firestore): FarmMovementStore {
  return {
    ref: (name, id) => (id ? doc(db, name, id) : doc(collection(db, name))),
    now: Timestamp.now,
    date: (value) => Timestamp.fromDate(toLocalDateStart(value)),
    removeField: deleteField,
    run: (work) =>
      runTransaction(db, (tx) =>
        work({
          get: async (ref) => {
            const snapshot = await tx.get(ref as DocumentReference)
            return { exists: () => snapshot.exists(), data: () => snapshot.data() ?? {} }
          },
          set: (ref, data) => tx.set(ref as DocumentReference, data),
          update: (ref, data) => tx.update(ref as DocumentReference, data),
          delete: (ref) => tx.delete(ref as DocumentReference),
        }),
      ),
  }
}
export function writeFarmExpense(
  db: Firestore,
  farmId: string,
  userId: string,
  input: FarmExpenseInput | null,
  id?: string,
) {
  return applyFarmExpense(inventoryStore(db), farmId, userId, input, id)
}
export function writeSupplyMovement(
  db: Firestore,
  farmId: string,
  userId: string,
  input: SupplyMovementInput,
) {
  return applySupplyMovement(inventoryStore(db), farmId, userId, input)
}
// Compatibility for callers predating Equipamiento; there is only one transaction implementation.
export const writeExpenseWithSupply = writeFarmExpense

export async function updateSupplyPhotos(
  db: Firestore,
  farmId: string,
  supplyId: string,
  photoUrls: string[],
) {
  const error = validatePhotoUrls(photoUrls)
  if (error) throw new SupplyDomainError(error)
  const ref = doc(db, 'supplies', supplyId)
  await runTransaction(db, async (tx) => {
    const snapshot = await tx.get(ref)
    if (!snapshot.exists() || snapshot.data().farmId !== farmId)
      throw new SupplyDomainError('El insumo no está disponible en esta granja.')
    tx.update(ref, { photoUrls: [...new Set(photoUrls)], updatedAt: Timestamp.now() })
  })
}
