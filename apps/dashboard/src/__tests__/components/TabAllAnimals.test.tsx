import { fireEvent, render, screen } from '@testing-library/react'
import TabAllAnimals from '@/components/Dashboard/Animals/tabs/TabAllAnimals'
import type { Animal } from '@/types/animals'

jest.mock('@/components/ModalAnimalDetails', () => ({
  __esModule: true,
  default: ({ animal, onClose }: { animal: Animal; onClose: () => void }) => (
    <button type="button" onClick={onClose}>
      Ficha {animal.animalNumber}
    </button>
  ),
}))

it('abre la ficha desde la etiqueta y conserva la selección al cambiar de vista', () => {
  const animals = [
    { id: 'a', animalNumber: '104-A', gender: 'hembra', type: 'oveja', status: 'activo' },
  ] as Animal[]
  render(
    <TabAllAnimals
      filteredAnimals={animals}
      allAnimals={animals}
      columns={[{ key: 'animalNumber', label: '#', render: (a) => a.animalNumber }]}
      isLoadingAnimals={false}
      onBulkEdit={jest.fn()}
      onBulkHealth={jest.fn()}
      onBulkSale={jest.fn()}
      duplicateNumbersCount={0}
      onShowDuplicateNumbers={jest.fn()}
    />,
  )
  fireEvent.click(screen.getByTitle('Vista de tarjetas'))
  const tag = screen.getByRole('button', { name: /104-A/ })
  fireEvent.click(tag)
  fireEvent.click(screen.getByText('Ficha 104-A'))
  fireEvent.click(screen.getByText('Seleccionar'))
  fireEvent.click(tag)
  expect(tag).toHaveAttribute('aria-pressed', 'true')
  expect(screen.queryByText('Ficha 104-A')).not.toBeInTheDocument()
  fireEvent.click(screen.getByTitle('Vista de tabla'))
  expect(screen.getByRole('checkbox')).toBeChecked()
})
