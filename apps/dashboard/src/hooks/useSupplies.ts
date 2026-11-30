'use client'
import type { FarmSupply, SupplyMovement } from '@mi-granja/shared/types/supplies'
import { collection, onSnapshot, query, where } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import type { RootState } from '@/features/store'
import { toDate } from '@/lib/dates'
import { db } from '@/lib/firebase'

export function useSupplies(enabled: boolean, withMovements = false) {
  const farmId = useSelector((state: RootState) => state.farm?.currentFarm?.id)
  const userId = useSelector((state: RootState) => state.auth?.user?.id)
  const scope = `${farmId}:${userId}:${withMovements}`
  const [state, setState] = useState({
    scope: '',
    items: [] as FarmSupply[],
    movements: [] as SupplyMovement[],
    loaded: false,
    movementsLoaded: false,
    error: '',
  })
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!enabled || !farmId || !userId) return
    setState({
      scope,
      items: [],
      movements: [],
      loaded: false,
      movementsLoaded: !withMovements,
      error: '',
    })
    const failed = (error: unknown) => {
      console.error('Error leyendo insumos', error)
      setState((current) =>
        current.scope === scope
          ? { ...current, error: 'No se pudieron cargar los insumos. Inténtalo de nuevo.' }
          : current,
      )
    }
    const off = onSnapshot(
      query(collection(db, 'supplies'), where('farmId', '==', farmId)),
      (snapshot) => {
        const items = snapshot.docs
          .map(
            (item) =>
              ({
                ...item.data(),
                id: item.id,
                createdAt: toDate(item.data().createdAt),
                updatedAt: toDate(item.data().updatedAt),
              }) as FarmSupply,
          )
          .sort((a, b) => a.name.localeCompare(b.name, 'es'))
        setState((current) =>
          current.scope === scope ? { ...current, items, loaded: true } : current,
        )
      },
      failed,
    )
    const offMoves = withMovements
      ? onSnapshot(
          query(collection(db, 'supplyMovements'), where('farmId', '==', farmId)),
          (snapshot) => {
            const movements = snapshot.docs
              .map(
                (item) =>
                  ({
                    ...item.data(),
                    id: item.id,
                    date: toDate(item.data().date),
                    createdAt: toDate(item.data().createdAt),
                  }) as SupplyMovement,
              )
              .sort((a, b) => b.date.getTime() - a.date.getTime())
            setState((current) =>
              current.scope === scope ? { ...current, movements, movementsLoaded: true } : current,
            )
          },
          failed,
        )
      : () => {}
    return () => {
      off()
      offMoves()
    }
  }, [scope, enabled, farmId, userId, retry, withMovements])
  const matches = enabled && state.scope === scope
  return {
    items: matches ? state.items : [],
    movements: matches ? state.movements : [],
    loading: enabled && (!matches || !state.loaded || !state.movementsLoaded),
    error: matches ? state.error : '',
    reload: () => setRetry((value) => value + 1),
  }
}
