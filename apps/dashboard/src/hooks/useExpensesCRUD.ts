'use client'
import type { FarmExpense, FarmExpenseInput } from '@mi-granja/shared/types/expenses'
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore'
import { useEffect, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { setExpenses } from '@/features/expenses/expensesSlice'
import { serializeObj } from '@/features/libs/serializeObj'
import type { RootState } from '@/features/store'
import { useExpenseAccess } from '@/hooks/useExpenseAccess'
import { toDate, toLocalDateStart } from '@/lib/dates'
import { validateExpense } from '@/lib/expenses'
import { db } from '@/lib/firebase'

export function useExpensesCRUD(month = new Date(), subscribe = true) {
  const dispatch = useDispatch()
  const farm = useSelector((state: RootState) => state.farm.currentFarm)
  const user = useSelector((state: RootState) => state.auth.user)
  const saved = useSelector((state: RootState) => state.expenses)
  const allowed = useExpenseAccess()
  const scope = `${farm?.id}:${user?.id}:${month.getFullYear()}-${month.getMonth()}`
  const [status, setStatus] = useState({ scope: '', loading: true, error: '' })
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!subscribe || !allowed || !farm?.id || !user?.id) return
    setStatus({ scope, loading: true, error: '' })
    const start = new Date(month.getFullYear(), month.getMonth() - 1, 1)
    const end = new Date(month.getFullYear(), month.getMonth() + 1, 1)
    return onSnapshot(
      query(
        collection(db, 'expenses'),
        where('farmId', '==', farm.id),
        where('date', '>=', Timestamp.fromDate(start)),
        where('date', '<', Timestamp.fromDate(end)),
        orderBy('date', 'desc'),
      ),
      (snapshot) => {
        const items = snapshot.docs.map((item) => {
          const data = item.data()
          return {
            ...data,
            id: item.id,
            date: toDate(data.date),
            createdAt: toDate(data.createdAt),
            updatedAt: toDate(data.updatedAt),
          } as FarmExpense
        })
        dispatch(setExpenses({ scope, items: serializeObj(items) }))
        setStatus({ scope, loading: false, error: '' })
      },
      (error) => {
        console.error('No se pudieron cargar gastos', error)
        dispatch(setExpenses({ scope, items: [] }))
        setStatus({
          scope,
          loading: false,
          error: 'No se pudieron cargar los gastos. Inténtalo de nuevo.',
        })
      },
    )
  }, [allowed, farm?.id, user?.id, scope, retry, subscribe])
  const mutate = async (action: () => Promise<void>) => {
    if (!allowed || !farm?.id || !user?.id)
      throw new Error('Solo el dueño, administradores y gerentes pueden gestionar gastos.')
    if (busy.current) throw new Error('Espera a que termine el guardado.')
    busy.current = true
    setSaving(true)
    try {
      await action()
    } catch (error) {
      console.error('Error guardando gasto', error)
      throw new Error('No se pudo guardar el cambio. Conservamos tus datos para reintentar.')
    } finally {
      busy.current = false
      setSaving(false)
    }
  }
  const assertOwn = async (id: string) => {
    const ref = doc(db, 'expenses', id)
    const snapshot = await getDoc(ref)
    if (!snapshot.exists() || snapshot.data().farmId !== farm?.id)
      throw new Error('Gasto no disponible')
    return ref
  }
  const save = async (input: FarmExpenseInput, id?: string) => {
    const error = validateExpense(input)
    if (error) throw new Error(error)
    await mutate(async () => {
      const payload = {
        amountCents: input.amountCents,
        category: input.category,
        date: Timestamp.fromDate(toLocalDateStart(input.date)),
        concept: input.concept.trim(),
        supplier: input.supplier?.trim() || '',
        notes: input.notes?.trim() || '',
        animalIds: [...new Set(input.animalIds || [])],
        updatedAt: Timestamp.now(),
      }
      if (id) await updateDoc(await assertOwn(id), payload)
      else
        await setDoc(doc(collection(db, 'expenses')), {
          ...payload,
          farmId: farm!.id,
          createdBy: user!.id,
          createdAt: Timestamp.now(),
        })
    })
  }
  const remove = (id: string) =>
    mutate(async () => {
      await deleteDoc(await assertOwn(id))
    })
  return {
    allowed,
    expenses: allowed && saved?.scope === scope ? saved.items : [],
    isLoading: allowed && (status.scope !== scope || status.loading),
    error: allowed && status.scope === scope ? status.error : '',
    saving,
    save,
    remove,
    reload: () => setRetry((value) => value + 1),
  }
}
