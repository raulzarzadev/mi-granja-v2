import { validateEquipment } from '@mi-granja/shared/lib/equipment'
import { SupplyDomainError } from '@mi-granja/shared/lib/supplies'
import type { EquipmentInput } from '@mi-granja/shared/types/equipment'
import {
  collection,
  deleteField,
  doc,
  type Firestore,
  runTransaction,
  Timestamp,
} from 'firebase/firestore'
import { toLocalDateStart } from '@/lib/dates'

/** Asset metadata can change without rewriting or duplicating its financial transaction. */
export async function saveFarmEquipment(
  db: Firestore,
  farmId: string,
  userId: string,
  input: EquipmentInput,
  id?: string,
) {
  const error = validateEquipment(input)
  if (error) throw new SupplyDomainError(error)
  const ref = id ? doc(db, 'equipment', id) : doc(collection(db, 'equipment'))
  await runTransaction(db, async (tx) => {
    const snapshot = id ? await tx.get(ref) : null
    if (id && (!snapshot?.exists() || snapshot.data().farmId !== farmId))
      throw new SupplyDomainError('El equipo ya no está disponible en esta granja.')
    const payload = {
      name: input.name.trim(),
      kind: input.kind,
      serialNumber: input.serialNumber.trim(),
      notes: input.notes.trim(),
      status: input.status,
      photoUrls: [...new Set(input.photoUrls || [])],
      updatedAt: Timestamp.now(),
    }
    if (id)
      tx.update(ref, {
        ...payload,
        ...(!snapshot?.data()?.purchaseExpenseId
          ? {
              acquiredAt: input.acquiredAt
                ? Timestamp.fromDate(toLocalDateStart(input.acquiredAt))
                : deleteField(),
            }
          : {}),
      })
    else
      tx.set(ref, {
        ...payload,
        farmId,
        createdBy: userId,
        createdAt: Timestamp.now(),
        ...(input.acquiredAt
          ? { acquiredAt: Timestamp.fromDate(toLocalDateStart(input.acquiredAt)) }
          : {}),
      })
  })
}
