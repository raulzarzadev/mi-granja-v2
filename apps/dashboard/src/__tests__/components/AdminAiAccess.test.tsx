import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import AdminAiAccess from '@/components/admin/AdminAiAccess'
import { authFetch } from '@/lib/auth-fetch'

jest.mock('@/components/Modal', () => ({
  Modal: ({ children, footer }: any) => (
    <div>
      {children}
      {footer}
    </div>
  ),
}))
jest.mock('@/components/AppFeedbackProvider', () => ({
  useAppFeedback: () => ({ notify: jest.fn() }),
}))
jest.mock('@/lib/auth-fetch', () => ({ authFetch: jest.fn() }))
const response = (data: unknown, ok = true) => ({ ok, json: async () => data }) as Response
it('conserva la fecha tras un error y permite reintentar el permiso de la cuenta elegida', async () => {
  const close = jest.fn()
  const api = jest.mocked(authFetch)
  api
    .mockResolvedValueOnce(
      response({
        today: '2026-12-15',
        enabled: false,
        until: null,
        usage: { queries: 8, tokens: 900, cost: 0.15, missing: 0 },
      }),
    )
    .mockResolvedValueOnce(response({ error: 'Intenta de nuevo' }, false))
    .mockResolvedValueOnce(response({ ok: true }))
  render(<AdminAiAccess userId="u" email="u@example.com" onClose={close} />)
  const mode = await screen.findByRole('combobox')
  const save = screen.getByRole('button', { name: 'Guardar acceso' })
  expect(save).toBeDisabled()
  fireEvent.change(mode, { target: { value: 'date' } })
  expect(save).toBeDisabled()
  const end = screen.getByLabelText(/Último día/)
  fireEvent.change(end, { target: { value: '2026-12-23' } })
  fireEvent.click(save)
  expect(await screen.findByRole('alert')).toHaveTextContent('Intenta de nuevo')
  expect(end).toHaveValue('2026-12-23')
  expect(close).not.toHaveBeenCalled()
  fireEvent.click(save)
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1))
  expect(api).toHaveBeenLastCalledWith(
    '/api/admin/ai-access?userId=u',
    expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify({ enabled: true, until: '2026-12-23' }),
    }),
  )
})
