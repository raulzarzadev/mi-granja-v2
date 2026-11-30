import { differenceInCalendarDays } from 'date-fns'

/** Tiempo breve; un registro de ayer muestra 1d aunque no hayan transcurrido 24 horas. */
export function formatShortRelativeTime(date: Date, now = new Date()): string {
  if (Number.isNaN(date.getTime())) return '—'
  const delta = now.getTime() - date.getTime()
  const days = Math.abs(differenceInCalendarDays(now, date))
  const minutes = Math.floor(Math.abs(delta) / 60000)
  if (!days && minutes === 0) return 'Ahora'
  const elapsed = days ? `${days}d` : minutes >= 60 ? `${Math.floor(minutes / 60)}h` : `${minutes}m`
  return `${delta >= 0 ? 'Hace' : 'En'} ${elapsed}`
}
