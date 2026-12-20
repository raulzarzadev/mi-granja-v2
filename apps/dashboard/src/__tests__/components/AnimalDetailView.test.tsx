import { fireEvent, screen } from '@testing-library/react'
import AnimalDetailView from '@/components/AnimalDetailView'
import type { Animal } from '@/types/animals'
import { renderWithProviders } from '../test-utils'

jest.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({}),
}))
jest.mock('@/hooks/useAnimalCRUD', () => ({ useAnimalCRUD: () => ({ animals: [] }) }))
jest.mock('@/components/AnimalRecordsSection', () => () => <p>Historial de la ficha</p>)
jest.mock('@/components/ModalEditAnimal', () => () => null)
jest.mock('@/components/ModalAnimalDischarge', () => () => null)
jest.mock('@/components/ModalChangeStage', () => () => null)

const animal = {
  id: 'demo',
  animalNumber: '245-A',
  name: 'Luna',
  gender: 'hembra',
  type: 'oveja',
  stage: 'reproductor',
  computedStage: 'crias_lactantes',
  age: 7,
  status: 'activo',
  createdAt: new Date(),
  updatedAt: new Date(),
  records: [],
} as Animal
it('resume la etapa efectiva y separa los datos de la genética y del historial', () => {
  renderWithProviders(<AnimalDetailView animal={animal} />)
  expect(screen.getByText('Luna')).toBeVisible()
  expect(screen.getByText('Madre / Lechera')).toBeVisible()
  expect(screen.queryByText(/Apto para reproducción/)).not.toBeInTheDocument()
  expect(screen.queryByText(/Empadres fallidos/)).not.toBeInTheDocument()
  expect(screen.getByLabelText('Ubicación')).toBeVisible()
  const guide = screen.getByText(/Guía de la etapa/)
  expect(guide.closest('details')).not.toHaveAttribute('open')
  fireEvent.click(guide)
  expect(screen.getByText(/Registra el peso de las crías/)).toBeVisible()
  fireEvent.click(screen.getByRole('tab', { name: 'Genética' }))
  expect(screen.getByText('Consanguinidad estimada')).toBeVisible()
  expect(screen.queryByLabelText('Ubicación')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('tab', { name: 'Registros' }))
  expect(screen.getByText('Historial de la ficha')).toBeVisible()
})
