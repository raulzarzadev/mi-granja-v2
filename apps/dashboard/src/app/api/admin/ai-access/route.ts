import { FieldValue } from 'firebase-admin/firestore'
import { NextRequest, NextResponse } from 'next/server'
import { accessPath, hasUnlimitedAccess, validEndDate } from '@/lib/ai/access'
import { dateKey } from '@/lib/ai/server'
import { isAuthError, isUserAdminEmail, verifyBillingAuth } from '@/lib/billing-auth'
import { getAdminFirestore } from '@/lib/firebase-admin'

async function handle(request: NextRequest) {
  try {
    const auth = await verifyBillingAuth(request)
    if (isAuthError(auth)) return auth
    if (!isUserAdminEmail(auth.email))
      return NextResponse.json({ error: 'Acceso denegado' }, { status: 403 })
    const uid = request.nextUrl.searchParams.get('userId')
    if (!uid || uid.length > 128 || uid.includes('/') || uid === '.' || uid === '..')
      return NextResponse.json({ error: 'Usuario inválido' }, { status: 400 })
    const db = getAdminFirestore()
    const ref = db.doc(accessPath(uid))
    const today = dateKey()
    if (!(await db.doc(`users/${uid}`).get()).exists)
      return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 })
    if (request.method === 'PUT') {
      const body = await request.json().catch(() => null)
      if (
        typeof body?.enabled !== 'boolean' ||
        (body.enabled && body.until !== null && !validEndDate(body.until, today))
      )
        return NextResponse.json(
          { error: 'Selecciona una fecha válida desde hoy.' },
          { status: 400 },
        )
      const change = {
        enabled: body.enabled,
        until: body.enabled ? body.until : null,
        updatedBy: auth.uid,
        updatedAt: FieldValue.serverTimestamp(),
      }
      const batch = db.batch()
      batch.set(ref, change, { merge: true })
      batch.create(ref.collection('changes').doc(), change)
      await batch.commit()
      return NextResponse.json({ ok: true })
    }
    const [snapshot, days] = await Promise.all([
      ref.get(),
      db
        .collection('aiUsage')
        .where('userId', '==', uid)
        .select('count', 'totalTokens', 'totalCost', 'unreportedCostQueries')
        .get(),
    ])
    const usage = { queries: 0, tokens: 0, cost: 0, missing: 0 }
    for (const day of days.docs) {
      const row = day.data()
      usage.queries += Number(row.count) || 0
      usage.tokens += Number(row.totalTokens) || 0
      usage.cost += Number(row.totalCost) || 0
      usage.missing += Number(row.unreportedCostQueries) || 0
    }
    const data = snapshot.data()
    return NextResponse.json(
      {
        today,
        enabled: hasUnlimitedAccess(data, today),
        until: data?.until ?? null,
        usage,
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    )
  } catch (error) {
    console.error('Error de acceso a IA', error)
    return NextResponse.json(
      { error: 'No se pudo consultar o guardar el permiso de IA.' },
      { status: 500 },
    )
  }
}
export { handle as GET, handle as PUT }
