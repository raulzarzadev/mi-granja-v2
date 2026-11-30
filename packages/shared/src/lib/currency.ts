/** All farm amounts retain the existing integer hundredths storage contract. */
export const DEFAULT_FARM_CURRENCY = 'MXN'
export const FARM_CURRENCIES: string[] = Intl.supportedValuesOf('currency')
export function isFarmCurrency(value: unknown): value is string {
  return typeof value === 'string' && FARM_CURRENCIES.includes(value)
}
export function getFarmCurrency(value?: string | null): string {
  return isFarmCurrency(value) ? value : DEFAULT_FARM_CURRENCY
}
export function formatFarmMoney(hundredths: number, currency?: string | null): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: getFarmCurrency(currency),
    currencyDisplay: 'code',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(hundredths / 100)
}

export function getFarmCurrencySymbol(currency?: string | null): string {
  return (
    new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: getFarmCurrency(currency),
      currencyDisplay: 'narrowSymbol',
    })
      .formatToParts(0)
      .find((part) => part.type === 'currency')?.value || getFarmCurrency(currency)
  )
}
