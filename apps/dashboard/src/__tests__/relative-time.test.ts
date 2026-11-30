import { formatShortRelativeTime } from '@/lib/relative-time'

const now = new Date(2026, 10, 30, 15, 18)
it('abrevia un registro de ayer de hace 21 horas como 1d', () => {
  expect(formatShortRelativeTime(new Date(2026, 10, 29, 18, 18), now)).toBe('Hace 1d')
})
it('abrevia horas y minutos del mismo día', () => {
  expect(formatShortRelativeTime(new Date(2026, 10, 30, 13, 18), now)).toBe('Hace 2h')
  expect(formatShortRelativeTime(new Date(2026, 10, 30, 15, 3), now)).toBe('Hace 15m')
})
it('identifica fechas futuras y fechas inválidas', () => {
  expect(formatShortRelativeTime(new Date(2026, 11, 1, 15, 18), now)).toBe('En 1d')
  expect(formatShortRelativeTime(new Date(Number.NaN), now)).toBe('—')
})
