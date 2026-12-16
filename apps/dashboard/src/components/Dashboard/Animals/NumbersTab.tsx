'use client'

import {
  type Animal,
  type AnimalStageKey,
  animal_stage_config,
  animal_status_icons,
} from '@mi-granja/shared/types/animals'
import React, { useMemo, useState } from 'react'
import { PiCirclesFour, PiGenderFemale, PiGenderMale } from 'react-icons/pi'
import AnimalPrintListModal from '@/components/AnimalPrintListModal'
import { EmojiIcon } from '@/components/Icon/emoji-icons'
import SegmentedControl, { type SegmentedOption } from '@/components/inputs/SegmentedControl'
import { useAnimalCRUD } from '@/hooks/useAnimalCRUD'
import { animalAge, isAvailableToSale } from '@/lib/animal-utils'
import type { FarmArea } from '@/types/farm'

type GenderFilter = 'todos' | 'macho' | 'hembra'

const GENDER_OPTIONS: SegmentedOption<GenderFilter>[] = [
  { value: 'todos', label: 'Todos', icon: <PiCirclesFour /> },
  { value: 'macho', label: 'Machos', icon: <PiGenderMale /> },
  { value: 'hembra', label: 'Hembras', icon: <PiGenderFemale /> },
]

const AGE_BUCKETS: { key: string; label: string; min: number; max: number }[] = [
  { key: '0-3m', label: '0-3 meses', min: 0, max: 3 },
  { key: '3-6m', label: '3-6 meses', min: 3, max: 6 },
  { key: '6-12m', label: '6-12 meses', min: 6, max: 12 },
  { key: '1-2a', label: '1-2 años', min: 12, max: 24 },
  { key: '2-4a', label: '2-4 años', min: 24, max: 48 },
  { key: '4a+', label: '4+ años', min: 48, max: Number.POSITIVE_INFINITY },
]

const STAGE_ORDER: AnimalStageKey[] = [
  'cria',
  'juvenil',
  'empadre',
  'embarazos',
  'crias_lactantes',
  'reproductor',
  'engorda',
  'descarte',
]

interface NumbersTabProps {
  inactiveAnimals: Animal[]
  areas: FarmArea[]
  animals?: Animal[]
}

const NumbersTab: React.FC<NumbersTabProps> = ({
  animals: animalsProp,
  areas,
  inactiveAnimals,
}) => {
  const { animals: storeAnimals } = useAnimalCRUD()
  const animals = animalsProp ?? storeAnimals
  const [gender, setGender] = useState<GenderFilter>('todos')
  const [modalData, setModalData] = useState<{ title: string; animals: Animal[] } | null>(null)

  const activeAnimals = useMemo(
    () => animals.filter((a) => (a.status ?? 'activo') === 'activo'),
    [animals],
  )

  const genderFiltered = useMemo(() => {
    if (gender === 'todos') return activeAnimals
    return activeAnimals.filter((a) => a.gender === gender)
  }, [activeAnimals, gender])

  const stageGroups = useMemo(() => {
    const map = new Map<AnimalStageKey, Animal[]>()
    for (const a of genderFiltered) {
      const s = a.computedStage ?? a.stage
      if (!map.has(s)) map.set(s, [])
      map.get(s)?.push(a)
    }
    return map
  }, [genderFiltered])

  const inactiveByStatus = (status: 'perdido' | 'muerto') =>
    inactiveAnimals.filter(
      (animal) => animal.status === status && (gender === 'todos' || animal.gender === gender),
    )

  const stageCards = [
    ...STAGE_ORDER.map((key) => ({
      key,
      label: animal_stage_config[key].label,
      icon: animal_stage_config[key].icon,
      list: stageGroups.get(key) ?? [],
    })),
    {
      key: 'perdido',
      label: 'Perdidos',
      icon: animal_status_icons.perdido,
      list: inactiveByStatus('perdido'),
    },
  ]
  const deadAnimals = inactiveByStatus('muerto')

  const ageGroups = useMemo(
    () =>
      AGE_BUCKETS.map((bucket) => {
        const list = genderFiltered.filter((a) => {
          const m = animalAge(a, { format: 'months' })
          return m >= bucket.min && m < bucket.max
        })
        return { ...bucket, animals: list }
      }),
    [genderFiltered],
  )

  const areaGroups = useMemo(() => {
    const groups = new Map(
      areas
        .filter((area) => area.isActive)
        .map((area) => [area.id, { id: area.id, label: area.name, animals: [] as Animal[] }]),
    )
    const unassigned = { id: '__unassigned__', label: 'Sin área asignada', animals: [] as Animal[] }
    for (const animal of genderFiltered) {
      const group = groups.get(animal.currentAreaId ?? '') ?? unassigned
      group.animals.push(animal)
    }
    return [...groups.values(), unassigned]
  }, [areas, genderFiltered])

  const availableToSale = useMemo(() => genderFiltered.filter(isAvailableToSale), [genderFiltered])

  return (
    <div className="mt-2 space-y-6">
      <SegmentedControl
        label="Filtrar estadísticas por sexo"
        value={gender}
        options={GENDER_OPTIONS}
        onChange={setGender}
      />

      <section className="space-y-3">
        <h3 className="text-lg font-semibold text-gray-900">Etapas</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => setModalData({ title: 'Total', animals: genderFiltered })}
            disabled={genderFiltered.length === 0}
            className="bg-white rounded-lg shadow p-4 text-left hover:shadow-md transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:shadow ring-1 ring-blue-200"
          >
            <p className="text-xs text-gray-500 flex items-center gap-1">
              <span>
                <EmojiIcon emoji="📊" />
              </span>
              <span>Total</span>
            </p>
            <p className="text-2xl font-bold text-gray-900">{genderFiltered.length}</p>
          </button>
          {stageCards.map(({ key, label, icon, list }) => (
            <button
              type="button"
              key={key}
              onClick={() => setModalData({ title: label, animals: list })}
              disabled={list.length === 0}
              className="bg-white rounded-lg shadow p-4 text-left hover:shadow-md transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:shadow"
            >
              <p className="text-xs text-gray-500 flex items-center gap-1">
                <span>
                  <EmojiIcon emoji={icon} />
                </span>
                <span>{label}</span>
              </p>
              <p className="text-2xl font-bold text-gray-900">{list.length}</p>
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-lg font-semibold text-gray-900">Bajas</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          <button
            type="button"
            disabled={!deadAnimals.length}
            onClick={() => setModalData({ title: 'Muertos', animals: deadAnimals })}
            className="cursor-pointer rounded-lg bg-white p-4 text-left shadow hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50"
          >
            <p className="text-xs text-gray-500">Muertos</p>
            <p className="text-2xl font-bold text-gray-900">{deadAnimals.length}</p>
          </button>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-lg font-semibold text-gray-900">Edades</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          <button
            type="button"
            onClick={() => setModalData({ title: 'Total', animals: genderFiltered })}
            disabled={genderFiltered.length === 0}
            className="bg-white rounded-lg shadow p-4 text-left hover:shadow-md transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:shadow ring-1 ring-blue-200"
          >
            <p className="text-xs text-gray-500">Total</p>
            <p className="text-2xl font-bold text-gray-900">{genderFiltered.length}</p>
          </button>
          {ageGroups.map((g) => (
            <button
              type="button"
              key={g.key}
              onClick={() => setModalData({ title: g.label, animals: g.animals })}
              disabled={g.animals.length === 0}
              className="bg-white rounded-lg shadow p-4 text-left hover:shadow-md transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:shadow"
            >
              <p className="text-xs text-gray-500">{g.label}</p>
              <p className="text-2xl font-bold text-gray-900">{g.animals.length}</p>
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-lg font-semibold text-gray-900">Áreas</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {areaGroups.map((group) => (
            <button
              type="button"
              key={group.id}
              onClick={() => setModalData({ title: group.label, animals: group.animals })}
              disabled={group.animals.length === 0}
              className="min-w-0 cursor-pointer rounded-lg bg-white p-4 text-left shadow transition hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50"
            >
              <p className="break-words text-xs text-gray-500">{group.label}</p>
              <p className="text-2xl font-bold text-gray-900">{group.animals.length}</p>
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-lg font-semibold text-gray-900">Venta</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => setModalData({ title: 'Listos para venta', animals: availableToSale })}
            disabled={availableToSale.length === 0}
            className="bg-white rounded-lg shadow p-4 text-left hover:shadow-md transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:shadow ring-1 ring-yellow-200"
          >
            <p className="text-xs text-gray-500 flex items-center gap-1">
              <span>
                <EmojiIcon emoji="💲" />
              </span>
              <span>Listos para venta</span>
            </p>
            <p className="text-2xl font-bold text-gray-900">{availableToSale.length}</p>
          </button>
        </div>
      </section>

      {modalData && (
        <AnimalPrintListModal
          title={modalData.title}
          animals={modalData.animals}
          onClose={() => setModalData(null)}
        />
      )}
    </div>
  )
}

export default NumbersTab
