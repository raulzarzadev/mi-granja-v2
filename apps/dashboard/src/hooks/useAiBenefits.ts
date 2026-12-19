'use client'

import { useEffect, useState } from 'react'
import { auth } from '@/lib/firebase'
import { PLAN_TIER_IDS, type PlanTierId } from '@/types/billing'

type AiBenefits = Record<PlanTierId, number>

export function useAiBenefits() {
  const [benefits, setBenefits] = useState<AiBenefits | null>(null)
  const [error, setError] = useState('')
  const loadBenefits = async (signal?: AbortSignal) => {
    setError('')
    try {
      const token = await auth.currentUser?.getIdToken()
      if (!token) throw new Error('Sesión no disponible')
      const response = await fetch('/api/billing/ai-benefits', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
        signal,
      })
      const data = await response.json()
      if (!response.ok || !PLAN_TIER_IDS.every((id) => Number.isFinite(data.aiMonthlyUsd?.[id])))
        throw new Error('No se pudieron cargar los límites de IA.')
      if (!signal?.aborted) setBenefits(data.aiMonthlyUsd)
    } catch {
      if (!signal?.aborted) setError('No se pudieron cargar los límites de IA.')
    }
  }
  useEffect(() => {
    const abort = new AbortController()
    void loadBenefits(abort.signal)
    return () => abort.abort()
  }, [])
  return { benefits, error, loadBenefits }
}
