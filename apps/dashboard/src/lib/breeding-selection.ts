import type { Animal } from '@/types/animals'

export function breedingSelection(animals: Animal[], femaleIds: string[], male?: Animal | null) {
  const selected = new Set(femaleIds)
  const females = animals.filter((animal) => selected.has(animal.id) && animal.gender === 'hembra')
  const species = male?.type ?? females[0]?.type
  return {
    species,
    mixedSpecies: females.some((female) => female.type !== species),
    males: animals.filter(
      (animal) =>
        (animal.status ?? 'activo') === 'activo' &&
        animal.gender === 'macho' &&
        animal.computedStage === 'reproductor' &&
        (!females.length || animal.type === females[0].type || animal.id === male?.id),
    ),
    females: animals.filter(
      (animal) =>
        (animal.status ?? 'activo') === 'activo' &&
        animal.gender === 'hembra' &&
        (!species || animal.type === species || selected.has(animal.id)),
    ),
  }
}
