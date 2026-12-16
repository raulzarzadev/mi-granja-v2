import { act, renderHook } from '@testing-library/react'
import { useAnimalCRUD } from '@/hooks/useAnimalCRUD'
import type { AnimalRegistrationInput } from '@/lib/domain/animal-registration-service'

import type { Animal } from '@/types/animals'

const mockTx = { get: jest.fn(), set: jest.fn() }
const mockMother = {
  id: 'm',
  farmId: 'f',
  type: 'oveja',
  animalNumber: 'M1',
  gender: 'hembra',
  status: 'activo',
}
jest.mock('react-redux', () => ({
  useDispatch: () => jest.fn(),
  useSelector: (select: any) =>
    select({
      auth: { user: { id: 'u' } },
      farm: { currentFarm: { id: 'f' } },
      animals: { animals: [mockMother] },
    }),
}))
jest.mock('@/features/animals/animalsSelectors', () => ({
  selectAnimalsWithComputedStage: (s: any) => s.animals.animals,
}))
jest.mock('@/lib/adminActions', () => ({
  useAdminActions: () => ({ wrapWithAdminMetadata: (data: unknown) => data }),
}))
jest.mock('@/lib/analytics/track', () => ({ trackAnimalCreated: jest.fn() }))
jest.mock('@/lib/firebase', () => ({ db: {} }))
jest.mock('firebase/firestore', () => {
  let seq = 0
  return {
    ...jest.requireActual('firebase/firestore'),
    collection: () => ({}),
    doc: (_: unknown, _path: string, id: string) => ({ id: id || String(++seq) }),
    runTransaction: (_: unknown, run: any) => run(mockTx),
  }
})
const children = ['A1', 'A2'].map(
  (animalNumber) =>
    ({
      animalNumber,
      type: 'oveja',
      gender: 'hembra',
      motherId: 'm',
      birthDate: new Date(),
      stage: 'cria',
      status: 'activo',
    }) as AnimalRegistrationInput,
)
beforeEach(() => {
  jest.clearAllMocks()
  mockTx.get
    .mockResolvedValueOnce({ exists: () => true, data: () => mockMother })
    .mockResolvedValue({ exists: () => false })
})
it('guarda ambas crías y sus reservas juntas', async () => {
  const { result } = renderHook(useAnimalCRUD)
  await act(async () => {
    const ids = await result.current.createMany(children, mockMother as Animal)
    expect(new Set(ids).size).toBe(2)
    expect(mockTx.set).toHaveBeenCalledTimes(4)
    ids.forEach((animalId, i) => {
      expect(mockTx.set).toHaveBeenCalledWith(expect.anything(), {
        animalId,
        animalNumber: children[i].animalNumber,
        farmId: 'f',
      })
    })
  })
})
it('si la segunda reserva está ocupada no escribe ninguna cría', async () => {
  mockTx.get
    .mockResolvedValueOnce({ exists: () => false })
    .mockResolvedValueOnce({ exists: () => true, data: () => ({ animalId: 'existing' }) })
    .mockResolvedValueOnce({ exists: () => true, data: () => ({ animalNumber: 'A2' }) })
  const { result } = renderHook(useAnimalCRUD)
  await act(async () => {
    await expect(result.current.createMany(children, mockMother as Animal)).rejects.toThrow(
      'Ya existe un animal',
    )
  })
  expect(mockTx.set).not.toHaveBeenCalled()
})

it('rechaza el alta vinculada si la madre cambió a gestante durante la captura', async () => {
  mockTx.get.mockReset().mockResolvedValue({
    exists: () => true,
    data: () => ({ ...mockMother, pregnantAt: new Date() }),
  })
  const { result } = renderHook(useAnimalCRUD)
  await act(async () => {
    await expect(result.current.createMany(children, mockMother as Animal)).rejects.toThrow(
      'Revisa la madre',
    )
  })
  expect(mockTx.set).not.toHaveBeenCalled()
})
