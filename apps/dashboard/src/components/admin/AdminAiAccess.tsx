'use client'
import { useEffect, useState } from 'react'
import { useAppFeedback } from '@/components/AppFeedbackProvider'
import { Modal } from '@/components/Modal'
import { authFetch } from '@/lib/auth-fetch'

interface Access {
  today: string
  enabled: boolean
  until: string | null
  usage: { queries: number; tokens: number; cost: number; missing: number }
}

export default function AdminAiAccess({
  userId,
  email,
  onClose,
}: {
  userId: string
  email: string
  onClose: () => void
}) {
  const url = `/api/admin/ai-access?${new URLSearchParams({ userId })}`
  const { notify } = useAppFeedback()
  const [initial, setInitial] = useState<Access | null>(null)
  const [mode, setMode] = useState('plan')
  const [until, setUntil] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const res = await authFetch(url, { signal: controller.signal, cache: 'no-store' })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error)
        if (controller.signal.aborted) return
        setInitial(data)
        setMode(!data.enabled ? 'plan' : data.until ? 'date' : 'always')
        setUntil(data.enabled ? (data.until ?? '') : '')
      } catch (e) {
        if (!controller.signal.aborted)
          setError(e instanceof Error ? e.message : 'No se pudo cargar el permiso.')
      }
    }
    void load()
    return () => controller.abort()
  }, [url])
  const enabled = mode !== 'plan'
  const end = mode === 'date' ? until : null
  const changed = initial && (enabled !== initial.enabled || (enabled && end !== initial.until))
  async function save() {
    if (!changed || saving) return
    setSaving(true)
    setError('')
    try {
      const res = await authFetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled, until: end }),
      })
      if (!res.ok) throw new Error((await res.json()).error)
      notify('Permiso de IA guardado', 'success')
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar el permiso.')
      setSaving(false)
    }
  }
  return (
    <Modal
      isOpen
      title="IA ilimitada"
      size="md"
      mobileSheet
      onClose={() => {
        if (!saving) onClose()
      }}
      footer={
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="min-h-11 rounded-lg border px-4"
            disabled={saving}
            onClick={onClose}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="min-h-11 rounded-lg bg-green-700 px-4 font-semibold text-white disabled:opacity-50"
            disabled={
              !changed || saving || (mode === 'date' && (!until || until < (initial?.today ?? '')))
            }
            onClick={save}
          >
            {saving ? 'Guardando…' : 'Guardar acceso'}
          </button>
        </div>
      }
    >
      <div className="space-y-4 text-sm">
        <p className="break-all font-semibold">{email}</p>
        {initial ? (
          <>
            <label className="block font-medium">
              Acceso del usuario
              <select
                disabled={saving}
                value={mode}
                onChange={(e) => setMode(e.target.value)}
                className="mt-1 block min-h-11 w-full rounded-lg border bg-white px-3"
              >
                <option value="plan">Según su plan</option>
                <option value="always">IA ilimitada permanente</option>
                <option value="date">IA ilimitada hasta una fecha</option>
              </select>
            </label>
            {mode === 'date' && (
              <label className="block">
                Último día incluido (hora de Mazatlán)
                <input
                  type="date"
                  required
                  min={initial.today}
                  disabled={saving}
                  value={until}
                  onChange={(e) => setUntil(e.target.value)}
                  className="mt-1 block min-h-11 w-full rounded-lg border px-3"
                />
              </label>
            )}
            {!initial.enabled && initial.until && (
              <p>El permiso anterior venció el {initial.until}.</p>
            )}
            <p className="text-slate-600">
              El acceso ilimitado cubre el chat y la lectura de aretes. El proveedor sigue cobrando
              por uso. El usuario conserva su plan y sus créditos.
            </p>
            <div className="rounded-lg bg-slate-50 p-3">
              <h3 className="font-semibold">Consumo histórico</h3>
              <p>
                {initial.usage.queries.toLocaleString('es-MX')} consultas ·{' '}
                {initial.usage.tokens.toLocaleString('es-MX')} tokens
              </p>
              <p>Costo reportado en USD {initial.usage.cost.toFixed(4)}</p>
              {initial.usage.missing > 0 && (
                <p>{initial.usage.missing} consultas sin costo informado.</p>
              )}
            </div>
          </>
        ) : (
          !error && <p>Cargando permiso…</p>
        )}
        {error && (
          <p role="alert" className="text-red-700">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
