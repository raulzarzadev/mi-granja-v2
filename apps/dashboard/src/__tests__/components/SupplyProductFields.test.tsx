import type { SupplyPurchaseInput } from '@mi-granja/shared/types/supplies'
import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import SupplyProductFields from '@/components/inputs/SupplyProductFields'

const changed = jest.fn()
function Form() {
  const [value, setValue] = useState<SupplyPurchaseInput>({
    name: 'Maíz',
    unit: 'kg',
    quantityMilli: 0,
  })
  return (
    <SupplyProductFields
      category="feed"
      items={[]}
      value={value}
      onChange={(next) => {
        changed(next.quantityMilli)
        setValue(next)
      }}
    />
  )
}
it('separa miles, conserva el valor real y completa dos decimales al salir', () => {
  render(<Form />)
  const input = screen.getByLabelText('Cantidad')
  fireEvent.change(input, { target: { value: '10000' } })
  expect(input).toHaveValue('10,000')
  expect(changed).toHaveBeenLastCalledWith(10000000)
  fireEvent.blur(input)
  expect(input).toHaveValue('10,000.00')
  fireEvent.change(input, { target: { value: '10,000.50' } })
  expect(input).toHaveValue('10,000.50')
  expect(changed).toHaveBeenLastCalledWith(10000500)
  fireEvent.change(input, { target: { value: '10,000.501' } })
  expect(input).toHaveValue('10,000.50')
  fireEvent.change(input, { target: { value: '10,000.' } })
  expect(changed).toHaveBeenLastCalledWith(10000000)
})
