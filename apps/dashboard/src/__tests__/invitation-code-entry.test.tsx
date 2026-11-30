import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import InvitationConfirmPage from '@/app/invitations/confirm/page'

const verifyCode = jest.fn().mockResolvedValue(false)
const sendCode = jest.fn().mockResolvedValue(undefined)
let authError: string | null = null
let codeSent = false
jest.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('token=invitation-token'),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}))
jest.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    user: null,
    sendCode,
    verifyCode,
    isLoading: false,
    error: authError,
    clearError: jest.fn(),
    emailLinkSent: codeSent,
    emailForLink: codeSent ? 'ana@mail.com' : null,
  }),
}))
jest.mock('@/components/BrandLogo', () => () => <span>Mi Granja</span>)
jest.mock('@/components/Icon/emoji-icons', () => ({ EmojiIcon: () => null }))
jest.mock('@/components/LoadingSpinner', () => () => <span>Cargando</span>)
jest.mock('@/lib/firebase', () => ({ db: {} }))
jest.mock('@/lib/analytics/track', () => ({ trackInvitationAccepted: jest.fn() }))
jest.mock('firebase/firestore', () => ({
  collection: jest.fn(),
  query: jest.fn(),
  where: jest.fn(),
  getDocs: jest.fn(async () => ({
    empty: false,
    docs: [
      { id: 'inv', data: () => ({ email: 'ana@mail.com', farmId: 'farm', status: 'pending' }) },
    ],
  })),
}))
beforeEach(() => {
  jest.clearAllMocks()
  codeSent = false
  authError = null
})
it.each([
  null,
  'Demasiadas solicitudes. Espera antes de pedir otro código.',
])('allows an existing code without requesting another, including rate limits: %s', async (error) => {
  authError = error
  render(<InvitationConfirmPage />)
  const input = await screen.findByLabelText('Código de acceso')
  fireEvent.change(input, { target: { value: '123456' } })
  fireEvent.click(screen.getByRole('button', { name: 'Verificar código y aceptar invitación' }))
  await waitFor(() => expect(verifyCode).toHaveBeenCalledWith('ana@mail.com', '123456'))
  expect(sendCode).not.toHaveBeenCalled()
})
it('keeps the field and entered code after a failed resend', async () => {
  render(<InvitationConfirmPage />)
  const input = await screen.findByLabelText('Código de acceso')
  fireEvent.change(input, { target: { value: '123456' } })
  fireEvent.click(screen.getByRole('button', { name: 'Enviar código a ana@mail.com' }))
  await waitFor(() => expect(sendCode).toHaveBeenCalledWith('ana@mail.com'))
  expect((input as HTMLInputElement).value).toBe('123456')
})

it('fills the development code returned by the emulator', async () => {
  sendCode.mockResolvedValueOnce('654321')
  render(<InvitationConfirmPage />)
  const input = await screen.findByLabelText('Código de acceso')
  fireEvent.click(screen.getByRole('button', { name: 'Enviar código a ana@mail.com' }))
  await waitFor(() => expect((input as HTMLInputElement).value).toBe('654321'))
  fireEvent.click(screen.getByRole('button', { name: 'Verificar código y aceptar invitación' }))
  await waitFor(() => expect(verifyCode).toHaveBeenCalledWith('ana@mail.com', '654321'))
})
