import type { Animal } from '@/types/animals'
import type { BreedingRecord } from '@/types/breedings'

// La gestación vigente pertenece a la hembra. El empadre aporta fecha y semental.
export function pregnancyOrigin(animal: Animal, breedingRecords: BreedingRecord[]) {
  const record =
    (animal.pregnantBreedingRecordId
      ? breedingRecords.find((r) => r.id === animal.pregnantBreedingRecordId)
      : undefined) ??
    breedingRecords.find((r) =>
      r.femaleBreedingInfo.some(
        (f) => f.femaleId === animal.id && f.pregnancyConfirmedDate && !f.actualBirthDate,
      ),
    ) ??
    breedingRecords.find((r) =>
      r.femaleBreedingInfo.some((f) => f.femaleId === animal.id && f.pregnancyConfirmedDate),
    ) ??
    null
  const info = record?.femaleBreedingInfo.find((f) => f.femaleId === animal.id)
  return { record, info }
}
