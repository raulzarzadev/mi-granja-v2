/** @jest-environment node */
import { NextRequest } from 'next/server'
import { POST as readTags } from '@/app/api/ai/animal-list/route'
import { POST } from '@/app/api/ai/chat/route'
import { finishChatHistory, startChatHistory } from '@/lib/ai/chat-history'
import { runOperationalChat } from '@/lib/ai/chat-service'
import { callAiAnimalListProvider } from '@/lib/ai/openrouter'
import {
  consumeDailyAiUse,
  getDailyAiUsage,
  requireAiAuth,
  resolveFarmPermissions,
} from '@/lib/ai/server'

jest.mock('@/lib/animal-list-feature', () => ({ ANIMAL_LIST_READER_ENABLED: true }))
jest.mock('@/lib/ai/openrouter', () => ({
  callAiAnimalListProvider: jest.fn(),
  AiProviderChainError: class extends Error {},
}))
jest.mock('@/lib/ai/chat-history', () => ({
  startChatHistory: jest.fn().mockResolvedValue(undefined),
  finishChatHistory: jest.fn().mockResolvedValue(undefined),
}))
jest.mock('@/lib/ai/chat-service', () => ({ runOperationalChat: jest.fn() }))
jest.mock('@/lib/analytics/posthog-server', () => ({ captureServerEvent: jest.fn() }))
jest.mock('@/lib/ai/server', () => ({
  requireAiAuth: jest.fn(),
  resolveFarmPermissions: jest.fn(),
  getDailyAiUsage: jest.fn(),
  consumeDailyAiUse: jest.fn(),
  reserveAiUse: jest.fn().mockResolvedValue('reservation'),
  releaseAiUse: jest.fn().mockResolvedValue(undefined),
  aiQuotaMessage: () => 'Cuota agotada',
  AiQuotaError: class extends Error {},
  totalAiTokens: () => 0,
  hasPermission: (permissions: any[], module: string, action: string) =>
    permissions.some((p) => p.module === module && p.actions.includes(action)),
  forbidden: () => new Response('{}', { status: 403 }),
}))
const request = (body: unknown) =>
  new NextRequest('http://localhost/api/ai/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(requireAiAuth).mockResolvedValue({ uid: 'user', email: 'user@example.com' })
  jest.mocked(resolveFarmPermissions).mockResolvedValue({
    farmName: 'Granja',
    timeZone: 'America/Mazatlan',
    permissions: [{ module: 'animals', actions: ['read', 'create'] }],
  })
  jest.mocked(getDailyAiUsage).mockResolvedValue({ used: 0, remaining: 3, limit: 3 })
  jest
    .mocked(consumeDailyAiUse)
    .mockResolvedValue({ used: 1, remaining: 2, limit: 3, allowed: true })
  jest.mocked(runOperationalChat).mockResolvedValue({
    parsed: { kind: 'message', message: 'Consulta' },
    provider: 'openai',
    model: 'test',
    usage: { total_tokens: 10 },
    knowledge: { generatedAt: 'now', timeZone: 'America/Mazatlan' },
  } as any)
})
it.each([
  null,
  [],
  {},
  { farmId: '../bad', message: 'Hola', conversationId: 'chat' },
  { farmId: 'farm', message: 'Hola' },
])('rejects malformed or unscoped input without reading farm data: %p', async (body) => {
  expect((await POST(request(body))).status).toBe(400)
  expect(runOperationalChat).not.toHaveBeenCalled()
})
it('rejects unauthorized farms before model access', async () => {
  jest.mocked(resolveFarmPermissions).mockResolvedValue(null)
  expect(
    (await POST(request({ farmId: 'farm', message: 'Hola', conversationId: 'chat' }))).status,
  ).toBe(403)
  expect(runOperationalChat).not.toHaveBeenCalled()
})
it('returns the persisted proposal without exposing an executable raw action', async () => {
  jest.mocked(runOperationalChat).mockResolvedValue({
    parsed: { kind: 'proposed_action', message: 'Revisa', action: { secret: 'raw' } },
    proposal: { id: 'proposal', revision: 1 },
    provider: 'openai',
    model: 'test',
    usage: { total_tokens: 10 },
    knowledge: { generatedAt: 'now', timeZone: 'America/Mazatlan' },
  } as any)
  const response = await POST(
    request({
      farmId: 'farm',
      message: 'Registrar',
      conversationId: 'chat',
      timeZone: 'Europe/Madrid',
      history: [{ role: 'assistant', text: 'Listo', proposalId: 'p' }],
    }),
  )
  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({
    kind: 'proposed_action',
    proposal: { id: 'proposal' },
  })
  expect(runOperationalChat).toHaveBeenCalledWith(
    expect.objectContaining({
      userId: 'user',
      farmId: 'farm',
      conversationId: 'chat',
      timeZone: 'America/Mazatlan',
      history: [{ role: 'assistant', text: 'Listo', proposalId: 'p' }],
    }),
  )
})
it('does not expose provider or database errors', async () => {
  jest.mocked(runOperationalChat).mockRejectedValue(new Error('private provider credentials'))
  const log = jest.spyOn(console, 'error').mockImplementation(() => {})
  const response = await POST(request({ farmId: 'farm', message: 'Hola', conversationId: 'chat' }))
  expect(response.status).toBe(500)
  expect(JSON.stringify(await response.json())).not.toContain('private')
  log.mockRestore()
})

it('records only the authenticated user and current question, then the actual answer', async () => {
  const response = await POST(
    request({
      farmId: 'farm',
      message: 'Hola',
      conversationId: 'chat',
      userId: 'other',
      history: [{ role: 'user', text: 'old' }],
    }),
  )
  expect(response.status).toBe(200)
  expect(startChatHistory).toHaveBeenCalledWith({
    userId: 'user',
    reservationId: 'reservation',
    farmId: 'farm',
    farmName: 'Granja',
    conversationId: 'chat',
    question: 'Hola',
  })
  expect(finishChatHistory).toHaveBeenCalledWith('user', 'reservation', {
    answer: 'Consulta',
    provider: 'openai',
    model: 'test',
    tokens: 0,
  })
})
it('does not call the provider if the question cannot be persisted', async () => {
  jest.mocked(startChatHistory).mockRejectedValueOnce(new Error('storage unavailable'))
  expect(
    (await POST(request({ farmId: 'farm', message: 'Hola', conversationId: 'chat' }))).status,
  ).toBe(500)
  expect(runOperationalChat).not.toHaveBeenCalled()
})
it('marks failed provider calls without persisting internal error messages', async () => {
  jest.mocked(runOperationalChat).mockRejectedValueOnce(new Error('private provider error'))
  const response = await POST(request({ farmId: 'farm', message: 'Hola', conversationId: 'chat' }))
  expect(response.status).toBe(500)
  expect(finishChatHistory).toHaveBeenCalledWith('user', 'reservation', null)
  expect(JSON.stringify(await response.json())).not.toContain('private provider error')
})

it('entrega la respuesta que supera el saldo y rechaza la siguiente antes de llamar al modelo', async () => {
  const usage = {
    mode: 'credits' as const,
    limit: 1,
    used: 1.05,
    remaining: -0.05,
    creditBalanceUsd: -0.05,
    allowed: false,
  }
  jest.mocked(consumeDailyAiUse).mockResolvedValue(usage)
  const body = { farmId: 'farm', message: 'Hola', conversationId: 'chat' }
  const response = await POST(request(body))
  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({ message: 'Consulta', usage })
  jest.mocked(getDailyAiUsage).mockResolvedValue(usage)
  expect((await POST(request(body))).status).toBe(429)
  expect(runOperationalChat).toHaveBeenCalledTimes(1)
})

it('permite la última lectura y bloquea la siguiente y el chat cuando comparten saldo negativo', async () => {
  const usage = {
    mode: 'credits' as const,
    limit: 1,
    used: 1.05,
    remaining: -0.05,
    creditBalanceUsd: -0.05,
    allowed: false,
  }
  jest.mocked(consumeDailyAiUse).mockResolvedValue(usage)
  jest.mocked(callAiAnimalListProvider).mockResolvedValue({
    parsed: { items: [], notes: 'Listo' },
    model: 'test',
    provider: 'openrouter',
    usage: { cost: 1.05 },
  })
  const body = { farmId: 'farm', images: ['data:image/jpeg;base64,AAAA'] }
  const response = await readTags(request(body))
  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({ notes: 'Listo', usage })
  jest.mocked(getDailyAiUsage).mockResolvedValue(usage)
  expect((await readTags(request(body))).status).toBe(429)
  expect(
    (await POST(request({ farmId: 'farm', message: 'Hola', conversationId: 'chat' }))).status,
  ).toBe(429)
  expect(callAiAnimalListProvider).toHaveBeenCalledTimes(1)
  expect(runOperationalChat).not.toHaveBeenCalled()
})
