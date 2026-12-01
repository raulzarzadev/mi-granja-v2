import { fireEvent, render, screen } from '@testing-library/react'
import SuppliesTab from '@/components/SuppliesTab'

jest.mock('@/lib/firebase', () => ({ db: {} }))
jest.mock('@/components/ModalRecordPhotos', () => () => null)
const date = new Date(2026, 10, 30)
let allowed = true
let error = ''
jest.mock('react-redux', () => ({
  useSelector: (select: any) => select({ farm: { currentFarm: { id: 'f' } } }),
}))
jest.mock('@/hooks/useExpenseAccess', () => ({ useExpenseAccess: () => allowed }))
jest.mock('@/hooks/useSupplies', () => ({
  useSupplies: () => ({
    items: [
      { id: 'corn', name: 'Maíz', category: 'feed', unit: 'kg', stockMilli: 75000 },
      { id: 'med', name: 'Desparasitante', category: 'medicine', unit: 'L', stockMilli: 0 },
    ],
    movements: [
      {
        id: 'm',
        supplyId: 'corn',
        kind: 'consumption',
        quantityMilli: 25000,
        date,
        notes: 'Ración diaria',
      },
    ],
    loading: false,
    error,
    reload: jest.fn(),
  }),
}))
jest.mock('@/components/ModalExpense', () => () => <div role="dialog">Compra de alimento</div>)
jest.mock('@/components/ModalSupplyMovement', () => ({ kind, supply }: any) => (
  <div role="dialog">
    {kind} {supply?.name}
  </div>
))
beforeEach(() => {
  allowed = true
  error = ''
})
it('muestra unidades por producto y consumo, sin mezclar existencias incompatibles', () => {
  render(<SuppliesTab />)
  expect(screen.getByText('75 kg')).toBeInTheDocument()
  expect(screen.getByText('0 L')).toBeInTheDocument()
  expect(screen.getByText('−25 kg')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Salida de Desparasitante' })).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: 'Salida de Maíz' }))
  fireEvent.click(screen.getByRole('button', { name: 'Consumo en la granja' }))
  expect(screen.getByRole('dialog')).toHaveTextContent('consumption Maíz')
})
it('registrar compra reutiliza el formulario de gasto', () => {
  render(<SuppliesTab />)
  fireEvent.click(screen.getByRole('button', { name: /Registrar entrada/ }))
  fireEvent.click(screen.getByRole('button', { name: /Compra · registrar gasto/ }))
  expect(screen.getByRole('dialog')).toHaveTextContent('Compra de alimento')
})
it('un error de lectura no presenta saldos como cero y perder acceso oculta datos', () => {
  error = 'No se pudieron cargar los insumos.'
  const view = render(<SuppliesTab />)
  expect(screen.getByRole('alert')).toHaveTextContent(error)
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
  allowed = false
  view.rerender(<SuppliesTab />)
  expect(screen.queryByRole('button', { name: /Registrar entrada/ })).not.toBeInTheDocument()
})
