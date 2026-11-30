import { fireEvent, render, screen } from '@testing-library/react'
import EquipmentTab from '@/components/EquipmentTab'

let allowed = true
jest.mock('react-redux', () => ({
  useSelector: (select: any) => select({ farm: { currentFarm: { id: 'f' } } }),
}))
jest.mock('@/hooks/useExpenseAccess', () => ({ useExpenseAccess: () => allowed }))
jest.mock('@/hooks/useEquipment', () => ({
  useEquipment: () => ({
    items: [
      {
        id: 'eq',
        name: 'Bomba',
        kind: 'machinery',
        status: 'active',
        serialNumber: 'A-12',
        purchaseExpenseId: 'e',
      },
    ],
    expenses: [],
    loading: false,
    error: '',
    reload: jest.fn(),
  }),
}))
jest.mock('@/components/ModalEquipment', () => ({ equipment }: any) => (
  <div role="dialog">Ficha {equipment?.name || 'existente'}</div>
))
jest.mock('@/components/ModalExpense', () => ({ initialCategory }: any) => (
  <div role="dialog">Compra {initialCategory}</div>
))
beforeEach(() => {
  allowed = true
})
it('muestra ficha y acceso de compra; los detalles existentes se editan en modal', () => {
  render(<EquipmentTab />)
  expect(screen.getByRole('table')).toHaveTextContent('Bomba')
  fireEvent.click(screen.getByRole('button', { name: 'Ver ficha de Bomba' }))
  expect(screen.getByRole('dialog')).toHaveTextContent('Ficha Bomba')
})
it('registrar compra reutiliza Gastos y perder acceso oculta las fichas', () => {
  const view = render(<EquipmentTab />)
  fireEvent.click(screen.getByRole('button', { name: /Registrar compra/ }))
  expect(screen.getByRole('dialog')).toHaveTextContent('Compra machinery')
  allowed = false
  view.rerender(<EquipmentTab />)
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})
