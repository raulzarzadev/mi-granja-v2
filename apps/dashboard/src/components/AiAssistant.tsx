'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import AssistantPanel from '@/components/assistant/AssistantPanel'
import BatchProposalCard from '@/components/assistant/BatchProposalCard'
import ProposalCard from '@/components/assistant/ProposalCard'
import { AiPlanUsage } from '@/components/billing/AiPlanUsage'
import Button from '@/components/buttons/Button'
import { EmojiIcon } from '@/components/Icon/emoji-icons'
import ModalAnimalDetails from '@/components/ModalAnimalDetails'
import ModalBreedingDetails from '@/components/ModalBreedingDetails'
import { RootState } from '@/features/store'
import { useAiConversations } from '@/hooks/useAiConversations'
import {
  type AnimalMentionIndex,
  animalMentionParts,
  buildAnimalMentionIndex,
  exactAnimalMention,
} from '@/lib/ai/animal-mentions'
import { formatAiBalance } from '@/lib/ai/format-balance'
import { browserTimeZone, recoverConversationProposals } from '@/lib/ai/proposal-client'
import { uniqueProposalGroup } from '@/lib/ai/proposal-group'
import type { AiProposalView } from '@/lib/ai/proposal-types'
import { parseProposalView } from '@/lib/ai/proposal-view'
import { authFetch } from '@/lib/auth-fetch'

interface AiUsageView {
  limit?: number
  mode?: 'daily' | 'credits' | 'unlimited'
  creditBalanceUsd?: number
  needsReconciliation?: boolean
  used: number
  remaining: number
  totalTokens?: number
  totalCost?: number
  isUnlimited?: boolean
}

async function aiFetch(body: unknown) {
  const res = await authFetch(
    '/api/ai/chat',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    'Usuario no autenticado',
  )
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const message =
      typeof data.error === 'string'
        ? data.error
        : data.message || 'No pude procesar tu mensaje. Intenta con más datos.'
    throw Object.assign(new Error(message || `Error ${res.status}`), { usage: data.usage })
  }
  return data
}

function messageLink(href: string): { kind: 'internal' | 'external'; href: string } | undefined {
  const origin =
    typeof window === 'undefined' ? 'https://mi-granja.invalid' : window.location.origin
  try {
    if (href.startsWith('/') && !href.startsWith('//')) {
      const url = new URL(href, origin)
      if (url.origin !== origin) return undefined
      return { kind: 'internal', href: `${url.pathname}${url.search}${url.hash}` }
    }
    if (/^https?:\/\//i.test(href)) {
      const url = new URL(href)
      if (url.protocol === 'https:' || url.protocol === 'http:')
        return { kind: 'external', href: url.href }
    }
  } catch {
    /* Invalid model links remain readable text. */
  }
  return undefined
}

/** Renders plain text with [label](url) markdown links. Internal links use pushState + popstate so Tabs sync correctly. */
function MessageText({
  text,
  onNavigate,
  animalIndex,
  onOpenAnimal,
  breedingIndex,
  onOpenBreeding,
}: {
  text: string
  onNavigate: (href: string) => void
  animalIndex: AnimalMentionIndex
  breedingIndex: AnimalMentionIndex
  onOpenBreeding: (id: string) => void
  onOpenAnimal: (id: string) => void
}) {
  const emphasis = text.split(/\*\*([^\n]+?)\*\*/g)
  if (emphasis.length > 1) {
    return (
      <>
        {emphasis.map((part, index) => {
          const content = (
            <MessageText
              key={index}
              text={part}
              onNavigate={onNavigate}
              animalIndex={animalIndex}
              onOpenAnimal={onOpenAnimal}
              breedingIndex={breedingIndex}
              onOpenBreeding={onOpenBreeding}
            />
          )
          return index % 2 === 1 ? (
            <strong key={index}>{content}</strong>
          ) : (
            <span key={index}>{content}</span>
          )
        })}
      </>
    )
  }

  const animalButton = (label: string, animal: { id: string; number: string }, key: string) => (
    <button
      key={key}
      type="button"
      aria-label={`Ver animal ${animal.number}`}
      onClick={() => onOpenAnimal(animal.id)}
      className="rounded px-0.5 font-semibold underline decoration-current underline-offset-2 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
    >
      {label}
    </button>
  )
  const breedingButton = (label: string, record: { id: string; number: string }, key: string) => (
    <button
      key={key}
      type="button"
      aria-label={`Ver empadre ${record.number}`}
      onClick={() => onOpenBreeding(record.id)}
      className="cursor-pointer rounded px-0.5 font-semibold underline underline-offset-2 hover:opacity-80 focus-visible:ring-2 focus-visible:ring-current"
    >
      {label}
    </button>
  )
  const plainText = (value: string, prefix: string) =>
    animalMentionParts(value, breedingIndex).flatMap((part, index) =>
      part.animal
        ? [breedingButton(part.text, part.animal, `${prefix}-breeding-${index}`)]
        : animalMentionParts(part.text, animalIndex).map((item, j) =>
            item.animal
              ? animalButton(item.text, item.animal, `${prefix}-${index}-${j}`)
              : item.text,
          ),
    )

  const parts = text.split(/\[([^\]]+)\]\(([^)]+)\)/g)
  const nodes: React.ReactNode[] = []
  for (let i = 0; i < parts.length; i++) {
    if (i % 3 === 0) {
      // plain text — preserve newlines
      nodes.push(
        ...parts[i]
          .split('\n')
          .flatMap((line, j) => [
            j > 0 ? <br key={`br-${i}-${j}`} /> : null,
            ...plainText(line, `${i}-${j}`),
          ]),
      )
    } else if (i % 3 === 1) {
      const label = parts[i]
      const href = parts[i + 1]
      const link = messageLink(href)
      const breeding = exactAnimalMention(label.replace(/^empadre\s*#?\s*/i, ''), breedingIndex)
      if (breeding) {
        nodes.push(breedingButton(label, breeding, `breeding-link-${i}`))
        i++
        continue
      }
      const animal = exactAnimalMention(label, animalIndex)
      if (animal) {
        nodes.push(animalButton(label, animal, `animal-link-${i}`))
        i++
        continue
      }
      nodes.push(
        link?.kind === 'internal' ? (
          <button
            key={`link-${i}`}
            type="button"
            onClick={() => onNavigate(link.href)}
            className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-xs font-medium text-emerald-700 underline-offset-2 hover:bg-emerald-100 hover:underline"
          >
            {label} →
          </button>
        ) : link?.kind === 'external' ? (
          <a
            key={`link-${i}`}
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-emerald-700 underline underline-offset-2 hover:text-emerald-900"
          >
            {label}
          </a>
        ) : (
          <span key={`link-${i}`}>{label}</span>
        ),
      )
      i++ // skip the url part
    }
  }
  return <>{nodes}</>
}

const SUGERENCIAS = [
  '¿Qué pendientes hay hoy?',
  '¿Qué animales requieren atención?',
  '¿Cuáles fueron los últimos movimientos?',
  '¿Cuánta leche se registró hoy?',
  '¿Qué lecheras no tienen ordeño hoy?',
  '¿Qué partos puedo registrar?',
  '¿Qué destetes están próximos?',
  '¿Cómo registro leche?',
  '¿Cómo agrego un animal?',
  '¿Cuántos animales activos tengo?',
]

type AiAssistantProps = {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  showTrigger?: boolean
}

export default function AiAssistant(props: AiAssistantProps = {}) {
  const farmId = useSelector((state: RootState) => state.farm.currentFarm?.id)
  const userId = useSelector((state: RootState) => state.auth.user?.id)
  return <ScopedAiAssistant key={`${userId ?? ''}:${farmId ?? ''}`} {...props} />
}

function ScopedAiAssistant({
  open: controlledOpen,
  onOpenChange,
  showTrigger = true,
}: {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  showTrigger?: boolean
} = {}) {
  const { currentFarm } = useSelector((state: RootState) => state.farm)
  const [internalOpen, setInternalOpen] = useState(false)
  const open = controlledOpen ?? internalOpen
  const setOpen = (value: boolean) => {
    setInternalOpen(value)
    onOpenChange?.(value)
  }
  const animals = useSelector((state: RootState) => state.animals.animals)
  const animalIndex = useMemo(
    () => buildAnimalMentionIndex(animals, currentFarm?.id),
    [animals, currentFarm?.id],
  )
  const breedingRecords = useSelector((state: RootState) => state.breeding.breedingRecords)
  const breedingIndex = useMemo(() => {
    const index = buildAnimalMentionIndex(
      breedingRecords.map((record) => ({
        id: record.id,
        animalNumber: record.breedingId || '',
        farmId: record.farmId,
      })),
      currentFarm?.id,
    )
    // Una referencia compartida por un animal y un empadre no identifica una ficha única.
    for (const alias of animalIndex.keys()) index.delete(alias)
    return index
  }, [breedingRecords, currentFarm?.id, animalIndex])
  const [selectedBreedingId, setSelectedBreedingId] = useState<string | null>(null)
  const selectedBreeding = breedingRecords.find(
    (record) => record.id === selectedBreedingId && record.farmId === currentFarm?.id,
  )
  const [selectedAnimalId, setSelectedAnimalId] = useState<string | null>(null)
  const selectedAnimal = animals.find(
    (animal) => animal.id === selectedAnimalId && animal.farmId === currentFarm?.id,
  )
  const [message, setMessage] = useState('')
  const userId = useSelector((state: RootState) => state.auth.user?.id)
  const {
    conversations,
    activeId,
    setActiveId,
    createConversation,
    append,
    updateProposal,
    ready,
    storageError,
  } = useAiConversations(userId, currentFarm?.id)
  const items = conversations.find((conversation) => conversation.id === activeId)?.items ?? []
  const [showHistory, setShowHistory] = useState(false)
  const pending = useRef(false)
  const [isLoading, setIsLoading] = useState(false)
  const [pendingConversationId, setPendingConversationId] = useState<string | null>(null)
  const [usage, setUsage] = useState<AiUsageView | null>(null)
  const messagesRef = useRef<HTMLDivElement>(null)

  // Scroll to bottom when new messages arrive
  useEffect(() => {
    messagesRef.current?.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [items])

  const navigate = (href: string) => {
    const link = messageLink(href)
    if (link?.kind !== 'internal') return
    const url = new URL(link.href, window.location.origin)
    window.history.pushState({}, '', url.toString())
    window.dispatchEvent(new PopStateEvent('popstate'))
    setOpen(false)
  }

  const canSend = useMemo(() => {
    return Boolean(ready && currentFarm?.id && message.trim() && !isLoading)
  }, [ready, currentFarm?.id, isLoading, message])

  const [recovering, setRecovering] = useState(false)
  const [recoveryNeeded, setRecoveryNeeded] = useState(false)
  const recover = async () => {
    if (!activeId || !currentFarm?.id || recovering) return
    setRecovering(true)
    try {
      const existing = new Set(
        items.flatMap((item) => [
          ...(item.proposal ? [item.proposal.id] : []),
          ...(item.proposals?.map((value) => value.id) ?? []),
        ]),
      )
      const recovered = await recoverConversationProposals(currentFarm.id, activeId)
      setRecoveryNeeded(false)
      const unique = new Map<string, AiProposalView>()
      for (const value of recovered) {
        if (existing.has(value.id)) continue
        const key = JSON.stringify([value.action.type, value.action.payload])
        if (!unique.has(key)) unique.set(key, value)
      }
      const proposals = uniqueProposalGroup([...unique.values()])
      if (!proposals.length)
        append(activeId, {
          role: 'assistant',
          text: 'No encontré propuestas pendientes que falten en este chat.',
        })
      for (let i = 0; i < proposals.length; i += 10) {
        const group = proposals.slice(i, i + 10)
        append(activeId, {
          role: 'assistant',
          text: 'Recuperé estas propuestas del servidor. Revisa aquí los datos antes de confirmar. No se ha ejecutado ningún movimiento.',
          ...(group.length === 1 ? { proposal: group[0] } : { proposals: group }),
        })
      }
    } catch {
      append(activeId, {
        role: 'assistant',
        text: 'No se pudieron recuperar las propuestas. Intenta nuevamente.',
      })
    } finally {
      setRecovering(false)
    }
  }

  const sendSuggestion = (text: string) => {
    setMessage('')
    sendText(text)
  }

  const send = () => {
    setShowHistory(false)
    if (!currentFarm?.id || !message.trim()) return
    sendText(message.trim())
    setMessage('')
  }

  const sendText = async (text: string) => {
    if (!ready || !currentFarm?.id || !text.trim() || pending.current) return
    pending.current = true
    const conversationId = activeId ?? createConversation()
    append(conversationId, { role: 'user', text })
    setPendingConversationId(conversationId)
    setIsLoading(true)
    try {
      const history = items.slice(-30).map((item) => ({
        role: item.role,
        text: item.text,
        ...(item.role === 'assistant' && item.proposal ? { proposalId: item.proposal.id } : {}),
        ...(item.role === 'assistant' && item.proposals
          ? { proposalIds: item.proposals.map((value) => value.id) }
          : {}),
      }))
      const data = await aiFetch({
        farmId: currentFarm.id,
        conversationId,
        timeZone: browserTimeZone(),
        message: text,
        history,
      })
      if (data.usage) setUsage(data.usage)
      const proposals = Array.isArray(data.proposals)
        ? data.proposals
            .slice(0, 10)
            .map(parseProposalView)
            .filter(
              (value: AiProposalView | undefined): value is AiProposalView =>
                !!value &&
                value.farmId === currentFarm.id &&
                value.conversationId === conversationId,
            )
        : []
      if (
        data.kind === 'proposed_actions' &&
        (!Array.isArray(data.proposals) ||
          proposals.length < 2 ||
          proposals.length !== data.proposals.length)
      ) {
        setRecoveryNeeded(true)
        throw new Error(
          'No se pudo mostrar la revisión completa del lote. Usa «Recuperar propuestas» aquí en el chat; todavía no se ha ejecutado ningún movimiento.',
        )
      }
      const proposal = parseProposalView(data.proposal)
      const scopedProposal =
        proposal?.farmId === currentFarm.id && proposal.conversationId === conversationId
          ? proposal
          : undefined
      append(conversationId, {
        role: 'assistant',
        text: data.message,
        ...(scopedProposal ? { proposal: scopedProposal } : {}),
        ...(proposals.length ? { proposals } : {}),
      })
    } catch (error) {
      if (error && typeof error === 'object' && 'usage' in error && error.usage)
        setUsage(error.usage as AiUsageView)
      append(conversationId, {
        role: 'assistant',
        text: error instanceof Error ? error.message : 'No pude procesar tu mensaje',
      })
    } finally {
      pending.current = false
      setPendingConversationId(null)
      setIsLoading(false)
    }
  }

  return (
    <>
      {showTrigger && (
        <Button
          type="button"
          onClick={() => setOpen(true)}
          disabled={!currentFarm}
          variant="filled"
          color="success"
          icon="comments"
          className="h-11 min-w-[160px] shrink-0 rounded-full border border-emerald-900/10 bg-emerald-600 px-5 text-base font-bold shadow-lg shadow-emerald-900/20 hover:bg-emerald-700"
          title="Abrir asistente IA"
        >
          Asistente IA
          {usage && (
            <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold">
              {usage.isUnlimited
                ? 'Ilimitada'
                : usage.mode === 'credits'
                  ? usage.needsReconciliation
                    ? 'Saldo en revisión'
                    : `${formatAiBalance(usage.creditBalanceUsd ?? usage.remaining)} IA`
                  : `${usage.remaining}/${usage.limit ?? 3}`}
            </span>
          )}
        </Button>
      )}

      <AssistantPanel
        isOpen={open}
        onClose={() => setOpen(false)}
        title={
          <span className="flex min-w-0 items-center gap-3">
            <span className="shrink-0">Asistente</span>
            <span className="truncate rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-800">
              {currentFarm?.name || 'Sin granja'}
            </span>
          </span>
        }
      >
        <div className="flex min-h-0 flex-1 flex-col gap-1.5 p-2 sm:p-3">
          {showHistory && (
            <div className="flex shrink-0 items-center justify-between gap-2">
              {showHistory && (
                <button
                  type="button"
                  disabled={!ready}
                  onClick={() => {
                    createConversation()
                    setMessage('')
                    setShowHistory(false)
                  }}
                  className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-green-200 bg-green-50 px-2.5 text-xs font-semibold text-green-800 transition-colors hover:bg-green-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2 disabled:opacity-50"
                >
                  <span aria-hidden="true" className="text-base font-normal">
                    +
                  </span>{' '}
                  Nueva
                </button>
              )}
            </div>
          )}
          {storageError && (
            <p role="alert" className="text-xs text-amber-800">
              {storageError}
            </p>
          )}
          {showHistory ? (
            <section
              className="min-h-0 flex-1 space-y-2 overflow-y-auto"
              aria-label="Conversaciones anteriores"
            >
              <h3 className="px-2 py-1 text-xs font-bold uppercase tracking-wider text-slate-500">
                Tu historial
              </h3>
              {!conversations.length && (
                <p className="px-2 py-6 text-sm text-slate-500">
                  Aquí aparecerán tus conversaciones.
                </p>
              )}
              {[...conversations]
                .sort((a, b) => b.updatedAt - a.updatedAt)
                .map((conversation) => (
                  <button
                    key={conversation.id}
                    type="button"
                    aria-pressed={conversation.id === activeId}
                    onClick={() => {
                      setActiveId(conversation.id)
                      setMessage('')
                      setShowHistory(false)
                    }}
                    className={`flex min-h-20 w-full items-center gap-3 rounded-2xl p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 ${conversation.id === activeId ? 'bg-green-50 text-green-950' : 'bg-slate-50 text-slate-800 hover:bg-slate-100'}`}
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-green-700"
                    >
                      <EmojiIcon emoji="💬" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">
                        {conversation.title}
                      </span>
                      <span className="mt-1 block truncate text-xs text-slate-500">
                        {conversation.items.at(-1)?.text || 'Comienza una consulta'}
                      </span>
                      <span className="mt-1 block text-xs text-slate-500">
                        {new Date(conversation.updatedAt).toLocaleDateString('es-MX', {
                          day: 'numeric',
                          month: 'short',
                        })}{' '}
                        · {conversation.items.length} mensajes
                      </span>
                    </span>
                    <span aria-hidden="true" className="text-slate-400">
                      →
                    </span>
                  </button>
                ))}
            </section>
          ) : (
            <>
              <div
                ref={messagesRef}
                role="log"
                aria-label="Mensajes de la conversación"
                aria-live="polite"
                className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain rounded-2xl bg-slate-50/80 p-2"
              >
                {!items.length && (
                  <div className="flex min-h-full flex-col justify-center py-3">
                    <span
                      aria-hidden="true"
                      className="mb-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-green-100 text-2xl text-green-800"
                    >
                      <EmojiIcon emoji="✨" />
                    </span>
                    <h3 className="text-lg font-bold tracking-tight text-slate-900">
                      ¿Cómo va tu granja hoy?
                    </h3>
                    <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">
                      Revisa tus animales, consulta pendientes o encuentra tu próximo paso.
                    </p>
                    <div className="mt-4 grid gap-2">
                      {SUGERENCIAS.slice(0, 6).map((s) => (
                        <button
                          key={s}
                          type="button"
                          disabled={isLoading || !ready}
                          onClick={() => sendSuggestion(s)}
                          className="flex min-h-12 items-center justify-between gap-3 rounded-xl bg-white px-3 py-3 text-left text-xs font-medium leading-5 text-slate-700 ring-1 ring-slate-200 transition-colors hover:bg-green-50 hover:text-green-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 disabled:opacity-50"
                        >
                          {s}
                          <span aria-hidden="true" className="text-green-700">
                            ↗
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {items.map((item, index) => (
                  <div
                    key={`${item.role}-${index}`}
                    className={`flex ${item.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`${item.role === 'assistant' ? 'w-full max-w-full' : 'w-fit max-w-[92%]'} break-words rounded-2xl px-3 py-2 text-sm leading-6 ${item.role === 'user' ? 'rounded-tr-md bg-green-700 text-white' : 'rounded-tl-md bg-white text-slate-800 shadow-sm ring-1 ring-slate-200/60'}`}
                    >
                      <span className="sr-only">{item.role === 'user' ? 'Tú' : 'Asistente'}: </span>
                      <div className="whitespace-pre-wrap">
                        <MessageText
                          text={
                            item.proposals?.length
                              ? item.text.replace(
                                  / Los movimientos en masa pueden ser peligrosos si los datos son incorrectos: afectan muchos datos de tu granja\. Revisa con cuidado cada animal, fecha e importe antes de confirmar\./g,
                                  '',
                                )
                              : item.text
                          }
                          onNavigate={navigate}
                          animalIndex={animalIndex}
                          breedingIndex={breedingIndex}
                          onOpenBreeding={setSelectedBreedingId}
                          onOpenAnimal={setSelectedAnimalId}
                        />
                      </div>
                      {item.role === 'assistant' &&
                      item.proposals?.length &&
                      activeId &&
                      currentFarm?.id ? (
                        <BatchProposalCard
                          proposals={item.proposals}
                          farmId={currentFarm.id}
                          conversationId={activeId}
                          onChange={(proposal) => updateProposal(activeId, proposal)}
                          onNavigate={navigate}
                        />
                      ) : null}
                      {item.role === 'assistant' &&
                        item.proposal &&
                        activeId &&
                        currentFarm?.id && (
                          <ProposalCard
                            initialProposal={item.proposal}
                            farmId={currentFarm.id}
                            conversationId={activeId}
                            onChange={(proposal) => updateProposal(activeId, proposal)}
                            onNavigate={navigate}
                          />
                        )}
                    </div>
                  </div>
                ))}
                {isLoading && pendingConversationId === activeId && (
                  <div
                    role="status"
                    className="flex items-center gap-2 px-1 text-xs text-slate-500"
                  >
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 rounded-full bg-green-600 motion-safe:animate-pulse"
                    />
                    Consultando tu granja…
                  </div>
                )}
              </div>
              {activeId && recoveryNeeded && (
                <button
                  type="button"
                  onClick={() => void recover()}
                  disabled={recovering || isLoading}
                  className="min-h-11 self-start rounded-lg px-2 text-xs font-medium text-green-700 hover:bg-green-50 disabled:opacity-50"
                >
                  {recovering ? 'Recuperando…' : 'Recuperar propuestas'}
                </button>
              )}
            </>
          )}
          {/* Única vista de consumo en el chat: barra, «Ver detalles» y aviso de agotado. */}
          <AiPlanUsage
            compact
            refreshKey={`${usage?.used ?? ''}-${usage?.remaining ?? ''}-${usage?.needsReconciliation ?? ''}`}
          />
          <form
            className="flex shrink-0 items-center gap-2 rounded-2xl bg-white p-1.5 ring-1 ring-slate-300 focus-within:ring-2 focus-within:ring-green-700"
            onSubmit={(event) => {
              event.preventDefault()
              send()
            }}
          >
            <button
              type="button"
              disabled={!ready}
              onClick={() => setShowHistory((value) => !value)}
              aria-expanded={showHistory}
              aria-label="Conversaciones"
              title="Conversaciones"
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 disabled:opacity-50 ${showHistory ? 'bg-green-50 text-green-900' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                className="h-5 w-5"
              >
                <path d="M4 6h16M4 12h12M4 18h8" />
              </svg>
            </button>
            <input
              aria-label="Mensaje para el asistente"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Pregúntame sobre tu granja…"
              className="min-h-11 min-w-0 flex-1 bg-transparent px-2 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none sm:text-sm"
            />
            <button
              type="submit"
              disabled={!canSend}
              aria-label="Enviar mensaje"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-green-700 text-white transition-colors hover:bg-green-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-5 w-5"
              >
                <path d="M12 19V5m-6 6 6-6 6 6" />
              </svg>
            </button>
          </form>
        </div>
      </AssistantPanel>
      {open && selectedBreeding && (
        <ModalBreedingDetails
          record={selectedBreeding}
          animals={animals.filter((animal) => animal.farmId === currentFarm?.id)}
          onClose={() => setSelectedBreedingId(null)}
          onOpenAnimal={setSelectedAnimalId}
        />
      )}
      {open && selectedAnimal && (
        <ModalAnimalDetails
          animal={selectedAnimal}
          isOpen
          onClose={() => setSelectedAnimalId(null)}
        />
      )}
    </>
  )
}
