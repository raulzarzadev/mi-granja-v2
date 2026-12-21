import { randomUUID } from 'node:crypto'
import { getFarmCurrency } from '@mi-granja/shared/lib/currency'
import { FieldValue, Timestamp } from 'firebase-admin/firestore'
import { NextRequest, NextResponse } from 'next/server'
import { AuthenticatedUser, isAuthError, verifyBillingAuth } from '@/lib/billing-auth'
import { canManageExpenses } from '@/lib/expenses'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { DEFAULT_PERMISSIONS } from '@/types/collaborators'
import { FarmPermission } from '@/types/farm'
import { accessPath, hasUnlimitedAccess } from './access'
import { type AiBudgets, getAiBillingPolicy } from './billing-policy'
import { actualProviderCostUsd } from './credits'
import { formatAiBalance } from './format-balance'
import type { AiProvider } from './model-config'
import { AiUsageResult } from './types'

export async function requireAiAuth(
  request: NextRequest,
): Promise<AuthenticatedUser | NextResponse> {
  const auth = await verifyBillingAuth(request)
  if (isAuthError(auth)) return auth
  return auth
}

export function dateKey(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Mazatlan',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

function usageNumber(usage: unknown, keys: string[]): number {
  if (!usage || typeof usage !== 'object') return 0
  for (const key of keys) {
    const value = (usage as Record<string, unknown>)[key]
    if (typeof value === 'number' && Number.isFinite(value)) return value
  }
  return 0
}

export function totalAiTokens(usage: unknown): number {
  return usageNumber(usage, ['total_tokens', 'totalTokens'])
}

export class AiQuotaError extends Error {
  constructor(
    message: string,
    public usage?: AiUsageResult,
  ) {
    super(message)
  }
}

function creditEligible(subscription: any, wallet: any) {
  return (
    subscription?.tierId === wallet?.tierId &&
    subscription?.status === 'active' &&
    wallet &&
    subscription.stripeSubscriptionId === wallet.subscriptionId &&
    Number(wallet.periodEnd) * 1000 > Date.now() &&
    Number(wallet.periodStart) * 1000 <= Date.now()
  )
}
// Un intento de lectura de aretes puede tardar dos minutos. Cada envío renueva el plazo.
const reservationLifetime = 5 * 60_000

type Row = FirebaseFirestore.DocumentData

function calendarUsage(wallet: Row | undefined, month: string) {
  if (wallet?.calendar?.month === month) return wallet.calendar
  // Una cartera anterior a la migración no tiene acumulado calendario.
  if (
    !wallet?.calendar &&
    wallet?.periodStart &&
    dateKey(new Date(wallet.periodStart * 1000)).startsWith(month)
  ) {
    return {
      month,
      spentUsd: Number(wallet.internalSpentUsd ?? 0),
      needsReconciliation: !!wallet.needsReconciliation,
    }
  }
  return { month, spentUsd: 0, needsReconciliation: false }
}

// Una operación cuenta una sola vez en las estadísticas. Los dos acumulados
// permiten cambiar entre el plan manual y Stripe sin devolver el gasto del mes.
function walletAfterUse(wallet: Row, reservation: Row, cost: number | undefined) {
  const calendar = calendarUsage(wallet, reservation.day.slice(0, 7))
  const update: Row = {
    inFlight: null,
    calendar: {
      month: calendar.month,
      spentUsd: Number(calendar.spentUsd) + (cost ?? 0),
      needsReconciliation: !!calendar.needsReconciliation || cost === undefined,
    },
  }
  if (reservation.periodStart != null && reservation.periodStart === wallet.periodStart) {
    update.internalSpentUsd = Number(wallet.internalSpentUsd ?? 0) + (cost ?? 0)
    update.needsReconciliation = !!wallet.needsReconciliation || cost === undefined
  }
  return update
}

function usageView(
  daily: FirebaseFirestore.DocumentData | undefined,
  subscription: FirebaseFirestore.DocumentData | undefined,
  wallet: FirebaseFirestore.DocumentData | undefined,
  budgets: AiBudgets,
  access?: FirebaseFirestore.DocumentData,
  day = dateKey(),
): AiUsageResult {
  const totalTokens = Number(daily?.totalTokens) || 0
  if (hasUnlimitedAccess(access, day))
    return {
      mode: 'unlimited',
      isUnlimited: true,
      allowed: true,
      used: Number(daily?.count) || 0,
      limit: 0,
      remaining: 0,
      totalTokens,
    }

  const paid = creditEligible(subscription, wallet)
  const tierId =
    subscription?.status === 'active' && Object.hasOwn(budgets, subscription.tierId)
      ? (subscription.tierId as keyof AiBudgets)
      : 'free'
  const month = day.slice(0, 7)
  const calendar = calendarUsage(wallet, month)
  const nextMonth = new Date(`${month}-01T07:00:00.000Z`)
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1)
  // Las suscripciones de Stripe esperan el pago. Los planes manuales comparten el gasto del mes.
  const limit = paid
    ? Number(wallet?.internalAllowanceUsd)
    : subscription?.stripeSubscriptionId && !subscription.manualAssignment
      ? Math.min(budgets.free, budgets[tierId])
      : budgets[tierId]
  const used = Number((paid ? wallet?.internalSpentUsd : calendar?.spentUsd) ?? 0)
  const blocked = paid ? wallet?.needsReconciliation : calendar?.needsReconciliation
  const remaining = Number((limit - used).toFixed(12))
  return {
    mode: 'credits',
    limit,
    used,
    remaining,
    creditBalanceUsd: remaining,
    allowed: remaining > 0 && !blocked,
    needsReconciliation: !!blocked,
    totalTokens,
    resetsAt: paid
      ? new Date(Number(wallet?.periodEnd) * 1000).toISOString()
      : nextMonth.toISOString(),
    renewalCancelled: !!paid && subscription?.cancelAtPeriodEnd === true,
  }
}

export function aiQuotaMessage(usage?: AiUsageResult) {
  if (usage?.needsReconciliation)
    return 'El costo de tu última consulta está pendiente de verificación. El uso de IA está en pausa.'
  if (usage && usage.remaining < 0)
    return `Tus créditos de IA se agotaron. Saldo: ${formatAiBalance(usage.remaining)}. Podrás consultar cuando vuelva a ser positivo.`
  if (usage?.limit === 0) return 'Tu plan no incluye presupuesto de IA.'
  return 'Tus créditos de IA no están disponibles o se agotaron. Revisa tu saldo mensual en Mi plan.'
}

/** El chat y la lectura de aretes comparten una reserva por usuario. */
export async function reserveAiUse(userId: string): Promise<string> {
  const policy = await getAiBillingPolicy()
  const db = getAdminFirestore(),
    id = randomUUID()
  const day = dateKey(),
    dailyRef = db.doc(`aiUsage/${userId}_${day}`),
    walletRef = db.doc(`aiCreditWallets/${userId}`)
  const attempt = () =>
    db.runTransaction(async (tx) => {
      const [daily, sub, wallet, access] = await Promise.all([
        tx.get(dailyRef),
        tx.get(db.doc(`subscriptions/${userId}`)),
        tx.get(walletRef),
        tx.get(db.doc(accessPath(userId))),
      ])
      const usage = usageView(daily.data(), sub.data(), wallet.data(), policy, access.data(), day)
      if (!usage.allowed) throw new AiQuotaError(aiQuotaMessage(usage), usage)
      if (usage.isUnlimited) {
        if (Number(access.data()?.lockUntil) > Date.now())
          throw new AiQuotaError('Hay una consulta de IA en curso. Espera a que termine.', usage)
        tx.update(db.doc(accessPath(userId)), {
          inFlight: id,
          lockUntil: Date.now() + reservationLifetime,
        })
        tx.set(db.doc(`aiUsageReservations/${id}`), {
          userId,
          day,
          mode: 'unlimited',
          status: 'pending',
          createdAt: new Date().toISOString(),
        })
        return
      }
      const paid = creditEligible(sub.data(), wallet.data())
      const previous = wallet.data()?.inFlight
      if (previous) return String(previous)
      tx.set(db.doc(`aiUsageReservations/${id}`), {
        userId,
        day,
        mode: paid ? 'credits' : 'calendar',
        periodStart:
          paid ||
          (sub.data()?.manualAssignment &&
            Number(wallet.data()?.periodStart) * 1000 <= Date.now() &&
            Number(wallet.data()?.periodEnd) * 1000 > Date.now())
            ? (wallet.data()?.periodStart ?? null)
            : null,
        providerStarted: false,
        expiresAt: Date.now() + reservationLifetime,
        status: 'pending',
        createdAt: new Date().toISOString(),
      })
      tx.set(walletRef, { inFlight: id }, { merge: true })
    })
  const previous = await attempt()
  if (previous) {
    await releaseAiUse(userId, previous, true)
    if (await attempt())
      throw new AiQuotaError('Hay una consulta de IA en curso. Espera a que termine.')
  }
  return id
}

// El envío solo se permite si la transacción aún posee la reserva.
export async function markAiProviderStarted(userId: string, id: string) {
  const db = getAdminFirestore()
  const ref = db.doc(`aiUsageReservations/${id}`)
  await db.runTransaction(async (tx) => {
    const r = (await tx.get(ref)).data()
    if (!r || r.userId !== userId || r.status !== 'pending' || r.expiresAt <= Date.now())
      throw new AiQuotaError('La reserva de IA venció. Inténtalo de nuevo.')
    const unlimited = r.mode === 'unlimited'
    const lock = db.doc(unlimited ? accessPath(userId) : `aiCreditWallets/${userId}`)
    const owner = (await tx.get(lock)).data()
    if (owner?.inFlight !== id)
      throw new AiQuotaError('La reserva de IA venció. Inténtalo de nuevo.')
    const expiresAt = Date.now() + reservationLifetime
    tx.update(ref, { providerStarted: true, expiresAt })
    if (unlimited) tx.update(lock, { lockUntil: expiresAt })
  })
}

export async function releaseAiUse(userId: string, id: string, onlyExpired = false) {
  const db = getAdminFirestore(),
    ref = db.doc(`aiUsageReservations/${id}`),
    wallet = db.doc(`aiCreditWallets/${userId}`)
  await db.runTransaction(async (tx) => {
    const [snap, walletSnap, access] = await Promise.all([
      tx.get(ref),
      tx.get(wallet),
      tx.get(db.doc(accessPath(userId))),
    ])
    const data = snap.data()
    if (!data || data.userId !== userId || data.status !== 'pending') return
    const expiresAt = data.expiresAt ?? Date.parse(data.createdAt) + reservationLifetime
    if (onlyExpired && expiresAt > Date.now())
      throw new AiQuotaError('Hay una consulta de IA en curso. Espera a que termine.')
    // Las reservas antiguas sin marca pueden haber generado un cargo.
    const uncertain = data.providerStarted !== false
    tx.update(ref, { status: 'failed', needsReconciliation: uncertain, expired: onlyExpired })
    if (data.mode === 'unlimited' && access.data()?.inFlight === id)
      tx.update(db.doc(accessPath(userId)), { inFlight: null, lockUntil: null })
    else if (data.mode === 'daily')
      tx.set(
        db.doc(`aiUsage/${userId}_${data.day}`),
        { reserved: FieldValue.increment(-1) },
        { merge: true },
      )
    else if (walletSnap.data()?.inFlight === id) {
      tx.update(
        wallet,
        uncertain ? walletAfterUse(walletSnap.data()!, data, undefined) : { inFlight: null },
      )
    }
  })
}

export async function consumeDailyAiUse(
  userId: string,
  providerUsage?: unknown,
  providerMetadata?: { provider: AiProvider | 'local'; model: string },
  reservationId?: string,
): Promise<AiUsageResult> {
  if (!reservationId) throw new Error('Reserva de IA requerida.')
  const policy = await getAiBillingPolicy()
  const db = getAdminFirestore(),
    reservationRef = db.doc(`aiUsageReservations/${reservationId}`),
    walletRef = db.doc(`aiCreditWallets/${userId}`)
  const tokens = usageNumber(providerUsage, ['total_tokens', 'totalTokens']),
    actualCost = actualProviderCostUsd(providerUsage)
  return db.runTransaction(async (tx) => {
    const [reservation, sub, wallet, access] = await Promise.all([
      tx.get(reservationRef),
      tx.get(db.doc(`subscriptions/${userId}`)),
      tx.get(walletRef),
      tx.get(db.doc(accessPath(userId))),
    ])
    const r = reservation.data()
    if (!r || r.userId !== userId) throw new Error('Reserva de IA inválida.')
    const ref = db.doc(`aiUsage/${userId}_${r.day}`),
      snap = await tx.get(ref),
      daily = snap.data() ?? {}
    if (r.status === 'completed')
      return usageView(daily, sub.data(), wallet.data(), policy, access.data())
    if (r.status !== 'pending') throw new Error('La reserva no está pendiente.')
    const next = {
      ...daily,
      unlimitedCount: (Number(daily.unlimitedCount) || 0) + (r.mode === 'unlimited' ? 1 : 0),
      count: (Number(daily.count) || 0) + 1,
      totalTokens: (Number(daily.totalTokens) || 0) + tokens,
      totalCost: (Number(daily.totalCost) || 0) + (actualCost ?? 0),
    }
    tx.set(
      ref,
      {
        userId,
        dateKey: r.day,
        count: next.count,
        unlimitedCount: next.unlimitedCount,
        totalTokens: next.totalTokens,
        totalCost: next.totalCost,
        ...(r.mode === 'daily' ? { reserved: FieldValue.increment(-1) } : {}),
        ...(actualCost === undefined ? { unreportedCostQueries: FieldValue.increment(1) } : {}),
        ...(providerMetadata
          ? {
              providerCounts: { [providerMetadata.provider]: FieldValue.increment(1) },
              modelCounts: {
                [`${providerMetadata.provider}:${providerMetadata.model}`]: FieldValue.increment(1),
              },
              lastProvider: providerMetadata.provider,
              lastModel: providerMetadata.model,
            }
          : {}),
        updatedAt: Timestamp.now(),
      },
      { merge: true },
    )
    if (r.mode === 'unlimited' && access.data()?.inFlight === reservationId)
      tx.update(db.doc(accessPath(userId)), { inFlight: null, lockUntil: null })
    let nextWallet = wallet.data()
    if (r.mode === 'calendar' || r.mode === 'credits') {
      if (!nextWallet || nextWallet.inFlight !== reservationId)
        throw new Error('Reserva de IA sin titular.')
      const update = walletAfterUse(nextWallet, r, actualCost)
      nextWallet = { ...nextWallet, ...update }
      tx.update(walletRef, update)
    }
    tx.update(reservationRef, {
      status: 'completed',
      ...(actualCost === undefined ? {} : { actualCostUsd: actualCost }),
      totalTokens: tokens,
      completedAt: new Date().toISOString(),
    })
    return usageView(next, sub.data(), nextWallet, policy, access.data())
  })
}

export async function getDailyAiUsage(userId: string): Promise<AiUsageResult> {
  const policy = await getAiBillingPolicy()
  const db = getAdminFirestore()
  const [daily, sub, wallet, access] = await Promise.all([
    db.doc(`aiUsage/${userId}_${dateKey()}`).get(),
    db.doc(`subscriptions/${userId}`).get(),
    db.doc(`aiCreditWallets/${userId}`).get(),
    db.doc(accessPath(userId)).get(),
  ])
  return usageView(daily.data(), sub.data(), wallet.data(), policy, access.data())
}

export async function resolveFarmPermissions({
  farmId,
  userId,
  email,
}: {
  farmId: string
  userId: string
  email: string
}): Promise<{
  financial: boolean
  currency: string
  farmName: string
  timeZone?: string
  permissions: FarmPermission[]
} | null> {
  const firestore = getAdminFirestore()
  const farmSnap = await firestore.collection('farms').doc(farmId).get()
  if (!farmSnap.exists || farmSnap.data()?.deletedAt) return null

  const farm = farmSnap.data()!
  if (farm.ownerId === userId) {
    return {
      financial: true,
      currency: getFarmCurrency(farm.currency),
      farmName: farm.name || 'Mi granja',
      timeZone: typeof farm.timeZone === 'string' ? farm.timeZone : undefined,
      permissions: [
        { module: 'animals', actions: ['create', 'read', 'update', 'delete'] },
        { module: 'breeding', actions: ['create', 'read', 'update', 'delete'] },
        { module: 'reminders', actions: ['create', 'read', 'update', 'delete'] },
        { module: 'areas', actions: ['create', 'read', 'update', 'delete'] },
        { module: 'collaborators', actions: ['create', 'read', 'update', 'delete'] },
        { module: 'reports', actions: ['create', 'read', 'update', 'delete'] },
      ],
    }
  }

  const inviteSnap = await firestore
    .collection('farmInvitations')
    .where('farmId', '==', farmId)
    .where('status', '==', 'accepted')
    .get()

  const invite = inviteSnap.docs
    .map((doc) => doc.data())
    .find((inv) => inv.userId === userId || inv.email?.toLowerCase() === email.toLowerCase())

  if (!invite) return null

  return {
    financial: canManageExpenses(
      farm.ownerId,
      userId,
      invite.role,
      invite.status === 'accepted' && (invite.userId ? invite.userId === userId : Boolean(email)),
    ),
    currency: getFarmCurrency(farm.currency),
    farmName: farm.name || 'Mi granja',
    timeZone: typeof farm.timeZone === 'string' ? farm.timeZone : undefined,
    permissions:
      invite.permissions ||
      DEFAULT_PERMISSIONS[invite.role as keyof typeof DEFAULT_PERMISSIONS] ||
      [],
  }
}

export function hasPermission(
  permissions: FarmPermission[],
  module: FarmPermission['module'],
  action: FarmPermission['actions'][number],
): boolean {
  return permissions.some(
    (permission) => permission.module === module && permission.actions.includes(action),
  )
}

export function forbidden(message = 'No tienes permiso para usar la IA en esta granja') {
  return NextResponse.json({ error: message }, { status: 403 })
}
