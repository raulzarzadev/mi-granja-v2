import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import ModalAnimalForm from '@/components/ModalAnimalForm'
import type { Animal } from '@/types/animals'

const mockBirth = jest.fn()
const mockMany = jest.fn()
const mockMother: Partial<Animal> = {
  id: 'm',
  animalNumber: 'M-1',
  type: 'oveja',
  gender: 'hembra',
  stage: 'reproductor',
  status: 'activo',
}
const mockRecord = { id: 'monta', femaleBreedingInfo: [{ femaleId: 'm' }] }
jest.mock('@/hooks/useAnimalCRUD', () => ({
  useAnimalCRUD: () => ({ animals: [mockMother], createMany: mockMany }),
}))
jest.mock('@/hooks/useRecordMovements', () => ({
  useRecordMovements: () => ({ birth: mockBirth }),
}))
jest.mock('react-redux', () => ({
  useSelector: (select: any) => select({ breeding: { breedingRecords: [mockRecord] } }),
}))
jest.mock('@/components/AppFeedbackProvider', () => ({
  useAppFeedback: () => ({ notify: jest.fn(), confirmAction: async () => true }),
}))
jest.mock('@/components/AnimalForm', () => () => null)
jest.mock('@/components/SimpleAnimalForm', () => () => <div>Alta normal</div>)
jest.mock('@/components/inputs/AnimalSelector', () => ({ onAdd }: any) => (
  <button type="button" onClick={() => onAdd('m')}>
    Elegir madre
  </button>
))
function start(pregnant: boolean) {
  jest.clearAllMocks()
  mockMother.pregnantAt = pregnant ? new Date('2025-01-01') : null
  mockMother.pregnantBreedingRecordId = pregnant ? 'monta' : null
  const close = jest.fn()
  render(<ModalAnimalForm formVariant="simple" open showTrigger={false} onClose={close} />)
  fireEvent.click(screen.getByText('Parto'))
  fireEvent.click(screen.getByText('Elegir madre'))
  return close
}
function add(number: string) {
  fireEvent.click(screen.getByText('Agregar cría'))
  const dialog = within(screen.getByRole('dialog', { name: 'Agregar cría' }))
  fireEvent.change(dialog.getByLabelText('ID de la cría'), { target: { value: number } })
  fireEvent.click(dialog.getByRole('button', { name: 'Agregar' }))
}
it('registra las dos crías en un solo parto y conserva la captura si falla', async () => {
  const close = start(true)
  add('A1')
  add('A2')
  mockBirth.mockRejectedValueOnce(new Error('Reintenta')).mockResolvedValueOnce({ id: 'parto' })
  const submit = screen.getByRole('button', { name: 'Registrar 2 crías' })
  fireEvent.click(submit)
  expect(await screen.findByRole('alert')).toHaveTextContent('Reintenta')
  expect(close).not.toHaveBeenCalled()
  fireEvent.click(submit)
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1))
  expect(mockBirth.mock.calls[1][0]).toEqual(mockBirth.mock.calls[0][0])
  expect(mockBirth.mock.calls[1][1]).toMatchObject({
    animalId: 'm',
    totalOffspring: 2,
    offspring: [{ animalNumber: 'A1' }, { animalNumber: 'A2' }],
  })
  expect(mockBirth.mock.calls[1][2]).toEqual(mockRecord)
  expect(mockMany).not.toHaveBeenCalled()
})
it('sin gestación, vincula el lote a la madre y respeta su especie sin registrar un parto confirmado', async () => {
  const close = start(false)
  add('A1')
  add('A2')
  fireEvent.click(screen.getByText('Registrar 2 crías'))
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1))
  expect(mockMany).toHaveBeenCalledTimes(1)
  expect(mockMany.mock.calls[0][0]).toMatchObject([
    { animalNumber: 'A1', type: 'oveja', motherId: 'm' },
    { animalNumber: 'A2', type: 'oveja', motherId: 'm' },
  ])
  expect(mockBirth).not.toHaveBeenCalled()
})
it('impide aretes duplicados y permite editar o quitar una cría', async () => {
  start(false)
  add('A1')
  add('a1')
  expect(screen.getByText('Número duplicado')).toBeInTheDocument()
  fireEvent.click(
    within(screen.getByRole('dialog', { name: 'Agregar cría' })).getByText('Cancelar'),
  )
  fireEvent.click(screen.getByLabelText('Editar cría A1'))
  fireEvent.change(screen.getByLabelText('ID de la cría'), { target: { value: 'B2' } })
  fireEvent.click(screen.getByText('Guardar'))
  fireEvent.click(screen.getByLabelText('Quitar cría B2'))
  await waitFor(() => expect(screen.getByText('Registrar crías')).toBeDisabled())
})
