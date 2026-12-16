'use client'

import { subDays, subMonths } from 'date-fns'
import { useMemo, useRef, useState } from 'react'
import { PiPencilSimple, PiPlus, PiTrash } from 'react-icons/pi'
import { useSelector } from 'react-redux'
import type { RootState } from '@/features/store'
import { useRecordMovements } from '@/hooks/useRecordMovements'
import { normalizeAnimalSearch } from '@/lib/animal-search'
import { ANIMAL_BREEDING_CONFIGS } from '@/lib/animalBreedingConfig'
import { parseLocalDateString, toLocalDateString, toLocalDateTimeString } from '@/lib/dateUtils'
import type { AnimalRegistrationInput } from '@/lib/domain/animal-registration-service'
import { createMovementId } from '@/lib/record-movements'
import type { OffspringInfo } from '@/types'
import { type Animal, animals_types_labels, isActivePregnancy } from '@/types/animals'
import { useAppFeedback } from './AppFeedbackProvider'
import { DatePickerButtons } from './buttons/date-picker-buttons'
import AnimalSelector from './inputs/AnimalSelector'
import { Modal } from './Modal'
import { OffspringFormModal } from './ModalBirthForm'
import SimpleAnimalForm from './SimpleAnimalForm'

interface Props {
  formId: string
  animals: Animal[]
  createMany: (inputs: AnimalRegistrationInput[], linkedMother?: Animal) => Promise<string[]>
  onCount: (n: number) => void
  onSaving: (saving: boolean) => void
  onCompleted: () => void
}

export default function BirthRegistration({
  formId,
  animals,
  createMany,
  onCount,
  onSaving,
  onCompleted,
}: Props) {
  const { confirmAction, notify } = useAppFeedback()
  const { birth } = useRecordMovements(animals)
  const records = useSelector((s: RootState) => s.breeding.breedingRecords)
  const [motherId, setMotherId] = useState('')
  const [created, setCreated] = useState<Animal[]>([])
  const [newMother, setNewMother] = useState<Partial<Animal> | null>(null)
  const [when, setWhen] = useState(() => toLocalDateTimeString(new Date()))
  const [children, setChildren] = useState<OffspringInfo[]>([])
  const [editor, setEditor] = useState<{ child?: OffspringInfo } | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const lock = useRef(false)
  const movement = useRef('')
  const options = useMemo(
    () => [...animals, ...created.filter((m) => !animals.some((a) => a.id === m.id))],
    [animals, created],
  )
  const mother = options.find((a) => a.id === motherId)
  const pregnant = mother && isActivePregnancy(mother)
  const [day, time] = when.split('T')
  const changeChildren = (next: OffspringInfo[]) => {
    setChildren(next)
    onCount(next.length)
    setError('')
  }
  const askMother = (query: string) => {
    const type = animals.find((a) => a.gender === 'hembra')?.type ?? 'vaca'
    const config = ANIMAL_BREEDING_CONFIGS[type]
    const birthedAt = day ? parseLocalDateString(day) : new Date()
    setNewMother({
      animalNumber: query,
      gender: 'hembra',
      type,
      stage: 'reproductor',
      birthDate: subMonths(subDays(birthedAt, config.gestationDays), config.minBreedingAge),
      birthedAt,
      lactationStatus: 'active',
      lactationPurpose: 'offspring',
    })
  }
  const save = async () => {
    if (lock.current || !children.length) return
    if (!mother || mother.gender !== 'hembra' || (mother.status ?? 'activo') !== 'activo')
      return setError('Selecciona una madre activa.')
    if (!day || !time) return setError('Completa la fecha y la hora del parto.')
    const date = parseLocalDateString(day)
    const [hours, minutes] = time.split(':').map(Number)
    date.setHours(hours, minutes, 0, 0)
    if (
      !Number.isFinite(date.getTime()) ||
      date > new Date() ||
      toLocalDateTimeString(date) !== when
    )
      return setError('Revisa la fecha y hora. El parto no puede estar en el futuro.')
    if (mother.birthDate && day <= toLocalDateString(mother.birthDate))
      return setError('El parto debe ser posterior al nacimiento de la madre.')
    const numbers = new Set(options.map((a) => normalizeAnimalSearch(a.animalNumber)))
    for (const child of children) {
      const key = normalizeAnimalSearch(child.animalNumber)
      if (!key || numbers.has(key))
        return setError(`Revisa el ID de la cría ${child.animalNumber}. Debe ser único.`)
      numbers.add(key)
    }
    lock.current = true
    setSaving(true)
    onSaving(true)
    setError('')
    try {
      if (pregnant) {
        const candidates = records.filter((r) =>
          r.femaleBreedingInfo.some(
            (i) =>
              i.femaleId === mother.id &&
              !i.actualBirthDate &&
              i.outcome !== 'aborted' &&
              i.outcome !== 'open' &&
              (mother.pregnantBreedingRecordId
                ? r.id === mother.pregnantBreedingRecordId
                : mother.pregnantBreedingId
                  ? r.breedingId === mother.pregnantBreedingId
                  : !!i.pregnancyConfirmedDate),
          ),
        )
        if (
          candidates.length > 1 ||
          (!candidates.length && (mother.pregnantBreedingRecordId || mother.pregnantBreedingId))
        )
          throw new Error('Revisa el empadre de la madre antes de registrar el parto.')
        movement.current ||= createMovementId()
        await birth(
          movement.current,
          {
            animalId: mother.id,
            birthDate: day,
            birthTime: time,
            totalOffspring: children.length,
            offspring: children,
          },
          candidates[0] ?? null,
          date,
        )
      } else {
        await createMany(
          children.map((c) => ({
            animalNumber: c.animalNumber,
            gender: c.gender,
            type: mother.type,
            stage: 'cria',
            motherId: mother.id,
            birthDate: date,
            status: c.status === 'muerto' ? 'muerto' : 'activo',
            ...(c.status === 'muerto' ? { statusAt: date } : {}),
            ...(c.weight ? { weight: Math.round(Number(c.weight) * 1000) } : {}),
            notes: [c.color, c.status === 'enfermo' ? 'Enfermo' : '', c.healthIssues]
              .filter(Boolean)
              .join(' · '),
          })),
          mother,
        )
      }
      notify(
        `${children.length} ${children.length === 1 ? 'cría registrada' : 'crías registradas'} con la madre ${mother.animalNumber}.`,
        'success',
      )
      onCompleted()
    } catch (e) {
      setError(
        e instanceof Error && !('code' in e)
          ? e.message
          : 'No se pudo guardar. Conservamos las crías para que vuelvas a intentarlo.',
      )
    } finally {
      lock.current = false
      setSaving(false)
      onSaving(false)
    }
  }
  return (
    <>
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <fieldset disabled={saving} className="min-w-0 space-y-5">
          <section className="space-y-3">
            <h3 className="font-semibold text-lg text-slate-900">Datos del parto</h3>
            <AnimalSelector
              label="Madre *"
              animals={options}
              mode="single"
              placeholder="Buscar por arete o nombre"
              selectedIds={mother ? [mother.id] : []}
              onAdd={(id) => {
                setMotherId(id)
                setError('')
              }}
              onRemove={() => setMotherId('')}
              filterFn={(a) => a.gender === 'hembra' && (a.status ?? 'activo') === 'activo'}
              createLabel="Crear y seleccionar madre"
              onCreate={askMother}
            />
            {mother && (
              <p className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-900">
                <strong>{animals_types_labels[mother.type]}</strong> ·{' '}
                {pregnant
                  ? 'Se registrará el parto y se actualizará la gestación.'
                  : 'Sin gestación registrada. Solo se darán de alta las crías vinculadas a esta madre.'}
              </p>
            )}
            <DatePickerButtons
              label="Fecha y hora del parto"
              showTime
              showToday
              value={when}
              onChange={setWhen}
            />
          </section>
          <section className="space-y-3 border-t border-slate-200 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-semibold text-slate-900">Crías ({children.length})</h3>
              <button
                type="button"
                disabled={children.length >= 50}
                onClick={() => setEditor({})}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-xl bg-green-50 px-3 text-sm font-semibold text-green-800 hover:bg-green-100 disabled:opacity-50"
              >
                <PiPlus />
                Agregar cría
              </button>
            </div>
            {!children.length ? (
              <p className="rounded-xl border border-dashed border-slate-300 px-4 py-5 text-center text-sm text-slate-600">
                Agrega una cría por cada nacimiento. Todas compartirán la madre y la fecha del
                parto.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 px-3">
                {children.map((c) => (
                  <li key={c.id} className="flex items-center gap-1 py-2">
                    <div className="min-w-0 flex-1">
                      <strong className="break-words text-slate-900">{c.animalNumber}</strong>
                      <p className="text-sm text-slate-600">
                        {c.gender === 'macho' ? 'Macho' : 'Hembra'} · {c.status}
                        {c.weight ? ` · ${c.weight} kg` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Editar cría ${c.animalNumber}`}
                      className="grid size-11 cursor-pointer place-items-center rounded-full text-slate-700 hover:bg-slate-100"
                      onClick={() => setEditor({ child: c })}
                    >
                      <PiPencilSimple size={20} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Quitar cría ${c.animalNumber}`}
                      className="grid size-11 cursor-pointer place-items-center rounded-full text-red-700 hover:bg-red-50"
                      onClick={async () => {
                        if (
                          await confirmAction({
                            title: `¿Quitar a ${c.animalNumber}?`,
                            message: 'Esta cría quedará fuera del registro del parto.',
                            confirmLabel: 'Quitar cría',
                            danger: true,
                          })
                        )
                          changeChildren(children.filter((o) => o.id !== c.id))
                      }}
                    >
                      <PiTrash size={20} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {error && (
            <p
              ref={(node) => node?.scrollIntoView?.({ block: 'nearest' })}
              role="alert"
              className="rounded-xl bg-red-50 p-3 text-sm text-red-800"
            >
              {error}
            </p>
          )}
        </fieldset>
      </form>
      {editor && (
        <OffspringFormModal
          isOpen
          initial={editor.child}
          onClose={() => setEditor(null)}
          animals={options}
          existingNumbers={children
            .filter((c) => c.id !== editor.child?.id)
            .map((c) => c.animalNumber)}
          onSave={(child) =>
            changeChildren(
              editor.child
                ? children.map((c) => (c.id === child.id ? child : c))
                : [...children, child],
            )
          }
        />
      )}
      {newMother && (
        <Modal isOpen mobileSheet title="Crear madre" onClose={() => setNewMother(null)} size="lg">
          <p className="mb-4 text-sm text-slate-600">
            La madre se guardará por separado, aunque después canceles el registro de las crías.
          </p>
          <SimpleAnimalForm
            isMotherForm
            isLoading={saving}
            initialData={newMother}
            existingAnimals={options}
            onCancel={() => setNewMother(null)}
            onSubmit={async (data) => {
              if (lock.current) return
              lock.current = true
              setSaving(true)
              try {
                const [id] = await createMany([data])
                setCreated((prev) => [...prev, { ...data, id } as Animal])
                setMotherId(id)
                setNewMother(null)
              } finally {
                lock.current = false
                setSaving(false)
              }
            }}
          />
        </Modal>
      )}
    </>
  )
}
