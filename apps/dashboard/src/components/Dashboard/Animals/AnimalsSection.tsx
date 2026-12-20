'use client'

import { useRouter } from 'next/navigation'
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import AnimalTag from '@/components/AnimalTag'
import { useAppFeedback } from '@/components/AppFeedbackProvider'
import Button from '@/components/buttons/Button'
import NumbersTab from '@/components/Dashboard/Animals/NumbersTab'
import { IconLabel } from '@/components/Icon/emoji-icons'
import { Modal } from '@/components/Modal'
import ModalAnimalDetails from '@/components/ModalAnimalDetails'
import ModalBirthForm from '@/components/ModalBirthForm'
import ModalBreedingAnimalDetails from '@/components/ModalBreedingAnimalDetails'
import ModalBulkEdit from '@/components/ModalBulkEdit'
import ModalChangeStage from '@/components/ModalChangeStage'
import ModalConfirmPregnancy from '@/components/ModalConfirmPregnancy'
import StatisticsTab from '@/components/StatisticsTab'
import Tabs from '@/components/Tabs'
import type { RootState } from '@/features/store'
import { useAnimalCRUD } from '@/hooks/useAnimalCRUD'
import { useBreedingCRUD } from '@/hooks/useBreedingCRUD'
import { useRecordMovements } from '@/hooks/useRecordMovements'
import { animalMatchesSearch, normalizeAnimalSearch, valuesMatchSearch } from '@/lib/animal-search'
import {
  computeAnimalStage,
  findAnimalByRef,
  getWeaningDueDate,
  getWeaningStatus,
  isActiveCalf,
} from '@/lib/animal-utils'
import { calculateExpectedBirthDate } from '@/lib/animalBreedingConfig'
import { batchUpdateAnimals } from '@/lib/batchUpdateAnimals'
import { formatDate, toDate } from '@/lib/dates'
import { createMovementId } from '@/lib/record-movements'
import { Animal, AnimalStageKey, animal_stage_config, animals_types_labels } from '@/types/animals'
import { BreedingRecord } from '@/types/breedings'
import { BreedingActionHandlers } from '@/types/components/breeding'
import ModalBulkHealthAction from '../../ModalBulkHealthAction'
import ModalSaleForm from '../../ModalSaleForm'
import { AnimalFilters, AnimalsFilters, useAnimalFilters } from './animals-filters'
import { buildAllAnimalColumns, buildAnimalColumns } from './columns/animalColumns'
import { buildDestetesColumns, type UnweanedRow } from './columns/destetesColumns'
import { buildNoursingColumns } from './columns/noursingMothersColumns'
import { buildPartosColumns, type EnrichedPregnant } from './columns/partosColumns'
import FirstAnimalEmptyState from './FirstAnimalEmptyState'
import {
  CHIP_COLORS,
  groupFemalesByStatus,
  sortFemalesByAnimalNumber,
} from './helpers/breedingViewHelpers'
import { useAnimalStages } from './hooks/useAnimalStages'
import { useBreedingHandlers } from './hooks/useBreedingHandlers'
import { usePregnantFemales } from './hooks/usePregnantFemales'
import TabStageCrias from './tabStages/TabStageCrias'
import TabStageDescarte from './tabStages/TabStageDescarte'
import TabStageEmpadre from './tabStages/TabStageEmpadre'
import TabStageEngorda from './tabStages/TabStageEngorda'
import TabStageJuvenil from './tabStages/TabStageJuvenil'
import TabStageNoursingMothers from './tabStages/TabStageNoursingMothers'
import TabStagePerdidos from './tabStages/TabStagePerdidos'
import TabStagePregnant from './tabStages/TabStagePregnant'
import TabStageRepro from './tabStages/TabStageRepro'
import TabAllAnimals from './tabs/TabAllAnimals'
import TabAreas from './tabs/TabAreas'
import TabEtapas from './tabs/TabEtapas'

interface AnimalsSectionProps {
  section?: 'animals' | 'breedings'
  filters: AnimalFilters
  setFilters: React.Dispatch<React.SetStateAction<AnimalFilters>>
}

// Re-exported for components that still import from here
export { groupFemalesByStatus, sortFemalesByAnimalNumber, CHIP_COLORS }

/**
 * Sección de Animales con sub-tabs: Todos, Etapas, Estadísticas
 */
const AnimalsSection: React.FC<AnimalsSectionProps> = ({
  filters,
  setFilters,
  section = 'animals',
}) => {
  const { confirmAction, notify } = useAppFeedback()
  const router = useRouter()
  const currentFarm = useSelector((state: RootState) => state.farm.currentFarm)
  const {
    animals,
    isLoading: isLoadingAnimals,
    update,
    remove,
    queryAnimalsByStatus,
  } = useAnimalCRUD()
  const { breedingRecords, updateBreedingRecord, deleteBreedingRecord, getBirthsWindow } =
    useBreedingCRUD()
  const { wean: recordWean, birth: recordBirth, unconfirmPregnancy } = useRecordMovements(animals)

  const {
    filteredAnimals,
    inactiveStatsAnimals,
    animals: allAnimals,
    statusAnimals,
    formatStatLabel,
    activeFilterCount,
    availableTypes,
    availableStages,
    availableGenders,
  } = useAnimalFilters({ filters, setFilters })

  // Change-stage modal (individual + bulk)
  const [changeStageAnimals, setChangeStageAnimals] = useState<Animal[] | null>(null)
  const openChangeStage = (list: Animal[]) => setChangeStageAnimals(list)

  // Bulk actions state
  const [isBulkHealthModalOpen, setIsBulkHealthModalOpen] = useState(false)
  const [isSaleModalOpen, setIsSaleModalOpen] = useState(false)
  const [bulkSelectedAnimals, setBulkSelectedAnimals] = useState<string[]>([])
  const [bulkClearFn, setBulkClearFn] = useState<(() => void) | null>(null)

  // Breeding modals state
  const [birthRecord, setBirthRecord] = useState<BreedingRecord | null>(null)
  const [birthFemaleId, setBirthFemaleId] = useState<string | null>(null)
  const [showBirthPicker, setShowBirthPicker] = useState(false)
  const [confirmPregnancyRecord, setConfirmPregnancyRecord] = useState<BreedingRecord | null>(null)
  const [selectedAnimal, setSelectedAnimal] = useState<null | string>(null)
  const [showNoPregnancyCandidates, setShowNoPregnancyCandidates] = useState(false)
  const [weanConfirm, setWeanConfirm] = useState<{
    animals: { id: string; number: string }[]
    decision: 'engorda' | 'reproductor'
  } | null>(null)
  const [isWeaning, setIsWeaning] = useState(false)
  const [weanProgress, setWeanProgress] = useState<{ current: number; total: number } | null>(null)
  const [weanSuccess, setWeanSuccess] = useState<{
    animalNumbers: string[]
    decision: 'engorda' | 'reproductor'
  } | null>(null)
  const [_selectedWeanIds, setSelectedWeanIds] = useState<Set<string>>(new Set())
  const [isBulkEditOpen, setIsBulkEditOpen] = useState(false)
  const [viewingBreedingRecord, setViewingBreedingRecord] = useState<BreedingRecord | null>(null)
  const [viewingConfirming, setViewingConfirming] = useState(false)
  const [isFinishingBreeding, setIsFinishingBreeding] = useState(false)

  const editRecord = (record: BreedingRecord) => router.push(`/empadre/${record.id}/editar`)

  const {
    handleRemoveFromBreeding,
    handleUnconfirmPregnancy,
    handleAbortPregnancy,
    handleRevertBirth,
  } = useBreedingHandlers({
    animals,
    updateBreedingRecord,
    deleteBreedingRecord,
  })

  // --- Breeding modal triggers ---
  const handleOpenAddBirth: BreedingActionHandlers['onAddBirth'] = (record, femaleId) => {
    setBirthRecord(record)
    setBirthFemaleId(femaleId)
  }
  const handleOpenConfirmPregnancy: BreedingActionHandlers['onConfirmPregnancy'] = (
    props,
    femaleId,
  ) => {
    setConfirmPregnancyRecord(props)
    setSelectedAnimal(femaleId)
  }

  const handleWeanConfirm = async () => {
    if (!weanConfirm) return
    setIsWeaning(true)
    const total = weanConfirm.animals.length
    setWeanProgress({ current: 0, total })
    try {
      await recordWean(
        createMovementId(),
        weanConfirm.animals.map((animal) => animal.id),
        new Date(),
        weanConfirm.decision,
        '',
      )
      setWeanProgress({ current: total, total })

      setWeanSuccess({
        animalNumbers: weanConfirm.animals.map((a) => a.number),
        decision: weanConfirm.decision,
      })
      setWeanConfirm(null)
      setSelectedWeanIds(new Set())
    } catch (e) {
      console.error(e)
    } finally {
      setIsWeaning(false)
      setWeanProgress(null)
    }
  }

  const _toggleWeanSelect = (id: string) => {
    setSelectedWeanIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const openBulkWean = (decision: 'engorda' | 'reproductor', ids: Set<string>) => {
    const selected = allCrias
      .filter(({ animal: a }) => ids.has(a.id))
      .map(({ animal: a }) => ({ id: a.id, number: a.animalNumber }))
    if (selected.length === 0) return
    setWeanConfirm({ animals: selected, decision })
  }

  // --- Filtro compartido para etapas (usa los mismos filters de useAnimalFilters) ---
  const matchesEtapasFilters = useCallback(
    (animal: Animal | undefined, { skipSearch = false }: { skipSearch?: boolean } = {}) => {
      if (!animal) return false
      if (filters.type && animal.type !== filters.type) return false
      if (filters.breed && animal.breed !== filters.breed) return false
      if (filters.gender && animal.gender !== filters.gender) return false
      if (filters.stage && computeAnimalStage(animal) !== filters.stage) return false
      if (!skipSearch && !animalMatchesSearch(animal, filters.search)) return false
      return true
    },
    [filters],
  )

  // --- Animales activos ---
  const activeAnimals = useMemo(
    () => animals.filter((a) => (a.status ?? 'activo') === 'activo'),
    [animals],
  )

  // --- Animales perdidos ---
  // Merge del store (farmId) + query directa (cubre animales sin farmId guardados por farmerId)
  const [_, setExtraPerdidos] = useState<Animal[]>([])
  useEffect(() => {
    queryAnimalsByStatus('perdido').then((list) => {
      setExtraPerdidos(list)
    })
  }, [queryAnimalsByStatus])

  // --- Empadres filtrados por tipo/raza/género/búsqueda ---
  const filteredBreedingRecords = useMemo(() => {
    const hasFilters = filters.type || filters.breed || filters.gender
    const hasSearch = Boolean(normalizeAnimalSearch(filters.search))
    if (!hasFilters && !hasSearch) return breedingRecords
    return breedingRecords.filter((r) => {
      const male = animals.find((a) => a.id === r.maleId)
      const females = r.femaleBreedingInfo.map((f) => animals.find((a) => a.id === f.femaleId))
      const involved = [male, ...females]
      if (hasFilters && !involved.some((a) => matchesEtapasFilters(a))) return false
      if (hasSearch) {
        const idMatch = valuesMatchSearch([r.breedingId, r.id], filters.search)
        const animalMatch = involved.some((animal) =>
          animal ? animalMatchesSearch(animal, filters.search) : false,
        )
        if (!idMatch && !animalMatch) return false
      }
      return true
    })
  }, [breedingRecords, animals, filters])

  // --- Empadres ordenados ---
  const orderedBreedings = useMemo(() => {
    const needPregnancyConfirmation: BreedingRecord[] = []
    const terminated: BreedingRecord[] = []

    filteredBreedingRecords.forEach((r) => {
      if (r.status === 'finished') {
        terminated.push(r)
      } else {
        needPregnancyConfirmation.push(r)
      }
    })

    const sortDesc = (a: BreedingRecord, b: BreedingRecord) =>
      (b.breedingDate?.getTime() || 0) - (a.breedingDate?.getTime() || 0)

    return {
      needPregnancyConfirmation: needPregnancyConfirmation.sort(sortDesc),
      terminated: terminated.sort(sortDesc),
    }
  }, [filteredBreedingRecords])

  // --- Partos próximos (hembras gestantes) ---
  const pregnantFemales = usePregnantFemales({
    activeAnimals,
    animals,
    breedingRecords,
    matchesEtapasFilters,
  })
  const rawBirthsWindow = getBirthsWindow(14)
  const birthsWindow = useMemo(() => {
    if (!filters.type && !filters.breed && !filters.gender) return rawBirthsWindow
    const filterEntry = (e: (typeof rawBirthsWindow.pastDue)[number]) => {
      const animal = animals.find((a) => a.id === e.info.femaleId)
      return matchesEtapasFilters(animal, { skipSearch: true })
    }
    return {
      pastDue: rawBirthsWindow.pastDue.filter(filterEntry),
      upcoming: rawBirthsWindow.upcoming.filter(filterEntry),
      days: rawBirthsWindow.days,
    }
  }, [rawBirthsWindow, animals, filters])
  const _birthsSummary = useMemo(
    () => ({
      pastDueCount: birthsWindow.pastDue.length,
      upcomingCount: birthsWindow.upcoming.length,
      windowDays: birthsWindow.days,
    }),
    [birthsWindow],
  )

  // --- Destetes próximos ---
  const unweanedOffspring = useMemo(() => {
    const result: {
      animal: (typeof animals)[number]
      motherId: string
      record: BreedingRecord
      weanDate: Date | null
      daysUntilWean: number | null
    }[] = []
    for (const record of breedingRecords) {
      for (const fi of record.femaleBreedingInfo) {
        if (!fi.offspring || fi.offspring.length === 0) continue
        for (const offId of fi.offspring) {
          const a = animals.find((an) => an.id === offId)
          if (
            a &&
            isActiveCalf(a) &&
            matchesEtapasFilters(a, { skipSearch: true }) &&
            (() => {
              if (!normalizeAnimalSearch(filters.search)) return true
              const mother = animals.find((an) => an.id === fi.femaleId)
              return (
                animalMatchesSearch(a, filters.search) ||
                valuesMatchSearch([record.breedingId, record.id], filters.search) ||
                (mother ? animalMatchesSearch(mother, filters.search) : false)
              )
            })()
          ) {
            const weanDate = getWeaningDueDate(a)
            const daysUntilWean = getWeaningStatus(a).daysUntilDue
            result.push({ animal: a, motherId: fi.femaleId, record, weanDate, daysUntilWean })
          }
        }
      }
    }
    return result
  }, [breedingRecords, animals, filters])

  const destetesColumns = useMemo(() => buildDestetesColumns(animals), [animals])

  // Madres únicas amamantando — se calcula después de allCrias para ser consistente con filtros

  // --- Etapas por computedStage (una etapa por animal, sin duplicados) ---
  const {
    engordaAnimals,
    juvenilAnimals,
    reproductorAnimals,
    criaAnimals,
    descarteAnimals,
    empadreAnimals,
    noursingMothersRows,
    perdidoAnimals,
  } = useAnimalStages({ activeAnimals, animals, breedingRecords, matchesEtapasFilters })

  const empadresCount = orderedBreedings.needPregnancyConfirmation.length
  const empadreFemalesCount = useMemo(() => {
    const ids = new Set<string>()
    for (const r of orderedBreedings.needPregnancyConfirmation) {
      if (r.maleId) ids.add(r.maleId)
      for (const f of r.femaleBreedingInfo) {
        if (!f.pregnancyConfirmedDate && !f.actualBirthDate) ids.add(f.femaleId)
      }
    }
    return ids.size
  }, [orderedBreedings.needPregnancyConfirmation])

  const pendingPregnancyRegistration = useMemo(() => {
    const records = orderedBreedings.needPregnancyConfirmation.filter((r) =>
      r.femaleBreedingInfo.some((f) => !f.pregnancyConfirmedDate && !f.actualBirthDate),
    )
    const count = records.reduce(
      (total, r) =>
        total +
        r.femaleBreedingInfo.filter((f) => !f.pregnancyConfirmedDate && !f.actualBirthDate).length,
      0,
    )

    return {
      count,
      firstRecord: records[0] ?? null,
    }
  }, [orderedBreedings.needPregnancyConfirmation])

  const handleRegisterPregnancyFromPregnantTab = useCallback(() => {
    if (!pendingPregnancyRegistration.firstRecord) {
      setShowNoPregnancyCandidates(true)
      return
    }
    setConfirmPregnancyRecord(pendingPregnancyRegistration.firstRecord)
    setSelectedAnimal(null)
  }, [pendingPregnancyRegistration.firstRecord])

  // Hembras presentes en más de un empadre activo (pendiente de confirmar)
  const duplicateEmpadreFemales = useMemo(() => {
    const map = new Map<string, BreedingRecord[]>()
    for (const r of orderedBreedings.needPregnancyConfirmation) {
      for (const f of r.femaleBreedingInfo) {
        if (!f.pregnancyConfirmedDate && !f.actualBirthDate) {
          const arr = map.get(f.femaleId) || []
          arr.push(r)
          map.set(f.femaleId, arr)
        }
      }
    }
    const dups: {
      id: string
      animalNumber: string
      records: { id: string; label: string }[]
    }[] = []
    for (const [id, records] of map) {
      if (records.length > 1) {
        const a = animals.find((an) => an.id === id)
        dups.push({
          id,
          animalNumber: a?.animalNumber || id.slice(0, 6),
          records: records.map((r) => ({
            id: r.id,
            label: r.breedingId || r.id.slice(0, 6),
          })),
        })
      }
    }
    return dups.sort((a, b) =>
      (a.animalNumber || '').localeCompare(b.animalNumber || '', 'es', { numeric: true }),
    )
  }, [orderedBreedings.needPregnancyConfirmation, animals])

  const [showCrossTabDups, setShowCrossTabDups] = useState(false)
  const [showDuplicateNumbers, setShowDuplicateNumbers] = useState(false)

  // Duplicados por animalNumber: misma "etiqueta" en docs distintos
  const duplicateAnimalNumbers = useMemo(() => {
    const byNumber = new Map<string, Animal[]>()
    for (const a of activeAnimals) {
      const num = (a.animalNumber || '').trim()
      if (!num) continue
      const arr = byNumber.get(num) || []
      arr.push(a)
      byNumber.set(num, arr)
    }
    const dups: { animalNumber: string; animals: Animal[] }[] = []
    for (const [num, list] of byNumber) {
      if (list.length > 1) dups.push({ animalNumber: num, animals: list })
    }
    return dups.sort((a, b) =>
      a.animalNumber.localeCompare(b.animalNumber, 'es', { numeric: true }),
    )
  }, [activeAnimals])

  // --- Birth form submit handler ---
  const handleBirthSubmit = async (form: import('@/types').BirthRecord) => {
    await recordBirth(createMovementId(), form, birthRecord)
  }

  // ========================
  // ETAPAS SUB-TABS CONTENT
  // ========================

  // Tab: Empadre — see TabStageEmpadre

  // Partos ordenados por días restantes (atrasados primero, luego más próximos)
  const enrichedPregnantFemales: EnrichedPregnant[] = useMemo(
    () =>
      pregnantFemales.map((entry) => {
        // Prioridad: fecha esperada del empadre, o calcular desde pregnantAt + gestación
        let expected = entry.info?.expectedBirthDate ? toDate(entry.info.expectedBirthDate) : null
        if (!expected && entry.animal.pregnantAt) {
          const pregnantDate = toDate(entry.animal.pregnantAt)
          if (pregnantDate) {
            expected = calculateExpectedBirthDate(pregnantDate, entry.animal.type) ?? null
          }
        }
        const daysLeft = expected ? Math.round((expected.getTime() - Date.now()) / 86400000) : null
        return { ...entry, expected, daysLeft }
      }),
    [pregnantFemales],
  )

  const partosColumns = useMemo(() => buildPartosColumns(), [])

  // Tab: Gestantes — see TabStagePregnant

  // Tab: Crías — recién nacidos en espera de destete
  const allCrias: UnweanedRow[] = useMemo(() => {
    const fromBreeding = unweanedOffspring
    const breedingCriaIds = new Set(fromBreeding.map((r) => r.animal.id))
    // Crías standalone: buscar madre y aplicar búsqueda por madre
    const allStandalone = activeAnimals
      .filter(
        (a) =>
          isActiveCalf(a) &&
          !breedingCriaIds.has(a.id) &&
          matchesEtapasFilters(a, { skipSearch: true }),
      )
      .map((a) => {
        const weanDate = getWeaningDueDate(a)
        const daysUntilWean = getWeaningStatus(a).daysUntilDue
        let motherId = ''
        let record: BreedingRecord | null = null
        for (const r of breedingRecords) {
          for (const fi of r.femaleBreedingInfo) {
            if (fi.offspring?.includes(a.id)) {
              motherId = fi.femaleId
              record = r
              break
            }
          }
          if (motherId) break
        }
        // Fallback: usar el motherId guardado en el animal (puede ser id o animalNumber)
        if (!motherId && a.motherId) motherId = a.motherId
        return { animal: a, motherId, record: record as any, weanDate, daysUntilWean }
      })
      .filter((entry) => {
        if (!normalizeAnimalSearch(filters.search)) return true
        if (animalMatchesSearch(entry.animal, filters.search)) return true
        // Buscar también por número/nombre de madre
        if (entry.motherId) {
          const mother = findAnimalByRef(animals, entry.motherId)
          if (mother && animalMatchesSearch(mother, filters.search)) return true
        }
        return false
      })
    return [...fromBreeding, ...allStandalone]
  }, [unweanedOffspring, activeAnimals, breedingRecords, animals, filters])

  // Cross-tab duplicates: animales contados en 2+ tabs de Etapas
  const crossTabDuplicates = useMemo(() => {
    const tabBuckets: Record<string, Set<string>> = {
      Reproducción: new Set(reproductorAnimals.map((a) => a.id)),
      Gestantes: new Set(pregnantFemales.map((e) => e.animal.id)),
      Crías: new Set([
        ...unweanedOffspring.map((e) => e.animal.id),
        ...criaAnimals.map((a) => a.id),
      ]),
      Madres: new Set(noursingMothersRows.map((r) => r.animal.id)),
      Juvenil: new Set(juvenilAnimals.map((a) => a.id)),
      Engorda: new Set(engordaAnimals.map((a) => a.id)),
      Descarte: new Set(descarteAnimals.map((a) => a.id)),
    }
    const empadreSet = new Set<string>()
    for (const r of orderedBreedings.needPregnancyConfirmation) {
      for (const f of r.femaleBreedingInfo) {
        if (!f.pregnancyConfirmedDate && !f.actualBirthDate) empadreSet.add(f.femaleId)
      }
    }
    tabBuckets.Empadre = empadreSet

    const memberships = new Map<string, string[]>()
    for (const [tabName, ids] of Object.entries(tabBuckets)) {
      for (const id of ids) {
        const arr = memberships.get(id) || []
        arr.push(tabName)
        memberships.set(id, arr)
      }
    }
    const dups: { id: string; animalNumber: string; tabs: string[] }[] = []
    for (const [id, tabs] of memberships) {
      if (tabs.length > 1) {
        const a = animals.find((an) => an.id === id)
        dups.push({
          id,
          animalNumber: a?.animalNumber || id.slice(0, 6),
          tabs,
        })
      }
    }
    return dups.sort((a, b) =>
      (a.animalNumber || '').localeCompare(b.animalNumber || '', 'es', { numeric: true }),
    )
  }, [
    reproductorAnimals,
    pregnantFemales,
    unweanedOffspring,
    criaAnimals,
    noursingMothersRows,
    juvenilAnimals,
    engordaAnimals,
    descarteAnimals,
    orderedBreedings.needPregnancyConfirmation,
    animals,
  ])

  // Tab: Crías — see TabStageCrias
  // Tab: Madres Lactantes — see TabStageNoursingMothers

  // ========================
  // SUB-TABS DE ETAPAS
  // ========================
  const etapaLabel = (key: AnimalStageKey, count: number) => {
    const cfg = animal_stage_config[key]
    return `${cfg.icon} ${cfg.label} (${count})`
  }

  const animalColumns = useMemo(() => buildAnimalColumns(), [])
  const allAnimalColumns = useMemo(() => buildAllAnimalColumns(), [])
  const noursingMothersColumns = useMemo(() => buildNoursingColumns(animals), [animals])

  const empadresContent = (
    <TabStageEmpadre
      orderedBreedings={orderedBreedings}
      animals={animals}
      duplicateEmpadreFemales={duplicateEmpadreFemales}
      onSelectRecord={(r) => setViewingBreedingRecord(r)}
      onDeleteRecord={async (id) => deleteBreedingRecord(id)}
      onConfirmPregnancy={(r) => {
        setConfirmPregnancyRecord(r)
        setSelectedAnimal(null)
      }}
      onAddBirth={handleOpenAddBirth}
      onUnconfirmPregnancy={handleUnconfirmPregnancy}
      onAbort={handleAbortPregnancy}
      onRemoveFromBreeding={handleRemoveFromBreeding}
      onDeleteBirth={handleRevertBirth}
      onEditRecord={editRecord}
      onNewEmpadre={() => router.push('/empadre/nueva')}
      updateBreedingRecord={updateBreedingRecord}
    />
  )

  const etapasTabs = [
    {
      label: etapaLabel('cria', allCrias.length),
      description: 'Recién nacidos, en espera de destete.',
      content: (
        <TabStageCrias
          allCrias={allCrias}
          columns={destetesColumns}
          openBulkWean={openBulkWean}
          onChangeStage={openChangeStage}
        />
      ),
    },
    {
      label: etapaLabel('juvenil', juvenilAnimals.length),
      description:
        'Ya destetados y en crecimiento, antes de reproducción. Frecuentemente son hembras o prospectos de sementales machos.',
      content: (
        <TabStageJuvenil
          animals={juvenilAnimals}
          columns={animalColumns}
          onChangeStage={openChangeStage}
        />
      ),
    },
    {
      label: etapaLabel('engorda', engordaAnimals.length),
      description:
        'En alimentación para ganar peso antes de la venta. Frecuentemente, machos y hembras no aptos para reproducción.',
      content: (
        <TabStageEngorda
          animals={engordaAnimals}
          columns={animalColumns}
          onChangeStage={openChangeStage}
        />
      ),
    },
    {
      label: etapaLabel('reproductor', reproductorAnimals.length),
      description: 'Aptos para reproducción como sementales o hembras reproductoras.',
      content: (
        <TabStageRepro
          animals={reproductorAnimals}
          columns={animalColumns}
          onChangeStage={openChangeStage}
        />
      ),
    },
    {
      label: etapaLabel('empadre', empadreFemalesCount),
      badgeCount: empadresCount,
      description: 'Hembras y machos en proceso de empadre, en espera de confirmar gestación.',
      content: empadresContent,
    },
    {
      label: etapaLabel('embarazos', pregnantFemales.length),
      description: 'Hembras con gestación confirmada, en espera de parto.',
      content: (
        <TabStagePregnant
          enrichedPregnantFemales={enrichedPregnantFemales}
          columns={partosColumns}
          pendingPregnancyCount={pendingPregnancyRegistration.count}
          onRegisterPregnancy={handleRegisterPregnancyFromPregnantTab}
          onRegisterBirth={() => setShowBirthPicker(true)}
          onAddBirth={(record, femaleId) => {
            setBirthRecord(record)
            setBirthFemaleId(femaleId)
          }}
          onEditRecord={editRecord}
          onUnconfirmPregnancy={handleUnconfirmPregnancy}
          onUpdateAnimal={update}
          onChangeStage={openChangeStage}
        />
      ),
    },
    {
      label: etapaLabel('crias_lactantes', noursingMothersRows.length),
      description: 'Madres con lactancia activa; el destete y el ordeño se registran aquí.',
      content: (
        <TabStageNoursingMothers
          noursingMothersRows={noursingMothersRows}
          columns={noursingMothersColumns}
          onChangeStage={openChangeStage}
        />
      ),
    },
    {
      label: etapaLabel('descarte', descarteAnimals.length),
      description: 'Fuera del ciclo productivo por edad, salud o bajo rendimiento.',
      content: (
        <TabStageDescarte
          animals={descarteAnimals}
          columns={animalColumns}
          onChangeStage={openChangeStage}
        />
      ),
    },
    {
      label: `❓ Perdidos (${perdidoAnimals.length})`,
      description: 'Animales reportados como perdidos, pendientes de localizar o recuperar.',
      content: <TabStagePerdidos animals={perdidoAnimals} onChangeStage={openChangeStage} />,
    },
  ]

  // ========================
  // SUB-TABS PRINCIPALES
  // ========================
  const tabsTotal =
    reproductorAnimals.length +
    empadreAnimals.length +
    pregnantFemales.length +
    allCrias.length +
    noursingMothersRows.length +
    juvenilAnimals.length +
    engordaAnimals.length +
    descarteAnimals.length

  const animalSubTabs = [
    {
      label: '📊 Estadísticas',
      mobileOrder: 40,
      content: (
        <div className="space-y-8">
          <NumbersTab
            inactiveAnimals={inactiveStatsAnimals}
            animals={filteredAnimals}
            areas={currentFarm?.areas ?? []}
          />
          <StatisticsTab animals={filteredAnimals} />
        </div>
      ),
    },
    {
      label: '📋 Todos',
      content: (
        <TabAllAnimals
          filteredAnimals={filteredAnimals}
          allAnimals={allAnimals}
          columns={allAnimalColumns}
          isLoadingAnimals={isLoadingAnimals}
          onBulkEdit={(ids, clear) => {
            setBulkSelectedAnimals(ids)
            setBulkClearFn(() => clear)
            setIsBulkEditOpen(true)
          }}
          onBulkHealth={(ids, clear) => {
            setBulkSelectedAnimals(ids)
            setBulkClearFn(() => clear)
            setIsBulkHealthModalOpen(true)
          }}
          onBulkSale={(ids, clear) => {
            setBulkSelectedAnimals(ids)
            setBulkClearFn(() => clear)
            setIsSaleModalOpen(true)
          }}
          duplicateNumbersCount={duplicateAnimalNumbers.length}
          onShowDuplicateNumbers={() => setShowDuplicateNumbers(true)}
        />
      ),
    },
    {
      label: '🔄 Etapas',
      content: <TabEtapas etapasTabs={etapasTabs} />,
    },
    {
      label: '⛳ Áreas',
      content: <TabAreas animals={filteredAnimals} areas={currentFarm?.areas || []} />,
    },
  ]

  // Granja sin animales: solo el estado vacío, sin filtros ni sub-tabs
  if (!isLoadingAnimals && allAnimals.length === 0) {
    return <FirstAnimalEmptyState />
  }

  return (
    <>
      <AnimalsFilters
        speciesAnimals={filters.status === 'activo' ? animals : statusAnimals}
        filters={filters}
        setFilters={setFilters}
        filteredCount={filteredAnimals.length}
        activeFilterCount={activeFilterCount}
        availableTypes={availableTypes}
        availableStages={availableStages}
        availableGenders={availableGenders}
        crossTabDuplicatesCount={crossTabDuplicates.length}
        onShowDuplicates={() => setShowCrossTabDups(true)}
        formatStatLabel={formatStatLabel}
        tabsTotal={tabsTotal}
      />
      {section === 'breedings' ? (
        empadresContent
      ) : (
        <Tabs tabs={animalSubTabs} tabsId="animals-section" mobileGridLabel="Vista de animales" />
      )}

      <Modal
        isOpen={showCrossTabDups}
        onClose={() => setShowCrossTabDups(false)}
        title={`Animales con condiciones simultáneas (${crossTabDuplicates.length})`}
        size="xl"
      >
        <p className="text-sm text-gray-600 mb-3">
          Es normal que una hembra, por ejemplo, sea Madre/Lechera y esté Gestante al mismo tiempo.
          Aquí puedes revisar todas sus vistas activas.
        </p>
        <div className="space-y-2 max-h-[60vh] overflow-y-auto">
          {crossTabDuplicates.map((d) => (
            <div
              key={d.id}
              className="flex flex-wrap items-center gap-2 p-2 border border-gray-200 rounded"
            >
              <span className="font-semibold text-gray-900">{d.animalNumber}</span>
              <span className="text-xs text-gray-500">en</span>
              {d.tabs.map((t) => (
                <span
                  key={t}
                  className="rounded border border-blue-200 bg-blue-100 px-1.5 py-0.5 text-xs text-blue-800"
                >
                  {t}
                </span>
              ))}
            </div>
          ))}
        </div>
      </Modal>

      <Modal
        isOpen={showDuplicateNumbers}
        onClose={() => setShowDuplicateNumbers(false)}
        title={`Números de animal duplicados (${duplicateAnimalNumbers.length})`}
        size="xl"
      >
        <p className="text-sm text-gray-600 mb-3">
          Estos números están repetidos en más de un animal activo. Revisa y renumera para evitar
          confusiones.
        </p>
        <div className="space-y-3 max-h-[60vh] overflow-y-auto">
          {duplicateAnimalNumbers.map((d) => (
            <div key={d.animalNumber} className="p-2 border border-gray-200 rounded">
              <div className="flex items-center gap-2 mb-2">
                <span className="font-semibold text-gray-900">{d.animalNumber}</span>
                <span className="text-xs text-gray-500">× {d.animals.length}</span>
              </div>
              <div className="space-y-1.5">
                {d.animals.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between gap-2 p-1.5 rounded bg-amber-50 border border-amber-200"
                  >
                    <span className="text-xs text-amber-900">
                      {animals_types_labels[a.type] || a.type} ·{' '}
                      <IconLabel label={a.gender === 'macho' ? '♂' : '♀'} /> · {a.id.slice(0, 6)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <ModalAnimalDetails
                        animal={a}
                        triggerComponent={
                          <Button size="xs" variant="ghost" color="primary" icon="edit">
                            Ver/Editar
                          </Button>
                        }
                      />
                      <Button
                        size="xs"
                        color="error"
                        variant="ghost"
                        icon="delete"
                        onClick={async () => {
                          const confirmed = await confirmAction({
                            title: 'Eliminar animal',
                            message: `¿Eliminar animal ${a.animalNumber} (${a.id.slice(0, 6)})? Esta acción no se puede deshacer.`,
                            confirmLabel: 'Eliminar',
                            danger: true,
                          })
                          if (!confirmed) return
                          await remove(a.id)
                        }}
                      >
                        Eliminar
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Modal>

      {/* Modals de bulk actions */}
      <ModalBulkEdit
        isOpen={isBulkEditOpen}
        onClose={() => {
          setIsBulkEditOpen(false)
          bulkClearFn?.()
          setBulkSelectedAnimals([])
        }}
        selectedAnimals={animals.filter((a) => bulkSelectedAnimals.includes(a.id))}
        onSave={async (ids, updates) => {
          await batchUpdateAnimals(ids, updates)
        }}
      />
      <ModalBulkHealthAction
        isOpen={isBulkHealthModalOpen}
        onClose={() => setIsBulkHealthModalOpen(false)}
        selectedAnimals={filteredAnimals.filter((a) => bulkSelectedAnimals.includes(a.id))}
        onSuccess={() => {
          bulkClearFn?.()
          setBulkSelectedAnimals([])
          setIsBulkHealthModalOpen(false)
        }}
        onRemoveAnimal={(id) => setBulkSelectedAnimals((prev) => prev.filter((x) => x !== id))}
      />
      <ModalSaleForm
        isOpen={isSaleModalOpen}
        onClose={() => {
          setIsSaleModalOpen(false)
          bulkClearFn?.()
          setBulkSelectedAnimals([])
        }}
      />
      <Modal
        isOpen={showNoPregnancyCandidates}
        onClose={() => setShowNoPregnancyCandidates(false)}
        title="Registrar gestación"
        size="md"
      >
        <div className="space-y-3">
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            No hay hembras en reproducción pendientes de confirmar. Hay{' '}
            <span className="font-semibold">{pregnantFemales.length}</span> hembra
            {pregnantFemales.length !== 1 ? 's' : ''} gestante
            {pregnantFemales.length !== 1 ? 's' : ''}.
          </div>
          <p className="text-sm text-gray-600">
            Para registrar otra gestación, primero crea un empadre con macho y hembras desde la
            pestaña Empadre.
          </p>
          <div className="flex justify-end">
            <Button
              type="button"
              color="success"
              onClick={() => {
                setShowNoPregnancyCandidates(false)
                router.push('/empadre/nueva')
              }}
            >
              Crear empadre
            </Button>
          </div>
        </div>
      </Modal>
      <Modal
        isOpen={showBirthPicker}
        onClose={() => setShowBirthPicker(false)}
        title="Registrar parto"
        size="lg"
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-600">
            Elige una hembra gestante para registrar su parto.
          </p>
          {enrichedPregnantFemales.length === 0 ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              No hay partos previstos. Primero confirma una gestación desde un empadre.
            </div>
          ) : (
            <div className="max-h-[60vh] space-y-2 overflow-y-auto pr-1">
              {[...enrichedPregnantFemales]
                .sort((a, b) => (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999))
                .map((row) => {
                  const canRegister = Boolean(row.animal.pregnantAt)
                  return (
                    <div
                      key={row.animal.id}
                      className="flex flex-col gap-3 rounded-lg border border-gray-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-gray-900">
                            #{row.animal.animalNumber}
                          </span>
                          {row.daysLeft !== null && row.daysLeft < 0 && (
                            <span className="rounded-full bg-red-100 px-1.5 py-0.5 text-xs font-medium text-red-700">
                              Atrasado {Math.abs(row.daysLeft)}d
                            </span>
                          )}
                          {row.daysLeft !== null && row.daysLeft >= 0 && (
                            <span className="rounded-full bg-green-100 px-1.5 py-0.5 text-xs font-medium text-green-700">
                              {row.daysLeft === 0 ? 'Hoy' : `En ${row.daysLeft}d`}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 text-xs text-gray-500">
                          Macho {row.father?.animalNumber || row.animal.pregnantBy || 'sin dato'} ·
                          Empadre{' '}
                          {row.record?.breedingId || row.animal.pregnantBreedingId || 'sin empadre'}{' '}
                          · Esperado{' '}
                          {row.expected ? row.expected.toLocaleDateString('es-MX') : 'sin fecha'}
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="xs"
                        color="success"
                        icon="baby"
                        disabled={!canRegister}
                        title={
                          canRegister
                            ? 'Registrar parto'
                            : 'Este parto no tiene empadre asociado para registrar crías'
                        }
                        onClick={() => {
                          setShowBirthPicker(false)
                          setBirthRecord(row.record ?? null)
                          setBirthFemaleId(row.animal.id)
                        }}
                      >
                        Registrar
                      </Button>
                    </div>
                  )
                })}
            </div>
          )}
        </div>
      </Modal>

      {/* Modals de breeding */}
      <ModalBirthForm
        isOpen={!!birthFemaleId}
        onClose={() => {
          setBirthRecord(null)
          setBirthFemaleId(null)
        }}
        breedingRecord={birthRecord}
        animals={animals}
        selectedFemaleId={birthFemaleId || undefined}
        onSubmit={handleBirthSubmit}
        isLoading={false}
      />
      <ModalConfirmPregnancy
        isOpen={!!confirmPregnancyRecord}
        onClose={() => setConfirmPregnancyRecord(null)}
        breedingRecord={confirmPregnancyRecord as BreedingRecord}
        animals={animals}
        onSubmit={async (r) => {
          // Si todas las hembras tienen gestación confirmada, marcar empadre como terminado
          const allConfirmed = r.femaleBreedingInfo.every((fi) => !!fi.pregnancyConfirmedDate)
          await updateBreedingRecord(r.id, {
            ...r,
            ...(allConfirmed ? { status: 'finished' } : {}),
          })
          setViewingBreedingRecord((current) =>
            current?.id === r.id
              ? { ...r, ...(allConfirmed ? { status: 'finished' as const } : {}) }
              : current,
          )
        }}
        isLoading={false}
        selectedAnimal={selectedAnimal}
      />

      {/* Modal detalle de empadre (al hacer click en fila de BreedingTable) */}
      <Modal
        isOpen={!!viewingBreedingRecord}
        onClose={() => {
          setViewingBreedingRecord(null)
          setViewingConfirming(false)
        }}
        title={`Empadre ${viewingBreedingRecord?.breedingId || ''}`}
        mobileSheet
        showCloseButton
      >
        {viewingBreedingRecord &&
          (() => {
            const r = viewingBreedingRecord
            const male = animals.find((a) => a.id === r.maleId)
            const groups = groupFemalesByStatus(r.femaleBreedingInfo, animals, r)
            return (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-500">Fecha</span>
                  <span className="font-medium">
                    {r.breedingDate ? formatDate(r.breedingDate, 'dd MMM yyyy') : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-500">Macho</span>
                  {male ? (
                    <ModalAnimalDetails
                      animal={male}
                      triggerComponent={
                        <button
                          type="button"
                          aria-label={`Ver animal ${male.animalNumber}`}
                          className="min-h-11 cursor-pointer rounded-md hover:shadow-sm focus-visible:ring-2 focus-visible:ring-green-600"
                        >
                          <AnimalTag animal={male} size="md" trailing={male.name} />
                        </button>
                      }
                    />
                  ) : (
                    'Animal no disponible'
                  )}
                </div>
                <div>
                  <p className="text-sm text-gray-500 mb-2">
                    Hembras ({r.femaleBreedingInfo.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {groups
                      .filter((group) => group.items.length > 0)
                      .flatMap((g) =>
                        sortFemalesByAnimalNumber(g.items, animals).map((fi, index) => {
                          const fem = animals.find((a) => a.id === fi.femaleId)
                          if (!fem) return null
                          return (
                            <div key={fi.femaleId} className="contents">
                              {index === 0 && (
                                <p className="mt-2 w-full text-xs font-semibold text-gray-600">
                                  {g.label} ({g.items.length})
                                </p>
                              )}
                              <ModalBreedingAnimalDetails
                                key={fi.femaleId}
                                animal={fem}
                                animalType="female"
                                record={r}
                                status={g.key}
                                animals={animals}
                                onConfirmPregnancy={(rec, fId) => {
                                  handleOpenConfirmPregnancy(rec, fId)
                                }}
                                onAddBirth={(rec, fId) => {
                                  setViewingBreedingRecord(null)
                                  handleOpenAddBirth(rec, fId)
                                }}
                                onAbort={async (rec, fId, input) => {
                                  await handleAbortPregnancy(rec, fId, input)
                                  setViewingBreedingRecord(null)
                                }}
                                onRemoveFromBreeding={async (rec, animalId) => {
                                  const updated = rec.femaleBreedingInfo.filter(
                                    (f) => f.femaleId !== animalId,
                                  )
                                  await updateBreedingRecord(rec.id, {
                                    femaleBreedingInfo: updated,
                                  })
                                  setViewingBreedingRecord(null)
                                }}
                                onDeleteBirth={async (rec, fId) => {
                                  await handleRevertBirth(rec, fId)
                                  setViewingBreedingRecord(null)
                                }}
                                triggerComponent={
                                  <button
                                    type="button"
                                    aria-label={`Ver animal ${fem.animalNumber}`}
                                    className="min-h-11 cursor-pointer rounded-md hover:shadow-sm focus-visible:ring-2 focus-visible:ring-green-600"
                                  >
                                    <AnimalTag animal={fem} size="md" />
                                  </button>
                                }
                              />
                            </div>
                          )
                        }),
                      )}
                  </div>
                </div>
                {r.status === 'finished' && (
                  <div className="text-xs text-gray-500 bg-gray-50 rounded-lg px-3 py-2 text-center">
                    Empadre terminado
                  </div>
                )}
                {viewingConfirming ? (
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-3">
                    <p className="text-sm text-amber-800">
                      Las hembras pendientes (en empadre) quedarán disponibles para nuevos empadres.
                      Las que amamantan seguirán ocupadas hasta el destete.
                    </p>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        color="neutral"
                        disabled={isFinishingBreeding}
                        onClick={() => setViewingConfirming(false)}
                        className="flex-1"
                      >
                        Cancelar
                      </Button>
                      <Button
                        size="sm"
                        color="warning"
                        icon={isFinishingBreeding ? undefined : 'check_circle'}
                        disabled={isFinishingBreeding}
                        aria-busy={isFinishingBreeding}
                        className="flex-1"
                        onClick={async () => {
                          if (isFinishingBreeding) return
                          setIsFinishingBreeding(true)
                          try {
                            await updateBreedingRecord(r.id, { status: 'finished' })
                            setViewingBreedingRecord(null)
                            setViewingConfirming(false)
                          } catch (error) {
                            const message =
                              error instanceof Error
                                ? error.message
                                : 'No se pudo finalizar el empadre.'
                            notify(message)
                            if (message.includes('El empadre cambió')) {
                              setViewingBreedingRecord(null)
                              setViewingConfirming(false)
                            }
                          } finally {
                            setIsFinishingBreeding(false)
                          }
                        }}
                      >
                        {isFinishingBreeding ? (
                          <span className="inline-flex items-center gap-2">
                            <svg
                              aria-hidden="true"
                              viewBox="0 0 24 24"
                              className="size-4 animate-spin motion-reduce:animate-none"
                            >
                              <circle
                                cx="12"
                                cy="12"
                                r="9"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="3"
                                className="opacity-30"
                              />
                              <path
                                fill="currentColor"
                                d="M21 12a9 9 0 0 0-9-9v3a6 6 0 0 1 6 6h3Z"
                              />
                            </svg>
                            Terminando...
                          </span>
                        ) : (
                          'Confirmar'
                        )}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-2 pt-2">
                    <Button
                      size="sm"
                      color="primary"
                      icon="edit"
                      onClick={() => {
                        setViewingBreedingRecord(null)
                        editRecord(r)
                      }}
                      className="flex-1"
                    >
                      Editar
                    </Button>
                    {r.status !== 'finished' ? (
                      <Button
                        size="sm"
                        variant="outline"
                        color="warning"
                        icon="check_circle"
                        className="flex-1"
                        onClick={() => setViewingConfirming(true)}
                      >
                        Terminar
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        color="success"
                        className="flex-1"
                        icon="check_circle"
                        onClick={async () => {
                          await updateBreedingRecord(r.id, { status: 'active' })
                          setViewingBreedingRecord(null)
                        }}
                      >
                        Reactivar
                      </Button>
                    )}
                  </div>
                )}
              </div>
            )
          })()}
      </Modal>

      {/* Modal confirmar destete */}
      <Modal
        isOpen={!!weanConfirm}
        onClose={() => setWeanConfirm(null)}
        title="Confirmar destete"
        size="sm"
      >
        {weanConfirm && (
          <div className="space-y-4">
            {weanConfirm.animals.length === 1 ? (
              <p className="text-sm text-gray-600">
                Vas a destetar a{' '}
                <span className="font-semibold text-gray-900">
                  #{weanConfirm.animals[0].number}
                </span>{' '}
                y moverlo a la etapa de{' '}
                <span
                  className={`font-semibold ${weanConfirm.decision === 'engorda' ? 'text-orange-700' : 'text-purple-700'}`}
                >
                  {weanConfirm.decision === 'engorda' ? 'Engorda' : 'Reproductor'}
                </span>
                .
              </p>
            ) : (
              <div className="space-y-2">
                <p className="text-sm text-gray-600">
                  Vas a destetar{' '}
                  <span className="font-semibold text-gray-900">
                    {weanConfirm.animals.length} crías
                  </span>{' '}
                  y moverlas a la etapa de{' '}
                  <span
                    className={`font-semibold ${weanConfirm.decision === 'engorda' ? 'text-orange-700' : 'text-purple-700'}`}
                  >
                    {weanConfirm.decision === 'engorda' ? 'Engorda' : 'Reproductor'}
                  </span>
                  .
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {weanConfirm.animals.map((a) => (
                    <span
                      key={a.id}
                      className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700"
                    >
                      #{a.number}
                    </span>
                  ))}
                </div>
              </div>
            )}
            <div className="flex gap-3 pt-2">
              <Button
                variant="outline"
                color="neutral"
                onClick={() => setWeanConfirm(null)}
                disabled={isWeaning}
              >
                Cancelar
              </Button>
              <Button
                color={weanConfirm.decision === 'engorda' ? 'warning' : 'primary'}
                onClick={handleWeanConfirm}
                disabled={isWeaning}
                className="flex-1"
              >
                {isWeaning ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
                    {weanProgress
                      ? `Destetando ${weanProgress.current}/${weanProgress.total}...`
                      : 'Destetando...'}
                  </>
                ) : (
                  `Destetar${weanConfirm.animals.length > 1 ? ` (${weanConfirm.animals.length})` : ''} a ${weanConfirm.decision === 'engorda' ? 'Engorda' : 'Reproductor'}`
                )}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal éxito destete */}
      <Modal
        isOpen={!!weanSuccess}
        onClose={() => setWeanSuccess(null)}
        title="Destete completado"
        size="sm"
      >
        {weanSuccess && (
          <div className="flex flex-col items-center py-4 space-y-4">
            <div className="w-14 h-14 rounded-full bg-green-100 flex items-center justify-center">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="currentColor"
                className="w-8 h-8 text-green-600"
              >
                <path
                  fillRule="evenodd"
                  d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12Zm13.36-1.814a.75.75 0 1 0-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 0 0-1.06 1.06l2.25 2.25a.75.75 0 0 0 1.14-.094l3.75-5.25Z"
                  clipRule="evenodd"
                />
              </svg>
            </div>
            {weanSuccess.animalNumbers.length === 1 ? (
              <p className="text-sm text-gray-600 text-center">
                <span className="font-semibold text-gray-900">#{weanSuccess.animalNumbers[0]}</span>{' '}
                fue destetado y movido a{' '}
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                    weanSuccess.decision === 'engorda'
                      ? 'bg-orange-100 text-orange-800'
                      : 'bg-green-100 text-green-800'
                  }`}
                >
                  {weanSuccess.decision === 'engorda' ? 'Engorda' : 'Juvenil'}
                </span>
                {weanSuccess.decision === 'reproductor' && (
                  <span className="text-xs text-gray-400 ml-1">(futuro reproductor)</span>
                )}
              </p>
            ) : (
              <div className="space-y-2 w-full">
                <p className="text-sm text-gray-600 text-center">
                  <span className="font-semibold text-gray-900">
                    {weanSuccess.animalNumbers.length} crías
                  </span>{' '}
                  fueron destetadas y movidas a{' '}
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                      weanSuccess.decision === 'engorda'
                        ? 'bg-orange-100 text-orange-800'
                        : 'bg-green-100 text-green-800'
                    }`}
                  >
                    {weanSuccess.decision === 'engorda' ? 'Engorda' : 'Juvenil'}
                  </span>
                  {weanSuccess.decision === 'reproductor' && (
                    <span className="text-xs text-gray-400 ml-1">(futuro reproductor)</span>
                  )}
                </p>
                <div className="flex flex-wrap gap-1.5 justify-center">
                  {weanSuccess.animalNumbers.map((num) => (
                    <span
                      key={num}
                      className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800"
                    >
                      #{num}
                    </span>
                  ))}
                </div>
              </div>
            )}
            <Button color="success" onClick={() => setWeanSuccess(null)} className="w-full">
              Aceptar
            </Button>
          </div>
        )}
      </Modal>

      <ModalChangeStage
        isOpen={!!changeStageAnimals}
        onClose={() => setChangeStageAnimals(null)}
        animals={changeStageAnimals ?? []}
        allAnimals={animals}
        onUnconfirmPregnancy={(animal) => {
          const record = breedingRecords.find((r) =>
            r.femaleBreedingInfo?.some(
              (f) => f.femaleId === animal.id && f.pregnancyConfirmedDate && !f.actualBirthDate,
            ),
          )
          if (record) {
            void handleUnconfirmPregnancy(record, animal.id)
          } else {
            void unconfirmPregnancy(createMovementId(), animal.id)
          }
        }}
        onRegisterBirth={(animal) => {
          const record = breedingRecords.find((r) =>
            r.femaleBreedingInfo?.some(
              (f) => f.femaleId === animal.id && f.pregnancyConfirmedDate && !f.actualBirthDate,
            ),
          )
          if (record) {
            setBirthRecord(record)
            setBirthFemaleId(animal.id)
          } else {
            setBirthRecord(null)
            setBirthFemaleId(animal.id)
          }
        }}
      />
    </>
  )
}

export default AnimalsSection
