'use client'

import { useMemo } from 'react'
import { findAnimalByRef } from '@/lib/animal-utils'
import { pregnancyOrigin } from '@/lib/pregnancy-origin'
import { type Animal, isActivePregnancy } from '@/types/animals'
import type { BreedingRecord } from '@/types/breedings'

export type PregnantFemaleEntry = {
  animal: Animal
  record: BreedingRecord | null
  info: BreedingRecord['femaleBreedingInfo'][number] | undefined
  father: Animal | null
}

interface Params {
  activeAnimals: Animal[]
  animals: Animal[]
  breedingRecords: BreedingRecord[]
  matchesEtapasFilters: (animal: Animal | undefined, opts?: { skipSearch?: boolean }) => boolean
}

export const usePregnantFemales = ({
  activeAnimals,
  animals,
  breedingRecords,
  matchesEtapasFilters,
}: Params): PregnantFemaleEntry[] => {
  return useMemo(() => {
    const pregnant = activeAnimals.filter((a) => isActivePregnancy(a) && matchesEtapasFilters(a))
    return pregnant.map<PregnantFemaleEntry>((animal) => {
      const { record, info } = pregnancyOrigin(animal, breedingRecords)
      const fatherFromPregnantBy = animal.pregnantBy
        ? findAnimalByRef(animals, animal.pregnantBy)
        : undefined
      const fatherFromRecord = record ? findAnimalByRef(animals, record.maleId) : undefined
      const father = fatherFromPregnantBy ?? fatherFromRecord ?? null
      return { animal, record, info, father }
    })
  }, [activeAnimals, animals, breedingRecords, matchesEtapasFilters])
}
