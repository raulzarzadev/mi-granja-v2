'use client'

import React, { useMemo, useState } from 'react'
import AnimalBadges from '@/components/AnimalBadges'
import { Modal } from '@/components/Modal'
import ModalAnimalDetails from '@/components/ModalAnimalDetails'
import { toSafeDate } from '@/lib/dateUtils'
import { Animal } from '@/types/animals'
import type { BreedingRecord } from '@/types/breedings'

interface Props {
  animal: Animal
  allAnimals: Animal[]
  breedings?: BreedingRecord[]
  onCurrentAnimal?: () => void
}

const MAX_SIBLINGS_MODAL = 200

function sameParent(ref: string | undefined, other: string | undefined, parent: Animal | null) {
  return (
    !!ref && !!other && (other === ref || other === parent?.id || other === parent?.animalNumber)
  )
}

const AnimalFamilyTree: React.FC<Props> = ({
  animal,
  allAnimals,
  breedings = [],
  onCurrentAnimal,
}) => {
  const [selected, setSelected] = useState<Animal | null>(null)
  const findAnimal = (id?: string): Animal | null => {
    if (!id) return null
    return allAnimals.find((a) => a.id === id || a.animalNumber === id) || null
  }

  const [siblingModal, setSiblingModal] = useState<'completos' | 'madre' | 'padre' | null>(null)

  const tree = useMemo(() => {
    const mother = findAnimal(animal.motherId)
    const father = findAnimal(animal.fatherId)
    const maternalGM = mother ? findAnimal(mother.motherId) : null
    const maternalGF = mother ? findAnimal(mother.fatherId) : null
    const paternalGM = father ? findAnimal(father.motherId) : null
    const paternalGF = father ? findAnimal(father.fatherId) : null

    const animalId = animal.id
    const animalNumber = animal.animalNumber

    // Hijos
    const children: Animal[] = []
    for (const a of allAnimals) {
      if (a.id === animalId) continue
      if (
        a.motherId === animalId ||
        a.fatherId === animalId ||
        a.motherId === animalNumber ||
        a.fatherId === animalNumber
      ) {
        children.push(a)
      }
    }

    // Nacimientos más antiguos primero; edad aproximada como alternativa.
    const now = Date.now()
    const birthOrder = (child: Animal) => {
      if (child.birthDate) {
        const timestamp = toSafeDate(child.birthDate).getTime()
        if (Number.isFinite(timestamp)) return timestamp
      }
      if (typeof child.age === 'number' && child.age >= 0)
        return now - child.age * 30.4375 * 86400000
      return Number.POSITIVE_INFINITY
    }
    children.sort((a, b) => {
      const first = birthOrder(a)
      const second = birthOrder(b)
      return (
        (first === second ? 0 : first - second) ||
        a.animalNumber.localeCompare(b.animalNumber, 'es', { numeric: true, sensitivity: 'base' })
      )
    })

    // Un grupo por parto documentado; sin evidencia cada hijo queda separado.
    const childIds = new Set(children.map((child) => child.id))
    const familyKeys = new Map<string, string>()
    for (const breeding of breedings) {
      for (const info of breeding.femaleBreedingInfo ?? []) {
        if (!info.actualBirthDate || !info.offspring?.length) continue
        const groupKey = `${info.femaleId}-${toSafeDate(info.actualBirthDate).getTime()}`
        for (const id of info.offspring) {
          if (childIds.has(id)) familyKeys.set(id, groupKey)
        }
      }
    }
    // Respaldos antiguos: el parto puede existir en records aunque no tenga empadre.
    for (const child of children) {
      const birthRecord = child.records?.find(
        (record) =>
          !record.undoneAt &&
          record.details?.legacyEventType === 'BIRTH' &&
          record.details?.legacyEventId,
      )
      if (birthRecord) familyKeys.set(child.id, `birth-${birthRecord.details!.legacyEventId}`)
    }
    // Partos de la versión actual sin empadre: el comprobante de la madre
    // identifica exactamente los documentos de crías creados en ese movimiento.
    for (const mother of allAnimals) {
      for (const record of mother.records ?? []) {
        if (record.eventType !== 'parto' || record.undoneAt) continue
        for (const entry of record.undoData?.documents ?? []) {
          if (entry.before !== null || !entry.path.startsWith('animals/')) continue
          const childId = entry.path.slice('animals/'.length)
          const child = children.find((candidate) => candidate.id === childId)
          if (child && (child.motherId === mother.id || child.motherId === mother.animalNumber)) {
            familyKeys.set(child.id, `parto-${mother.id}-${record.id}`)
          }
        }
      }
    }
    const grouped = new Map<string, Animal[]>()
    for (const child of children) {
      const groupKey = familyKeys.get(child.id) ?? child.id
      const group = grouped.get(groupKey) ?? []
      group.push(child)
      grouped.set(groupKey, group)
    }
    const childGroups: Animal[][] = []
    let visibleChildren = 0
    for (const group of grouped.values()) {
      if (visibleChildren >= 20) break
      childGroups.push(group)
      visibleChildren += group.length
    }

    // Hermanos
    const motherId = animal.motherId
    const fatherId = animal.fatherId
    let fullCount = 0
    let maternalCount = 0
    let paternalCount = 0

    if (motherId || fatherId) {
      for (const a of allAnimals) {
        if (a.id === animalId) continue
        const matchMother = sameParent(motherId, a.motherId, mother)
        const matchFather = sameParent(fatherId, a.fatherId, father)
        if (matchMother && matchFather) fullCount++
        else if (matchMother) maternalCount++
        else if (matchFather) paternalCount++
      }
    }

    return {
      mother,
      father,
      maternalGM,
      maternalGF,
      paternalGM,
      paternalGF,
      children,
      childGroups,
      visibleChildren,
      fullCount,
      maternalCount,
      paternalCount,
    }
  }, [animal.id, animal.motherId, animal.fatherId, animal.animalNumber, allAnimals, breedings])

  // Siblings for modal
  const modalSiblings = useMemo(() => {
    if (!siblingModal) return []
    const result: Animal[] = []
    for (const a of allAnimals) {
      if (a.id === animal.id || result.length >= MAX_SIBLINGS_MODAL) continue
      const matchMother = sameParent(animal.motherId, a.motherId, tree.mother)
      const matchFather = sameParent(animal.fatherId, a.fatherId, tree.father)
      if (siblingModal === 'completos' && matchMother && matchFather) result.push(a)
      else if (siblingModal === 'madre' && matchMother && !matchFather) result.push(a)
      else if (siblingModal === 'padre' && matchFather && !matchMother) result.push(a)
    }
    return result
  }, [
    siblingModal,
    animal.id,
    animal.motherId,
    animal.fatherId,
    allAnimals,
    tree.mother,
    tree.father,
  ])

  const { mother, father, maternalGM, maternalGF, paternalGM, paternalGF } = tree
  const hasSiblings = tree.fullCount > 0 || tree.maternalCount > 0 || tree.paternalCount > 0

  const tag = (relative: Animal, current = false, compact = false) => (
    <button
      type="button"
      key={relative.id}
      aria-label={`${current ? 'Volver a la ficha de' : 'Ver ficha de'} ${relative.animalNumber}`}
      aria-haspopup={current ? undefined : 'dialog'}
      onClick={() => (current && onCurrentAnimal ? onCurrentAnimal() : setSelected(relative))}
      className="inline-flex min-h-11 min-w-0 max-w-full cursor-pointer items-center justify-center rounded-md hover:shadow-sm focus-visible:outline-2 focus-visible:outline-green-700"
    >
      <AnimalBadges
        animal={relative}
        ageFormat="rounded"
        variant="tag"
        compact={compact}
        highlighted={current}
        showSpecies={false}
        showState={false}
        showStateLabel={false}
      />
    </button>
  )
  const node = (relative: Animal | null, label: string, compact = false) => (
    <div className="flex min-w-0 flex-col items-center text-center">
      <span className="text-xs font-medium text-slate-500">{label}</span>
      {relative ? (
        tag(relative, false, compact)
      ) : (
        <span className="my-1 h-9 w-24 max-w-[90%] rounded-md border border-dashed border-slate-400">
          <span className="sr-only">Sin ficha</span>
        </span>
      )}
    </div>
  )
  const fork = (
    <div aria-hidden="true" className="flex flex-col items-center">
      <div className="h-3 w-1/2 rounded-b-md border-x border-b border-slate-300" />
      <div className="h-3 w-px bg-slate-300" />
    </div>
  )
  const branch = (parent: Animal | null, label: string, gm: Animal | null, gf: Animal | null) => (
    <div className="flex min-w-0 flex-col justify-end">
      {(gm || gf) && (
        <>
          <div className="grid min-w-0 grid-cols-1 @[28rem]:grid-cols-[repeat(auto-fit,minmax(6.75rem,1fr))]">
            {gm && node(gm, label === 'Madre' ? 'Abuela mat.' : 'Abuela pat.', true)}
            {gf && node(gf, label === 'Madre' ? 'Abuelo mat.' : 'Abuelo pat.', true)}
          </div>
          {gm && gf ? <div className="hidden @[28rem]:block">{fork}</div> : null}
          <div
            aria-hidden="true"
            className={`mx-auto h-3 w-px bg-slate-300 ${gm && gf ? '@[28rem]:hidden' : ''}`}
          />
        </>
      )}
      {node(parent, label)}
    </div>
  )

  return (
    <div className="@container">
      <div className="grid grid-cols-2">
        {branch(mother, 'Madre', maternalGM, maternalGF)}
        {branch(father, 'Padre', paternalGM, paternalGF)}
      </div>
      {fork}
      <div className="text-center">
        {tag(animal, true)}

        {hasSiblings && (
          <aside aria-label="Hermanos" className="mt-3">
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
              Hermanos
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {tree.fullCount > 0 && (
                <button
                  type="button"
                  aria-label={`Ver ${tree.fullCount} hermanos completos`}
                  onClick={() => setSiblingModal('completos')}
                  className="flex min-h-9 cursor-pointer items-center justify-between gap-1 rounded-md border border-gray-200 bg-white px-2.5 text-xs text-gray-600 transition-colors hover:border-green-300 hover:bg-green-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500 focus-visible:ring-offset-1"
                >
                  <span>Completos</span>
                  <span className="font-semibold text-gray-800">{tree.fullCount}</span>
                </button>
              )}
              {tree.maternalCount > 0 && (
                <button
                  type="button"
                  aria-label={`Ver ${tree.maternalCount} medios hermanos por madre`}
                  onClick={() => setSiblingModal('madre')}
                  className="flex min-h-9 cursor-pointer items-center justify-between gap-1 rounded-md border border-gray-200 bg-white px-2.5 text-xs text-gray-600 transition-colors hover:border-green-300 hover:bg-green-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500 focus-visible:ring-offset-1"
                >
                  <span>1/2 madre</span>
                  <span className="font-semibold text-gray-800">{tree.maternalCount}</span>
                </button>
              )}
              {tree.paternalCount > 0 && (
                <button
                  type="button"
                  aria-label={`Ver ${tree.paternalCount} medios hermanos por padre`}
                  onClick={() => setSiblingModal('padre')}
                  className="flex min-h-9 cursor-pointer items-center justify-between gap-1 rounded-md border border-gray-200 bg-white px-2.5 text-xs text-gray-600 transition-colors hover:border-green-300 hover:bg-green-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500 focus-visible:ring-offset-1"
                >
                  <span>1/2 padre</span>
                  <span className="font-semibold text-gray-800">{tree.paternalCount}</span>
                </button>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* ═══ DESCENDENCIA ═══ */}
      {tree.children.length > 0 && (
        <div className="mt-1">
          <div aria-hidden="true" className="mx-auto h-5 w-px bg-slate-300" />

          <div className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-2 text-center">
            Hijos ({tree.children.length})
          </div>

          {/* Lista de hijos */}
          <div className="flex flex-wrap justify-center gap-1.5">
            {tree.childGroups.map((group, index) => (
              <React.Fragment key={group[0].id}>
                {index > 0 && (
                  <span
                    aria-hidden="true"
                    className="mx-1 h-5 w-0.5 shrink-0 self-center rounded-full bg-slate-400"
                  />
                )}
                <span
                  className="inline-flex max-w-full flex-wrap items-center justify-center gap-1.5"
                  role={group.length > 1 ? 'group' : undefined}
                  aria-label={group.length > 1 ? 'Hermanos del mismo parto registrado' : undefined}
                >
                  {group.map((child) => tag(child))}
                </span>
              </React.Fragment>
            ))}
          </div>
          {tree.children.length > tree.visibleChildren && (
            <p className="text-[10px] text-gray-400 text-center mt-1">
              +{tree.children.length - tree.visibleChildren} hijos mas
            </p>
          )}
        </div>
      )}

      {/* ═══ Modal hermanos ═══ */}
      {siblingModal && (
        <Modal
          isOpen={true}
          title={
            siblingModal === 'completos'
              ? `Hermanos completos (${tree.fullCount})`
              : siblingModal === 'madre'
                ? `Medios hermanos — madre (${tree.maternalCount})`
                : `Medios hermanos — padre (${tree.paternalCount})`
          }
          onClose={() => setSiblingModal(null)}
        >
          <div className="flex flex-wrap gap-2 p-1">
            {modalSiblings.map((sib) => tag(sib))}
            {(siblingModal === 'completos'
              ? tree.fullCount
              : siblingModal === 'madre'
                ? tree.maternalCount
                : tree.paternalCount) > MAX_SIBLINGS_MODAL && (
              <p className="text-xs text-gray-400 text-center py-2">
                Mostrando {MAX_SIBLINGS_MODAL} de{' '}
                {siblingModal === 'completos'
                  ? tree.fullCount
                  : siblingModal === 'madre'
                    ? tree.maternalCount
                    : tree.paternalCount}
              </p>
            )}
          </div>
        </Modal>
      )}
      {selected && (
        <ModalAnimalDetails animal={selected} isOpen onClose={() => setSelected(null)} />
      )}
    </div>
  )
}

export default AnimalFamilyTree
