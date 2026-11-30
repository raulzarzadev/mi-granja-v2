import { fireEvent, render, screen, within } from '@testing-library/react'
import RecordsTab from '@/components/RecordsTab'

const mockParams = new URLSearchParams()
let mockRecords: any[] = []
let mockIsLoading = false
const mockSidebar = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => '/',
  useSearchParams: () => mockParams,
}))
jest.mock('@/hooks/useAnimalCRUD', () => ({
  useAnimalCRUD: () => ({
    animals: [{ id: 'a', animalNumber: '001', records: mockRecords }],
    isLoading: mockIsLoading,
  }),
}))
jest.mock('@/components/ModalRecordDetail', () => () => null)
jest.mock('@/components/Tabs', () => ({
  useSidebarSubItems: (items: unknown) => mockSidebar(items),
}))

function record(title: string, daysAgo: number) {
  const createdAt = new Date()
  createdAt.setDate(createdAt.getDate() - daysAgo)
  return { id: title, title, type: 'note', category: 'general', createdAt, date: createdAt }
}

beforeEach(() => {
  mockParams.delete('type')
  mockIsLoading = false
  mockSidebar.mockClear()
  window.history.replaceState({}, '', '/')
  mockRecords = [record('Reciente', 1), record('Anterior', 30)]
})

it('muestra recientes y antiguos sin un límite de fecha implícito', () => {
  render(<RecordsTab />)
  expect(screen.getByText('Reciente')).toBeInTheDocument()
  expect(screen.getByText('Anterior')).toBeInTheDocument()
})

it('muestra el historial aunque no haya registros recientes', () => {
  mockRecords = [record('Anterior', 30)]
  render(<RecordsTab />)
  expect(screen.getByText('Anterior')).toBeInTheDocument()
  expect(
    screen.queryByText('No se encontraron registros con los filtros aplicados'),
  ).not.toBeInTheDocument()
})

it('pagina el historial completo de 20 en 20, ordenado del más reciente al más antiguo', () => {
  mockRecords = Array.from({ length: 25 }, (_, i) => record(`Registro ${i}`, i + 30))
  render(<RecordsTab />)
  expect(screen.getAllByRole('row')).toHaveLength(21)
  expect(screen.getAllByRole('row')[1]).toHaveTextContent('Registro 0')
  expect(screen.queryByText('Registro 24')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /Cargar 5 más/ }))
  expect(screen.getByText('Registro 24')).toBeInTheDocument()
  expect(screen.getAllByRole('row')).toHaveLength(26)
})

it('conserva el filtro explícito de fecha', () => {
  mockParams.set('from', '2000-01-01')
  mockRecords = [
    record('Reciente', 1),
    { ...record('Antiguo', 30), createdAt: new Date('1999-01-01') },
  ]
  render(<RecordsTab />)
  expect(screen.getByText('Reciente')).toBeInTheDocument()
  expect(screen.queryByText('Antiguo')).not.toBeInTheDocument()
  mockParams.delete('from')
})

it('muestra solo los tipos y categorías con registros y conserva los conteos laterales', () => {
  render(<RecordsTab />)
  expect(screen.queryByRole('button', { name: 'Tipo', expanded: false })).not.toBeInTheDocument()
  expect(mockSidebar.mock.lastCall[0]).toMatchObject({ badges: [2, 2], activeIndex: 0 })
  fireEvent.click(screen.getByTitle('Filtros'))
  fireEvent.click(screen.getByRole('button', { name: 'Tipo', expanded: false }))
  expect(
    within(screen.getByRole('menu', { name: 'Filtrar por tipo' })).getAllByRole('menuitemradio'),
  ).toHaveLength(2)
  expect(screen.queryByRole('menuitemradio', { name: /Parto/ })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('menuitemradio', { name: 'Todos' }))
  fireEvent.click(screen.getByRole('button', { name: 'Categoría' }))
  expect(
    within(screen.getByRole('menu', { name: 'Filtrar por categoría' })).getAllByRole(
      'menuitemradio',
    ),
  ).toHaveLength(2)
  fireEvent.click(screen.getByTitle('Filtros'))
  expect(screen.queryByRole('button', { name: 'Tipo', expanded: false })).not.toBeInTheDocument()
})

it('vuelve a Todos cuando desaparecen los registros del tipo seleccionado', () => {
  mockParams.set('type', 'health')
  mockRecords.push({ ...record('Vacuna', 1), type: 'health', category: 'vaccination' })
  const { rerender } = render(<RecordsTab />)
  expect(screen.getByText('Vacuna')).toBeInTheDocument()
  mockRecords = [record('Reciente', 1)]
  rerender(<RecordsTab />)
  expect(screen.getByText('Reciente')).toBeInTheDocument()
  fireEvent.click(screen.getByTitle('Filtros'))
  fireEvent.click(screen.getByRole('button', { name: 'Tipo', expanded: false }))
  expect(screen.getByRole('menuitemradio', { name: 'Todos' })).toHaveAttribute(
    'aria-checked',
    'true',
  )
})

it('descarta un tipo de la URL sin registros', () => {
  mockParams.set('type', 'birth')
  render(<RecordsTab />)
  expect(screen.getByText('Reciente')).toBeInTheDocument()
  fireEvent.click(screen.getByTitle('Filtros'))
  fireEvent.click(screen.getByRole('button', { name: 'Tipo', expanded: false }))
  expect(screen.getByRole('menuitemradio', { name: 'Todos' })).toHaveAttribute(
    'aria-checked',
    'true',
  )
})

it('muestra solo el estado inicial sin registros y enlaza al formulario existente', () => {
  mockRecords = []
  render(<RecordsTab />)
  expect(screen.getByRole('heading', { name: 'Agrega tu primer registro' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Agregar registro' })).toHaveAttribute(
    'href',
    '/registro/nuevo',
  )
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
})

it('no muestra el estado inicial mientras carga', () => {
  mockRecords = []
  mockIsLoading = true
  render(<RecordsTab />)
  expect(screen.queryByText('Agrega tu primer registro')).not.toBeInTheDocument()
})

it('muestra tiempo relativo y debajo fecha y hora de creación', () => {
  mockRecords = [{ ...record('Nota con hora', 1), createdAt: new Date(2026, 10, 11, 14, 35) }]
  render(<RecordsTab />)
  const exactDate = screen.getByText('11/11/2026 · 14:35')
  const time = exactDate.closest('time')
  expect(time).toHaveAttribute('datetime', new Date(2026, 10, 11, 14, 35).toISOString())
  expect(time).toHaveTextContent(/Hace|En /)
})
