import { fireEvent, render, screen } from '@testing-library/react'
import ModalBreedingDetails from '@/components/ModalBreedingDetails'
import type { Animal } from '@/types/animals'
import type { BreedingRecord } from '@/types/breedings'

jest.mock('@/hooks/useBreedingCRUD', () => ({ useBreedingCRUD: () => ({ breedingRecords: [] }) }))
jest.mock('@/hooks/useFarmPermissions', () => ({
  useFarmPermissions: () => ({ has: () => false }),
}))
jest.mock('@/hooks/useRecordMovements', () => ({ useRecordMovements: () => ({}) }))
jest.mock('@/components/Dashboard/Animals/hooks/useBreedingHandlers', () => ({
  useBreedingHandlers: () => ({}),
}))
jest.mock('@/components/ModalAnimalDetails', () => ({ __esModule: true, default: () => null }))
jest.mock('@/components/ModalBirthForm', () => () => null)
jest.mock('@/components/ModalConfirmPregnancy', () => () => null)
jest.mock('@/components/ModalEditBreeding', () => () => null)
jest.mock('@/components/inputs/AnimalSelector', () => () => null)
it('abre la ficha correspondiente desde cada etiqueta del empadre', () => {
  const onOpenAnimal = jest.fn()
  const animals = [
    { id: 'm', animalNumber: 'M1', gender: 'macho', name: 'Sol' },
    { id: 'h', animalNumber: 'H1', gender: 'hembra' },
  ].map((a) => ({ ...a, type: 'oveja', stage: 'reproductor' })) as Animal[]
  const record = {
    id: 'r',
    status: 'active',
    maleId: 'm',
    femaleBreedingInfo: [{ femaleId: 'h' }],
  } as BreedingRecord
  render(
    <ModalBreedingDetails
      record={record}
      animals={animals}
      onClose={jest.fn()}
      onOpenAnimal={onOpenAnimal}
    />,
  )
  expect(screen.getByText('En empadre (1)')).toBeInTheDocument()
  expect(screen.getByText('Sol')).toBeInTheDocument()
  for (const a of animals) {
    fireEvent.click(screen.getByRole('button', { name: 'Ver animal ' + a.animalNumber }))
    expect(onOpenAnimal).toHaveBeenLastCalledWith(a.id)
  }
})
