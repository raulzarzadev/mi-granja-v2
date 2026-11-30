import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import ModalExpense from '@/components/ModalExpense'

const save = jest.fn()
jest.mock('@/hooks/useEquipment', () => ({
  useEquipment: () => ({ items: [], loading: false, error: '', reload: jest.fn() }),
}))
jest.mock('@/components/PhotoAttachments', () => () => <span>Fotos opcionales</span>)
jest.mock('@/hooks/useSupplies', () => ({
  useSupplies: () => ({ items: [], loading: false, error: '', reload: jest.fn() }),
}))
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
jest.mock(
  '@/components/inputs/InputIconSelect',
  () =>
    ({ id, value, options, onChange, disabled }: any) => (
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
      >
        {options.map((option: any) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    ),
)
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
    name: 'Agregar detalles (animales, proveedores, notas, fotos)',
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

it('una compra de alimento captura producto y cantidad y genera concepto sin duplicar campos', async () => {
  save.mockResolvedValueOnce(undefined)
  render(<ModalExpense onClose={jest.fn()} />)
  fireEvent.click(screen.getByRole('radio', { name: 'Alimento' }))
  expect(screen.getByRole('radio', { name: 'Alimento' })).toBeChecked()
  fireEvent.change(screen.getByLabelText('Monto'), { target: { value: '2500' } })
  fireEvent.change(screen.getByLabelText('Nombre del producto'), { target: { value: 'Maíz' } })
  fireEvent.change(screen.getByLabelText('Cantidad'), { target: { value: '100' } })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar gasto' }))
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        concept: 'Maíz · 100 kg',
        amountCents: 250000,
        purchase: { name: 'Maíz', unit: 'kg', quantityMilli: 100000 },
      }),
      undefined,
    ),
  )
})

it('comprar equipamiento captura una ficha y no exige repetir el nombre en concepto', async () => {
  save.mockResolvedValueOnce(undefined)
  render(<ModalExpense onClose={jest.fn()} initialCategory="machinery" />)
  fireEvent.change(screen.getByLabelText('Monto'), { target: { value: '1200' } })
  fireEvent.change(screen.getByLabelText('Nombre del equipo'), {
    target: { value: 'Bomba de agua' },
  })
  fireEvent.click(screen.getByRole('radio', { name: 'Herramientas' }))
  fireEvent.click(screen.getByRole('button', { name: 'Guardar gasto' }))
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        concept: 'Bomba de agua',
        amountCents: 120000,
        equipmentPurchase: { name: 'Bomba de agua', kind: 'tool', serialNumber: '' },
      }),
      undefined,
    ),
  )
})
