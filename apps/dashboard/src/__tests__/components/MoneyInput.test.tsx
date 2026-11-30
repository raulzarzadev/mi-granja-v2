import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { MoneyField, MoneyInput } from '@/components/inputs/MoneyInput'

let currency = 'MXN'
jest.mock('@/hooks/useFarmCurrency', () => ({ useFarmCurrency: () => ({ currency }) }))
const changed = jest.fn()
function Controlled() {
  const [value, setValue] = useState<number | null>(null)
  return (
    <MoneyInput
      label="Monto"
      value={value}
      onChange={(next) => {
        changed(next)
        setValue(next)
      }}
    />
  )
}
beforeEach(() => {
  currency = 'MXN'
  jest.clearAllMocks()
})
it('agrupa miles mientras se escribe, conserva centésimas y completa dos decimales', () => {
  render(<Controlled />)
  const input = screen.getByLabelText('Monto')
  fireEvent.change(input, { target: { value: '1000000' } })
  expect(input).toHaveValue('1,000,000')
  expect(changed).toHaveBeenLastCalledWith(100000000)
  fireEvent.blur(input)
  expect(input).toHaveValue('1,000,000.00')
  fireEvent.change(input, { target: { value: '1,234.50' } })
  expect(changed).toHaveBeenLastCalledWith(123450)
  expect(input).toHaveValue('1,234.50')
  fireEvent.change(input, { target: { value: '1,234.501' } })
  expect(input).toHaveValue('1,234.50')
})
it('el símbolo sigue la moneda de la granja y conserva el código accesible', () => {
  const view = render(<Controlled />)
  expect(screen.getByTitle('MXN')).toHaveTextContent('$')
  expect(screen.getByText('MXN', { exact: true })).toBeVisible()
  currency = 'EUR'
  view.rerender(<Controlled />)
  expect(screen.getByTitle('EUR')).toHaveTextContent('€')
  expect(screen.getByText('EUR', { exact: true })).toBeVisible()
  expect(screen.getByLabelText('Monto')).toHaveAccessibleDescription('Moneda: EUR')
  currency = 'GBP'
  view.rerender(<Controlled />)
  expect(screen.getByTitle('GBP')).toHaveTextContent('£')
})
it('MoneyField muestra separadores pero mantiene el valor del formulario sin comas', async () => {
  function Form() {
    const form = useForm({ defaultValues: { price: '' } })
    return (
      <FormProvider {...form}>
        <MoneyField name="price" label="Precio" />
        <button type="button" onClick={() => changed(form.getValues('price'))}>
          Leer
        </button>
      </FormProvider>
    )
  }
  render(<Form />)
  await act(async () => {
    fireEvent.change(screen.getByLabelText('Precio'), { target: { value: '10,000.50' } })
  })
  expect(screen.getByLabelText('Precio')).toHaveValue('10,000.50')
  fireEvent.click(screen.getByRole('button', { name: 'Leer' }))
  expect(changed).toHaveBeenLastCalledWith('10000.50')
})
