'use client'

import type { FarmExpense } from '@mi-granja/shared/types/expenses'
import { collection, onSnapshot, query, where } from 'firebase/firestore'
import { useEffect, useMemo, useState } from 'react'
import { consolidateExpenses } from '@/lib/expenses'
import { db } from '@/lib/firebase'
import type { Animal, AnimalRecordDocument } from '@/types/animals'

interface Sources {
  farmId: string
  expenses?: FarmExpense[]
  records?: AnimalRecordDocument[]
  error?: boolean
}

export function useStatisticsExpenses(farmId: string | undefined, animals: Animal[]) {
  const [sources, setSources] = useState<Sources>()
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    setSources(undefined)
    if (!farmId) return
    let active = true
    const update = (patch: Partial<Sources>) => {
      if (active) setSources((current) => ({ ...current, farmId, ...patch }))
    }
    const failed = () => update({ error: true })
    const scope = where('farmId', '==', farmId)
    const expenses = onSnapshot(
      query(collection(db, 'expenses'), scope),
      (snapshot) => {
        update({
          expenses: snapshot.docs.map((doc) => ({ ...doc.data(), id: doc.id }) as FarmExpense),
        })
      },
      failed,
    )
    const records = onSnapshot(
      query(collection(db, 'animalRecords'), scope, where('type', 'in', ['expense', 'health'])),
      (snapshot) => {
        update({
          records: snapshot.docs.map(
            (doc) => ({ ...doc.data(), id: doc.id }) as AnimalRecordDocument,
          ),
        })
      },
      failed,
    )
    return () => {
      active = false
      expenses()
      records()
    }
  }, [farmId, retry])
  const rows = useMemo(
    () =>
      farmId && sources?.farmId === farmId && sources.expenses && sources.records
        ? consolidateExpenses(sources.expenses, animals, sources.records, farmId)
        : undefined,
    [farmId, sources, animals],
  )
  return {
    rows,
    error: sources?.farmId === farmId && sources?.error,
    reload: () => setRetry((n) => n + 1),
  }
}
