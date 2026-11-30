'use client'
import type { FarmEquipment } from '@mi-granja/shared/types/equipment'
import type { FarmExpense } from '@mi-granja/shared/types/expenses'
import { collection, onSnapshot, query, where } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import type { RootState } from '@/features/store'
import { toDate } from '@/lib/dates'
import { db } from '@/lib/firebase'

export function useEquipment(enabled: boolean, withExpenses = false) {
  const farmId = useSelector((state: RootState) => state.farm?.currentFarm?.id)
  const userId = useSelector((state: RootState) => state.auth?.user?.id)
  const scope = `${farmId}:${userId}:${withExpenses}`
  const [state, setState] = useState({
    scope: '',
    items: [] as FarmEquipment[],
    expenses: [] as FarmExpense[],
    loaded: false,
    expensesLoaded: false,
    error: '',
  })
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!enabled || !farmId || !userId) return
    setState({
      scope,
      items: [],
      expenses: [],
      loaded: false,
      expensesLoaded: !withExpenses,
      error: '',
    })
    const failed = (error: unknown) => {
      console.error('Error leyendo equipamiento', error)
      setState((current) =>
        current.scope === scope
          ? { ...current, error: 'No se pudo cargar el equipamiento. Inténtalo de nuevo.' }
          : current,
      )
    }
    const off = onSnapshot(
      query(collection(db, 'equipment'), where('farmId', '==', farmId)),
      (snapshot) => {
        const items = snapshot.docs
          .map((item) => {
            const data = item.data()
            return {
              ...data,
              id: item.id,
              ...(data.acquiredAt ? { acquiredAt: toDate(data.acquiredAt) } : {}),
              createdAt: toDate(data.createdAt),
              updatedAt: toDate(data.updatedAt),
            } as FarmEquipment
          })
          .sort((a, b) => a.name.localeCompare(b.name, 'es'))
        setState((current) =>
          current.scope === scope ? { ...current, items, loaded: true } : current,
        )
      },
      failed,
    )
    const offExpenses = withExpenses
      ? onSnapshot(
          query(collection(db, 'expenses'), where('farmId', '==', farmId)),
          (snapshot) => {
            const expenses = snapshot.docs
              .map(
                (item) =>
                  ({ ...item.data(), id: item.id, date: toDate(item.data().date) }) as FarmExpense,
              )
              .sort((a, b) => b.date.getTime() - a.date.getTime())
            setState((current) =>
              current.scope === scope ? { ...current, expenses, expensesLoaded: true } : current,
            )
          },
          failed,
        )
      : () => {}
    return () => {
      off()
      offExpenses()
    }
  }, [scope, enabled, farmId, userId, withExpenses, retry])
  const matches = enabled && state.scope === scope
  return {
    items: matches ? state.items : [],
    expenses: matches ? state.expenses : [],
    loading: enabled && (!matches || !state.loaded || !state.expensesLoaded),
    error: matches ? state.error : '',
    reload: () => setRetry((value) => value + 1),
  }
}
