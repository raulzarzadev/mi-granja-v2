/** Mantiene el signo incluso para consumos menores de un centavo. */
export function formatAiBalance(value: number) {
  const amount = Math.abs(value)
  const digits =
    amount > 0 && amount < 0.01 ? Math.min(12, Math.max(2, 1 - Math.floor(Math.log10(amount)))) : 2
  return `${value < 0 ? '−' : ''}USD ${amount.toFixed(digits)}`
}
