/** @jest-environment node */
import { actualProviderCostUsd, grantPaidAiCredits } from '@/lib/ai/credits'
import {
  consumeDailyAiUse,
  getDailyAiUsage,
  markAiProviderStarted,
  releaseAiUse,
  reserveAiUse,
} from '@/lib/ai/server'
import { getAdminFirestore } from '@/lib/firebase-admin'

jest.mock('@/lib/firebase-admin', () => ({ getAdminFirestore: jest.fn() }))
jest.mock('@/lib/billing-auth', () => ({ verifyBillingAuth: jest.fn(), isAuthError: jest.fn() }))
jest.mock('firebase-admin/firestore', () => ({
  FieldValue: { increment: (value: number) => ({ increment: value }) },
  Timestamp: { now: () => 'now' },
}))
let data: Map<string, any>
function database() {
  data = new Map()
  const doc = (path: string): any => ({
    path,
    get: async () => snapshot(path),
    collection: (name: string) => ({ doc: (id: string) => doc(`${path}/${name}/${id}`) }),
  })
  const snapshot = (path: string) => ({ exists: data.has(path), data: () => data.get(path) })
  const set = (path: string, value: any, merge = false) => {
    const next = merge ? { ...data.get(path) } : {}
    for (const [key, field] of Object.entries(value))
      next[key] =
        field && typeof field === 'object' && 'increment' in field
          ? (Number(next[key]) || 0) + (field as any).increment
          : field
    data.set(path, next)
  }
  let queue = Promise.resolve()
  const db = {
    doc,
    runTransaction: (fn: any) => {
      const result = queue.then(async () => {
        const writes: Array<() => void> = []
        const value = await fn({
          get: (ref: any) => ref.get(),
          set: (ref: any, value: any, options: any) =>
            writes.push(() => set(ref.path, value, options?.merge)),
          update: (ref: any, value: any) => writes.push(() => set(ref.path, value, true)),
        })
        writes.forEach((write) => {
          write()
        })
        return value
      })
      queue = result.catch(() => undefined)
      return result
    },
  }
  jest.mocked(getAdminFirestore).mockReturnValue(db as never)
}
beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date('2026-11-02T18:00:00Z'))
  database()
})
afterEach(() => jest.useRealTimers())
const payment = {
  userId: 'u',
  tierId: 'pro' as const,
  subscriptionId: 'sub',
  invoiceId: 'inv',
  periodStart: 1793577600,
  periodEnd: 1796169600,
}
const activate = async () => {
  data.set('subscriptions/u', { tierId: 'pro', status: 'active', stripeSubscriptionId: 'sub' })
  await grantPaidAiCredits(payment)
}
it('una cuenta en prueba usa el presupuesto gratuito con una sola reserva concurrente', async () => {
  data.set('subscriptions/u', { tierId: 'pro', status: 'trialing' })
  expect((await getDailyAiUsage('u')).mode).toBe('credits')
  const attempts = await Promise.allSettled(Array.from({ length: 5 }, () => reserveAiUse('u')))
  expect(attempts.filter((value) => value.status === 'fulfilled')).toHaveLength(1)
  expect(attempts.filter((value) => value.status === 'rejected')).toHaveLength(4)
})
it('el pago abona una vez por ciclo y descuenta créditos uno a uno sin duplicar consumos', async () => {
  await activate()
  expect((await getDailyAiUsage('u')).creditBalanceUsd).toBe(1)
  const id = await reserveAiUse('u')
  await expect(reserveAiUse('u')).rejects.toThrow('en curso')
  const usage = await consumeDailyAiUse('u', { cost: 0.2, total_tokens: 100 }, undefined, id)
  expect(usage.creditBalanceUsd).toBeCloseTo(0.8)
  await consumeDailyAiUse('u', { cost: 0.2, total_tokens: 100 }, undefined, id)
  await grantPaidAiCredits({ ...payment, invoiceId: 'same-cycle-other-invoice' })
  expect((await getDailyAiUsage('u')).creditBalanceUsd).toBeCloseTo(0.8)
})
it('bloquea nuevas consultas al agotar el presupuesto y no vuelve a regalar por un webhook repetido', async () => {
  await activate()
  const id = await reserveAiUse('u')
  await consumeDailyAiUse('u', { cost: 1, total_tokens: 100 }, undefined, id)
  await expect(reserveAiUse('u')).rejects.toThrow('agotaron')
  await grantPaidAiCredits(payment)
  expect((await getDailyAiUsage('u')).creditBalanceUsd).toBe(0)
})
it('no trata un costo BYOK no informado como gratis', async () => {
  expect(
    actualProviderCostUsd({
      is_byok: true,
      cost: 0,
      cost_details: { upstream_inference_cost: 0.1 },
    }),
  ).toBeCloseTo(0.1)
  expect(actualProviderCostUsd({ is_byok: true, cost: 0 })).toBeUndefined()
  await activate()
  const id = await reserveAiUse('u')
  await consumeDailyAiUse('u', { is_byok: true, cost: 0 }, undefined, id)
  await expect(reserveAiUse('u')).rejects.toThrow('pendiente de verificación')
})
it('usa la política editable de admin en lugar de fijar importes en código', async () => {
  data.set('settings/aiBilling', {
    policy: { freeDailyQueries: 2, paidTierId: 'pro', monthlyCreditUsd: 10, monthlyInternalUsd: 2 },
  })
  await activate()
  expect((await getDailyAiUsage('u')).creditBalanceUsd).toBe(2)
  const id = await reserveAiUse('u')
  await consumeDailyAiUse('u', { cost: 0.5 }, undefined, id)
  expect((await getDailyAiUsage('u')).creditBalanceUsd).toBeCloseTo(1.5)
})

it('renueva con el nuevo ciclo pagado y un webhook antiguo no reinicia el saldo', async () => {
  await activate()
  const first = await reserveAiUse('u')
  await consumeDailyAiUse('u', { cost: 0.8 }, undefined, first)
  jest.setSystemTime(new Date('2026-12-02T18:00:00Z'))
  await grantPaidAiCredits({
    ...payment,
    invoiceId: 'december',
    periodStart: 1796169600,
    periodEnd: 1798848000,
  })
  expect((await getDailyAiUsage('u')).creditBalanceUsd).toBe(1)
  const second = await reserveAiUse('u')
  await consumeDailyAiUse('u', { cost: 0.1 }, undefined, second)
  await grantPaidAiCredits(payment)
  expect((await getDailyAiUsage('u')).creditBalanceUsd).toBeCloseTo(0.9)
})

it.each([
  ['rancho', 4, 4],
  ['empresarial', 20, 20],
])('migra el presupuesto real de %s', async (tierId, creditUsd, internalUsd) => {
  data.set('subscriptions/u', { tierId, status: 'active', stripeSubscriptionId: 'sub' })
  await grantPaidAiCredits({ ...payment, tierId: tierId as 'rancho' | 'empresarial' })
  expect((await getDailyAiUsage('u')).creditBalanceUsd).toBe(creditUsd)
  expect(data.get('aiCreditWallets/u').internalAllowanceUsd).toBe(internalUsd)
})

it('informa el próximo reinicio mensual a medianoche de Mazatlán', async () => {
  const usage = await getDailyAiUsage('u')
  expect(usage.mode).toBe('credits')
  expect(usage.resetsAt).toBe('2026-12-01T07:00:00.000Z')
})

it('informa fin del ciclo acreditado y distingue renovación cancelada', async () => {
  await activate()
  data.set('subscriptions/u', { ...data.get('subscriptions/u'), cancelAtPeriodEnd: true })
  const usage = await getDailyAiUsage('u')
  expect(usage.resetsAt).toBe(new Date(payment.periodEnd * 1000).toISOString())
  expect(usage.renewalCancelled).toBe(true)
})

const access = 'aiChatHistory/u/settings/access'
it('conserva créditos, registra el consumo una vez y admite una consulta ilimitada a la vez', async () => {
  await activate()
  data.set(access, { enabled: true, until: null })
  expect((await getDailyAiUsage('u')).isUnlimited).toBe(true)
  const id = await reserveAiUse('u')
  await expect(reserveAiUse('u')).rejects.toThrow('en curso')
  for (let i = 0; i < 2; i++)
    await consumeDailyAiUse('u', { cost: 0.2, total_tokens: 123 }, undefined, id)
  expect(data.get('aiUsage/u_2026-11-02')).toMatchObject({
    count: 1,
    unlimitedCount: 1,
    totalTokens: 123,
    totalCost: 0.2,
  })
  await releaseAiUse('u', await reserveAiUse('u'))
  data.set(access, { enabled: false, until: null })
  expect((await getDailyAiUsage('u')).creditBalanceUsd).toBe(1)
})
it('respeta el último día de Mazatlán, revocación y aislamiento entre usuarios', async () => {
  data.set(access, { enabled: true, until: '2026-11-02' })
  expect((await getDailyAiUsage('v')).mode).toBe('credits')
  for (let i = 0; i < 4; i++)
    await consumeDailyAiUse('u', { cost: 0 }, undefined, await reserveAiUse('u'))
  data.set(access, { enabled: false, until: null })
  expect((await getDailyAiUsage('u')).remaining).toBe(1)
  data.set(access, { enabled: true, until: '2026-11-02' })
  jest.setSystemTime(new Date('2026-11-03T06:59:59Z'))
  expect((await getDailyAiUsage('u')).mode).toBe('unlimited')
  jest.advanceTimersByTime(1000)
  expect((await getDailyAiUsage('u')).mode).toBe('credits')
  data.set(access, { enabled: true, until: '2027-02-30' })
  expect((await getDailyAiUsage('u')).mode).toBe('credits')
})

const aiMonthlyUsd = { free: 1, inicial: 1, basico: 1, pro: 8, rancho: 12, empresarial: 96 }
it('descuenta el costo real durante todo el mes y renueva en Mazatlán', async () => {
  for (let i = 0; i < 4; i++)
    await consumeDailyAiUse('u', { cost: 0.2 }, undefined, await reserveAiUse('u'))
  jest.setSystemTime(new Date('2026-12-01T06:59:59Z'))
  expect((await getDailyAiUsage('u')).remaining).toBeCloseTo(0.2)
  const id = await reserveAiUse('u')
  await consumeDailyAiUse('u', { cost: 0.2 }, undefined, id)
  await expect(reserveAiUse('u')).rejects.toThrow('agotaron')
  jest.advanceTimersByTime(1000)
  expect((await getDailyAiUsage('u')).remaining).toBe(1)
})
it('respeta el presupuesto de Precios incluso si es cero y conserva el gasto al cambiar de plan', async () => {
  data.set('settings/billing', { aiMonthlyUsd: { ...aiMonthlyUsd, free: 0 } })
  await expect(reserveAiUse('u')).rejects.toThrow('no incluye')
  data.set('subscriptions/u', { status: 'active', tierId: 'basico' })
  await consumeDailyAiUse('u', { cost: 0.4 }, undefined, await reserveAiUse('u'))
  data.set('subscriptions/u', { status: 'active', tierId: 'pro' })
  expect((await getDailyAiUsage('u')).remaining).toBeCloseTo(7.6)
})
it('acredita el presupuesto de cada factura una sola vez aunque cambie Precios', async () => {
  data.set('settings/billing', { aiMonthlyUsd })
  await activate()
  data.set('settings/billing', { aiMonthlyUsd: { ...aiMonthlyUsd, pro: 22 } })
  await grantPaidAiCredits(payment)
  expect((await getDailyAiUsage('u')).remaining).toBe(8)
})
it('bloquea un costo mensual desconocido sin inventar un cargo', async () => {
  await consumeDailyAiUse('u', {}, undefined, await reserveAiUse('u'))
  await expect(reserveAiUse('u')).rejects.toThrow('pendiente de verificación')
})

it.each([
  false,
  true,
])('entrega el último resultado con saldo negativo y bloquea nuevos usos, Stripe=%s', async (paid) => {
  if (paid) await activate()
  const id = await reserveAiUse('u')
  await markAiProviderStarted('u', id)
  const result = await consumeDailyAiUse('u', { cost: 1.05 }, undefined, id)
  expect(result).toMatchObject({
    remaining: -0.05,
    creditBalanceUsd: -0.05,
    used: 1.05,
    allowed: false,
  })
  await consumeDailyAiUse('u', { cost: 1.05 }, undefined, id)
  expect((await getDailyAiUsage('u')).remaining).toBe(-0.05)
  await expect(reserveAiUse('u')).rejects.toThrow('agotaron')
  jest.setSystemTime(new Date('2026-12-02T18:00:00Z'))
  if (paid)
    await grantPaidAiCredits({ ...payment, periodStart: payment.periodEnd, periodEnd: 1798848000 })
  expect((await getDailyAiUsage('u')).remaining).toBe(1)
})

it.each([
  false,
  true,
])('un fallo local previo al envío libera la reserva, Stripe=%s', async (paid) => {
  if (paid) await activate()
  await releaseAiUse('u', await reserveAiUse('u'))
  expect(await getDailyAiUsage('u')).toMatchObject({ allowed: true, remaining: 1 })
  await expect(reserveAiUse('u')).resolves.toBeTruthy()
})

it('recupera una reserva sin envío y rechaza un intento tardío de su dueño anterior', async () => {
  const first = await reserveAiUse('u')
  jest.advanceTimersByTime(301000)
  const second = await reserveAiUse('u')
  await expect(markAiProviderStarted('u', first)).rejects.toThrow('venció')
  await releaseAiUse('u', first)
  expect(data.get('aiCreditWallets/u').inFlight).toBe(second)
})

it('renueva el plazo en cada envío y marca el costo incierto solo en su mes', async () => {
  const first = await reserveAiUse('u')
  jest.advanceTimersByTime(250000)
  await markAiProviderStarted('u', first)
  jest.advanceTimersByTime(60000)
  await expect(reserveAiUse('u')).rejects.toThrow('en curso')
  jest.advanceTimersByTime(250000)
  await expect(reserveAiUse('u')).rejects.toThrow('pendiente de verificación')
  expect(await getDailyAiUsage('u')).toMatchObject({ needsReconciliation: true, allowed: false })
  jest.setSystemTime(new Date('2026-12-02T18:00:00Z'))
  await expect(reserveAiUse('u')).resolves.toBeTruthy()
})

it('una llamada interrumpida el mes pasado no impide una consulta en el mes nuevo', async () => {
  await markAiProviderStarted('u', await reserveAiUse('u'))
  jest.setSystemTime(new Date('2026-12-02T18:00:00Z'))
  await expect(reserveAiUse('u')).resolves.toBeTruthy()
})

it('conserva gasto al pasar de Stripe a manual y volver sin duplicar estadísticas', async () => {
  data.set('settings/billing', { aiMonthlyUsd })
  await activate()
  const original = data.get('subscriptions/u')
  await consumeDailyAiUse('u', { cost: 0.85 }, undefined, await reserveAiUse('u'))
  data.set('subscriptions/u', { ...original, manualAssignment: true, tierId: 'rancho' })
  expect((await getDailyAiUsage('u')).remaining).toBe(11.15)
  await consumeDailyAiUse('u', { cost: 0.15 }, undefined, await reserveAiUse('u'))
  data.set('subscriptions/u', original)
  expect((await getDailyAiUsage('u')).remaining).toBe(7)
  expect(data.get('aiUsage/u_2026-11-02')).toMatchObject({ count: 2, totalCost: 1 })
})
