import type { FarmPermission } from '@/types/farm'
import type { AiContextAccess } from './actions'
import { actualProviderCostUsd } from './credits'
import { readFarmDocument } from './farm-documents'
import { farmPaths, isFarmTopic } from './farm-topics'
import { type AiKnowledgeBundle, buildAiKnowledge } from './knowledge'
import { callAiProvider } from './openrouter'
import type { AiProposalView } from './proposal-types'
import {
  AiProposalError,
  availableOperationCatalog,
  createAiProposal,
  getAiProposal,
} from './proposals'
import { dateInTimeZone } from './time-zone'

type History = {
  role: 'user' | 'assistant'
  text: string
  proposalId?: string
  proposalIds?: string[]
}[]
const topicPath = {
  ...farmPaths,
  animals: 'animales/catalogo.json',
  breedings: 'reproduccion/empadres.json',
  weaning: 'pendientes/destetes.json',
  births: 'reproduccion/partos.json',
  movements: 'historial/movimientos.json',
  milk: 'produccion/leche.json',
  reminders: 'pendientes/recordatorios.json',
} as const

function modelContext(bundle: AiKnowledgeBundle, timeZone: string) {
  return { ...bundle, index: { ...bundle.index, localDate: dateInTimeZone(new Date(), timeZone) } }
}

function pendingBirthAnswer(message: string, bundle: AiKnowledgeBundle) {
  const query = message
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[¿?!.]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
  if (
    !/^cuantos partos (?:pendientes|vencidos|atrasados)(?: hay| tenemos| tengo)?(?: de registrar| por registrar)?$|^cuantos partos (?:hay|tenemos|tengo) (?:pendientes|vencidos|atrasados|por registrar)$/.test(
      query,
    )
  )
    return
  const doc = bundle.documents[topicPath.births]
  const counts = (
    doc?.data as {
      partosEnRecordatorios?: { vencidos: number; hoy: number; proximosSieteDias: number }
    } | null
  )?.partosEnRecordatorios
  if (!doc?.available || !doc.loaded || !counts)
    return 'No pude consultar los partos pendientes de esta granja.'
  const { vencidos, hoy, proximosSieteDias } = counts
  const overdue =
    vencidos === 1
      ? 'Hay 1 parto vencido pendiente de registro.'
      : vencidos === 0
        ? 'No hay partos vencidos pendientes de registro.'
        : `Hay ${vencidos} partos vencidos pendientes de registro.`
  if (/vencidos|atrasados/.test(query)) return overdue
  return `${overdue} Para hoy se ${hoy === 1 ? 'prevé' : 'prevén'} ${hoy} y para los próximos 7 días, ${proximosSieteDias}.`
}

/** One user query may fetch a few scoped pages; none of these paths can execute a write. */
export async function runOperationalChat(params: {
  beforeSend?: () => Promise<void>
  farmId: string
  farmName: string
  currency?: string
  userId: string
  conversationId: string
  permissions: FarmPermission[]
  timeZone: string
  message: string
  history: History
  access: AiContextAccess
}) {
  const proposalIds = [
    ...new Set(
      params.history
        .filter((item) => item.role === 'assistant')
        .flatMap((item) => [
          ...(item.proposalId ? [item.proposalId] : []),
          ...(item.proposalIds ?? []),
        ]),
    ),
  ].slice(-30)
  const verified = await Promise.allSettled(
    proposalIds.map((proposalId) =>
      getAiProposal({
        userId: params.userId,
        farmId: params.farmId,
        financial: params.access.financial,
        permissions: params.permissions,
        proposalId,
      }),
    ),
  )
  const conversationActions = verified.flatMap((result) => {
    if (result.status !== 'fulfilled' || result.value.conversationId !== params.conversationId)
      return []
    const proposal = result.value
    return [
      {
        title: proposal.title,
        status: proposal.status,
        summary: proposal.summary,
        ...(proposal.receipt
          ? {
              receipt: {
                message: proposal.receipt.message,
                href: proposal.receipt.href,
                completedAt: proposal.receipt.completedAt,
              },
            }
          : {}),
      },
    ]
  })
  const relevanceMessage = [
    ...params.history
      .filter((item) => item.role === 'user')
      .slice(-6)
      .map((item) => item.text),
    params.message,
  ]
    .join('\n')
    .slice(-12000)
  const options = {
    farmName: params.farmName,
    timeZone: params.timeZone,
    operations: availableOperationCatalog(params.permissions, params.access.financial),
  }
  let bundle = await buildAiKnowledge(params.farmId, relevanceMessage, params.access, options)
  const birthAnswer = pendingBirthAnswer(params.message, bundle)
  if (birthAnswer)
    return {
      parsed: { kind: 'message' as const, message: birthAnswer },
      provider: 'local' as const,
      model: 'pending-births',
      usage: { total_tokens: 0, cost: 0 },
      proposal: undefined,
      proposals: undefined,
      knowledge: { generatedAt: bundle.generatedAt, timeZone: params.timeZone },
    }
  const loaded: Record<string, unknown> = {}
  const seen = new Set<string>()
  let usedTokens = 0
  let totalCost = 0
  let completeCost = true
  for (let step = 0; step < 4; step++) {
    const result = await callAiProvider({
      beforeSend: params.beforeSend,
      message: params.message,
      farmName: params.farmName,
      history: params.history,
      context: {
        ...modelContext(bundle, params.timeZone),
        moneda: params.currency,
        paginasConsultadas: Object.values(loaded),
        accionesDeLaConversacion: conversationActions,
      },
    })
    const rawUsage =
      result.usage && typeof result.usage === 'object'
        ? (result.usage as Record<string, unknown>)
        : {}
    usedTokens += Number(rawUsage.total_tokens ?? rawUsage.totalTokens ?? 0) || 0
    const actualCost = actualProviderCostUsd(rawUsage)
    if (actualCost === undefined) completeCost = false
    else totalCost += actualCost
    const usage = { total_tokens: usedTokens, ...(completeCost ? { cost: totalCost } : {}) }
    if (result.parsed.kind === 'read_document') {
      const request = result.parsed.documentRequest
      const path = topicPath[request.topic]
      const document = bundle.documents[path]
      const requestKey = `${request.topic}:${request.offset}:${request.limit}`
      if (!document?.available || seen.has(requestKey) || step === 3) {
        return {
          ...result,
          usage,
          parsed: {
            kind: 'needs_clarification' as const,
            message: !document?.available
              ? 'No tengo acceso a los datos necesarios para esa consulta en esta granja.'
              : 'Necesito precisar la consulta. Indica el elemento o periodo que quieres revisar.',
          },
          proposal: undefined,
          proposals: undefined,
          knowledge: { generatedAt: bundle.generatedAt, timeZone: params.timeZone },
        }
      }
      seen.add(requestKey)
      if (isFarmTopic(request.topic)) {
        loaded[requestKey] = await readFarmDocument(
          params.farmId,
          params.access,
          request.topic,
          request.offset,
          request.limit,
          params.timeZone,
        )
        continue
      }
      bundle = await buildAiKnowledge(params.farmId, relevanceMessage, params.access, {
        ...options,
        page: { ...request, topic: request.topic },
      })
      loaded[requestKey] = bundle.documents[path]
      continue
    }
    let proposals: AiProposalView[] | undefined
    let proposal: AiProposalView | undefined
    let parsed = result.parsed
    if (parsed.kind === 'proposed_actions') {
      try {
        const prepared: AiProposalView[] = []
        const seenActions = new Set<string>()
        for (const action of parsed.actions) {
          const fingerprint = JSON.stringify({ type: action.type, payload: action.payload })
          if (seenActions.has(fingerprint))
            throw new AiProposalError(
              'El lote contiene movimientos repetidos. Aclara cuáles necesitas.',
              400,
            )
          seenActions.add(fingerprint)
          prepared.push(
            await createAiProposal({
              action,
              userId: params.userId,
              farmId: params.farmId,
              financial: params.access.financial,
              permissions: params.permissions,
              conversationId: params.conversationId,
              timeZone: params.timeZone,
            }),
          )
        }
        proposals = prepared
        parsed = {
          ...parsed,
          message: `Preparé ${prepared.length} movimientos para revisar. Todavía no se ha guardado ningún movimiento.`,
        }
      } catch (error) {
        if (error instanceof AiProposalError && error.status < 500)
          parsed = {
            kind: 'needs_clarification',
            message: `No se pudo preparar el lote completo: ${error.message} No se ha ejecutado ningún movimiento.`,
          }
        else throw error
      }
    }
    if (parsed.kind === 'proposed_action') {
      try {
        proposal = await createAiProposal({
          action: parsed.action,
          userId: params.userId,
          farmId: params.farmId,
          financial: params.access.financial,
          permissions: params.permissions,
          conversationId: params.conversationId,
          timeZone: params.timeZone,
        })
        parsed = {
          ...parsed,
          message: 'Preparé la propuesta. Revisa los datos antes de confirmar.',
        }
      } catch (error) {
        // Invalid business inputs become a clarification, never an unreviewed command.
        if (error instanceof AiProposalError && error.status < 500) {
          parsed = { kind: 'needs_clarification', message: error.message }
        } else {
          throw error
        }
      }
    }
    return {
      ...result,
      parsed,
      proposal,
      proposals,
      usage,
      knowledge: { generatedAt: bundle.generatedAt, timeZone: params.timeZone },
    }
  }
  throw new Error('Se alcanzó el límite de lecturas del asistente')
}
