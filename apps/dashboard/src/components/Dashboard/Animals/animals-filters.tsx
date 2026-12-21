import { useEffect, useMemo, useRef, useState } from 'react'
import DashboardSearchBar from '@/components/Dashboard/DashboardSearchBar'
import { useAnimalCRUD } from '@/hooks/useAnimalCRUD'
import { animalIdentityMatchesSearch, animalMatchesSearch } from '@/lib/animal-search'
import { computeAnimalStage } from '@/lib/animal-utils'
import {
  Animal,
  animal_status_labels,
  animals_genders_labels,
  animals_stages_labels,
  animals_types_labels,
  breeding_animal_status_labels,
  getReproductiveStatus,
} from '@/types/animals'
import type { FarmArea } from '@/types/farm'

const labels = {
  status: 'Estado',
  type: 'Especie',
  gender: 'Género',
  stage: 'Etapa',
  breedingStatus: 'Reproducción',
  area: 'Área',
}
type FilterKey = keyof typeof labels
const keys = Object.keys(labels) as FilterKey[]
const unassigned = '__unassigned__'
export type AnimalFilters = Record<FilterKey, string[]> & { search: string }
export const initialAnimalFilters: AnimalFilters = {
  status: ['activo'],
  type: [],
  stage: [],
  gender: [],
  breedingStatus: [],
  area: [],
  search: '',
}
export const defaultStatus = (filters: AnimalFilters) =>
  filters.status.length === 1 && filters.status[0] === 'activo'

function valueFor(animal: Animal, key: FilterKey, areas: Set<string>) {
  switch (key) {
    case 'status':
      return animal.status ?? 'activo'
    case 'stage':
      return computeAnimalStage(animal)
    case 'breedingStatus':
      return animal.computedStage === 'empadre' ? 'empadre' : getReproductiveStatus(animal)
    case 'area':
      return animal.currentAreaId && areas.has(animal.currentAreaId)
        ? animal.currentAreaId
        : unassigned
    default:
      return animal[key]
  }
}

export function matchesAnimalFilters(
  animal: Animal,
  filters: AnimalFilters,
  areas: Set<string>,
  skip?: FilterKey,
) {
  return keys.every(
    (key) =>
      key === skip || !filters[key].length || filters[key].includes(valueFor(animal, key, areas)),
  )
}

export function useAnimalFilterState() {
  const [filters, setFilters] = useState<AnimalFilters>(() => {
    try {
      return { ...initialAnimalFilters, search: sessionStorage.getItem('mg_animal_search') ?? '' }
    } catch {
      return initialAnimalFilters
    }
  })
  useEffect(() => {
    try {
      if (filters.search) sessionStorage.setItem('mg_animal_search', filters.search)
      else sessionStorage.removeItem('mg_animal_search')
    } catch {}
  }, [filters.search])
  return { filters, setFilters }
}

export function useAnimalFilters(filters: AnimalFilters, farmAreas: FarmArea[] | undefined) {
  const { animals, searchExact } = useAnimalCRUD()
  const areas = useMemo(() => (farmAreas ?? []).filter((area) => area.isActive), [farmAreas])
  const areaIds = useMemo(() => new Set(areas.map((area) => area.id)), [areas])
  const [searchResults, setSearchResults] = useState<Animal[]>([])
  useEffect(() => {
    let cancelled = false
    setSearchResults([])
    const term = filters.search.trim()
    if (!term) return
    const timer = setTimeout(async () => {
      const results = await searchExact(term)
      if (!cancelled) setSearchResults(results)
    }, 400)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [filters.search, searchExact])

  // El listener de la granja ya incluye todos los estados. Una búsqueda exacta puede
  // recuperar bajas, pero también deben respetar el resto de los filtros.
  const candidates = useMemo(() => {
    if (!filters.search.trim()) return animals
    const ids = new Set(animals.map((a) => a.id))
    return [
      ...searchResults.filter(
        (a) => !ids.has(a.id) && animalIdentityMatchesSearch(a, filters.search),
      ),
      ...animals.filter((a) => animalMatchesSearch(a, filters.search)),
    ]
  }, [animals, searchResults, filters.search])
  const filteredAnimals = useMemo(
    () =>
      candidates.filter((animal) =>
        matchesAnimalFilters(
          animal,
          filters,
          areaIds,
          defaultStatus(filters) &&
            filters.search.trim() &&
            animalIdentityMatchesSearch(animal, filters.search)
            ? 'status'
            : undefined,
        ),
      ),
    [candidates, filters, areaIds],
  )
  const inactiveStatsAnimals = useMemo(
    () =>
      candidates.filter(
        (animal) =>
          (animal.status === 'muerto' || animal.status === 'perdido') &&
          matchesAnimalFilters(
            animal,
            filters,
            areaIds,
            defaultStatus(filters) ? 'status' : undefined,
          ),
      ),
    [candidates, filters, areaIds],
  )
  const activeFilterCount = keys.filter((key) =>
    key === 'status' ? !defaultStatus(filters) : filters[key].length > 0,
  ).length
  return {
    animals,
    areas,
    areaIds,
    candidates,
    filteredAnimals,
    inactiveStatsAnimals,
    activeFilterCount,
  }
}

export interface AnimalsFiltersProps {
  candidates: Animal[]
  areas: FarmArea[]
  filters: AnimalFilters
  setFilters: React.Dispatch<React.SetStateAction<AnimalFilters>>
  filteredCount: number
  activeFilterCount: number
  crossTabDuplicatesCount: number
  onShowDuplicates: () => void
  tabsTotal?: number
}

export const AnimalsFilters = ({
  candidates,
  areas,
  filters,
  setFilters,
  filteredCount,
  activeFilterCount,
  crossTabDuplicatesCount,
  onShowDuplicates,
  tabsTotal,
}: AnimalsFiltersProps) => {
  const [showFilters, setShowFilters] = useState(false)
  const [openQuickFilter, setOpenQuickFilter] = useState<FilterKey | null>(null)
  const menuOptions = useMemo(() => {
    const species = new Set([...candidates.map((a) => a.type), ...filters.type])
    return {
      status: Object.entries(animal_status_labels),
      type: Object.entries(animals_types_labels).filter(([value]) => species.has(value)),
      gender: Object.entries(animals_genders_labels),
      stage: Object.entries(animals_stages_labels),
      breedingStatus: Object.entries({ libre: 'Libre', ...breeding_animal_status_labels }),
      area: [...areas.map((a) => [a.id, a.name]), [unassigned, 'Sin área asignada']],
    }
  }, [areas, candidates, filters.type])
  // Para contar las opciones de un menú se aplican solo los demás grupos.
  const counts = useMemo(() => {
    const counts = new Map<string, number>()
    if (!openQuickFilter || !showFilters) return counts
    const ids = new Set(areas.map((a) => a.id))
    for (const animal of candidates) {
      if (!matchesAnimalFilters(animal, filters, ids, openQuickFilter)) continue
      const value = valueFor(animal, openQuickFilter, ids)
      counts.set(value, (counts.get(value) ?? 0) + 1)
      counts.set('', (counts.get('') ?? 0) + 1)
    }
    return counts
  }, [candidates, areas, filters, openQuickFilter, showFilters])
  const toggle = (key: FilterKey, value: string) =>
    setFilters((prev) => {
      const selected = prev[key]
      return {
        ...prev,
        [key]: !value
          ? []
          : selected.includes(value)
            ? selected.filter((item) => item !== value)
            : [...selected, value],
      }
    })
  const speciesSummaryIndicator =
    !filters.type.length &&
    typeof tabsTotal === 'number' &&
    (tabsTotal === filteredCount ? (
      <svg
        aria-label="Todos los animales visibles"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 16 16"
        fill="currentColor"
        className="size-3.5 text-green-500"
      >
        <path
          fillRule="evenodd"
          d="M12.416 3.376a.75.75 0 0 1 .208 1.04l-5 7.5a.75.75 0 0 1-1.154.114l-3-3a.75.75 0 1 1 1.06-1.06l2.353 2.353 4.493-6.74a.75.75 0 0 1 1.04-.207l.207.207Z"
          clipRule="evenodd"
        />
      </svg>
    ) : (
      <span className="text-amber-500 font-medium" aria-label={`${tabsTotal} de ${filteredCount}`}>
        {tabsTotal}/{filteredCount}
      </span>
    ))
  const quickFiltersRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!openQuickFilter) return

    const handlePointerDown = (event: PointerEvent) => {
      if (!quickFiltersRef.current?.contains(event.target as Node)) {
        setOpenQuickFilter(null)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [openQuickFilter])

  return (
    <DashboardSearchBar
      placeholder="Buscar animal"
      label="Buscar animal por número, nombre o notas"
      value={filters.search}
      onChange={(search) => setFilters((prev) => ({ ...prev, search }))}
      className="bg-white rounded-lg shadow mb-4 [&_input::-webkit-search-cancel-button]:hidden sm:[&>div:first-child]:px-4 sm:[&>div:first-child]:py-3"
      filters={
        showFilters && (
          <div className="animal-filter-options px-4 py-2 border-t border-gray-100 flex items-center justify-between gap-2 flex-wrap">
            <div
              ref={quickFiltersRef}
              className="flex min-w-0 w-full items-center gap-1.5 flex-wrap"
            >
              {keys.map((key) => {
                const selected = filters[key]
                const open = openQuickFilter === key
                const active = key === 'status' ? !defaultStatus(filters) : selected.length > 0
                const allLabel = key === 'stage' || key === 'area' ? 'Todas' : 'Todos'
                return (
                  <div
                    key={key}
                    className="animal-filter-group relative min-w-0 max-w-full"
                    onKeyDown={(event) => {
                      if (open && event.key === 'Escape') {
                        setOpenQuickFilter(null)
                        event.currentTarget.querySelector('button')?.focus()
                      }
                    }}
                  >
                    <button
                      type="button"
                      aria-haspopup="menu"
                      aria-expanded={open}
                      className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium aria-expanded:ring-2 aria-expanded:ring-green-700 aria-expanded:ring-offset-1 ${active ? 'border-green-700 bg-green-700 text-white' : 'border-slate-200 bg-slate-50 text-slate-700'}`}
                      onClick={() => setOpenQuickFilter(open ? null : key)}
                    >
                      {labels[key]}
                      {active && (
                        <span className="rounded-full bg-white/20 px-1.5 tabular-nums">
                          {selected.length || 'Todos'}
                        </span>
                      )}
                      {key === 'type' && !active && (
                        <>
                          {(tabsTotal === undefined || tabsTotal === filteredCount) && (
                            <span className="tabular-nums">{filteredCount}</span>
                          )}
                          {speciesSummaryIndicator}
                        </>
                      )}
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 16 16"
                        className={`size-3.5 ${open ? 'rotate-180' : ''}`}
                        stroke="currentColor"
                        fill="none"
                        strokeWidth="1.6"
                      >
                        <path d="m3 6 5 5 5-5" />
                      </svg>
                    </button>
                    {open && (
                      <div
                        role="menu"
                        aria-label={`Filtrar por ${labels[key].toLowerCase()}`}
                        className={`absolute ${key === 'area' || key === 'breedingStatus' ? 'right-0' : 'left-0'} top-full z-30 mt-1 w-56 max-w-full min-w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg sm:max-w-none sm:min-w-52 sm:max-h-80`}
                      >
                        {[['', allLabel], ...menuOptions[key]].map(([value, label]) => {
                          const checked = value ? selected.includes(value) : selected.length === 0
                          return (
                            <button
                              key={value}
                              type="button"
                              role="menuitemcheckbox"
                              aria-checked={checked}
                              onClick={() => toggle(key, value)}
                              className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-green-600 ${checked ? 'bg-green-50 font-medium text-green-900' : 'text-slate-700'}`}
                            >
                              <span
                                aria-hidden="true"
                                className="w-4 shrink-0 text-center text-green-700"
                              >
                                {checked ? '✓' : ''}
                              </span>
                              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                                {label}
                              </span>
                              <span className="text-xs tabular-nums text-slate-500">
                                {counts.get(value) ?? 0}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
              {crossTabDuplicatesCount > 0 && (
                <button
                  type="button"
                  aria-label={`${crossTabDuplicatesCount} animales aparecen en más de una condición compatible. Ver condiciones`}
                  title={`${crossTabDuplicatesCount} animales aparecen en más de una condición compatible`}
                  onClick={onShowDuplicates}
                  className="inline-flex min-h-8 min-w-8 items-center justify-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 text-blue-700 transition-colors hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    className="size-4"
                  >
                    <path
                      fillRule="evenodd"
                      d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM9.25 8.25A.75.75 0 0 1 10 7.5h.01a.75.75 0 0 1 .75.75v5a.75.75 0 0 1-1.5 0v-5ZM10 5.25a.875.875 0 1 0 0 1.75.875.875 0 0 0 0-1.75Z"
                      clipRule="evenodd"
                    />
                  </svg>
                  <span className="text-xs font-semibold">{crossTabDuplicatesCount}</span>
                </button>
              )}
            </div>
          </div>
        )
      }
    >
      {/* Botón limpiar filtros */}
      {(activeFilterCount > 0 || filters.search) && (
        <button
          type="button"
          onClick={() => {
            setFilters(initialAnimalFilters)
            setOpenQuickFilter(null)
          }}
          className="relative p-2 rounded-lg border border-red-300 bg-red-50 hover:bg-red-100 transition-colors cursor-pointer text-white "
          title="Borrar filtros"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 20 20"
            fill="currentColor"
            className="w-5 h-5 text-red-500"
          >
            <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
          </svg>
          <span className="absolute -top-1.5 -right-1.5 bg-rose-400 text-white text-[12px] min-w-4 h-4 rounded-full flex items-center justify-center px-1 font-extrabold ">
            {filteredCount}
          </span>
        </button>
      )}
      <button
        type="button"
        aria-label="Filtros"
        title="Filtros"
        aria-expanded={showFilters}
        onClick={() => {
          setShowFilters((current) => !current)
          setOpenQuickFilter(null)
        }}
        className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2 ${showFilters || activeFilterCount > 0 ? 'border-green-500 bg-green-50 text-green-700' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
          <path d="M3 4h18v3l-7 7v5l-4 2v-7L3 7V4Z" />
        </svg>
        {activeFilterCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-green-700 px-1 text-[10px] font-bold text-white">
            {activeFilterCount}
          </span>
        )}
      </button>
    </DashboardSearchBar>
  )
}
