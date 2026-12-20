import { fireEvent, render, screen } from '@testing-library/react'
import AnimalPrintListModal from '@/components/AnimalPrintListModal'
import type { Animal } from '@/types/animals'

jest.mock('react-redux', () => ({ useSelector: () => undefined }))
jest.mock('@/lib/analytics/track', () => ({ trackAnimalViewed: jest.fn() }))
jest.mock('@/components/AnimalDetailView', () => ({
  __esModule: true,
  default: ({ animal }: { animal: Animal }) => <p>Ficha de {animal.animalNumber}</p>,
}))

it('abre la ficha desde la etiqueta y conserva las marcas al volver a la lista', () => {
  const animals = ['228-A', '104-A'].map((id) => ({
    id,
    animalNumber: id,
    gender: 'hembra',
    type: 'oveja',
    stage: 'cria',
  })) as Animal[]
  const onClose = jest.fn()
  render(<AnimalPrintListModal animals={animals} title="Total" onClose={onClose} />)
  const box = screen.getByRole('checkbox', { name: 'Marcar 104-A' })
  fireEvent.click(box)
  expect(screen.getAllByRole('dialog')).toHaveLength(1)
  for (const animal of animals) {
    const tag = screen.getByRole('button', { name: new RegExp(animal.id) })
    tag.focus()
    fireEvent.click(tag)
    expect(screen.getByRole('dialog', { name: 'Detalles del animal' })).toHaveTextContent(
      `Ficha de ${animal.id}`,
    )
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(tag).toHaveFocus()
    expect(box).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Marcar 228-A' })).not.toBeChecked()
    expect(screen.getByText(/Marcados: 1/)).toBeVisible()
  }
  expect(onClose).not.toHaveBeenCalled()
})
