import { z } from 'zod'
import { BILLING_CONFIG_DOCUMENT } from '@/lib/billing-config'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { PLAN_TIER_IDS, type PlanTierId } from '@/types/billing'

export type AiBudgets = Record<PlanTierId, number>
export const aiBudgetsSchema = z
  .record(z.enum(PLAN_TIER_IDS), z.number().finite().min(0).max(200000))
  .refine((value): value is AiBudgets => PLAN_TIER_IDS.every((id) => value[id] !== undefined))

// Compatibilidad hasta el primer guardado de Precios. Nunca escalar el gasto al saldo promocional.
const legacyPolicy = z.object({
  paidTierId: z.enum(PLAN_TIER_IDS).default('pro'),
  monthlyInternalUsd: z.number().positive().max(10000).default(1),
  ranchoMultiplier: z.number().min(1).max(20).default(4),
  empresarialMultiplier: z.number().min(1).max(20).default(20),
})

export async function getAiBillingPolicy(): Promise<AiBudgets> {
  const db = getAdminFirestore()
  const configured = (await db.doc(BILLING_CONFIG_DOCUMENT).get()).data()?.aiMonthlyUsd
  if (configured !== undefined) return aiBudgetsSchema.parse(configured)
  const old = (await db.doc('settings/aiBilling').get()).data()?.policy
  const policy = legacyPolicy.parse(old ?? {})
  const budgets = {} as AiBudgets
  for (const id of PLAN_TIER_IDS) {
    const factor =
      id === 'rancho'
        ? policy.ranchoMultiplier
        : id === 'empresarial'
          ? policy.empresarialMultiplier
          : id === policy.paidTierId
            ? 1
            : 0
    budgets[id] = factor ? Number((policy.monthlyInternalUsd * factor).toFixed(6)) : 1
  }
  return budgets
}
