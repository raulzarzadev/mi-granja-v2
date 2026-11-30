'use client'
import { FARM_CURRENCIES, getFarmCurrency } from '@mi-granja/shared/lib/currency'
import { useEffect, useId, useRef, useState } from 'react'
import { PiCurrencyCircleDollar } from 'react-icons/pi'
import { useSelector } from 'react-redux'
import Button from '@/components/buttons/Button'
import InputIconSelect from '@/components/inputs/InputIconSelect'
import type { RootState } from '@/features/store'
import { useFarmCRUD } from '@/hooks/useFarmCRUD'

export default function FarmCurrencySettings() {
  const farm = useSelector((state: RootState) => state.farm.currentFarm)
  const user = useSelector((state: RootState) => state.auth.user)
  const { updateFarm } = useFarmCRUD()
  const [currency, setCurrency] = useState(getFarmCurrency(farm?.currency))
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const busy = useRef(false)
  const id = useId()
  const canEdit = Boolean(user?.id && user.id === farm?.ownerId)
  useEffect(() => {
    setCurrency(getFarmCurrency(farm?.currency))
    setMessage('')
  }, [farm?.id, farm?.currency])
  return (
    <form
      aria-label="Moneda de la granja"
      className="space-y-2 border-b border-gray-200 pb-4"
      onSubmit={async (event) => {
        event.preventDefault()
        if (!farm || !canEdit || busy.current) return
        busy.current = true
        setSaving(true)
        setMessage('')
        try {
          await updateFarm(farm.id, { currency })
          setMessage('Moneda guardada.')
        } catch {
          setMessage('No se pudo guardar la moneda. Inténtalo de nuevo.')
        } finally {
          busy.current = false
          setSaving(false)
        }
      }}
    >
      <label htmlFor={id} className="block text-sm font-semibold">
        Moneda
      </label>
      <p id={`${id}-help`} className="text-xs text-gray-500">
        Cambiar la moneda no convierte los importes existentes.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-full sm:w-72">
          <InputIconSelect
            id={id}
            name="currency"
            value={currency}
            disabled={!canEdit || saving}
            onChange={(value) => {
              setCurrency(value)
              setMessage('')
            }}
            className="min-h-11 text-sm"
            options={[
              ...['MXN', 'EUR', 'USD', 'COP', 'ARS'],
              ...FARM_CURRENCIES.filter(
                (code) => !['MXN', 'EUR', 'USD', 'COP', 'ARS'].includes(code),
              ),
            ].map((code) => ({
              value: code,
              label: `${code} · ${new Intl.DisplayNames('es', { type: 'currency' }).of(code)}`,
              icon: PiCurrencyCircleDollar,
              description: ['MXN', 'EUR', 'USD', 'COP', 'ARS'].includes(code)
                ? 'Preferida'
                : undefined,
            }))}
          />
        </div>
        {canEdit && (
          <Button type="submit" size="sm" variant="outline" color="neutral" disabled={saving}>
            {saving ? 'Guardando…' : 'Guardar'}
          </Button>
        )}
      </div>
      {!canEdit && (
        <p className="text-sm text-gray-500">El propietario puede cambiar esta configuración.</p>
      )}
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
    </form>
  )
}
