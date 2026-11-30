import { fireEvent, render, screen } from '@testing-library/react'
import ExpensesTab from '@/components/ExpensesTab'

const remove = jest.fn()
const confirmAction = jest.fn().mockResolvedValue(false)
let allowed = true
const month = new Date()
const expense = {
  id: 'e',
  farmId: 'f',
  date: month,
  amountCents: 150000,
  category: 'labor',
  concept: 'Sueldo semanal',
  createdAt: month,
  updatedAt: month,
  createdBy: 'u',
}
jest.mock('react-redux', () => ({
  useSelector: (select: any) =>
    select({ farm: { currentFarm: { id: 'f' } }, animals: { animals: [] } }),
}))
jest.mock('@/hooks/useExpensesCRUD', () => ({
  useExpensesCRUD: () => ({
    allowed,
    expenses: [expense],
    isLoading: false,
    error: '',
    saving: false,
    remove,
    reload: jest.fn(),
  }),
}))
jest.mock('@/lib/firebase', () => ({ db: {} }))
jest.mock('firebase/firestore', () => ({
  collection: jest.fn(),
  query: jest.fn(),
  where: jest.fn(),
  onSnapshot: (_query: any, next: any) => {
    next({ docs: [] })
    return jest.fn()
  },
}))
jest.mock('@/components/AppFeedbackProvider', () => ({
  useAppFeedback: () => ({ confirmAction, notify: jest.fn() }),
}))
jest.mock('@/components/ModalExpense', () => () => <div role="dialog">Formulario de gasto</div>)
jest.mock('@/components/ModalRecordDetail', () => () => null)
beforeEach(() => {
  allowed = true
  jest.clearAllMocks()
})
it('muestra el gasto y permite abrir el formulario desde la lista', () => {
  render(<ExpensesTab />)
  expect(screen.getByRole('table')).toHaveTextContent('Sueldo semanal')
  fireEvent.click(screen.getByRole('button', { name: /Nuevo gasto/ }))
  expect(screen.getByRole('dialog')).toHaveTextContent('Formulario de gasto')
})
it('oculta datos y creación al perder acceso', () => {
  allowed = false
  render(<ExpensesTab />)
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Nuevo gasto/ })).not.toBeInTheDocument()
})
