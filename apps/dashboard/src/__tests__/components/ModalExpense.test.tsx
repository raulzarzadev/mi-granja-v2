import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import ModalExpense from '@/components/ModalExpense'

const save = jest.fn()
jest.mock('react-redux', () => ({
  useSelector: (select: any) => select({ animals: { animals: [] } }),
}))
jest.mock('@/hooks/useExpensesCRUD', () => ({
  useExpensesCRUD: () => ({ save, saving: false, allowed: true }),
}))
jest.mock('@/components/Modal', () => ({
  Modal: ({ children, footer }: any) => (
    <div role="dialog">
      {children}
      {footer}
    </div>
  ),
}))
jest.mock('@/components/inputs/DateTimeInput', () => () => <span>Fecha</span>)
jest.mock('@/components/inputs/AnimalSelector', () => () => <span>Animales opcionales</span>)
jest.mock('@/components/inputs/InputIconSelect', () => () => <span>Categoría</span>)
beforeEach(() => jest.clearAllMocks())
it('crea sin animales y guarda el monto en centavos desde el pie del modal', async () => {
  save.mockResolvedValueOnce(undefined)
  const close = jest.fn()
  render(<ModalExpense onClose={close} />)
  fireEvent.change(screen.getByLabelText('Concepto'), { target: { value: 'Sueldos' } })
  fireEvent.change(screen.getByLabelText('Monto'), { target: { value: '1500.50' } })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar gasto' }))
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1))
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({ concept: 'Sueldos', amountCents: 150050, animalIds: [] }),
    undefined,
  )
})
it('mantiene los campos y un error recuperable al fallar y no duplica envíos', async () => {
  let reject!: (error: Error) => void
  save.mockImplementationOnce(
    () =>
      new Promise((_, fail) => {
        reject = fail
      }),
  )
  const close = jest.fn()
  render(<ModalExpense onClose={close} />)
  fireEvent.change(screen.getByLabelText('Concepto'), { target: { value: 'Reparación' } })
  fireEvent.change(screen.getByLabelText('Monto'), { target: { value: '200' } })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar gasto' }))
  fireEvent.click(screen.getByRole('button', { name: 'Guardar gasto' }))
  expect(save).toHaveBeenCalledTimes(1)
  await act(async () => {
    reject(new Error('No se pudo guardar el gasto.'))
  })
  expect(screen.getByRole('alert')).toHaveTextContent('No se pudo guardar')
  expect(screen.getByLabelText('Concepto')).toHaveValue('Reparación')
  expect(close).not.toHaveBeenCalled()
})

it('oculta detalles opcionales y conserva sus valores al plegarlos', () => {
  render(<ModalExpense onClose={jest.fn()} />)
  const checkbox = screen.getByRole('checkbox', {
    name: 'Agregar detalles (animales, proveedores, notas)',
  })
  const supplier = screen.getByLabelText('Proveedor (opcional)')
  expect(supplier).not.toBeVisible()
  fireEvent.click(checkbox)
  expect(supplier).toBeVisible()
  fireEvent.change(supplier, { target: { value: 'Agroservicios' } })
  fireEvent.click(checkbox)
  expect(supplier).not.toBeVisible()
  fireEvent.click(checkbox)
  expect(supplier).toHaveValue('Agroservicios')
})
