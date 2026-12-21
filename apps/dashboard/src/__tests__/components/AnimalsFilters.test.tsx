import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import {
  AnimalsFilters,
  initialAnimalFilters,
  useAnimalFilters,
} from '@/components/Dashboard/Animals/animals-filters'
import type { Animal } from '@/types/animals'
import type { FarmArea } from '@/types/farm'

jest.mock('@/components/ModalAnimalForm', () => ({ __esModule: true, default: () => null }))
jest.mock('@/components/ModalNewRecord', () => ({ __esModule: true, default: () => null }))
const mockAnimals = [
  { id: '1', type: 'oveja', gender: 'hembra', currentAreaId: 'n' },
  { id: '2', type: 'oveja', gender: 'macho', currentAreaId: 's' },
  { id: '3', type: 'cabra', gender: 'hembra', currentAreaId: 's' },
  { id: '4', type: 'cabra', gender: 'hembra' },
  { id: '5', type: 'oveja', gender: 'hembra', status: 'vendido', currentAreaId: 'n' },
] as Animal[]
const areas = [
  { name: 'Norte', id: 'n', isActive: true },
  { name: 'Sur', id: 's', isActive: true },
  { name: 'Anterior', id: 'x', isActive: false },
] as FarmArea[]
jest.mock('@/hooks/useAnimalCRUD', () => ({ useAnimalCRUD: () => ({ animals: mockAnimals }) }))
function Example() {
  const [filters, setFilters] = useState(initialAnimalFilters)
  const data = useAnimalFilters(filters, areas)
  return (
    <>
      <AnimalsFilters
        {...data}
        filters={filters}
        setFilters={setFilters}
        filteredCount={data.filteredAnimals.length}
        crossTabDuplicatesCount={0}
        onShowDuplicates={() => {}}
        tabsTotal={4}
      />
      <output>{data.filteredAnimals.map((a) => a.id).join(',')}</output>
    </>
  )
}
const button = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const option = (name: RegExp) => screen.getByRole('menuitemcheckbox', { name })
it('suma especies, mantiene el menú y permite volver a Todos', () => {
  render(<Example />)
  button(/^Filtros$/)
  button(/^Especie/)
  fireEvent.click(option(/Oveja 2/i))
  expect(option(/Oveja 2/i)).toHaveAttribute('aria-checked', 'true')
  expect(screen.getByRole('status')).toHaveTextContent(/^1,2$/)
  fireEvent.click(option(/Cabra 2/i))
  expect(screen.getByRole('button', { name: /Especie 2/ })).toBeInTheDocument()
  fireEvent.click(option(/Todos 4/))
  expect(option(/Todos 4/)).toHaveAttribute('aria-checked', 'true')
  fireEvent.pointerDown(document.body)
  expect(screen.queryByRole('menu')).toBeNull()
})
it('combina áreas con género y estado, cuenta por grupo y limpia', () => {
  render(<Example />)
  button(/^Filtros$/)
  button(/^Género/)
  expect(screen.getByRole('button', { name: 'Género', expanded: true })).toBeInTheDocument()
  fireEvent.click(option(/Hembra 3/i))
  button(/^Área/)
  expect(screen.getByRole('button', { name: 'Área', expanded: true })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Género/, expanded: false })).toBeInTheDocument()
  expect(screen.queryByText('Anterior')).toBeNull()
  fireEvent.click(option(/Norte 1/))
  fireEvent.click(option(/Sur 1/))
  expect(screen.getByRole('status')).toHaveTextContent(/^1,3$/)
  fireEvent.click(option(/Sin área asignada 1/))
  expect(screen.getByRole('status')).toHaveTextContent(/^1,3,4$/)
  button(/^Estado/)
  fireEvent.click(option(/Vendido 1/))
  expect(screen.getByRole('status')).toHaveTextContent(/^1,3,4,5$/)
  fireEvent.click(screen.getByTitle('Borrar filtros'))
  expect(screen.getByRole('status')).toHaveTextContent(/^1,2,3,4$/)
})
it('mantiene la búsqueda al cerrar el teclado con Buscar', () => {
  render(<Example />)
  const input = screen.getByRole('searchbox', { name: /Buscar animal/ })
  expect(input).toHaveAttribute('autocomplete', 'off')
  expect(input).toHaveAttribute('enterkeyhint', 'search')
  act(() => input.focus())
  expect(input).toHaveFocus()
  fireEvent.change(input, { target: { value: '104-A' } })
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(input).not.toHaveFocus()
  expect(input).toHaveValue('104-A')
})
