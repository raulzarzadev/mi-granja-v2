'use client'

import { formatFarmMoney, getFarmCurrency } from '@mi-granja/shared/lib/currency'
import { useSelector } from 'react-redux'
import type { RootState } from '@/features/store'
export function useFarmCurrency() {
  const currency = getFarmCurrency(
    useSelector((state: RootState) => state.farm?.currentFarm?.currency),
  )
  return { currency, money: (amount: number) => formatFarmMoney(amount, currency) }
}
