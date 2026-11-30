import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import SegmentedControl from '@/components/inputs/SegmentedControl'

const options = [
  { value: 'all', label: 'Todos', icon: <svg data-testid="option-icon" />, count: 0 },
  { value: 'male', label: 'Machos' },
  { value: 'female', label: 'Hembras', disabled: true },
]
function Example() {
  const [value, setValue] = useState('all')
  return <SegmentedControl label="Sexo" options={options} value={value} onChange={setValue} />
}
it('mantiene una única selección y cambia al pulsar la opción', () => {
  render(<Example />)
  expect(screen.getByRole('radio', { name: 'Todos 0' })).toBeChecked()
  fireEvent.click(screen.getByRole('radio', { name: 'Machos' }))
  expect(screen.getByRole('radio', { name: 'Machos' })).toBeChecked()
  expect(screen.getByRole('radio', { name: 'Todos 0' })).not.toBeChecked()
  expect(screen.getByRole('radio', { name: 'Hembras' })).toBeDisabled()
  expect(screen.getByTestId('option-icon').parentElement).toHaveAttribute('aria-hidden', 'true')
})
it('permite varias instancias sin mezclar grupos', () => {
  render(
    <>
      <Example />
      <Example />
    </>,
  )
  const choices = screen.getAllByRole('radio', { name: 'Todos 0' })
  expect(choices[0].getAttribute('name')).not.toBe(choices[1].getAttribute('name'))
  fireEvent.click(screen.getAllByRole('radio', { name: 'Machos' })[0])
  expect(choices[1]).toBeChecked()
})
