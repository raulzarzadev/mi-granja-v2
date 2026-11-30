'use client'
import { SupplyDomainError } from '@mi-granja/shared/lib/supplies'
import type { FarmExpense, FarmExpenseInput } from '@mi-granja/shared/types/expenses'
import { collection, onSnapshot, orderBy, query, Timestamp, where } from 'firebase/firestore'
import { useEffect, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { setExpenses } from '@/features/expenses/expensesSlice'
import { serializeObj } from '@/features/libs/serializeObj'
import type { RootState } from '@/features/store'
import { useExpenseAccess } from '@/hooks/useExpenseAccess'
import { toDate } from '@/lib/dates'
import { validateExpense } from '@/lib/expenses'
import { db } from '@/lib/firebase'
import { writeFarmExpense } from '@/lib/supply-transactions'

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
      if (error instanceof SupplyDomainError) throw error
      console.error('Error guardando gasto', error)
      throw new Error('No se pudo guardar el cambio. Conservamos tus datos para reintentar.')
    } finally {
      busy.current = false
      setSaving(false)
    }
  }
  const save = async (input: FarmExpenseInput, id?: string) => {
    const error = validateExpense(input)
    if (error) throw new Error(error)
    await mutate(() => writeFarmExpense(db, farm!.id, user!.id, input, id))
  }
  const remove = (id: string) => mutate(() => writeFarmExpense(db, farm!.id, user!.id, null, id))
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
