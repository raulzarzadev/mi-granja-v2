/** @jest-environment node */
import { NextRequest } from 'next/server'
import { GET } from '@/app/api/billing/ai-benefits/route'
import { getAiBillingPolicy } from '@/lib/ai/billing-policy'

jest.mock('@/lib/billing-auth', () => ({
  verifyBillingAuth: async () => ({ uid: 'user' }),
  isAuthError: () => false,
}))
jest.mock('@/lib/ai/billing-policy', () => ({ getAiBillingPolicy: jest.fn() }))
it('expone los límites visibles y excluye el presupuesto interno', async () => {
  const aiMonthlyUsd = { free: 1, inicial: 1, basico: 1, pro: 8, rancho: 12, empresarial: 96 }
  jest.mocked(getAiBillingPolicy).mockResolvedValue(aiMonthlyUsd)
  const response = await GET(new NextRequest('http://localhost/api/billing/ai-benefits'))
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ aiMonthlyUsd })
})
