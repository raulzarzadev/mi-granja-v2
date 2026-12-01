import { getAdminFirestore } from '@/lib/firebase-admin'
import type { AiContextAccess } from './actions'
import { type FarmTopic, farmPaths } from './farm-topics'
import type { KnowledgeDocument } from './knowledge'
import { knowledgeDateKey } from './knowledge-dates'

export function farmDocument(
  topic: FarmTopic,
  access: AiContextAccess,
  generatedAt: string,
): KnowledgeDocument {
  return {
    path: farmPaths[topic],
    schemaVersion: 1,
    generatedAt,
    source: [topic === 'areas' ? 'farms.areas' : topic],
    available: Boolean(topic === 'areas' ? access.areas : access.financial),
    loaded: false,
    coverage: { returned: 0, total: null, hasMore: false, cursor: null, offset: 0 },
    data: null,
  }
}

export async function readFarmDocument(
  farmId: string,
  access: AiContextAccess,
  topic: FarmTopic,
  offset: number,
  limit: number,
  timeZone: string,
) {
  const document = farmDocument(topic, access, new Date().toISOString())
  if (!document.available) return document
  const db = getAdminFirestore()
  let rows: unknown[]
  let total: number
  if (topic === 'areas') {
    const snap = await db.collection('farms').doc(farmId).get()
    if (!snap.exists) throw new Error('Granja no disponible')
    const areas = snap.get('areas') ?? []
    total = areas.length
    rows = areas
      .slice(offset, offset + limit)
      .map((area: { name: string; type?: string; areaM2?: number }) => ({
        nombre: area.name,
        tipo: area.type,
        metrosCuadrados: area.areaM2,
      }))
  } else {
    const query = db.collection(topic).where('farmId', '==', farmId)
    const ordered = topic === 'expenses' ? query.orderBy('date', 'desc') : query
    const [page, count] = await Promise.all([
      ordered.offset(offset).limit(limit).get(),
      ordered.count().get(),
    ])
    total = count.data().count
    rows = page.docs.map((snapshot) => {
      const row = snapshot.data()
      if (topic === 'expenses')
        return {
          concepto: row.concept,
          categoria: row.category,
          importe: row.amountCents / 100,
          fecha: knowledgeDateKey(row.date, timeZone),
        }
      if (topic === 'supplies')
        return {
          nombre: row.name,
          categoria: row.category,
          existencia: row.stockMilli / 1000,
          unidad: row.unit,
        }
      return { nombre: row.name, tipo: row.kind, estado: row.status }
    })
  }
  const next = offset + rows.length
  const hasMore = rows.length > 0 && next < total
  return {
    ...document,
    loaded: true,
    data: rows,
    coverage: {
      offset,
      returned: rows.length,
      total,
      hasMore,
      cursor: hasMore ? String(next) : null,
    },
  }
}
