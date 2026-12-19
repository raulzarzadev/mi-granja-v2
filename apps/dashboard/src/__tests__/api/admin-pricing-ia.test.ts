/** @jest-environment node */
import { NextRequest } from 'next/server'
import { GET, PUT } from '@/app/api/admin/billing-config/route'
import { isAuthenticatedUserAdmin } from '@/lib/billing-auth'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { PLAN_TIERS } from '@/types/billing'

jest.mock('@/lib/firebase-admin', () => ({ getAdminFirestore: jest.fn() }))
jest.mock('@/lib/billing-auth', () => ({
  verifyBillingAuth: async () => ({ uid: 'a', email: 'a@example.com' }),
  isAuthError: () => false,
  isAuthenticatedUserAdmin: jest.fn(),
}))
const set = jest.fn()
const url = 'http://localhost/api/admin/billing-config'
const budgets = { free: 1, inicial: 1, basico: 1, pro: 2, rancho: 6, empresarial: 10 }
const save = (aiMonthlyUsd: unknown) =>
  PUT(
    new NextRequest(url, {
      method: 'PUT',
      body: JSON.stringify({ tiers: PLAN_TIERS, aiMonthlyUsd }),
    }),
  )
beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(isAuthenticatedUserAdmin).mockReturnValue(true)
  jest.mocked(getAdminFirestore).mockReturnValue({
    doc: (path: string) => ({
      get: async () => ({
        data: () =>
          path === 'settings/aiBilling'
            ? {
                policy: {
                  paidTierId: 'pro',
                  monthlyInternalUsd: 2,
                  monthlyCreditUsd: 100,
                  ranchoMultiplier: 3,
                  empresarialMultiplier: 5,
                },
              }
            : undefined,
      }),
      set,
    }),
  } as never)
})
it('migra por lectura y persiste los presupuestos con los precios en una sola escritura', async () => {
  const result = await GET(new NextRequest(url))
  expect((await result.json()).aiMonthlyUsd).toEqual(budgets)
  expect(set).not.toHaveBeenCalled()
  const changed = { ...budgets, free: 0, basico: 3.75 }
  expect((await save(changed)).status).toBe(200)
  expect(set).toHaveBeenCalledTimes(1)
  expect(set).toHaveBeenCalledWith(
    expect.objectContaining({ aiMonthlyUsd: changed, tiers: expect.any(Array) }),
    { merge: true },
  )
})
it.each([
  {},
  { ...budgets, free: -1 },
  { ...budgets, pro: '8' },
  { ...budgets, otro: 2 },
])('rechaza importes inválidos y planes desconocidos o incompletos', async (input) => {
  expect((await save(input)).status).toBe(400)
  expect(set).not.toHaveBeenCalled()
})
it('exige permisos de administrador para cambiar el presupuesto', async () => {
  jest.mocked(isAuthenticatedUserAdmin).mockReturnValue(false)
  expect((await save(budgets)).status).toBe(403)
  expect(set).not.toHaveBeenCalled()
})
