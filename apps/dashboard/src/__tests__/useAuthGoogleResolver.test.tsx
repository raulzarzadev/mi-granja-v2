import { act, renderHook } from '@testing-library/react'
import { browserPopupRedirectResolver, signInWithPopup } from 'firebase/auth'
import { useAuth } from '@/hooks/useAuth'

const dispatch = jest.fn()
jest.mock('react-redux', () => ({
  useDispatch: () => dispatch,
  useSelector: (select: any) => select({ auth: {} }),
}))
jest.mock('@/lib/firebase', () => ({ auth: {} }))
jest.mock('@/lib/analytics/track', () => ({
  trackLoginCompleted: jest.fn(),
  trackLogout: jest.fn(),
}))
jest.mock('firebase/auth', () => ({
  GoogleAuthProvider: jest.fn(() => ({ setCustomParameters: jest.fn() })),
  browserPopupRedirectResolver: 'popup-resolver',
  signInWithPopup: jest.fn(),
  signInWithCustomToken: jest.fn(),
  signOut: jest.fn(),
}))
it('loads the OAuth resolver only on explicit Google login', async () => {
  jest.mocked(signInWithPopup).mockRejectedValue({ code: 'auth/popup-closed-by-user' })
  const log = jest.spyOn(console, 'error').mockImplementation(() => {})
  const { result } = renderHook(() => useAuth())
  expect(signInWithPopup).not.toHaveBeenCalled()
  await act(async () => {
    await result.current.loginWithGoogle()
  })
  expect(signInWithPopup).toHaveBeenCalledWith(
    expect.anything(),
    expect.anything(),
    browserPopupRedirectResolver,
  )
  log.mockRestore()
})
