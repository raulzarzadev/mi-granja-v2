'use client'

import { useEffect, useState } from 'react'
import { authFetch } from '@/lib/auth-fetch'

export interface AiUsageSummary {
  queries: number
  tokens: number
  cost: number
  missing: number
}

export function AiUsageDetails({ usage }: { usage: AiUsageSummary }) {
  const { queries, tokens, cost, missing } = usage
  return (
    <section className="space-y-1 rounded-lg bg-gray-50 p-4 text-sm text-gray-600 [overflow-wrap:anywhere]">
      <h3 className="font-semibold text-gray-900">Consumo histórico de IA</h3>
      <p>
        {queries.toLocaleString('es-MX')} {queries === 1 ? 'consulta' : 'consultas'} ·{' '}
        {tokens.toLocaleString('es-MX')} tokens
      </p>
      {queries > 0 && missing < queries && (
        <p>
          Costo reportado{missing > 0 ? ' (parcial)' : ''}{' '}
          <strong className="text-gray-900">{cost.toFixed(4)} USD</strong>
        </p>
      )}
      {missing > 0 && (
        <p className="text-amber-800">
          {missing.toLocaleString('es-MX')} {missing === 1 ? 'consulta' : 'consultas'} sin costo
          informado.
        </p>
      )}
    </section>
  )
}

export default function AdminAiUsageSummary({ userId }: { userId: string }) {
  const [usage, setUsage] = useState<AiUsageSummary | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      try {
        const response = await authFetch(
          `/api/admin/ai-access?${new URLSearchParams({ userId })}`,
          { signal, cache: 'no-store' },
        )
        if (!response.ok) throw new Error()
        const { usage } = await response.json()
        if (!usage) throw new Error()
        if (!signal.aborted) setUsage(usage)
      } catch {
        if (!signal.aborted) setFailed(true)
      }
    }
    void load()
    return () => controller.abort()
  }, [userId, attempt])
  if (usage) return <AiUsageDetails usage={usage} />
  if (!failed)
    return (
      <p role="status" className="text-sm text-gray-600">
        Cargando consumo de IA…
      </p>
    )
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-2 rounded-lg bg-amber-50 px-4 text-sm text-amber-900">
      <p>No se pudo cargar el consumo de IA.</p>
      <button
        type="button"
        className="min-h-11 cursor-pointer underline hover:text-amber-700"
        onClick={() => {
          setFailed(false)
          setAttempt((n) => n + 1)
        }}
      >
        Reintentar
      </button>
    </div>
  )
}
