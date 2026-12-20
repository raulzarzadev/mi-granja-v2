'use client'

import React, { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import AnimalFamilyTree from '@/components/AnimalFamilyTree'
import AnimalPhotos from '@/components/AnimalPhotos'
import AnimalRecordsSection from '@/components/AnimalRecordsSection'
import { EmojiIcon } from '@/components/Icon/emoji-icons'
import Tabs from '@/components/Tabs'
import { RootState } from '@/features/store'
import { useAnimalCRUD } from '@/hooks/useAnimalCRUD'
import { animalDeathReasonLabels } from '@/lib/animal-discharge'
import {
  animal_stage_next_steps,
  animalAge,
  computeAnimalStage,
  findAnimalByRef,
  getLastWeight,
} from '@/lib/animal-utils'
import { formatDate, fromNow, toDate } from '@/lib/dates'
import {
  Animal,
  animal_gender_config,
  animal_icon,
  animal_stage_config,
  animal_stage_descriptions,
  animal_status_colors,
  animal_status_labels,
  animals_types_labels,
} from '@/types/animals'
import Button from './buttons/Button'
import ButtonConfirm from './buttons/ButtonConfirm'
import { AnimalInbreeding } from './InbreedingIndex'
import { Modal } from './Modal'
import ModalAnimalDischarge from './ModalAnimalDischarge'
import ModalChangeStage from './ModalChangeStage'
import ModalEditAnimal from './ModalEditAnimal'

interface AnimalDetailViewProps {
  animal: Animal
  onDeleted?: () => void
}

/**
 * Vista detallada de un animal individual
 */
const AnimalDetailView: React.FC<AnimalDetailViewProps> = ({ animal: animalProp, onDeleted }) => {
  const { animals: allAnimals, remove, assignArea } = useAnimalCRUD()
  const animal = allAnimals.find((a) => a.id === animalProp.id) ?? animalProp
  const [actionsOpen, setActionsOpen] = useState(false)
  const headerRef = useRef<HTMLElement>(null)
  const actionsRef = useRef<HTMLDivElement>(null)
  const actionsTriggerRef = useRef<HTMLButtonElement>(null)
  const actionsId = useId()
  useEffect(() => {
    if (!actionsOpen) return
    const outside = (event: PointerEvent) => {
      if (!actionsRef.current?.contains(event.target as Node)) setActionsOpen(false)
    }
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        setActionsOpen(false)
        actionsTriggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', handleEscape, true)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', handleEscape, true)
    }
  }, [actionsOpen])
  const [changeStageOpen, setChangeStageOpen] = useState(false)
  const [failedBreedingsOpen, setFailedBreedingsOpen] = useState(false)
  const [isUpdatingArea, setIsUpdatingArea] = useState(false)
  const [areaError, setAreaError] = useState<string | null>(null)

  const breedings = useSelector((state: RootState) => state.breeding.breedingRecords)
  const currentFarm = useSelector((state: RootState) => state.farm.currentFarm)
  const lastWeight = getLastWeight(animal)
  const effectiveStage = animal.computedStage ?? computeAnimalStage(animal)
  const stage = animal_stage_config[effectiveStage]
  const stageDesc =
    effectiveStage === animal.stage ? animal_stage_descriptions[animal.stage] : undefined
  const speciesInfo = stageDesc?.speciesInfo?.[animal.type]
  const nextSteps = animal_stage_next_steps[effectiveStage]?.({
    animal,
    breedings,
    animals: allAnimals,
  })
  const effectiveStatus = animal.status ?? 'activo'
  const activeAreas = (currentFarm?.areas || []).filter((area) => area.isActive)
  const currentArea = activeAreas.find((area) => area.id === animal.currentAreaId) || null
  const failedBreedings = useMemo(() => {
    if (animal.gender !== 'hembra') return []

    return breedings
      .flatMap((record) => {
        const info = record.femaleBreedingInfo?.find((item) => item.femaleId === animal.id)
        if (!info) return []

        const isFailed =
          info.outcome === 'open' ||
          (record.status === 'finished' && !info.pregnancyConfirmedDate && !info.actualBirthDate)
        return isFailed ? [{ info, record }] : []
      })
      .sort((a, b) => {
        const aTime = a.record.breedingDate ? toDate(a.record.breedingDate).getTime() : 0
        const bTime = b.record.breedingDate ? toDate(b.record.breedingDate).getTime() : 0
        return bTime - aTime
      })
  }, [animal.gender, animal.id, breedings])

  const handleAreaChange = async (areaId: string) => {
    const nextAreaId = areaId || null
    if ((animal.currentAreaId ?? null) === nextAreaId) return

    setAreaError(null)
    setIsUpdatingArea(true)
    try {
      await assignArea(animal.id, nextAreaId)
    } catch (error) {
      console.error('Error updating animal area:', error)
      setAreaError('No se pudo actualizar el área. Intenta de nuevo.')
    } finally {
      setIsUpdatingArea(false)
    }
  }

  /** Computes age label with optional end-date context for dead/sold animals */
  const getAgeLabel = (): React.ReactNode => {
    if (animal.status === 'muerto' && animal.statusAt) {
      return (
        <>
          {animalAge(animal, { format: 'long', endDate: toDate(animal.statusAt as any) })}
          <span className="ml-1 text-xs text-slate-500">(al morir)</span>
        </>
      )
    }
    if (animal.status === 'vendido' && animal.statusAt) {
      return (
        <>
          {animalAge(animal, { format: 'long', endDate: toDate(animal.statusAt as any) })}
          <span className="ml-1 text-xs text-slate-500">(al vender)</span>
        </>
      )
    }
    return animalAge(animal, { format: 'long' })
  }

  const tabs = [
    {
      label: 'Información',
      content: (
        <div className="space-y-4 py-4">
          <section aria-label="Datos del animal">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
              <InfoCell label="Edad" value={getAgeLabel()} />
              <InfoCell
                label="Último peso"
                value={
                  lastWeight ? (
                    <>
                      {lastWeight.kg.toFixed(1)} kg
                      <span className="ml-1 text-xs text-slate-500">
                        ({fromNow(lastWeight.date)})
                      </span>
                    </>
                  ) : (
                    <span className="font-normal text-slate-500">Sin registro</span>
                  )
                }
              />
              {animal.birthDate && (
                <InfoCell label="Nacimiento" value={formatDate(animal.birthDate)} />
              )}
              {animal.breed && <InfoCell label="Raza" value={animal.breed} />}
              {animal.birthedAt && (
                <InfoCell label="Último parto" value={formatDate(animal.birthedAt)} />
              )}
              {animal.pregnantAt && (
                <InfoCell label="Gestación confirmada" value={formatDate(animal.pregnantAt)} />
              )}
              {animal.gender === 'macho' && animal.isBreedingMale && (
                <InfoCell label="Función" value="Semental" />
              )}
              {animal.batch && <InfoCell label="Lote" value={animal.batch} />}
            </dl>

            {/* Ubicación física */}
            <div className="mt-4 border-t border-slate-100 pt-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <label
                  htmlFor={`animal-area-${animal.id}`}
                  className="flex items-center gap-2 text-sm font-semibold text-slate-700"
                >
                  <span aria-hidden="true">
                    <EmojiIcon emoji="📍" />
                  </span>
                  Ubicación
                  {isUpdatingArea && (
                    <span aria-live="polite" className="font-normal text-slate-500">
                      Guardando…
                    </span>
                  )}
                </label>
                <div className="w-full sm:max-w-xs">
                  <div className="relative">
                    <select
                      id={`animal-area-${animal.id}`}
                      value={currentArea?.id || ''}
                      onChange={(event) => handleAreaChange(event.target.value)}
                      disabled={isUpdatingArea}
                      className="h-11 w-full appearance-none rounded-xl border border-slate-300 bg-white pl-3 pr-9 py-2 text-base text-slate-900 outline-none transition focus:border-green-600 focus:ring-2 focus:ring-green-200 disabled:cursor-wait disabled:bg-slate-100"
                    >
                      <option value="">Sin área asignada</option>
                      {activeAreas.map((area) => (
                        <option key={area.id} value={area.id}>
                          {area.name}
                        </option>
                      ))}
                    </select>
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 20 20"
                      className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-slate-500"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    >
                      <path d="m5 8 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                  {animal.currentAreaAssignedAt && currentArea ? (
                    <p className="mt-1 text-xs text-slate-500">
                      Asignado desde {formatDate(animal.currentAreaAssignedAt)}
                    </p>
                  ) : null}
                </div>
              </div>
              {areaError ? (
                <p role="alert" className="mt-2 text-sm text-red-700">
                  {areaError}
                </p>
              ) : null}
            </div>
          </section>

          {failedBreedings.length > 0 && (
            <button
              type="button"
              onClick={() => setFailedBreedingsOpen(true)}
              className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 py-2 text-left text-sm font-medium text-amber-950"
            >
              Empadres fallidos ({failedBreedings.length})
              <span className="text-xs font-semibold underline underline-offset-2">
                Ver detalles
              </span>
            </button>
          )}

          {/* Estado adicional — vendido */}
          {effectiveStatus === 'vendido' && animal.soldInfo && (
            <section
              aria-labelledby="venta-heading"
              className="rounded-lg border border-yellow-200 bg-yellow-50 px-4 py-3 space-y-2"
            >
              <h3
                id="venta-heading"
                className="text-xs font-semibold uppercase tracking-wider text-yellow-700"
              >
                Información de venta
              </h3>
              <div className="grid grid-cols-1 gap-x-4 gap-y-2 min-[420px]:grid-cols-2 sm:grid-cols-3">
                <InfoCell label="Fecha" value={formatDate(animal.soldInfo.date)} muted />
                {animal.soldInfo.buyer && (
                  <InfoCell label="Comprador" value={animal.soldInfo.buyer} muted />
                )}
                {animal.soldInfo.price != null && (
                  <InfoCell
                    label="Precio"
                    value={`$${(animal.soldInfo.price / 100).toFixed(2)}`}
                    muted
                  />
                )}
                {animal.soldInfo.weight != null && (
                  <InfoCell
                    label="Peso al vender"
                    value={`${(animal.soldInfo.weight / 1000).toFixed(1)} kg`}
                    muted
                  />
                )}
              </div>
            </section>
          )}

          {effectiveStatus === 'muerto' && (
            <section className="space-y-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-red-800">
                Información de la baja
              </h3>
              <div className="grid grid-cols-1 gap-x-4 gap-y-2 min-[420px]:grid-cols-2">
                <InfoCell
                  label="Fecha"
                  value={formatDate(animal.deathInfo?.date ?? animal.statusAt)}
                  muted
                />
                {animal.deathInfo?.reason ? (
                  <InfoCell
                    label="Causa"
                    value={animalDeathReasonLabels[animal.deathInfo.reason]}
                    muted
                  />
                ) : null}
              </div>
              {(animal.deathInfo?.description || animal.statusNotes) && (
                <p className="whitespace-pre-line text-sm leading-5 text-red-900">
                  {animal.deathInfo?.description ?? animal.statusNotes}
                </p>
              )}
            </section>
          )}

          {/* Estado adicional — perdido */}
          {effectiveStatus === 'perdido' && animal.lostInfo && (
            <section
              aria-labelledby="perdido-heading"
              className="rounded-lg border border-orange-200 bg-orange-50 px-4 py-3 space-y-2"
            >
              <h3
                id="perdido-heading"
                className="text-xs font-semibold uppercase tracking-wider text-orange-700"
              >
                Información de extravío
              </h3>
              <div className="grid grid-cols-1 gap-x-4 gap-y-2 min-[420px]:grid-cols-2">
                <InfoCell label="Perdido el" value={formatDate(animal.lostInfo.lostAt)} muted />
                {animal.lostInfo.foundAt && (
                  <InfoCell
                    label="Encontrado el"
                    value={formatDate(animal.lostInfo.foundAt)}
                    muted
                  />
                )}
              </div>
            </section>
          )}

          {/* Estado adicional — destetado */}
          {animal.isWeaned && animal.weanedAt && (
            <section
              aria-labelledby="destete-heading"
              className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 space-y-2"
            >
              <h3
                id="destete-heading"
                className="text-xs font-semibold uppercase tracking-wider text-teal-700"
              >
                Destete
              </h3>
              <div className="grid grid-cols-1 gap-x-4 gap-y-2 min-[420px]:grid-cols-2">
                <InfoCell label="Fecha de destete" value={formatDate(animal.weanedAt)} muted />
                {animal.weaningDestination && (
                  <InfoCell
                    label="Destino"
                    value={animal.weaningDestination === 'engorda' ? 'Engorda' : 'Reproductor'}
                    muted
                  />
                )}
              </div>
            </section>
          )}

          {animal.notes && (
            <section className="border-t border-slate-100 pt-3">
              <h3 className="text-sm font-semibold text-slate-900">Notas</h3>
              <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                {animal.notes}
              </p>
            </section>
          )}
          {effectiveStatus === 'activo' && (stageDesc || !!nextSteps?.length) && (
            <details className="rounded-xl bg-green-50 px-3 text-sm text-green-950">
              <summary className="cursor-pointer py-3 font-semibold">
                Guía de la etapa · {stage.label}
              </summary>
              <div className="space-y-2 pb-3 leading-5">
                {stageDesc && <p>{stageDesc.description}</p>}
                {speciesInfo && <p className="text-xs">{speciesInfo}</p>}
                {!!nextSteps?.length && (
                  <ul className="list-disc space-y-1 pl-4">
                    {nextSteps.map((step) => (
                      <li key={step.text}>
                        {step.text}
                        {step.detail && (
                          <span className="block text-xs text-green-800">{step.detail}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </details>
          )}
          <details className="border-t border-slate-100 text-sm text-slate-600">
            <summary className="cursor-pointer py-3 font-medium">Datos de registro</summary>
            <dl className="grid grid-cols-2 gap-3">
              <InfoCell label="Registrado" value={formatDate(animal.createdAt)} />
              <InfoCell label="Actualizado" value={formatDate(animal.updatedAt)} />
              <div className="col-span-full">
                <InfoCell
                  label="ID"
                  value={<span className="select-all font-mono text-xs">{animal.id}</span>}
                />
              </div>
            </dl>
          </details>
        </div>
      ),
    },
    {
      label: 'Genética',
      content: (
        <div className="py-4">
          <AnimalFamilyTree
            animal={animal}
            allAnimals={allAnimals}
            breedings={breedings}
            onCurrentAnimal={() => {
              headerRef.current?.focus({ preventScroll: true })
              headerRef.current?.scrollIntoView({ block: 'start' })
            }}
          />
          <AnimalInbreeding
            mother={findAnimalByRef(allAnimals, animal.motherId) ?? null}
            father={findAnimalByRef(allAnimals, animal.fatherId) ?? null}
            animals={allAnimals}
            atBirth={animal.inbreedingPercentAtBirth}
          />
        </div>
      ),
    },
    {
      label: 'Registros',
      content: (
        <div className="pt-4">
          <AnimalRecordsSection animal={animal} />
        </div>
      ),
    },
  ]

  return (
    <div className="w-full min-w-0 bg-white px-4 [overflow-wrap:anywhere] sm:px-5">
      {/* Header */}
      <header ref={headerRef} tabIndex={-1} className="pb-4 outline-none">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-950">
              <span aria-hidden="true" className="shrink-0 text-green-800">
                <EmojiIcon emoji={animal_icon[animal.type]} />
              </span>
              <span>
                {animal.animalNumber}
                {animal.name && (
                  <span className="ml-2 text-lg font-medium text-slate-600">{animal.name}</span>
                )}
              </span>
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {animals_types_labels[animal.type]} · {animal_gender_config[animal.gender].label}
            </p>
          </div>
          <AnimalPhotos animal={animal} />
          <div
            ref={actionsRef}
            className="relative shrink-0"
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node)) setActionsOpen(false)
            }}
          >
            <button
              ref={actionsTriggerRef}
              type="button"
              aria-label="Acciones del animal"
              aria-expanded={actionsOpen}
              aria-controls={actionsOpen ? actionsId : undefined}
              onClick={() => setActionsOpen((value) => !value)}
              className="flex h-11 w-11 items-center justify-center rounded-full text-slate-600 hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">
                <circle cx="12" cy="5" r="2" />
                <circle cx="12" cy="12" r="2" />
                <circle cx="12" cy="19" r="2" />
              </svg>
            </button>
            <div
              id={actionsId}
              role="group"
              aria-label="Acciones del animal"
              className={`${actionsOpen ? 'flex' : 'hidden'} absolute right-0 top-full z-30 mt-1 w-56 max-w-[calc(100vw-2rem)] flex-col gap-1 rounded-xl border border-slate-200 bg-white p-2 shadow-xl [&>button]:!min-h-11 [&>button]:!w-full [&>button]:!justify-start [&>button]:!border-0 [&>button]:!bg-transparent [&>button]:!shadow-none [&>button:hover]:!bg-slate-50`}
              onClick={(event) => {
                if (
                  event.currentTarget.contains(event.target as Node) &&
                  (event.target as HTMLElement).closest('button')
                )
                  setActionsOpen(false)
              }}
            >
              <Button
                size="sm"
                variant="outline"
                color="primary"
                className="col-span-2 min-h-11 w-full whitespace-nowrap sm:w-auto sm:flex-none"
                onClick={() => setChangeStageOpen(true)}
              >
                <EmojiIcon emoji="⇄" /> Cambiar etapa
              </Button>
              <ModalEditAnimal animal={animal} triggerClassName="!text-blue-700" />
              {effectiveStatus === 'activo' ? (
                <ModalAnimalDischarge animal={animal} triggerClassName="sm:flex-none" />
              ) : null}
              <ButtonConfirm
                openLabel="Eliminar"
                confirmLabel="Eliminar"
                confirmText={`¿Eliminar animal ${animal.animalNumber}? Esta acción no se puede deshacer.`}
                openProps={{
                  size: 'sm',
                  color: 'error',
                  variant: 'ghost',
                  icon: 'delete',
                  className: 'min-h-11 w-full whitespace-nowrap sm:w-auto',
                }}
                confirmProps={{ color: 'error' }}
                onConfirm={async () => {
                  await remove(animal.id)
                  onDeleted?.()
                }}
              />
            </div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 ${stage.color}`}
          >
            <EmojiIcon emoji={stage.icon} />
            {stage.label}
          </span>
          <span className={`rounded-full px-2.5 py-1 ${animal_status_colors[effectiveStatus]}`}>
            {animal_status_labels[effectiveStatus]}
          </span>
        </div>
      </header>

      {/* Tabs */}
      <div>
        <Tabs tabs={tabs} tabsId={`animal-detail-${animal.id}`} compact hideScrollbar />
      </div>

      <ModalChangeStage
        isOpen={changeStageOpen}
        onClose={() => setChangeStageOpen(false)}
        animals={[animal]}
        allAnimals={allAnimals}
      />

      <Modal
        isOpen={failedBreedingsOpen}
        onClose={() => setFailedBreedingsOpen(false)}
        title={`Empadres fallidos · ${animal.animalNumber}`}
        size="md"
        contentClassName="max-h-[min(70vh,38rem)]"
      >
        <div className="space-y-3">
          <p className="text-sm leading-5 text-slate-600">
            Ciclos terminados sin gestación confirmada para esta hembra.
          </p>
          <ol className="space-y-2" aria-label="Empadres sin gestación confirmada">
            {failedBreedings.map(({ record }) => {
              const male = allAnimals.find((candidate) => candidate.id === record.maleId)
              return (
                <li
                  key={record.id}
                  className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <span className="font-semibold text-slate-900">
                      {record.breedingId || record.id.slice(0, 8)}
                    </span>
                    <span className="text-xs font-medium uppercase tracking-wide text-amber-800">
                      Sin gestación
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
                    <span>
                      Fecha:{' '}
                      {record.breedingDate ? formatDate(record.breedingDate) : 'No disponible'}
                    </span>
                    {male && <span>Macho: {male.animalNumber}</span>}
                  </div>
                </li>
              )
            })}
          </ol>
        </div>
      </Modal>
    </div>
  )
}

/** Small two-line info cell: label on top, value below */
interface InfoCellProps {
  label: string
  value: React.ReactNode
  /** Use slightly muted text styling for secondary cards */
  muted?: boolean
}

const InfoCell = ({ label, value, muted }: InfoCellProps) => (
  <div className="min-w-0">
    <dt className="text-xs text-slate-500 mb-0.5">{label}</dt>
    <dd className={`text-sm font-semibold ${muted ? 'text-gray-700' : 'text-gray-900'}`}>
      {value}
    </dd>
  </div>
)

export default AnimalDetailView
