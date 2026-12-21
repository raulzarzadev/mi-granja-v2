'use client'

import { useId, useRef, useState } from 'react'
import { EmojiIcon } from '@/components/Icon/emoji-icons'
import {
  describeInbreeding,
  describeParentCross,
  type InbreedingEstimate,
  type PedigreeConnection,
} from '@/lib/inbreeding'
import type { Animal } from '@/types/animals'
import AnimalTag from './AnimalTag'
import { Modal } from './Modal'
import ModalAnimalDetails from './ModalAnimalDetails'

interface PedigreeProps {
  animals: Animal[]
  male: Animal | undefined | null
  femaleIds: string[]
  breedingId?: string
}

interface InbreedingIndexProps extends PedigreeProps {
  estimate: InbreedingEstimate
  compact?: boolean
}

const levels = {
  0: 'border-slate-300 bg-white text-slate-600',
  3: 'border-yellow-200 bg-yellow-50 text-yellow-700',
  5: 'border-yellow-400 bg-yellow-100 text-yellow-800',
  7: 'border-orange-400 bg-orange-100 text-orange-800',
  9: 'border-red-400 bg-red-100 text-red-700',
  10: 'border-red-600 bg-red-200 text-red-800',
} as const

export function InbreedingIndex({ estimate, compact = false, ...pedigree }: InbreedingIndexProps) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const tooltipId = useId()
  const percentage = estimate.percentage.toLocaleString('es-MX', {
    maximumFractionDigits: 3,
  })

  return (
    <span className="relative inline-flex shrink-0" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        ref={trigger}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        aria-describedby={tooltipId}
        aria-label={`Ver parentesco. Índice de consanguinidad ${estimate.index} de 10; coeficiente estimado ${percentage} por ciento`}
        className={`peer relative inline-flex items-center justify-center gap-1 rounded-full border text-xs font-semibold cursor-pointer hover:shadow-sm transition-colors before:absolute focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 focus-visible:ring-offset-2 ${
          compact
            ? 'h-8 min-w-9 px-1.5 before:-inset-x-1 before:-inset-y-1.5'
            : 'min-h-11 min-w-11 px-2 before:inset-0'
        } ${levels[estimate.index as keyof typeof levels] ?? levels[10]}`}
      >
        <span aria-hidden="true" className="text-sm leading-none">
          <EmojiIcon emoji="🩸" />
        </span>
        <span>{estimate.index}</span>
        <span className="sr-only">de 10</span>
      </button>
      <span
        id={tooltipId}
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 hidden w-max -translate-x-1/2 whitespace-nowrap rounded-md bg-gray-900 px-2.5 py-1.5 text-xs font-normal text-white shadow-lg peer-hover:block peer-focus-visible:block"
      >
        Ver parentesco · {estimate.index}/10
      </span>
      {open && (
        <PedigreeDetails
          {...pedigree}
          onClose={() => {
            setOpen(false)
            trigger.current?.focus({ preventScroll: true })
          }}
        />
      )}
    </span>
  )
}

function ancestorLabel(ancestor: Animal | undefined, female: Animal, male: Animal) {
  if (!ancestor) return 'Antepasado común sin ficha'
  const label = animalLabel(ancestor)
  if (ancestor.id === male.id) return 'El semental es antepasado de la hembra'
  if (ancestor.id === female.id) return 'La hembra es antepasada del semental'
  const shared = (field: 'fatherId' | 'motherId') =>
    [female, male].every((a) => a[field] === ancestor.id || a[field] === ancestor.animalNumber)
  if (shared('fatherId')) return `Padre común ${label}`
  if (shared('motherId')) return `Madre común ${label}`
  return `Antepasado común ${label}`
}

function animalLabel(animal: Animal) {
  return [animal.animalNumber, animal.name].filter(Boolean).join(' · ')
}

function relationshipText(
  { ancestorId, malePath, femalePath }: PedigreeConnection,
  byId: Map<string, Animal>,
) {
  const ancestor = byId.get(ancestorId)
  if (!ancestor)
    return 'Ambas genealogías tienen la misma referencia, pero falta la ficha del antepasado común.'
  const name = animalLabel(ancestor)
  // Cada camino va del animal al antepasado, sin contar dos veces una rama compartida.
  const relation = (path: string[]) => {
    const child = byId.get(path.at(-2)!)
    const father =
      child?.fatherId === ancestorId ||
      (child?.fatherId === ancestor.animalNumber && !byId.has(child.fatherId))
    const roles = father
      ? ['padre', 'abuelo', 'bisabuelo', 'tatarabuelo', 'trastatarabuelo']
      : ['madre', 'abuela', 'bisabuela', 'tatarabuela', 'trastatarabuela']
    return roles[path.length - 2] ?? 'antepasado'
  }
  const male = byId.get(malePath[0])!
  const female = byId.get(femalePath[0])!
  if (malePath.length === 1) return `${name} es ${relation(femalePath)} de ${animalLabel(female)}.`
  if (femalePath.length === 1) return `${name} es ${relation(malePath)} de ${animalLabel(male)}.`
  if (
    malePath.length === 2 &&
    femalePath.length === 2 &&
    relation(malePath) === relation(femalePath)
  )
    return `${male.animalNumber} y ${female.animalNumber} comparten ${relation(malePath)}, ${name}.`
  if (relation(malePath) === relation(femalePath))
    return `${name} es ${relation(malePath)} de ambos.`
  return `${name} es ${relation(malePath)} de ${male.animalNumber} y ${relation(femalePath)} de ${female.animalNumber}.`
}

function PedigreeDetails({
  male,
  animals,
  femaleIds,
  breedingId,
  onClose,
}: PedigreeProps & { onClose: () => void }) {
  const byId = new Map(animals.map((a) => [a.id, a]))
  if (male) byId.set(male.id, male)
  const ids = [...new Set(femaleIds)]
  const females = ids.map((id) => byId.get(id)).filter((a): a is Animal => !!a)
  const related = male
    ? females
        .map((female) => ({ female, ...describeInbreeding(female, male, animals) }))
        .filter((row) => row.coefficient > 0)
        .sort(
          (a, b) =>
            b.coefficient - a.coefficient ||
            a.female.animalNumber.localeCompare(b.female.animalNumber, 'es', { numeric: true }),
        )
    : []
  return (
    <Modal
      isOpen
      mobileSheet
      size="lg"
      title="Consanguinidad"
      onClose={onClose}
      footer={
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 w-full cursor-pointer rounded-full bg-green-700 font-semibold text-white hover:bg-green-800 focus-visible:ring-2 focus-visible:ring-green-600"
        >
          Cerrar
        </button>
      }
    >
      <div className="space-y-3 text-left text-sm font-normal text-gray-700 whitespace-normal">
        {breedingId && <p className="font-medium">Empadre {breedingId}</p>}
        {!male ? (
          <p>Falta la ficha del semental para calcular el parentesco.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              Semental <ParentTag animal={male} />
            </div>
            {females.length > 0 &&
              (related.length ? (
                <>
                  <p className="text-base font-semibold text-gray-900">
                    Hembras con parentesco ({related.length} de {females.length})
                  </p>
                  <p>
                    El porcentaje estima la consanguinidad de la cría. La tabla muestra el índice
                    más alto del empadre.
                  </p>
                  <ul className="divide-y divide-gray-200">
                    {related.map((row) => {
                      const { female, ancestors } = row
                      return (
                        <li key={female.id} className="space-y-2 py-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <ParentTag animal={female} />
                            <CrossChip
                              male={male}
                              cross={row}
                              animals={animals}
                              returnLabel="Volver a consanguinidad"
                            />
                          </div>
                          <p>
                            {ancestors
                              .map((id) => ancestorLabel(byId.get(id), female, male))
                              .join(' · ')}
                          </p>
                        </li>
                      )
                    })}
                  </ul>
                </>
              ) : (
                <p>Sin parentesco conocido en las cinco generaciones revisadas.</p>
              ))}
            {ids.length !== females.length && (
              <p>Hembras sin ficha disponible: {ids.length - females.length}.</p>
            )}
            {!ids.length && <p>Este empadre no tiene hembras registradas.</p>}
            <p className="text-gray-500">La estimación depende de la genealogía registrada.</p>
          </>
        )}
      </div>
    </Modal>
  )
}

function ParentTag({ animal }: { animal: Animal }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <AnimalTag
        animal={animal}
        size="md"
        trailing={
          animal.name && (
            <span className="whitespace-normal [overflow-wrap:anywhere]">{animal.name}</span>
          )
        }
        onClick={() => setOpen(true)}
      />

      {open && <ModalAnimalDetails animal={animal} isOpen onClose={() => setOpen(false)} />}
    </>
  )
}

function PedigreeTree({
  connection,
  byId,
}: {
  connection: PedigreeConnection
  byId: Map<string, Animal>
}) {
  const [selected, setSelected] = useState<Animal | null>(null)
  const { ancestorId, malePath, femalePath } = connection
  const branches = [malePath, femalePath].filter((path) => path.length > 1)
  const shared = branches.length === 2

  const node = (id: string) => {
    const animal = byId.get(id)
    if (!animal) {
      return (
        <div className="rounded-xl border border-dashed border-slate-400 bg-white px-4 py-2 text-center">
          <p className="text-xs font-medium text-slate-600">Antepasado común</p>
          <p className="font-semibold text-slate-800">Sin ficha</p>
        </div>
      )
    }
    const role =
      id === malePath[0]
        ? 'Semental'
        : id === femalePath[0]
          ? 'Hembra'
          : id === ancestorId
            ? 'Antepasado común'
            : undefined
    const color =
      role === 'Semental'
        ? 'border-blue-200 bg-blue-50 text-blue-900'
        : role === 'Hembra'
          ? 'border-pink-200 bg-pink-50 text-pink-900'
          : role
            ? 'border-green-300 bg-green-50 text-green-900'
            : 'border-slate-200 bg-white text-slate-800'
    return (
      <button
        type="button"
        onClick={() => setSelected(animal)}
        aria-haspopup="dialog"
        className={`flex min-h-11 max-w-full flex-col items-center justify-center rounded-xl border px-3 py-1.5 text-center shadow-sm hover:border-green-600 focus-visible:ring-2 focus-visible:ring-green-700 ${color}`}
      >
        <span className="max-w-full font-bold">{animal.animalNumber}</span>
        {animal.name && <span className="max-w-full text-xs">{animal.name}</span>}
        {role && <span className="order-first text-xs font-medium">{role}</span>}
      </button>
    )
  }

  return (
    <figure aria-label="Árbol de parentesco" className="flex min-w-0 flex-col items-center">
      {node(ancestorId)}
      {shared && <div aria-hidden="true" className="h-3 w-px bg-slate-400" />}
      <div className={`relative grid w-full ${shared ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {shared && (
          <div
            aria-hidden="true"
            className="absolute inset-x-1/4 top-0 border-t border-slate-400"
          />
        )}
        {branches.map((path) => (
          <div key={path[0]} className="flex min-w-0 flex-col items-center px-1">
            {path
              .slice(0, -1)
              .reverse()
              .map((id) => (
                <div
                  key={id}
                  className={`flex w-full flex-col items-center ${id === path[0] ? 'flex-1' : ''}`}
                >
                  <span aria-hidden="true" className="min-h-4 w-px flex-1 bg-slate-400" />
                  {node(id)}
                </div>
              ))}
          </div>
        ))}
      </div>
      {selected && (
        <ModalAnimalDetails animal={selected} isOpen onClose={() => setSelected(null)} />
      )}
    </figure>
  )
}

function CrossChip({
  male,
  cross,
  animals,
  returnLabel,
}: {
  male: Animal
  cross: ReturnType<typeof describeInbreeding> & { female: Animal }
  animals: Animal[]
  returnLabel: string
}) {
  const [open, setOpen] = useState(false)
  const { female, index, percentage } = cross
  const byId = open ? new Map(animals.map((a) => [a.id, a])) : new Map<string, Animal>()
  if (open) {
    byId.set(male.id, male)
    byId.set(female.id, female)
  }
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 cursor-pointer items-center bg-transparent focus-visible:outline-none [&:focus-visible>span:last-child]:ring-2 [&:focus-visible>span:last-child]:ring-green-700 [&:hover>span:last-child]:brightness-95"
      >
        <span className="sr-only">
          Ver parentesco entre {male.animalNumber} y {female.animalNumber}.{' '}
        </span>
        <span
          className={`rounded-full border px-2.5 py-1 font-semibold tabular-nums ${levels[index as keyof typeof levels]}`}
        >
          {index}/10 · {percentage.toLocaleString('es-MX', { maximumFractionDigits: 3 })} %
        </span>
      </button>
      {open && (
        <Modal
          isOpen
          title="Detalle del parentesco"
          size="sm"
          onClose={() => setOpen(false)}
          footer={
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="min-h-11 w-full cursor-pointer rounded-full bg-green-700 font-semibold text-white hover:bg-green-800 focus-visible:ring-2 focus-visible:ring-green-600"
            >
              {returnLabel}
            </button>
          }
        >
          <div className="space-y-3 whitespace-normal text-left text-sm font-normal text-slate-700 [overflow-wrap:anywhere]">
            {!cross.connections.length && (
              <div className="flex flex-wrap gap-3">
                <div className="min-w-0 space-y-1">
                  <p className="font-medium">Semental</p>
                  <ParentTag animal={male} />
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="font-medium">Hembra</p>
                  <ParentTag animal={female} />
                </div>
              </div>
            )}
            <p className="text-base font-semibold text-slate-900">
              Consanguinidad estimada de la cría ·{' '}
              {cross.percentage.toLocaleString('es-MX', { maximumFractionDigits: 3 })} %
            </p>
            {!cross.connections.length && (
              <p>Sin parentesco conocido en la genealogía registrada.</p>
            )}
            <ul className="space-y-2">
              {cross.connections.map((connection) => (
                <li
                  key={JSON.stringify([connection.malePath, connection.femalePath])}
                  className="space-y-3 rounded-xl bg-slate-50 p-3"
                >
                  <p className="font-medium text-slate-900">{relationshipText(connection, byId)}</p>
                  <PedigreeTree connection={connection} byId={byId} />
                  {cross.connections.length > 1 && (
                    <p className="text-slate-600">
                      Aporte estimado ·{' '}
                      {connection.percentage.toLocaleString('es-MX', { maximumFractionDigits: 6 })}{' '}
                      %
                    </p>
                  )}
                </li>
              ))}
            </ul>
            <p>
              El índice {cross.index}/10 resume la consanguinidad estimada a partir de hasta cinco
              generaciones registradas.
            </p>
          </div>
        </Modal>
      )}
    </>
  )
}

export function AnimalInbreeding({
  mother,
  father,
  animals,
  atBirth,
}: {
  mother: Animal | null
  father: Animal | null
  animals: Animal[]
  atBirth?: number
}) {
  const cross = mother && father && describeParentCross(mother, father, animals)
  return (
    <div className="mt-3 border-t border-slate-200 pt-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <span className="font-medium text-slate-700">Consanguinidad estimada</span>
        {father && cross ? (
          <CrossChip
            male={father}
            cross={cross}
            animals={animals}
            returnLabel="Volver a la ficha"
          />
        ) : (
          <span className="text-slate-500">Genealogía insuficiente</span>
        )}
      </div>
      {atBirth != null && (
        <p className="text-xs text-slate-600">
          Al registrar el parto · {atBirth.toLocaleString('es-MX', { maximumFractionDigits: 3 })} %
        </p>
      )}
    </div>
  )
}
