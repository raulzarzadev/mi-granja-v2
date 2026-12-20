import type { SaleCompletionSummary } from '@/components/ModalSaleForm'
import { animalDeathReasonLabels } from '@/lib/animal-discharge'
import { normalizeAnimalSearch } from '@/lib/animal-search'
import { ANIMAL_BREEDING_CONFIGS } from '@/lib/animalBreedingConfig'
import { toDate } from '@/lib/dates'
import { describeParentCross } from '@/lib/inbreeding'
import type {
  commitCentralRecord as ClientCommitCentralRecord,
  commitMovement as ClientCommitMovement,
  undoMovement as ClientUndoMovement,
  MovementChange,
  MovementContext,
  MovementPlan,
} from '@/lib/record-movements'
import type { BirthRecord } from '@/types'
import type {
  Animal,
  AnimalDeathReason,
  AnimalRecord,
  MilkingSession,
  RecordCategory,
  RecordSeverity,
} from '@/types/animals'
import { record_category_labels } from '@/types/animals'
import type { BreedingRecord } from '@/types/breedings'
import { breedingUpdateAnimalIds, buildBreedingUpdatePlan } from './breeding-update-service'
import { farmDateKey } from './farm-calendar'
import { preparePregnancyConfirmation } from './pregnancy-confirmation'

export type HealthMovementInput = {
  /** Categoría principal. Si se envía `categories`, se usa su primer elemento. */
  category: Exclude<RecordCategory, 'general'>
  /** Todas las categorías de la atención (p. ej. vacuna + desparasitación). */
  categories?: Exclude<RecordCategory, 'general'>[]
  title: string
  date: Date
  description?: string
  severity?: RecordSeverity
  isResolved?: boolean
  resolvedDate?: Date
  treatment?: string
  nextDueDate?: Date
  batch?: string
  veterinarian?: string
  cost?: number
}

export interface MovementTransport {
  commitMovement: typeof ClientCommitMovement
  commitCentralRecord: typeof ClientCommitCentralRecord
  undoMovement: typeof ClientUndoMovement
}

export function createRecordMovementService(
  animals: Animal[],
  context: MovementContext,
  transport: MovementTransport,
) {
  const { commitMovement, commitCentralRecord, undoMovement } = transport
  const validateDate = (date: Date) => {
    if (!Number.isFinite(date.getTime()) || date.getTime() > Date.now())
      throw new Error('La fecha debe ser válida y no estar en el futuro.')
  }
  const active = (animal: any) => {
    if (!animal || (animal.status ?? 'activo') !== 'activo')
      throw new Error('Selecciona animales activos.')
  }
  const validateBreedingAge = (animal: any, at: Date) => {
    const birth = toDate(animal?.birthDate)
    if (!birth) return
    const minMonths = ANIMAL_BREEDING_CONFIGS[animal.type as Animal['type']]?.minBreedingAge
    if (!minMonths) throw new Error('La especie del animal no es válida.')
    const calendar = (date: Date) => {
      if (!context.timeZone) return date
      const [y, m, d] = farmDateKey(date, context.timeZone).split('-').map(Number)
      return new Date(y, m - 1, d)
    }
    const born = calendar(birth)
    const eligibleAt = new Date(born.getFullYear(), born.getMonth() + minMonths, born.getDate())
    if (calendar(at) < eligibleAt)
      throw new Error('Un animal aún no tenía la edad reproductiva en la fecha indicada.')
  }
  const validateSelectedAnimals = (ids: string[]) => {
    const uniqueIds = [...new Set(ids)]
    if (!uniqueIds.length) throw new Error('Selecciona al menos un animal.')
    for (const animalId of uniqueIds) {
      const animal = animals.find((candidate) => candidate.id === animalId)
      if (!animal || (animal.farmId && animal.farmId !== context.farmId))
        throw new Error('Un animal no pertenece a la granja o ya no existe.')
      active(animal)
    }
    return uniqueIds
  }
  const execute = (
    id: string,
    ids: string[],
    extra: string[],
    build: Parameters<typeof commitMovement>[4],
  ) => commitMovement(context, id, ids, extra, build)

  return {
    context,
    confirmPregnancy: (
      id: string,
      record: BreedingRecord,
      femaleIds: string[],
      referenceDate: Date,
    ) => {
      const updated = preparePregnancyConfirmation(
        record,
        animals,
        femaleIds,
        referenceDate,
        context.timeZone,
      )
      const updates = {
        breedingDate: updated.breedingDate,
        femaleBreedingInfo: updated.femaleBreedingInfo,
        status: updated.status ?? 'active',
      }
      return execute(
        id,
        breedingUpdateAnimalIds(record, updates),
        [`breedingRecords/${record.id}`],
        (docs) => {
          const currentAnimals = animals.map((animal) => ({
            ...animal,
            ...(docs.get(`animals/${animal.id}`) ?? {}),
          }))
          preparePregnancyConfirmation(
            record,
            currentAnimals,
            femaleIds,
            referenceDate,
            context.timeZone,
          )
          return buildBreedingUpdatePlan(record, updates, updates, docs)
        },
      )
    },
    finishBreeding: (id: string, record: BreedingRecord) => {
      if (record.status === 'finished') throw new Error('El empadre ya está terminado.')
      return execute(
        id,
        breedingUpdateAnimalIds(record, {}),
        [`breedingRecords/${record.id}`],
        (docs) =>
          buildBreedingUpdatePlan(record, { status: 'finished' }, { status: 'finished' }, docs),
      )
    },
    updateBreeding: (
      id: string,
      currentRecord: BreedingRecord,
      updates: Partial<BreedingRecord>,
      updateData: Record<string, unknown> = updates,
      deleteRecord = false,
    ) =>
      execute(
        id,
        breedingUpdateAnimalIds(currentRecord, updates),
        [`breedingRecords/${currentRecord.id}`],
        (docs) => buildBreedingUpdatePlan(currentRecord, updates, updateData, docs, deleteRecord),
      ),
    undo: (record: AnimalRecord) => undoMovement(context, record),
    unconfirmPregnancy: (id: string, animalId: string) =>
      execute(id, [animalId], [], (docs) => {
        const animal = docs.get(`animals/${animalId}`)
        if (!animal?.pregnantAt) throw new Error('El animal no tiene gestación activa.')
        return {
          changes: [
            {
              path: `animals/${animalId}`,
              data: {
                pregnantAt: null,
                pregnantBy: null,
                pregnantBreedingRecordId: null,
                pregnantBreedingId: null,
              },
            },
          ],
          record: {
            type: 'event',
            category: 'other',
            eventType: 'monta',
            title: 'Confirmación de gestación retirada',
            date: new Date(),
          },
        }
      }),
    death: (id: string, ids: string[], date: Date, reason: AnimalDeathReason, notes: string) => {
      validateDate(date)
      if (!animalDeathReasonLabels[reason]) throw new Error('Selecciona el motivo de la muerte.')
      return execute(id, ids, [], (docs) => {
        const changes = ids.map((animalId) => {
          active(docs.get(`animals/${animalId}`))
          return {
            path: `animals/${animalId}`,
            data: {
              status: 'muerto',
              statusAt: date,
              statusNotes: [animalDeathReasonLabels[reason], notes].filter(Boolean).join(' · '),
              deathInfo: { reason, date, description: notes },
            },
          }
        })
        return {
          changes,
          record: {
            type: 'event',
            category: 'other',
            eventType: 'muerte',
            title: 'Muerte registrada',
            date,
            description: notes,
            notes,
            details: { Motivo: animalDeathReasonLabels[reason] },
          },
        }
      })
    },
    wean: (
      id: string,
      ids: string[],
      date: Date,
      destination: 'engorda' | 'reproductor',
      notes: string,
    ) => {
      validateDate(date)
      const mothers = animals.filter((a) =>
        ids.some((childId) => {
          const child = animals.find((c) => c.id === childId)
          return child?.motherId === a.id || child?.motherId === a.animalNumber
        }),
      )
      const siblings = animals.filter((a) =>
        mothers.some((m) => a.motherId === m.id || a.motherId === m.animalNumber),
      )
      return execute(
        id,
        ids,
        [...mothers, ...siblings].map((a) => `animals/${a.id}`),
        (docs) => {
          const changes: MovementChange[] = ids.map((animalId) => {
            const animal = docs.get(`animals/${animalId}`)
            active(animal)
            if (animal?.isWeaned || animal?.stage !== 'cria')
              throw new Error('Solo se pueden destetar crías activas sin destetar.')
            return {
              path: `animals/${animalId}`,
              data: {
                isWeaned: true,
                weanedAt: date,
                stage: destination === 'engorda' ? 'engorda' : 'juvenil',
                weaningDestination: destination,
              },
            }
          })
          for (const mother of mothers) {
            const current = docs.get(`animals/${mother.id}`)
            if (!current) throw new Error('Madre no encontrada.')
            const remains = siblings.some((s) => {
              const child = docs.get(`animals/${s.id}`)
              return (
                !ids.includes(s.id) &&
                child &&
                (child.status ?? 'activo') === 'activo' &&
                !child.isWeaned &&
                child.stage === 'cria' &&
                (child.motherId === mother.id || child.motherId === mother.animalNumber)
              )
            })
            if (!remains)
              changes.push({
                path: `animals/${mother.id}`,
                data: {
                  weanedMotherAt: date,
                  ...(current.lactationPurpose === 'dairy' || current.lactationPurpose === 'dual'
                    ? { lactationStatus: 'active' }
                    : { lactationStatus: 'dry', birthedAt: null, driedAt: date }),
                },
              })
          }
          return {
            changes,
            record: {
              type: 'event',
              category: 'other',
              eventType: 'destete',
              title: 'Destete registrado',
              date,
              notes,
              description: notes,
              details: {
                Destino: destination === 'engorda' ? 'Engorda' : 'Juvenil para reproducción',
              },
            },
          }
        },
      )
    },
    breeding: (
      id: string,
      data: Omit<BreedingRecord, 'id' | 'farmerId' | 'createdAt' | 'updatedAt'>,
    ) => {
      const date = data.breedingDate ? new Date(data.breedingDate) : new Date()
      validateDate(date)
      const femaleIds = data.femaleBreedingInfo.map((f) => f.femaleId)
      if (!femaleIds.length || femaleIds.includes(data.maleId))
        throw new Error('Selecciona un macho y hembras compatibles.')
      const ids = [data.maleId, ...new Set(femaleIds)]
      const path = `breedingRecords/${id}`
      return execute(id, ids, [path], (docs) => {
        const male = docs.get(`animals/${data.maleId}`)
        active(male)
        if (male?.gender !== 'macho') throw new Error('Selecciona un macho reproductor.')
        validateBreedingAge(male, date)
        const changes: MovementChange[] = ids.map((animalId) => ({
          path: `animals/${animalId}`,
          data: {},
        }))
        for (const info of data.femaleBreedingInfo) {
          const female = docs.get(`animals/${info.femaleId}`)
          active(female)
          if (female?.gender !== 'hembra' || female.type !== male?.type || female.pregnantAt)
            throw new Error('Las hembras deben ser compatibles y no tener gestación activa.')
          validateBreedingAge(female, date)
          if (info.pregnancyConfirmedDate) {
            changes.find((c) => c.path === `animals/${info.femaleId}`)!.data = {
              pregnantAt: new Date(info.pregnancyConfirmedDate),
              pregnantBy: data.maleId,
              pregnantBreedingRecordId: id,
              pregnantBreedingId: data.breedingId ?? '',
            }
          }
        }
        changes.push({
          path,
          create: true,
          data: {
            ...data,
            breedingDate: date,
            farmId: context.farmId,
            farmerId: context.userId,
            createdAt: new Date(),
            status: data.status ?? 'active',
          },
        })
        return {
          changes,
          record: {
            type: 'event',
            category: 'other',
            eventType: 'monta',
            title: `Empadre ${data.breedingId ?? ''}`.trim(),
            date,
            notes: data.notes ?? '',
            description: data.notes ?? '',
            details: {
              Macho: male?.animalNumber ?? data.maleId,
              Hembras: femaleIds.map((f) => docs.get(`animals/${f}`)?.animalNumber ?? f).join(', '),
              'ID de empadre': data.breedingId ?? id,
            },
          },
        }
      })
    },
    sale: (id: string, summary: SaleCompletionSummary) => {
      validateDate(summary.date)
      const path = `sales/${id}`
      return execute(id, summary.animalIds, [path], (docs) => {
        if (!(summary.pricePerKg > 0)) throw new Error('Ingresa un precio válido.')
        const changes: MovementChange[] = summary.animalIds.map((animalId) => {
          active(docs.get(`animals/${animalId}`))
          const weight = summary.animalWeights?.[animalId]
          if (!weight || weight <= 0) throw new Error('Ingresa el peso de cada animal.')
          return {
            path: `animals/${animalId}`,
            data: {
              status: 'vendido',
              statusAt: summary.date,
              availableToSaleAt: null,
              soldInfo: {
                date: summary.date,
                buyer: summary.buyer ?? '',
                weight,
                price: Math.round((summary.pricePerKg * weight) / 1000),
              },
            },
          }
        })
        changes.push({
          path,
          create: true,
          data: {
            farmId: context.farmId,
            farmerId: context.userId,
            createdBy: context.userId,
            updatedBy: context.userId,
            createdAt: new Date(),
            status: 'completed',
            date: summary.date,
            pricePerKg: summary.pricePerKg,
            priceType: summary.priceType ?? 'en_pie',
            buyer: summary.buyer ?? '',
            notes: summary.notes ?? '',
            animals: summary.animalIds.map((animalId) => ({
              animalId,
              animalNumber: docs.get(`animals/${animalId}`)?.animalNumber ?? '',
              weight: summary.animalWeights?.[animalId],
            })),
          },
        })
        return {
          changes,
          record: {
            type: 'event',
            category: 'other',
            eventType: 'venta',
            title: 'Venta registrada',
            date: summary.date,
            notes: summary.notes ?? '',
            description: summary.notes ?? '',
            details: {
              Comprador: summary.buyer || 'Sin especificar',
              'Precio por kg': `$${(summary.pricePerKg / 100).toFixed(2)}`,
              Total: `$${(summary.totalPriceCentavos / 100).toFixed(2)}`,
            },
          },
        }
      })
    },
    weight: (id: string, animalId: string, date: Date, weightGrams: number, notes: string) => {
      validateDate(date)
      if (!Number.isFinite(weightGrams) || weightGrams <= 0)
        throw new Error('Ingresa un peso mayor que cero.')
      return execute(id, [animalId], [], (docs) => {
        const animal = docs.get(`animals/${animalId}`)
        active(animal)
        const weightKg = (weightGrams / 1000).toLocaleString('es-MX', {
          maximumFractionDigits: 1,
        })
        return {
          changes: [
            {
              path: `animals/${animalId}`,
              data: { weight: weightGrams },
            },
          ],
          record: {
            type: 'weight',
            category: 'general',
            title: `${weightKg} kg`,
            date,
            weightGrams,
            notes,
            description: notes,
          },
        }
      })
    },
    milk: (
      id: string,
      animalId: string,
      date: Date,
      amountMl: number,
      session: MilkingSession,
      notes: string,
    ) => {
      validateDate(date)
      if (!Number.isFinite(amountMl) || amountMl <= 0)
        throw new Error('Ingresa una cantidad de leche mayor que cero.')
      return execute(id, [animalId], [], (docs) => {
        const animal = docs.get(`animals/${animalId}`)
        active(animal)
        if (animal?.gender !== 'hembra')
          throw new Error('Sólo se puede registrar leche en hembras.')
        const nextPurpose =
          animal.lactationPurpose === 'offspring' ? 'dual' : (animal.lactationPurpose ?? 'dairy')
        const liters = (amountMl / 1000).toLocaleString('es-MX', {
          maximumFractionDigits: 3,
        })
        const sessionLabel =
          session === 'morning' ? 'Mañana' : session === 'afternoon' ? 'Tarde' : 'Noche'
        return {
          changes: [
            {
              path: `animals/${animalId}`,
              data: {
                lactationStatus: 'active',
                lactationPurpose: nextPurpose,
                driedAt: null,
              },
            },
          ],
          record: {
            type: 'milk',
            category: 'general',
            title: `Ordeño · ${liters} L`,
            date,
            amountMl: Math.round(amountMl),
            session,
            notes,
            description: notes,
            details: { Cantidad: `${liters} L`, Turno: sessionLabel },
          },
        }
      })
    },
    health: (id: string, ids: string[], input: HealthMovementInput) => {
      validateDate(input.date)
      const title = input.title.trim()
      if (!title) throw new Error('Ingresa el nombre de la vacuna, medicamento o atención.')
      const categories = [
        ...new Set(input.categories?.length ? input.categories : [input.category]),
      ].filter(Boolean)
      if (!categories.length) throw new Error('Selecciona el tipo de atención sanitaria.')
      if (input.nextDueDate && !Number.isFinite(input.nextDueDate.getTime()))
        throw new Error('La próxima fecha de atención no es válida.')
      if (input.resolvedDate) validateDate(input.resolvedDate)
      if (input.cost != null && (!Number.isFinite(input.cost) || input.cost < 0))
        throw new Error('Ingresa un costo válido.')

      const selectedIds = validateSelectedAnimals(ids)
      const description = input.description?.trim() ?? ''
      const treatment = input.treatment?.trim() ?? ''
      const batch = input.batch?.trim() ?? ''
      const veterinarian = input.veterinarian?.trim() ?? ''

      return commitCentralRecord(context, id, selectedIds, {
        type: 'health',
        category: categories[0],
        categories,
        title,
        date: input.date,
        description,
        notes: description,
        ...(input.severity ? { severity: input.severity } : {}),
        ...(input.isResolved ? { isResolved: true } : {}),
        ...(input.resolvedDate ? { resolvedDate: input.resolvedDate } : {}),
        ...(treatment ? { treatment } : {}),
        ...(input.nextDueDate ? { nextDueDate: input.nextDueDate } : {}),
        ...(batch ? { batch } : {}),
        ...(veterinarian ? { veterinarian } : {}),
        ...(input.cost != null ? { cost: input.cost } : {}),
        details: {
          Tipo: categories.map((category) => record_category_labels[category]).join(', '),
          ...(treatment ? { Tratamiento: treatment } : {}),
          ...(input.nextDueDate
            ? { 'Próxima fecha': input.nextDueDate.toLocaleDateString('es-MX') }
            : {}),
        },
      })
    },
    birth: (
      id: string,
      form: BirthRecord,
      breeding: BreedingRecord | null,
      effectiveDate?: Date,
    ) => {
      const date = effectiveDate ?? new Date(`${form.birthDate}T${form.birthTime || '00:00'}:00`)
      validateDate(date)
      if (!form.offspring.length || form.offspring.length > 50)
        throw new Error('Agrega entre 1 y 50 crías por registro.')
      const numbers = new Set<string>()
      for (const child of form.offspring) {
        const number = normalizeAnimalSearch(child.animalNumber)
        if (
          !number ||
          numbers.has(number) ||
          animals.some((animal) => normalizeAnimalSearch(animal.animalNumber) === number)
        )
          throw new Error('Cada cría debe tener un ID único que no exista en la granja.')
        numbers.add(number)
      }
      const childPaths = form.offspring.map((_, i) => `animals/${id}-cria-${i}`)
      const extra = [...childPaths, ...(breeding ? [`breedingRecords/${breeding.id}`] : [])]
      return execute(id, [form.animalId], extra, (docs) => {
        const mother = docs.get(`animals/${form.animalId}`)
        active(mother)
        if (mother?.gender !== 'hembra' || !mother.pregnantAt)
          throw new Error('Selecciona una hembra con gestación activa.')
        const pregnancyDate = toDate(mother.pregnantAt)
        const motherBirth = toDate(mother.birthDate)
        if ((pregnancyDate && date < pregnancyDate) || (motherBirth && date <= motherBirth))
          throw new Error(
            'El parto debe ser posterior al nacimiento de la madre y no anterior a la gestación.',
          )
        const fatherId = mother.pregnantBy ?? breeding?.maleId ?? null
        const father =
          fatherId &&
          (animals.find((a) => a.id === fatherId) ??
            animals.find((a) => a.animalNumber === fatherId))
        const inbreedingPercentAtBirth = father
          ? describeParentCross({ ...mother, id: form.animalId } as Animal, father, animals)
              ?.percentage
          : undefined
        const changes: MovementChange[] = [
          {
            path: `animals/${form.animalId}`,
            data: {
              birthedAt: date,
              lactationStatus: 'active',
              lactationPurpose:
                mother.lactationPurpose === 'dairy'
                  ? 'dual'
                  : (mother.lactationPurpose ?? 'offspring'),
              driedAt: null,
              pregnantAt: null,
              pregnantBy: null,
              pregnantBreedingRecordId: null,
              pregnantBreedingId: null,
            },
          },
        ]
        for (const [i, child] of form.offspring.entries()) {
          const kg = Number(child.weight)
          if (child.weight && (!Number.isFinite(kg) || kg < 0))
            throw new Error('Peso de cría inválido.')
          changes.push({
            path: childPaths[i],
            create: true,
            data: {
              animalNumber: child.animalNumber.trim(),
              type: mother.type,
              stage: 'cria',
              weight: kg > 0 ? Math.round(kg * 1000) : null,
              birthDate: date,
              gender: child.gender,
              motherId: form.animalId,
              fatherId,
              ...(inbreedingPercentAtBirth != null ? { inbreedingPercentAtBirth } : {}),
              notes: [child.color, child.healthIssues].filter(Boolean).join(' · '),
              status: child.status === 'muerto' ? 'muerto' : 'activo',
              ...(child.status === 'muerto' ? { statusAt: date } : {}),
              farmId: context.farmId,
              farmerId: context.userId,
              createdAt: new Date(),
            },
          })
        }
        if (breeding) {
          const current = docs.get(`breedingRecords/${breeding.id}`)
          if (!current) throw new Error('Empadre no encontrado.')
          changes.push({
            path: `breedingRecords/${breeding.id}`,
            data: {
              femaleBreedingInfo: current.femaleBreedingInfo.map((info: any) =>
                info.femaleId === form.animalId
                  ? {
                      ...info,
                      actualBirthDate: date,
                      outcome: 'calved',
                      offspring: [
                        ...(info.offspring ?? []),
                        ...childPaths.map((p) => p.split('/')[1]),
                      ],
                    }
                  : info,
              ),
            },
          })
        }
        return {
          changes,
          record: {
            type: 'birth',
            category: 'general',
            eventType: 'parto',
            title: `Parto: ${form.offspring.length} crías`,
            date,
            notes: form.notes ?? '',
            description: form.notes ?? '',
            details: {
              Madre: mother.animalNumber,
              Crías: form.offspring
                .map(
                  (c) =>
                    `#${c.animalNumber} (${c.gender}, ${c.status}${c.weight ? `, ${c.weight} kg` : ''})`,
                )
                .join(', '),
            },
          },
        } as MovementPlan
      })
    },
  }
}
