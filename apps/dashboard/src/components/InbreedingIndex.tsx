'use client'

import { useId, useRef, useState } from 'react'
import { EmojiIcon } from '@/components/Icon/emoji-icons'
import { describeInbreeding, type InbreedingEstimate } from '@/lib/inbreeding'
import type { Animal } from '@/types/animals'
import AnimalTag from './AnimalTag'
import { Modal } from './Modal'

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
  0: 'border-transparent bg-transparent text-gray-400',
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
    <span className="group relative inline-flex shrink-0" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        ref={trigger}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        aria-describedby={tooltipId}
        aria-label={`Ver parentesco. Índice de consanguinidad ${estimate.index} de 10; coeficiente estimado ${percentage} por ciento`}
        className={`relative inline-flex items-center justify-center gap-1 rounded-full border text-xs font-semibold cursor-pointer hover:shadow-sm transition-colors before:absolute focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 focus-visible:ring-offset-2 ${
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
        className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 hidden w-max -translate-x-1/2 whitespace-nowrap rounded-md bg-gray-900 px-2.5 py-1.5 text-xs font-normal text-white shadow-lg group-hover:block group-focus-within:block"
      >
        Ver parentesco · {estimate.index}/10
      </span>
      {open && (
        <PedigreeDetails
          {...pedigree}
          onClose={() => {
            setOpen(false)
            trigger.current?.focus()
          }}
        />
      )}
    </span>
  )
}

function ancestorLabel(ancestor: Animal | undefined, female: Animal, male: Animal) {
  if (!ancestor) return 'Antepasado común sin ficha'
  const label = [ancestor.animalNumber, ancestor.name].filter(Boolean).join(' · ')
  if (ancestor.id === male.id) return 'El semental es antepasado de la hembra'
  if (ancestor.id === female.id) return 'La hembra es antepasada del semental'
  const shared = (field: 'fatherId' | 'motherId') =>
    [female, male].every((a) => a[field] === ancestor.id || a[field] === ancestor.animalNumber)
  if (shared('fatherId')) return `Padre común ${label}`
  if (shared('motherId')) return `Madre común ${label}`
  return `Antepasado común ${label}`
}

function PedigreeDetails({
  male,
  animals,
  femaleIds,
  breedingId,
  onClose,
}: PedigreeProps & { onClose: () => void }) {
  const byId = new Map(animals.map((a) => [a.id, a]))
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
      showCloseButton={false}
      footer={
        <button
          type="button"
          autoFocus
          onClick={onClose}
          onKeyDown={(event) => {
            if (event.key === 'Tab') event.preventDefault()
          }}
          className="min-h-11 w-full cursor-pointer rounded-xl bg-green-700 font-medium text-white hover:bg-green-800 focus-visible:ring-2 focus-visible:ring-green-600"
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
              Semental <AnimalTag animal={male} size="md" trailing={male.name} />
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
                    {related.map(({ female, index, percentage, ancestors }) => (
                      <li key={female.id} className="space-y-2 py-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <AnimalTag animal={female} size="md" trailing={female.name} />
                          <span
                            className={`rounded-full border px-2.5 py-1 font-semibold tabular-nums ${levels[index as keyof typeof levels]}`}
                          >
                            {index}/10 ·{' '}
                            {percentage.toLocaleString('es-MX', { maximumFractionDigits: 3 })} %
                          </span>
                        </div>
                        <p>
                          {ancestors
                            .map((id) => ancestorLabel(byId.get(id), female, male))
                            .join(' · ')}
                        </p>
                      </li>
                    ))}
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
