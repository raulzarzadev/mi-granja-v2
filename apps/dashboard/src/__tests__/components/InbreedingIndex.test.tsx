import { fireEvent, render, screen, within } from '@testing-library/react'
import { InbreedingIndex } from '@/components/InbreedingIndex'
import { highestOffspringInbreeding } from '@/lib/inbreeding'
import type { Animal } from '@/types/animals'

jest.mock('@/components/ModalAnimalDetails', () => ({ __esModule: true, default: () => null }))
const animal = (id: string, extra: Partial<Animal> = {}) =>
  ({
    id,
    animalNumber: id,
    type: 'oveja',
    gender: 'hembra',
    stage: 'reproductor',
    ...extra,
  }) as Animal
const male = animal('M1', { gender: 'macho', fatherId: 'P' })
const animals = [
  male,
  animal('P', { gender: 'macho', name: 'Sol' }),
  animal('H1', { fatherId: 'P' }),
  animal('H2', { fatherId: 'M1' }),
  animal('H3'),
]
function setup(femaleIds: string[]) {
  const select = jest.fn()
  render(
    <div onClick={select}>
      <InbreedingIndex
        male={male}
        animals={animals}
        femaleIds={femaleIds}
        estimate={highestOffspringInbreeding(male, femaleIds, animals)}
      />
    </div>,
  )
  const button = screen.getByRole('button', { name: /Ver parentesco/ })
  fireEvent.click(button)
  return { select, button, modal: within(screen.getByRole('dialog')) }
}
it('abre solo el parentesco, ordena los cruces y restaura el foco', () => {
  const { select, button, modal } = setup(['H1', 'H3', 'H2'])
  const rows = modal.getAllByRole('listitem')
  expect(rows).toHaveLength(2)
  expect(rows[0]).toHaveTextContent('H2')
  expect(rows[0]).toHaveTextContent('25 %')
  expect(rows[1]).toHaveTextContent('H1')
  expect(rows[1]).toHaveTextContent('Padre común P · Sol')
  expect(modal.queryByText('H3')).toBeNull()
  fireEvent.click(modal.getByText('Cerrar'))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(button).toHaveFocus()
  expect(select).not.toHaveBeenCalled()
})
it('distingue parentesco desconocido y fichas ausentes', () => {
  const { modal } = setup(['H3', 'faltante'])
  expect(modal.getByText(/Sin parentesco conocido/)).toBeInTheDocument()
  expect(modal.getByText(/sin ficha disponible: 1/)).toBeInTheDocument()
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.queryByRole('dialog')).toBeNull()
})
