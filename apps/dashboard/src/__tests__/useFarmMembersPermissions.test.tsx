import { act, renderHook } from '@testing-library/react'
import { useFarmMembers } from '@/hooks/useFarmMembers'

let role = 'manager'
let savedPermissions = [{ module: 'animals', actions: ['read'] }]
const commit = jest.fn().mockResolvedValue(undefined)
const batchUpdate = jest.fn()
jest.mock('react-redux', () => ({
  useSelector: (select: any) =>
    select({
      auth: { user: { id: 'me', email: 'me@example.com' } },
      farm: { currentFarm: { id: 'farm', ownerId: 'owner' } },
    }),
}))
jest.mock('@/lib/firebase', () => ({ db: {}, auth: {} }))
jest.mock('@/lib/analytics/track', () => ({ trackInvitationSent: jest.fn() }))
jest.mock('firebase/firestore', () => ({
  collection: jest.fn(),
  query: jest.fn(),
  where: jest.fn(),
  doc: jest.fn((...args) => args),
  Timestamp: { now: () => 'now' },
  arrayRemove: jest.fn(),
  arrayUnion: jest.fn(),
  writeBatch: () => ({ update: batchUpdate, delete: jest.fn(), commit }),
  onSnapshot: (_query: any, next: any) => {
    next({
      docs: [
        {
          id: 'inv',
          data: () => ({
            farmId: 'farm',
            userId: 'me',
            email: 'me@example.com',
            role,
            permissions: savedPermissions,
            status: 'accepted',
            createdAt: new Date(),
            updatedAt: new Date(),
            expiresAt: new Date(),
          }),
        },
      ],
    })
    return jest.fn()
  },
}))
beforeEach(() => {
  jest.clearAllMocks()
  role = 'manager'
  savedPermissions = [{ module: 'animals', actions: ['read'] }]
})
it.each(['manager', 'admin'])('%s can edit, revoke and delete team access', async (value) => {
  role = value
  const { result } = renderHook(() => useFarmMembers('farm'))
  expect(result.current.hasPermissions('collaborators', ['update', 'delete'])).toBe(true)
  expect(result.current.hasPermissions('animals', 'delete')).toBe(false)
  await act(async () => {
    await result.current.updateCollaborator('inv', { permissions: [] })
  })
  expect(batchUpdate).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ permissions: [] }),
  )
  expect(commit).toHaveBeenCalledTimes(1)
})
it('denies changes by an employee without team permissions', async () => {
  role = 'caretaker'
  const { result } = renderHook(() => useFarmMembers('farm'))
  await expect(result.current.updateCollaborator('inv', { permissions: [] })).rejects.toThrow(
    'No autorizado',
  )
  await expect(result.current.revokeInvitation('inv')).rejects.toThrow('No autorizado')
  await expect(result.current.deleteInvitation('inv')).rejects.toThrow('No autorizado')
  expect(commit).not.toHaveBeenCalled()
})
it('preserves an explicitly empty permission list', () => {
  savedPermissions = []
  role = 'caretaker'
  const { result } = renderHook(() => useFarmMembers('farm'))
  expect(result.current.collaborators[0].permissions).toEqual([])
  expect(result.current.hasPermissions('animals', 'read')).toBe(false)
})
