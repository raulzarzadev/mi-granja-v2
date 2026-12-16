import { fireEvent, render, screen } from '@testing-library/react'
import NumbersTab from '@/components/Dashboard/Animals/NumbersTab'
import type { Animal } from '@/types/animals'

jest.mock('@/hooks/useAnimalCRUD', () => ({ useAnimalCRUD: () => ({ animals: [] }) }))
jest.mock('@/lib/animal-utils', () => ({ animalAge: () => 4, isAvailableToSale: () => false }))
jest.mock('@/components/AnimalPrintListModal', () => ({
  __esModule: true,
  default: ({ title, animals }: { title: string; animals: Animal[] }) => (
    <div role="dialog">
      {title} {animals.map((animal) => animal.id).join(',')}
    </div>
  ),
}))

it('abre Perdidos desde Etapas por sexo sin sumarlos al total activo', () => {
  const inactive = [
    { id: 'A', status: 'perdido', gender: 'hembra' },
    { id: 'B', status: 'perdido', gender: 'macho' },
    { id: 'C', status: 'muerto', gender: 'hembra' },
  ] as Animal[]
  render(<NumbersTab animals={[]} inactiveAnimals={inactive} areas={[]} />)
  const section = screen.getByText('Etapas').closest('section')
  expect(section).toContainElement(screen.getByRole('button', { name: /Perdidos 2/ }))
  expect(screen.getAllByText('Total')[0].closest('button')).toBeDisabled()
  fireEvent.click(screen.getByText('Hembras'))
  fireEvent.click(screen.getByRole('button', { name: /Perdidos 1/ }))
  expect(screen.getByRole('dialog')).toHaveTextContent(/^Perdidos A$/)
})
