import {
  FARM_CURRENCIES,
  formatFarmMoney,
  getFarmCurrency,
  isFarmCurrency,
} from '@mi-granja/shared/lib/currency'
import { normalizeBackupFile, validateBackupFile } from '@/lib/backup-serialization'

it('usa MXN por defecto y permite todas las monedas del catálogo internacional', () => {
  expect(getFarmCurrency()).toBe('MXN')
  for (const code of ['USD', 'EUR', 'JPY', 'KWD', 'BRL', 'CLP'])
    expect(isFarmCurrency(code)).toBe(true)
  expect(FARM_CURRENCIES.length).toBeGreaterThan(100)
  expect(isFarmCurrency('ZZZ')).toBe(false)
})
it('cambia el formato sin convertir ni redondear las centésimas guardadas', () => {
  expect(formatFarmMoney(123456, 'EUR')).toContain('1,234.56')
  expect(formatFarmMoney(123456, 'EUR')).toContain('EUR')
  expect(formatFarmMoney(123456, 'JPY')).toContain('1,234.56')
  expect(formatFarmMoney(123456, 'KWD')).toContain('1,234.56')
})
it('conserva moneda en respaldo y aplica MXN a respaldos anteriores', () => {
  expect(normalizeBackupFile({ farm: { currency: 'EUR' } }).farm.currency).toBe('EUR')
  expect(normalizeBackupFile({ farm: {} }).farm.currency).toBe('MXN')
  expect(
    validateBackupFile({ _meta: { version: 2 }, farm: { currency: 'ZZZ' } }, 'f').errors,
  ).toContain('La moneda de la granja no es válida.')
})
