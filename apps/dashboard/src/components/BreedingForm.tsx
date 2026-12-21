'use client'

import { toDate } from 'date-fns'
import React, { useEffect, useMemo, useState } from 'react'
import { Controller, useWatch } from 'react-hook-form'
import { useSelector } from 'react-redux'
import { z } from 'zod'
import { EmojiIcon } from '@/components/Icon/emoji-icons'
import ModalAnimalListReader from '@/components/ModalAnimalListReader'
import type { RootState } from '@/features/store'
import { useAnimalCRUD } from '@/hooks/useAnimalCRUD'
import { useBreedingCRUD } from '@/hooks/useBreedingCRUD'
import { useZodForm } from '@/hooks/useZodForm'
import { ANIMAL_LIST_READER_ENABLED } from '@/lib/animal-list-feature'
import { animalAge } from '@/lib/animal-utils'
import { calculateExpectedBirthDate } from '@/lib/animalBreedingConfig'
import { breedingSelection } from '@/lib/breeding-selection'
import { breedingWarnings } from '@/lib/breeding-warnings'
import { estimateOffspringInbreeding } from '@/lib/inbreeding'
import { Animal, animal_icon, animal_stage_config, animals_types_labels } from '@/types/animals'
import { BreedingRecord, generateBreedingId } from '@/types/breedings'
import ButtonClose from './buttons/ButtonClose'
import { DatePickerButtons } from './buttons/date-picker-buttons'
import { Form } from './forms/Form'
import { TextField } from './forms/TextField'
import { InbreedingIndex } from './InbreedingIndex'
import InputSelectAnimals from './inputs/InputSelectAnimals'

interface BreedingFormProps {
  animals: Animal[]
  onSubmit: (
    data: Omit<BreedingRecord, 'id' | 'farmerId' | 'createdAt' | 'updatedAt'>,
  ) => Promise<void>
  onCancel: () => void
  isLoading?: boolean
  initialData?: BreedingRecord
  /** Animales preseleccionados desde un flujo de registro rápido. */
  initialAnimalIds?: string[]
  /** Clave local para conservar el formulario si el usuario cierra el modal. */
  draftStorageKey?: string
}

/** Convert a YYYY-MM-DD string to local Date (no timezone shift) */
function parseLocalDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** Format a Date-like value to YYYY-MM-DD */
function toDateStr(v: unknown): string {
  if (!v) return ''
  const d = toDate(v as Date)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const femaleBreedingInfoSchema = z.object({
  femaleId: z.string().min(1, 'Selecciona una hembra válida'),
  pregnancyConfirmedDate: z.string().nullable().optional(),
  expectedBirthDate: z.string().nullable().optional(),
  actualBirthDate: z.string().nullable().optional(),
  offspring: z.array(z.string()).default([]),
})

const schema = z.object({
  breedingId: z.string().trim().min(1, 'El ID de empadre es requerido'),
  breedingDate: z.string().min(1, 'La fecha de empadre es obligatoria'),
  maleId: z.string().trim().min(1, 'Selecciona un macho reproductor'),
  femaleIds: z.array(z.string().min(1)).min(1, 'Selecciona al menos una hembra'),
  femaleBreedingInfo: z.array(femaleBreedingInfoSchema).default([]),
  notes: z.string().optional(),
})

type FormSchema = z.infer<typeof schema>
type FemaleBreedingInfoForm = FormSchema['femaleBreedingInfo'][number]

/**
 * Formulario para registrar empadres/reproducciones
 * Solo el formulario sin modal wrapper
 */
const BreedingForm: React.FC<BreedingFormProps> = ({
  animals,
  onSubmit,
  onCancel,
  isLoading = false,
  initialData,
  initialAnimalIds = [],
  draftStorageKey,
}) => {
  const { remove } = useAnimalCRUD()
  const { breedingRecords } = useBreedingCRUD()
  const { currentFarm } = useSelector((state: RootState) => state.farm)

  const defaultValues = useMemo<FormSchema>(() => {
    const normalizedFemaleInfo: FormSchema['femaleBreedingInfo'] =
      initialData?.femaleBreedingInfo?.map<FemaleBreedingInfoForm>((info) => ({
        femaleId: info.femaleId,
        pregnancyConfirmedDate: info.pregnancyConfirmedDate
          ? toDateStr(info.pregnancyConfirmedDate)
          : null,
        expectedBirthDate: info.expectedBirthDate ? toDateStr(info.expectedBirthDate) : null,
        actualBirthDate: info.actualBirthDate ? toDateStr(info.actualBirthDate) : null,
        offspring: info.offspring ?? [],
      })) ??
      animals
        .filter((animal) => initialAnimalIds.includes(animal.id) && animal.gender === 'hembra')
        .map<FemaleBreedingInfoForm>((animal) => ({
          femaleId: animal.id,
          pregnancyConfirmedDate: null,
          expectedBirthDate: null,
          actualBirthDate: null,
          offspring: [],
        }))

    const presetMale = animals.find(
      (animal) =>
        initialAnimalIds.includes(animal.id) &&
        animal.gender === 'macho' &&
        (animal.computedStage ?? animal.stage) === 'reproductor',
    )

    const defaultBreedingDate = initialData?.breedingDate
      ? toDateStr(initialData.breedingDate)
      : toDateStr(new Date())

    return {
      breedingId:
        initialData?.breedingId ??
        generateBreedingId(parseLocalDate(defaultBreedingDate), breedingRecords),
      breedingDate: defaultBreedingDate,
      maleId: initialData?.maleId ?? presetMale?.id ?? '',
      femaleIds: normalizedFemaleInfo.map((info) => info.femaleId),
      femaleBreedingInfo: normalizedFemaleInfo,
      notes: initialData?.notes ?? '',
    }
  }, [animals, breedingRecords, initialAnimalIds, initialData])

  const form = useZodForm({
    schema,
    defaultValues,
    mode: 'onBlur',
  })
  const watchedValues = useWatch({ control: form.control })
  const [draftLoaded, setDraftLoaded] = useState(!draftStorageKey)

  useEffect(() => {
    if (!draftStorageKey || typeof window === 'undefined') return

    try {
      const rawDraft = window.localStorage.getItem(draftStorageKey)
      if (rawDraft) {
        const draft = JSON.parse(rawDraft) as Partial<FormSchema>
        form.reset({
          ...form.getValues(),
          ...draft,
          femaleIds: draft.femaleIds ?? form.getValues('femaleIds'),
          femaleBreedingInfo: draft.femaleBreedingInfo ?? form.getValues('femaleBreedingInfo'),
        })
      }
    } catch (error) {
      console.warn('No se pudo leer el borrador del empadre', error)
    } finally {
      setDraftLoaded(true)
    }
  }, [draftStorageKey, form])

  useEffect(() => {
    if (!draftStorageKey || !draftLoaded || typeof window === 'undefined') return

    try {
      window.localStorage.setItem(draftStorageKey, JSON.stringify(watchedValues))
    } catch (error) {
      console.warn('No se pudo guardar el borrador del empadre', error)
    }
  }, [draftLoaded, draftStorageKey, watchedValues])

  const femaleIds = form.watch('femaleIds') ?? []
  const femaleBreedingInfo = form.watch('femaleBreedingInfo') ?? []
  const breedingDate = form.watch('breedingDate')
  const maleId = form.watch('maleId')

  useEffect(() => {
    if (initialData || !breedingDate || form.getFieldState('breedingId').isDirty) return

    const nextBreedingId = generateBreedingId(parseLocalDate(breedingDate), breedingRecords)
    if (form.getValues('breedingId') !== nextBreedingId) {
      form.setValue('breedingId', nextBreedingId, { shouldDirty: false })
    }
  }, [breedingDate, breedingRecords, form, initialData])

  const selectedMale = useMemo(() => {
    return animals.find((animal) => animal.id === maleId) ?? null
  }, [animals, maleId])

  const [onlyAvailable, setOnlyAvailable] = useState(true)
  const [isAnimalListReaderOpen, setIsAnimalListReaderOpen] = useState(false)

  // IDs de hembras en empadres activos (gestantes o pendientes de parto)
  const busyFemaleIds = useMemo(() => {
    const ids = new Set<string>()
    for (const r of breedingRecords) {
      if (r.status === 'finished') continue
      if (r.id === initialData?.id) continue // excluir el empadre actual en edición
      for (const fi of r.femaleBreedingInfo) {
        if (!fi.actualBirthDate) ids.add(fi.femaleId) // sin parto = ocupada
      }
    }
    return ids
  }, [breedingRecords, initialData?.id])

  const { species, mixedSpecies, males, females } = useMemo(
    () => breedingSelection(animals, femaleIds, selectedMale),
    [animals, femaleIds, selectedMale],
  )
  const filteredFemales = useMemo(() => {
    return females.filter((animal) => {
      if (onlyAvailable) {
        if (animal.pregnantAt || animal.birthedAt) return false
        if (busyFemaleIds.has(animal.id)) return false
      }
      return true
    })
  }, [females, onlyAvailable, busyFemaleIds])

  useEffect(() => {
    const currentInfos = form.getValues('femaleBreedingInfo') ?? []
    const infoMap = new Map(currentInfos.map((info) => [info.femaleId, info]))
    const nextInfos = femaleIds.map((id) => {
      const existing = infoMap.get(id)
      if (existing) {
        return existing
      }

      return {
        femaleId: id,
        pregnancyConfirmedDate: null,
        expectedBirthDate: null,
        actualBirthDate: null,
        offspring: [],
      }
    })

    const changed =
      nextInfos.length !== currentInfos.length ||
      nextInfos.some((info, index) => info !== currentInfos[index])

    if (changed) {
      form.setValue('femaleBreedingInfo', nextInfos, { shouldDirty: true })
    }
  }, [femaleIds, form])

  const getFemaleBreedingId = React.useCallback(
    (femaleId: string): string | null => {
      const record = breedingRecords.find((r) =>
        r.femaleBreedingInfo?.some((info) => info.femaleId === femaleId),
      )
      return record?.breedingId ?? null
    },
    [breedingRecords],
  )

  const availableFemaleIds = useMemo(
    () => new Set(filteredFemales.map((female) => female.id)),
    [filteredFemales],
  )
  const femaleInfoById = useMemo(
    () => new Map(femaleBreedingInfo.map((info) => [info.femaleId, info])),
    [femaleBreedingInfo],
  )
  const selectedFemales = useMemo(() => {
    return femaleBreedingInfo
      .map((info) => animals.find((animal) => animal.id === info.femaleId) || null)
      .filter((animal): animal is Animal => Boolean(animal))
  }, [animals, femaleBreedingInfo])

  const inbreedingByFemaleId = useMemo(() => {
    const estimates = new Map<string, ReturnType<typeof estimateOffspringInbreeding>>()
    if (!selectedMale) return estimates

    for (const female of selectedFemales) {
      estimates.set(female.id, estimateOffspringInbreeding(female, selectedMale, animals))
    }
    return estimates
  }, [animals, selectedFemales, selectedMale])

  const femalesInOtherBreeding = useMemo(() => {
    return selectedFemales.filter((animal) => {
      const brId = getFemaleBreedingId(animal.id)
      if (!brId) {
        return false
      }
      if (initialData && brId === initialData.breedingId) {
        return false
      }
      return true
    })
  }, [getFemaleBreedingId, initialData, selectedFemales])

  const validateBreedingId = (breedingId: string): string | null => {
    if (!breedingId.trim()) {
      return 'El ID de empadre es requerido'
    }

    const isDuplicate = breedingRecords.some(
      (record) => record.breedingId === breedingId.trim() && record.id !== initialData?.id,
    )

    if (isDuplicate) {
      return `Ya existe un empadre con el ID "${breedingId.trim()}"`
    }

    return null
  }

  const handleFemaleBreedingChange = async (
    femaleId: string,
    field: string,
    value: string | boolean | null,
  ) => {
    const currentInfos = form.getValues('femaleBreedingInfo') ?? []
    const index = currentInfos.findIndex((info) => info.femaleId === femaleId)
    if (index === -1) {
      return
    }

    const updatedInfo = [...currentInfos]
    const current = updatedInfo[index]
    const animalType = species

    if (field === 'pregnancyConfirmed') {
      if (value && animalType) {
        const confirmDate = breedingDate || toDateStr(new Date())
        const confirmDateObj = parseLocalDate(confirmDate)
        const expected = calculateExpectedBirthDate(confirmDateObj, animalType)
        updatedInfo[index] = {
          ...current,
          pregnancyConfirmedDate: confirmDate,
          expectedBirthDate: expected ? toDateStr(expected) : null,
        }
      } else {
        updatedInfo[index] = {
          ...current,
          pregnancyConfirmedDate: null,
          expectedBirthDate: null,
          actualBirthDate: null,
        }
      }
    } else if (field === 'pregnancyConfirmedDate') {
      if (typeof value === 'string' && value && animalType) {
        const dateObj = parseLocalDate(value)
        const expected = calculateExpectedBirthDate(dateObj, animalType)
        updatedInfo[index] = {
          ...current,
          pregnancyConfirmedDate: value,
          expectedBirthDate: expected ? toDateStr(expected) : null,
        }
      }
    } else if (field === 'actualBirthDate') {
      if (typeof value === 'string' && value) {
        updatedInfo[index] = {
          ...current,
          actualBirthDate: value,
        }
      } else if (!value) {
        const offspring = current.offspring ?? []
        if (offspring.length > 0) {
          try {
            await Promise.all(offspring.map((offspringId) => remove(offspringId)))
          } catch (error) {
            console.error('Error removing offspring:', error)
          }
        }
        updatedInfo[index] = {
          ...current,
          actualBirthDate: null,
          offspring: [],
        }
      }
    } else {
      updatedInfo[index] = {
        ...current,
        [field]: value,
      }
    }

    form.setValue('femaleBreedingInfo', updatedInfo, { shouldDirty: true })
  }

  const handleRemoveMale = () => form.setValue('maleId', '', { shouldDirty: true })

  const handleRemoveFemale = (femaleId: string) => {
    const remaining = femaleIds.filter((id) => id !== femaleId)
    form.setValue('femaleIds', remaining, { shouldDirty: true })
  }

  const onSubmitForm = async (values: FormSchema) => {
    if (mixedSpecies) return
    const trimmedBreedingId = values.breedingId.trim()
    const breedingIdError = validateBreedingId(trimmedBreedingId)
    if (breedingIdError) {
      form.setError('breedingId', {
        type: 'validate',
        message: breedingIdError,
      })
      return
    }

    const normalizedFemaleInfo = (values.femaleBreedingInfo ?? []).filter((info) =>
      values.femaleIds.includes(info.femaleId),
    )

    const payload: Omit<BreedingRecord, 'id' | 'farmerId' | 'createdAt' | 'updatedAt'> = {
      breedingId:
        trimmedBreedingId ||
        generateBreedingId(parseLocalDate(values.breedingDate), breedingRecords, initialData?.id),
      maleId: values.maleId,
      breedingDate: parseLocalDate(values.breedingDate),
      femaleBreedingInfo: normalizedFemaleInfo.map((info) => ({
        femaleId: info.femaleId,
        pregnancyConfirmedDate: info.pregnancyConfirmedDate
          ? parseLocalDate(info.pregnancyConfirmedDate)
          : null,
        expectedBirthDate: info.expectedBirthDate ? parseLocalDate(info.expectedBirthDate) : null,
        actualBirthDate: info.actualBirthDate ? parseLocalDate(info.actualBirthDate) : null,
        offspring: info.offspring ?? [],
      })),
      notes: values.notes?.trim() || undefined,
    }

    await onSubmit(payload)
  }

  const { errors, isSubmitting } = form.formState

  return (
    <>
      <Form form={form} onSubmit={onSubmitForm} className="space-y-4">
        <TextField
          name="breedingId"
          label="ID de Empadre"
          placeholder="Ej: 26520"
          helperText="Año + semana ISO + consecutivo. Ejemplo: 26520."
          required
        />

        {selectedMale ? (
          <div className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-blue-100 text-blue-800">
            <span className="mr-1">
              <EmojiIcon emoji={animal_icon[selectedMale.type]} />
            </span>
            {selectedMale.type.charAt(0).toUpperCase() +
              selectedMale.type.slice(1).replace('_', ' ')}
          </div>
        ) : null}

        <Controller
          control={form.control}
          name="breedingDate"
          render={({ field, fieldState }) => (
            <div className="space-y-1">
              <DatePickerButtons
                value={field.value ?? ''}
                onChange={field.onChange}
                label="Fecha de Empadre"
                showToday
              />
              {fieldState.error?.message ? (
                <p className="text-xs text-red-600">{fieldState.error.message}</p>
              ) : null}
            </div>
          )}
        />

        {mixedSpecies && (
          <p role="alert" className="text-sm text-red-700">
            Elige animales de una sola especie. Quita los que no correspondan.
          </p>
        )}

        <InputSelectAnimals
          animals={males}
          selectedIds={maleId ? [maleId] : []}
          onAdd={(id) => {
            form.setValue('maleId', id, { shouldDirty: true })
            form.clearErrors('maleId')
          }}
          onRemove={handleRemoveMale}
          mode="single"
          label="Macho"
          renderSelection={([male]) =>
            male && (
              <div className="flex w-fit max-w-full items-center gap-2 rounded-2xl border border-green-300 bg-green-50 py-2 pl-3 pr-1 text-green-900">
                <span
                  className="grid size-10 shrink-0 place-items-center rounded-full bg-white text-2xl text-green-800"
                  aria-hidden="true"
                >
                  <EmojiIcon emoji={animal_icon[male.type]} />
                </span>
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <div className="flex flex-wrap items-center gap-x-2">
                    <strong className="text-lg font-bold text-slate-950">
                      {male.animalNumber}
                    </strong>
                    <span className="text-blue-700" title="Macho">
                      <EmojiIcon emoji="♂" />
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-1.5 text-sm">
                    <span title={animal_stage_config.reproductor.label}>
                      <EmojiIcon emoji={animal_stage_config.reproductor.icon} />
                    </span>
                    {animals_types_labels[male.type]}
                    {(male.birthDate || male.age != null) && (
                      <span>· {animalAge(male, { format: 'long' })}</span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  title="Quitar"
                  aria-label={`Quitar macho ${male.animalNumber}`}
                  disabled={isLoading || isSubmitting}
                  className="grid size-11 shrink-0 place-items-center rounded-full text-2xl text-green-800 hover:bg-red-50 hover:text-red-700"
                  onClick={handleRemoveMale}
                >
                  ×
                </button>
              </div>
            )
          }
          placeholder="Buscar macho reproductor..."
          disabled={isLoading || isSubmitting}
        />

        {males.length === 0 ? (
          <p className="text-sm text-gray-600 font-medium">
            No hay machos reproductores disponibles
          </p>
        ) : null}

        <InputSelectAnimals
          animals={animals}
          filterFn={(animal) => availableFemaleIds.has(animal.id)}
          selectedIds={femaleIds}
          onAdd={(id) => {
            form.setValue('femaleIds', [...femaleIds, id], { shouldDirty: true })
            form.clearErrors('femaleIds')
          }}
          onAddMany={(ids) => {
            form.setValue('femaleIds', [...femaleIds, ...ids], { shouldDirty: true })
            form.clearErrors('femaleIds')
          }}
          areas={currentFarm?.areas}
          onRemove={(id) => handleRemoveFemale(id)}
          label="Hembras"
          inputAccessory={
            <label className="inline-flex min-h-9 cursor-pointer select-none items-center gap-2 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-50">
              <input
                type="checkbox"
                checked={onlyAvailable}
                onChange={(e) => setOnlyAvailable(e.target.checked)}
                aria-label="Mostrar solo hembras disponibles"
                className="h-4 w-4 rounded border-gray-300 text-green-600 focus:ring-2 focus:ring-green-500 focus:ring-offset-1"
              />
              Solo hembras disponibles
              <span className="text-gray-400">({filteredFemales.length})</span>
            </label>
          }
          searchAction={
            ANIMAL_LIST_READER_ENABLED && (
              <button
                type="button"
                onClick={() => setIsAnimalListReaderOpen(true)}
                aria-label="Leer lista de aretes con imágenes"
                title="Leer lista de aretes con imágenes"
                className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg border border-green-300 bg-green-50 px-2 text-lg text-green-700 transition hover:border-green-500 hover:bg-green-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 focus-visible:ring-offset-2"
              >
                <span aria-hidden="true">
                  <EmojiIcon emoji="✨" />
                </span>
              </button>
            )
          }
          placeholder={
            species ? `Buscar hembra ${species} por número...` : 'Buscar hembra por número...'
          }
          disabled={isLoading || isSubmitting}
          secondaryLabel={(animal) => {
            const brId = getFemaleBreedingId(animal.id)
            return [
              brId ? `Empadre: ${brId}` : '',
              ...(selectedMale ? breedingWarnings(animal, selectedMale, animals) : []),
            ]
              .filter(Boolean)
              .join(' · ')
          }}
          renderSelection={(sortedFemales, sortControl) =>
            femaleIds.length > 0 ? (
              <div className="space-y-3">
                {femalesInOtherBreeding.length > 0 ? (
                  <div className="mb-3 p-2 rounded bg-orange-100 border border-orange-300 text-orange-900 text-sm flex items-center gap-2">
                    <span className="text-xl">
                      <EmojiIcon emoji="⚠️" />
                    </span>
                    <span>
                      Las siguientes hembras ya pertenecen a otro empadre:
                      {femalesInOtherBreeding.map((animal) => (
                        <span key={animal.id} className="ml-2 font-semibold">
                          {animal.animalNumber}
                          {(() => {
                            const brId = getFemaleBreedingId(animal.id)
                            return brId ? (
                              <span className="ml-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-orange-200 text-orange-800">
                                empadre {brId}
                              </span>
                            ) : null
                          })()}
                        </span>
                      ))}
                      . Puedes ignorar y continuar, o hacerlo manualmente más tarde.
                    </span>
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-medium text-gray-700">Hembras seleccionadas</h3>
                  <div className="ml-auto">{sortControl}</div>
                </div>

                <div className="space-y-3 bg-gray-50 rounded-md">
                  {sortedFemales.map((animal) => {
                    const info = femaleInfoById.get(animal.id)
                    if (!info) return null

                    const femaleBreedingId = getFemaleBreedingId(animal.id)
                    const inbreedingEstimate = inbreedingByFemaleId.get(animal.id)

                    return (
                      <div
                        key={animal.id}
                        className="bg-white p-3 rounded-lg border border-gray-100"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-gray-900 flex items-center gap-2">
                            {animal.animalNumber} - {animal.type}
                            {femaleBreedingId ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-orange-100 text-orange-800">
                                empadre {femaleBreedingId}
                              </span>
                            ) : null}
                          </span>
                          <span className="flex shrink-0 items-center gap-1">
                            {selectedMale && inbreedingEstimate ? (
                              <InbreedingIndex
                                estimate={inbreedingEstimate}
                                male={selectedMale}
                                animals={animals}
                                femaleIds={[animal.id]}
                              />
                            ) : null}
                            <ButtonClose
                              onClick={() => handleRemoveFemale(animal.id)}
                              showTitle="Omitir"
                              title="Quitar hembra"
                            />
                          </span>
                        </div>

                        <label className="mt-2 flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={!!info.pregnancyConfirmedDate}
                            onChange={(e) =>
                              handleFemaleBreedingChange(
                                animal.id,
                                'pregnancyConfirmed',
                                e.target.checked,
                              )
                            }
                            className="h-4 w-4 text-green-600 border-gray-300 rounded focus:ring-green-500"
                          />
                          <span className="text-sm text-gray-700">Gestación confirmada</span>
                        </label>

                        {info.pregnancyConfirmedDate ? (
                          <div className="mt-2 space-y-2">
                            <DatePickerButtons
                              value={info.pregnancyConfirmedDate ?? ''}
                              onChange={(val) =>
                                handleFemaleBreedingChange(
                                  animal.id,
                                  'pregnancyConfirmedDate',
                                  val || null,
                                )
                              }
                              label="Fecha de confirmación"
                              showToday
                            />
                            {info.expectedBirthDate ? (
                              <p className="text-xs text-gray-400">
                                Parto esperado: {info.expectedBirthDate}
                              </p>
                            ) : null}
                          </div>
                        ) : null}

                        {info.actualBirthDate ? (
                          <div className="mt-3 space-y-2">
                            <span className="inline-flex items-center px-2 py-1 bg-purple-100 text-purple-800 text-xs rounded-full font-medium">
                              <EmojiIcon emoji="🍼" /> Parto registrado
                            </span>
                            {info.offspring && info.offspring.length > 0 ? (
                              <div className="flex items-center flex-wrap gap-1 text-xs text-gray-600">
                                <span>Descendencia:</span>
                                {info.offspring.map((offspringId) => {
                                  const offspring = animals.find(
                                    (animalItem) => animalItem.id === offspringId,
                                  )
                                  return offspring ? (
                                    <span
                                      key={offspringId}
                                      className="inline-flex items-center px-2 py-0.5 bg-yellow-100 text-yellow-800 rounded"
                                    >
                                      {offspring.animalNumber}
                                    </span>
                                  ) : (
                                    <span
                                      key={offspringId}
                                      className="inline-flex items-center px-2 py-0.5 bg-gray-100 text-gray-600 rounded"
                                    >
                                      ID: {offspringId}
                                    </span>
                                  )
                                })}
                              </div>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              </div>
            ) : null
          }
        />

        <div className="flex gap-3 pt-4">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 transition-colors"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={
              isLoading ||
              isSubmitting ||
              mixedSpecies ||
              !maleId ||
              femaleIds.length === 0 ||
              Boolean(errors.breedingId)
            }
            className="flex-1 px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:opacity-50 transition-colors"
          >
            {isSubmitting || isLoading
              ? initialData
                ? 'Actualizando...'
                : 'Registrando...'
              : !maleId
                ? 'Selecciona un macho'
                : femaleIds.length === 0
                  ? 'Selecciona hembras'
                  : errors.breedingId
                    ? 'ID duplicado'
                    : initialData
                      ? 'Actualizar Empadre'
                      : 'Registrar Empadre'}
          </button>
        </div>
      </Form>
      <ModalAnimalListReader
        isOpen={ANIMAL_LIST_READER_ENABLED && isAnimalListReaderOpen}
        onClose={() => setIsAnimalListReaderOpen(false)}
        farmId={currentFarm?.id ?? ''}
        animals={filteredFemales}
        selectedIds={femaleIds}
        onApply={(animalIds) => {
          form.setValue('femaleIds', [...new Set([...femaleIds, ...animalIds])], {
            shouldDirty: true,
            shouldValidate: true,
          })
          form.clearErrors('femaleIds')
        }}
      />
    </>
  )
}

export default BreedingForm
