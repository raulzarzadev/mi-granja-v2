'use client'

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'
import { useCallback, useMemo, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { addAnimalRecord } from '@/features/animalRecords/animalRecordsSlice'
import { selectAnimalsWithComputedStage } from '@/features/animals/animalsSelectors'
import { setAnimals } from '@/features/animals/animalsSlice'
import { setError } from '@/features/auth/authSlice'
import { serializeObj } from '@/features/libs/serializeObj'
import { RootState } from '@/features/store'
import { useAdminActions } from '@/lib/adminActions'
import {
  trackAnimalCreated,
  trackAnimalDeleted,
  trackAnimalUpdated,
  trackRecordCreated,
} from '@/lib/analytics/track'
import {
  animalIdentityMatchesSearch,
  animalMatchesSearch,
  normalizeAnimalSearch,
} from '@/lib/animal-search'
import { computeAnimalStage, isActiveCalf } from '@/lib/animal-utils'
import {
  type AnimalRegistrationInput,
  animalNumberReservationKey,
  buildRegisteredAnimal,
  validateAnimalRegistration,
} from '@/lib/domain/animal-registration-service'
import { animalAreaAssignment } from '@/lib/domain/farm-area-service'
import { db } from '@/lib/firebase'
import {
  Animal,
  type AnimalMilkRecord,
  AnimalRecord,
  AnimalRecordDocument,
  AnimalStatus,
  type AnimalWeightRecord,
  WeanNextStage,
} from '@/types/animals'

function latestWeightGrams(records: AnimalRecord[]): number | null {
  const latest = records
    .filter(
      (record): record is AnimalWeightRecord =>
        record.type === 'weight' &&
        !record.undoneAt &&
        typeof record.weightGrams === 'number' &&
        record.weightGrams > 0,
    )
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0]
  return latest?.weightGrams ?? null
}

const EMPTY_ANIMAL_RECORDS: AnimalRecordDocument[] = []

/**
 * Hook personalizado para el manejo de animales
 * Gestiona CRUD operations con Firestore y estado global con Redux
 */

export const useAnimalCRUD = () => {
  const dispatch = useDispatch()
  const { user } = useSelector((state: RootState) => state.auth)
  const { currentFarm } = useSelector((state: RootState) => state.farm)
  const { wrapWithAdminMetadata } = useAdminActions()
  // Animales con `computedStage` pre-calculado (usa breedingRecords + lista completa)
  const storedAnimals = useSelector(selectAnimalsWithComputedStage)
  const animalRecords = useSelector(
    (state: RootState) => state.animalRecords?.records ?? EMPTY_ANIMAL_RECORDS,
  )

  // Los registros masivos viven en su propio documento. Se mezclan sólo en
  // memoria para mantener compatibles las pantallas que consumen `animal.records`.
  const animals = useMemo(() => {
    if (animalRecords.length === 0) return storedAnimals

    const recordsByAnimal = new Map<string, AnimalRecordDocument[]>()
    for (const record of animalRecords) {
      for (const animalId of record.animals) {
        const records = recordsByAnimal.get(animalId) || []
        records.push(record)
        recordsByAnimal.set(animalId, records)
      }
    }

    return storedAnimals.map((animal) => {
      const existingIds = new Set((animal.records || []).map((record) => record.id))
      const additionalRecords = (recordsByAnimal.get(animal.id) || [])
        .filter((record) => !existingIds.has(record.id))
        .map((record) => ({
          ...record,
          appliedToAnimals: record.appliedToAnimals ?? record.animals,
        }))
      return additionalRecords.length > 0
        ? { ...animal, records: [...(animal.records || []), ...additionalRecords] }
        : animal
    })
  }, [animalRecords, storedAnimals])

  const [isLoading, setIsLoading] = useState(false)

  const createMany = async (inputs: AnimalRegistrationInput[], linkedMother?: Animal) => {
    if (!inputs.length || inputs.length > 50) throw new Error('Agrega entre 1 y 50 animales.')
    if (!user?.id) {
      dispatch(setError('Usuario no autenticado'))
      throw new Error('Usuario no autenticado')
    }
    if (!currentFarm?.id) {
      dispatch(setError('Selecciona o crea una granja antes de crear animales'))
      throw new Error('No hay granja seleccionada')
    }

    setIsLoading(true)
    try {
      const now = new Date()
      const context = { userId: user.id, farmId: currentFarm.id }
      const numbers = new Set<string>()
      const knownAnimals =
        linkedMother && !animals.some((a) => a.id === linkedMother.id)
          ? [...animals, linkedMother]
          : animals
      const entries = inputs.map((input) => {
        validateAnimalRegistration(input, knownAnimals, now)
        const number = normalizeAnimalSearch(input.animalNumber)
        if (numbers.has(number)) throw new Error('Cada cría necesita un ID diferente.')
        numbers.add(number)
        const data = wrapWithAdminMetadata(
          buildRegisteredAnimal(input, context, now),
          'Creación de animal',
        )
        return {
          data,
          ref: doc(collection(db, 'animals')),
          reservation: doc(
            db,
            'animalNumberReservations',
            animalNumberReservationKey(context.farmId, data.animalNumber),
          ),
        }
      })
      await runTransaction(db, async (tx) => {
        if (linkedMother) {
          const snapshot = await tx.get(doc(db, 'animals', linkedMother.id))
          const current = snapshot.data()
          if (
            !current ||
            current.farmId !== context.farmId ||
            current.gender !== 'hembra' ||
            (current.status ?? 'activo') !== 'activo' ||
            current.pregnantAt ||
            inputs.some(
              (input) => input.motherId !== linkedMother.id || input.type !== current.type,
            )
          ) {
            throw new Error(
              'Revisa la madre antes de continuar. Su registro cambió durante la captura.',
            )
          }
        }
        await Promise.all(
          entries.map(async ({ data, reservation }) => {
            const snapshot = await tx.get(reservation)
            if (!snapshot.exists()) return
            const reservedId = snapshot.data().animalId
            if (typeof reservedId !== 'string' || reservedId.includes('/'))
              throw new Error('El ID del animal no está disponible.')
            const reservedAnimal = await tx.get(doc(db, 'animals', reservedId))
            if (
              reservedAnimal.exists() &&
              normalizeAnimalSearch(reservedAnimal.data().animalNumber || '') ===
                normalizeAnimalSearch(data.animalNumber)
            ) {
              throw new Error(`Ya existe un animal con el ID “${data.animalNumber}”.`)
            }
          }),
        )
        for (const { data, ref, reservation } of entries) {
          tx.set(ref, data)
          tx.set(reservation, {
            farmId: context.farmId,
            animalId: ref.id,
            animalNumber: data.animalNumber,
          })
        }
      })
      for (const { data } of entries) trackAnimalCreated({ species: data.type, breed: data.breed })
      return entries.map(({ ref }) => ref.id)
    } catch (error) {
      console.error('Error al registrar animales', error)
      const errorMessage = error instanceof Error ? error.message : 'Error al crear el animal'
      dispatch(setError(errorMessage))
      throw error
    } finally {
      setIsLoading(false)
    }
  }

  const create = async (input: AnimalRegistrationInput) => (await createMany([input]))[0]

  const update = async (animalId: string, updateData: Partial<Animal>) => {
    if (!user?.id) {
      dispatch(setError('Usuario no autenticado'))
      return
    }

    console.log({ updateData })
    setIsLoading(true)
    try {
      const animalRef = doc(db, 'animals', animalId)
      const now = new Date()
      let updatedData: Partial<Animal> & { updatedAt: Date } = {
        ...updateData,
        updatedAt: now,
      }

      // Si cambia el peso resumido, agregar el evento al historial unificado.
      const hasWeightInUpdate = typeof updateData.weight === 'number' && updateData.weight > 0
      const callerAlreadyPushedHistory = updateData.records !== undefined
      if (hasWeightInUpdate && !callerAlreadyPushedHistory) {
        const existing = animals.find((a) => a.id === animalId)
        if (existing && existing.weight !== updateData.weight) {
          const newWeight = updateData.weight as number
          const weightKg = (newWeight / 1000).toFixed(1)
          const weightRecord: AnimalRecord = {
            id: crypto.randomUUID(),
            type: 'weight',
            category: 'general',
            title: `${weightKg} kg`,
            weightGrams: newWeight,
            date: now,
            createdAt: now,
            createdBy: user.id,
          }
          updatedData = {
            ...updatedData,
            records: [...(existing.records || []), weightRecord],
          }
        }
      }

      // Añadir metadata de admin si se está haciendo impersonación
      updatedData = wrapWithAdminMetadata(updatedData, 'Actualización de animal')

      await updateDoc(animalRef, updatedData)
      const fieldsChanged = Object.keys(updateData)
      trackAnimalUpdated({
        field_changed: fieldsChanged[0],
        fields_changed: fieldsChanged,
      })
    } catch (error) {
      console.error('Error actualizando animal:', error)
      const errorMessage = error instanceof Error ? error.message : 'Error actualizando animal'
      dispatch(setError(errorMessage))
      throw error
    } finally {
      setIsLoading(false)
    }
  }

  // Eliminar animal
  const remove = async (animalId: string) => {
    if (!user?.id) {
      dispatch(setError('Usuario no autenticado'))
      return
    }

    setIsLoading(true)
    try {
      const animal = animals.find((a) => a.id === animalId)
      await deleteDoc(doc(db, 'animals', animalId))
      trackAnimalDeleted({ species: animal?.type })
    } catch (error) {
      console.error('Error deleting animal:', error)
      const errorMessage = error instanceof Error ? error.message : 'Error al eliminar el animal'
      dispatch(setError(errorMessage))
      throw error
    } finally {
      setIsLoading(false)
    }
  }

  // Marcar destete (wean)
  // engorda → stage directo a 'engorda'
  // reproductor → stage a 'juvenil' (luego pasa a reproductor)
  const wean = async (
    animalId: string,
    opts?: {
      weanDate?: Date
      stageDecision?: WeanNextStage
      notes?: string
    },
  ) => {
    const nextStage: Animal['stage'] = opts?.stageDecision === 'engorda' ? 'engorda' : 'juvenil'
    const updateData: Partial<Animal> = {
      isWeaned: true,
      weanedAt: opts?.weanDate || new Date(),
      stage: nextStage,
    }
    if (opts?.stageDecision) {
      updateData.weaningDestination = opts.stageDecision
    }
    if (opts?.notes) updateData.notes = opts?.notes
    await update(animalId, updateData)

    // Si fue la última cría sin destetar, cerrar sólo la lactancia destinada a crías.
    // Las hembras de leche o doble propósito continúan lactando después del destete.
    const cria = animals.find((animal) => animal.id === animalId)
    if (!cria?.motherId) return
    const mother = animals.find(
      (animal) => animal.id === cria.motherId || animal.animalNumber === cria.motherId,
    )
    if (!mother) return
    const hasOtherUnweanedOffspring = animals.some(
      (animal) =>
        animal.id !== animalId &&
        (animal.motherId === mother.id || animal.motherId === mother.animalNumber) &&
        isActiveCalf(animal),
    )
    if (hasOtherUnweanedOffspring) return

    const weanedMotherAt = opts?.weanDate || new Date()
    const keepsMilking = mother.lactationPurpose === 'dairy' || mother.lactationPurpose === 'dual'
    await update(mother.id, {
      weanedMotherAt,
      ...(keepsMilking
        ? { lactationStatus: 'active' }
        : {
            lactationStatus: 'dry',
            birthedAt: null,
            driedAt: weanedMotherAt,
          }),
    })
  }

  // Buscar animales por ID
  const get = (animalId: string) => {
    return new Promise<Animal | null>((resolve, reject) => {
      if (!user?.id) {
        dispatch(setError('Usuario no autenticado'))
        return resolve(null)
      }

      const animalRef = doc(db, 'animals', animalId)
      getDoc(animalRef)
        .then((docSnapshot) => {
          if (docSnapshot.exists()) {
            const data = docSnapshot.data() as Animal
            resolve({
              ...data,
              id: docSnapshot.id,
              createdAt: data.createdAt,
              updatedAt: data.updatedAt,
            })
          } else {
            resolve(null)
          }
        })
        .catch((error) => {
          console.error('Error fetching animal:', error)
          const errorMessage = error instanceof Error ? error.message : 'Error al obtener el animal'
          dispatch(setError(errorMessage))
          reject(error)
        })
    })
  }
  /**
   * Listener en tiempo real para animales de la granja.
   * Retorna función unsubscribe para limpiar el listener.
   */
  const getFarmAnimals = (): (() => void) | undefined => {
    if (!currentFarm?.id) return undefined

    const q = query(
      collection(db, 'animals'),
      where('farmId', '==', currentFarm.id),
      orderBy('createdAt', 'desc'),
    )

    return onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => {
          return { id: d.id, ...d.data() } as Animal
        })
        dispatch(setAnimals(serializeObj(list)))
      },
      (error) => {
        console.error('Animals listener error:', error)
        dispatch(setError('Error sincronizando animales'))
      },
    )
  }

  /**
   * Query one-time para animales por status (muerto, vendido, perdido).
   * No afecta el store global — retorna resultados directamente.
   */
  const queryAnimalsByStatus = useCallback(
    async (status: AnimalStatus): Promise<Animal[]> => {
      if (!currentFarm?.id) return []
      const q = query(
        collection(db, 'animals'),
        where('farmId', '==', currentFarm.id),
        where('status', '==', status),
        orderBy('createdAt', 'desc'),
      )
      const snapshot = await getDocs(q)
      return serializeObj(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })) as Animal[])
    },
    [currentFarm?.id],
  )

  const animalsStats = () => {
    const stats = {
      total: animals.length,
      byType: {} as Record<string, number>,
      byStage: {} as Record<string, number>,
      byGender: {} as Record<string, number>,
    }

    animals.forEach((animal) => {
      // Por tipo
      stats.byType[animal.type] = (stats.byType[animal.type] || 0) + 1

      // Por etapa
      stats.byStage[animal.stage] = (stats.byStage[animal.stage] || 0) + 1

      // Por género
      stats.byGender[animal.gender] = (stats.byGender[animal.gender] || 0) + 1
    })

    return stats
  }

  const animalsFiltered = (
    filters: {
      type?: string
      breed?: string
      stage?: string
      gender?: string
      search?: string
      includeInactive?: boolean
      status?: AnimalStatus
    },
    baseList?: Animal[],
  ) => {
    const list = baseList ?? animals
    return list.filter((animal) => {
      const status: AnimalStatus = animal.status || 'activo'
      // Si se especifica un status, filtrar por ese status y no aplicar la exclusión de inactivos
      if (filters.status) {
        if (status !== filters.status) return false
      } else {
        if (!filters.includeInactive && status !== 'activo') return false
      }
      if (filters.type && animal.type !== filters.type) return false
      if (filters.breed && animal.breed !== filters.breed) return false
      if (filters.stage && computeAnimalStage(animal) !== filters.stage) return false
      if (filters.gender && animal.gender !== filters.gender) return false
      if (filters.search && !animalMatchesSearch(animal, filters.search)) return false
      return true
    })
  }

  // Marcar estado del animal (muerto, vendido, perdido, activo)
  const markStatus = async (
    animalId: string,
    data: {
      status: Exclude<AnimalStatus, 'activo'> | 'activo'
      statusAt?: Date
      statusNotes?: string
      deathInfo?: Animal['deathInfo']
      soldInfo?: Animal['soldInfo']
      lostInfo?: Animal['lostInfo']
    },
  ) => {
    const effectiveStatusAt = data.statusAt || new Date()
    const updateData: Partial<Animal> = {
      status: data.status,
      statusAt: effectiveStatusAt,
    }

    if (data.statusNotes) updateData.statusNotes = data.statusNotes
    if (data.deathInfo) updateData.deathInfo = data.deathInfo
    if (data.soldInfo) updateData.soldInfo = data.soldInfo
    if (data.lostInfo) updateData.lostInfo = data.lostInfo
    await update(animalId, updateData)
  }

  // Marcar como encontrado si estaba perdido
  const markFound = async (animalId: string) => {
    try {
      await markStatus(animalId, {
        status: 'activo',
        statusNotes: 'animal encontrado',
      })
    } catch {
      console.log('No se pudo marcar como encontrado el animal:', animalId)
    }
  }

  // === FUNCIONES DE HISTORIAL CLÍNICO (LEGACY) ===

  // Helper para limpiar campos undefined
  const cleanUndefinedFields = <T extends Record<string, any>>(obj: T): T => {
    const cleaned = {} as T
    Object.keys(obj).forEach((key) => {
      if (obj[key] !== undefined) {
        cleaned[key as keyof T] = obj[key]
      }
    })
    return cleaned
  }

  // (Eliminadas en favor del sistema unificado de registros)

  // === FUNCIONES DE EVENTOS DE SANIDAD (LEGACY) ===
  // Eliminadas en favor del sistema unificado de registros

  // === SISTEMA UNIFICADO DE REGISTROS ===

  // Agregar registro unificado
  const addRecord = async (
    animalId: string,
    recordData: Omit<AnimalRecord, 'id' | 'createdAt' | 'createdBy'>,
  ) => {
    if (!user?.id) {
      dispatch(setError('Usuario no autenticado'))
      return undefined
    }

    const animal = animals.find((a) => a.id === animalId)
    if (!animal) {
      dispatch(setError('Animal no encontrado'))
      return undefined
    }

    const cleanedRecordData = cleanUndefinedFields(recordData)

    const newRecord: AnimalRecord = cleanUndefinedFields({
      ...cleanedRecordData,
      id: crypto.randomUUID(),
      createdAt: new Date(),
      createdBy: user.id,
    })

    const updatedRecords = [...(animal.records || []), newRecord]

    await update(animalId, { records: updatedRecords })
    trackRecordCreated({
      record_type: newRecord.type,
      category: newRecord.category,
    })
    console.log('Registro agregado al animal:', animalId)
    return newRecord.id
  }

  // Actualizar registro
  const updateRecord = async (
    animalId: string,
    recordId: string,
    updateData: Partial<AnimalRecord>,
  ) => {
    if (!user?.id) {
      dispatch(setError('Usuario no autenticado'))
      return
    }

    const animal = animals.find((a) => a.id === animalId)
    if (!animal || !animal.records) {
      dispatch(setError('Animal o registros no encontrados'))
      return
    }

    const cleanedUpdateData = cleanUndefinedFields(updateData)

    const updatedRecords = animal.records.map((record) =>
      record.id === recordId
        ? cleanUndefinedFields({
            ...record,
            ...cleanedUpdateData,
            updatedAt: new Date(),
          })
        : record,
    )

    await update(animalId, { records: updatedRecords })
    console.log('Registro actualizado:', recordId)
  }

  // Eliminar registro
  const removeRecord = async (animalId: string, recordId: string) => {
    if (!user?.id) {
      dispatch(setError('Usuario no autenticado'))
      return
    }

    const animal = animals.find((a) => a.id === animalId)
    if (!animal || !animal.records) {
      dispatch(setError('Animal o registros no encontrados'))
      return
    }

    const removedRecord = animal.records.find((record) => record.id === recordId)
    const updatedRecords = animal.records.filter((record) => record.id !== recordId)

    await update(animalId, {
      records: updatedRecords,
      ...(removedRecord?.type === 'weight' ? { weight: latestWeightGrams(updatedRecords) } : {}),
    })
    console.log('Registro eliminado:', recordId)
  }

  // Resolver caso clínico
  const resolveRecord = async (animalId: string, recordId: string, treatment?: string) => {
    if (!user?.id) {
      dispatch(setError('Usuario no autenticado'))
      return
    }

    const updateData: Partial<AnimalRecord> = {
      isResolved: true,
      resolvedDate: new Date(),
      ...(treatment ? { treatment } : {}),
    }

    await updateRecord(animalId, recordId, updateData)
    console.log('Caso clínico resuelto:', recordId)
  }

  // Reabrir caso clínico
  const reopenRecord = async (animalId: string, recordId: string) => {
    if (!user?.id) {
      dispatch(setError('Usuario no autenticado'))
      return
    }

    const animal = animals.find((a) => a.id === animalId)
    if (!animal || !animal.records) {
      dispatch(setError('Animal o registros no encontrados'))
      return
    }

    const updatedRecords = animal.records.map((record) => {
      if (record.id === recordId) {
        const { resolvedDate: _resolvedDate, ...recordWithoutResolvedDate } = record
        return cleanUndefinedFields({
          ...recordWithoutResolvedDate,
          isResolved: false,
          updatedAt: new Date(),
        })
      }
      return record
    })

    await update(animalId, { records: updatedRecords })
    console.log('Caso clínico reabierto:', recordId)
  }

  // Agregar registro masivo (para vacunas/tratamientos)
  const addBulkRecord = async (
    animalIds: string[],
    recordData: Omit<
      AnimalRecord,
      'id' | 'createdAt' | 'createdBy' | 'appliedToAnimals' | 'isBulkApplication'
    >,
    opts?: { onProgress?: (current: number, total: number) => void },
  ) => {
    if (!user?.id) {
      dispatch(setError('Usuario no autenticado'))
      return undefined
    }

    if (!currentFarm?.id) {
      dispatch(setError('Selecciona una granja antes de crear registros'))
      return undefined
    }

    if (animalIds.length === 0) {
      dispatch(setError('No se han seleccionado animales'))
      return undefined
    }

    const uniqueAnimalIds = [...new Set(animalIds)]
    const cleanedRecordData = cleanUndefinedFields(recordData)

    const newRecord: AnimalRecord = cleanUndefinedFields({
      ...cleanedRecordData,
      id: crypto.randomUUID(),
      appliedToAnimals: uniqueAnimalIds,
      isBulkApplication: true,
      createdAt: new Date(),
      createdBy: user.id,
    })

    const { appliedToAnimals: _appliedToAnimals, ...recordFields } = newRecord
    const recordDocument: AnimalRecordDocument = {
      ...recordFields,
      farmId: currentFarm.id,
      animals: uniqueAnimalIds,
    }

    // Una sola escritura pequeña. No vuelve a enviar los documentos ni los
    // historiales completos de los animales seleccionados.
    await setDoc(doc(db, 'animalRecords', newRecord.id), cleanUndefinedFields(recordDocument))
    dispatch(addAnimalRecord(recordDocument))
    opts?.onProgress?.(uniqueAnimalIds.length, uniqueAnimalIds.length)
    trackRecordCreated({ record_type: newRecord.type, category: newRecord.category })
    console.log('Registro masivo aplicado a:', animalIds.length, 'animales')
    return newRecord.id
  }

  // Obtener próximos vencimientos de registros de sanidad
  const getUpcomingHealthRecords = (daysAhead: number = 30) => {
    const cutoffDate = new Date()
    cutoffDate.setDate(cutoffDate.getDate() + daysAhead)

    const upcoming: Array<{
      animal: Animal
      record: AnimalRecord
      daysUntilDue: number
    }> = []

    animals.forEach((animal) => {
      if (animal.records) {
        animal.records.forEach((record) => {
          if (record.nextDueDate && record.type === 'health') {
            const dueDate = new Date(record.nextDueDate)
            if (dueDate <= cutoffDate) {
              const daysUntilDue = Math.ceil(
                (dueDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24),
              )
              upcoming.push({
                animal,
                record,
                daysUntilDue,
              })
            }
          }
        })
      }
    })

    return upcoming.sort((a, b) => a.daysUntilDue - b.daysUntilDue)
  }

  // Buscar animal en Firestore por coincidencia exacta (animalNumber, name o doc ID)
  // Ignora el status — trae cualquier animal de la granja
  const searchExact = useCallback(
    async (term: string): Promise<Animal[]> => {
      if (!currentFarm?.id || !term.trim()) return []

      const trimmed = term.trim()
      // La lista completa de la granja permite localizar también bajas con
      // variantes del arete; Firestore solo admite igualdad literal en estas consultas.
      const results: Animal[] = animals.filter(
        (animal) =>
          animal.farmId === currentFarm.id && animalIdentityMatchesSearch(animal, trimmed),
      )
      const seenIds = new Set(results.map((animal) => animal.id))

      // 1. Buscar por doc ID directo
      try {
        const docSnap = await getDoc(doc(db, 'animals', trimmed))
        if (docSnap.exists()) {
          const data = docSnap.data()
          if (data.farmId === currentFarm.id && !seenIds.has(docSnap.id)) {
            const animal = serializeObj({ id: docSnap.id, ...data } as Animal)
            results.push(animal)
            seenIds.add(animal.id)
          }
        }
      } catch {
        // ID invalido, ignorar
      }

      // 2. Buscar por animalNumber exacto
      try {
        const q = query(
          collection(db, 'animals'),
          where('farmId', '==', currentFarm.id),
          where('animalNumber', '==', trimmed),
        )
        const snap = await getDocs(q)
        for (const d of snap.docs) {
          if (!seenIds.has(d.id)) {
            results.push(serializeObj({ id: d.id, ...d.data() } as Animal))
            seenIds.add(d.id)
          }
        }
      } catch (e) {
        console.error('searchExact animalNumber error:', e)
      }

      // 3. Buscar por name exacto
      try {
        const q = query(
          collection(db, 'animals'),
          where('farmId', '==', currentFarm.id),
          where('name', '==', trimmed),
        )
        const snap = await getDocs(q)
        for (const d of snap.docs) {
          if (!seenIds.has(d.id)) {
            results.push(serializeObj({ id: d.id, ...d.data() } as Animal))
            seenIds.add(d.id)
          }
        }
      } catch (e) {
        console.error('searchExact name error:', e)
      }

      return results
    },
    [currentFarm?.id, animals],
  )

  // Agregar entrada de peso al historial del animal
  const addWeightEntry = async (
    animalId: string,
    entry: { date: Date; weight: number; notes?: string },
  ) => {
    if (!user?.id) {
      dispatch(setError('Usuario no autenticado'))
      return
    }

    const animal = animals.find((a) => a.id === animalId)
    if (!animal) {
      dispatch(setError('Animal no encontrado'))
      return
    }

    // El pesaje vive únicamente en records[].
    const weightKg = (entry.weight / 1000).toFixed(1)
    const newRecord = {
      id: crypto.randomUUID(),
      type: 'weight' as const,
      category: 'general' as const,
      title: `${weightKg} kg`,
      weightGrams: entry.weight,
      date: entry.date,
      createdAt: new Date(),
      createdBy: user.id,
      ...(entry.notes ? { notes: entry.notes } : {}),
    }
    const updatedRecords = [...(animal.records || []), newRecord]

    await update(animalId, {
      weight: entry.weight,
      records: updatedRecords,
    })
    console.log('Peso registrado para animal:', animalId, entry.weight, 'g')
  }

  // Actualizar un registro de peso dentro del historial unificado.
  const updateWeightRecord = async (
    animalId: string,
    recordId: string,
    newEntry: { date: Date; weight: number; notes?: string },
  ) => {
    const animal = animals.find((a) => a.id === animalId)
    if (!animal) return

    const updatedRecords = (animal.records || []).map((record) => {
      if (record.id === recordId && record.type === 'weight') {
        return {
          ...record,
          date: newEntry.date,
          weightGrams: newEntry.weight,
          title: `${(newEntry.weight / 1000).toFixed(1)} kg`,
          ...(newEntry.notes ? { notes: newEntry.notes } : {}),
          updatedAt: new Date(),
        }
      }
      return record
    })

    await update(animalId, {
      weight: latestWeightGrams(updatedRecords),
      records: updatedRecords,
    })
  }

  const addMilkEntry = async (
    animalId: string,
    entry: Pick<AnimalMilkRecord, 'date' | 'amountMl' | 'session' | 'notes'>,
  ) => {
    if (!user?.id) throw new Error('Usuario no autenticado')
    const animal = animals.find((candidate) => candidate.id === animalId)
    if (!animal) throw new Error('Animal no encontrado')
    if (animal.gender !== 'hembra') throw new Error('Sólo se puede registrar leche en hembras')
    if (!Number.isFinite(entry.amountMl) || entry.amountMl <= 0) {
      throw new Error('La cantidad de leche debe ser mayor que cero')
    }
    if (Number.isNaN(entry.date.getTime())) {
      throw new Error('Selecciona una fecha válida')
    }
    const milkEntryDay = new Date(entry.date)
    const today = new Date()
    milkEntryDay.setHours(0, 0, 0, 0)
    today.setHours(0, 0, 0, 0)
    if (milkEntryDay.getTime() > today.getTime()) {
      throw new Error('La fecha del ordeño no puede estar en el futuro')
    }

    const amountMl = Math.round(entry.amountMl)
    const newRecord: AnimalMilkRecord = {
      id: crypto.randomUUID(),
      type: 'milk',
      category: 'general',
      title: `Ordeño · ${(amountMl / 1000).toLocaleString('es-MX', { maximumFractionDigits: 3 })} L`,
      date: entry.date,
      amountMl,
      session: entry.session,
      ...(entry.notes ? { notes: entry.notes } : {}),
      createdAt: new Date(),
      createdBy: user.id,
    }
    const nextPurpose =
      animal.lactationPurpose === 'offspring' ? 'dual' : (animal.lactationPurpose ?? 'dairy')

    await update(animalId, {
      records: [...(animal.records || []), newRecord],
      lactationStatus: 'active',
      lactationPurpose: nextPurpose,
      driedAt: null,
    })
    trackRecordCreated({ record_type: 'milk', category: 'general' })
  }

  const endLactation = async (animalId: string, endedAt = new Date()) => {
    if (!user?.id) throw new Error('Usuario no autenticado')
    const animal = animals.find((candidate) => candidate.id === animalId)
    if (!animal) throw new Error('Animal no encontrado')
    if (animal.gender !== 'hembra') throw new Error('Sólo las hembras pueden tener lactancia')
    const hasUnweanedOffspring = animals.some(
      (candidate) =>
        (candidate.motherId === animal.id || candidate.motherId === animal.animalNumber) &&
        isActiveCalf(candidate),
    )
    if (hasUnweanedOffspring) {
      throw new Error('Primero desteta las crías activas antes de finalizar la lactancia.')
    }

    await update(animalId, {
      lactationStatus: 'dry',
      driedAt: endedAt,
      birthedAt: null,
    })
  }

  // Asignar (o quitar) el área física actual de un animal.
  // areaId null/'' => sin área. No-op si ya está en esa área.
  const assignArea = async (
    animalId: string,
    areaId: string | null,
    options?: { force?: boolean },
  ) => {
    if (!user?.id) throw new Error('Usuario no autenticado')
    const nextAreaId = areaId || null
    const animal = animals.find((a) => a.id === animalId)
    if (!options?.force && animal && (animal.currentAreaId ?? null) === nextAreaId) return
    await update(animalId, animalAreaAssignment(nextAreaId))
  }

  return {
    animals,
    isLoading,
    create,
    createMany,
    update,
    remove,
    assignArea,
    get,
    getFarmAnimals,
    queryAnimalsByStatus,
    animalsStats,
    animalsFiltered,
    wean,
    markStatus,
    markFound,
    addRecord,
    updateRecord,
    removeRecord,
    resolveRecord,
    reopenRecord,
    addBulkRecord,
    addWeightEntry,
    updateWeightRecord,
    addMilkEntry,
    endLactation,
    getUpcomingHealthRecords,
    searchExact,
  }
}

export type { WeanNextStage } from '@/types/animals'
