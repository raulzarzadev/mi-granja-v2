/** @jest-environment node */
import { NextRequest } from 'next/server'
import { GET, PUT } from '@/app/api/admin/ai-access/route'
import { verifyBillingAuth } from '@/lib/billing-auth'
import { getAdminFirestore } from '@/lib/firebase-admin'

jest.mock('@/lib/billing-auth', () => ({
  verifyBillingAuth: jest.fn(),
  isAuthError: () => false,
  isUserAdminEmail: (email: string) => email === 'admin@example.com',
}))
jest.mock('@/lib/firebase-admin', () => ({ getAdminFirestore: jest.fn() }))
jest.mock('@/lib/ai/server', () => ({ dateKey: () => '2026-12-15' }))
const request = (body: unknown) =>
  new NextRequest('https://example.com/api/admin/ai-access?userId=u', {
    method: 'PUT',
    body: JSON.stringify(body),
  })
it('deniega consulta y escritura a cuentas normales', async () => {
  jest.mocked(verifyBillingAuth).mockResolvedValue({ uid: 'u', email: 'user@example.com' })
  expect((await GET(new NextRequest('https://example.com/?userId=u'))).status).toBe(403)
  expect((await PUT(request({ enabled: true, until: null }))).status).toBe(403)
  expect(getAdminFirestore).not.toHaveBeenCalled()
})
it('exige vigencia explícita y guarda permiso y auditoría juntos', async () => {
  jest.mocked(verifyBillingAuth).mockResolvedValue({ uid: 'a', email: 'admin@example.com' })
  const batch = { set: jest.fn(), create: jest.fn(), commit: jest.fn() }
  const doc = jest.fn(() => ({
    get: async () => ({ exists: true }),
    collection: () => ({ doc: () => ({}) }),
  }))
  jest.mocked(getAdminFirestore).mockReturnValue({ doc, batch: () => batch } as never)
  for (const until of [undefined, '2026-12-14', '2027-02-29'])
    expect((await PUT(request({ enabled: true, until }))).status).toBe(400)
  expect(batch.commit).not.toHaveBeenCalled()
  expect((await PUT(request({ enabled: true, until: '2026-12-15' }))).status).toBe(200)
  expect(doc).toHaveBeenCalledWith('aiChatHistory/u/settings/access')
  expect(batch.set).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ updatedBy: 'a', enabled: true, until: '2026-12-15' }),
    { merge: true },
  )
  expect(batch.create).toHaveBeenCalledTimes(1)
  expect(batch.commit).toHaveBeenCalledTimes(1)
})
