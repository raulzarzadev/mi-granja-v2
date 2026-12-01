import { fireEvent, render, screen } from '@testing-library/react'
import DataTable from '@/components/DataTable'

it('selecciona entre 359 filas sin recalcular sus celdas', () => {
  const data = Array.from({ length: 359 }, (_, i) => ({ id: String(i + 1) }))
  const renderNumber = jest.fn((animal: { id: string }) => animal.id)
  render(
    <DataTable
      data={data}
      rowKey={(animal) => animal.id}
      pageSize={0}
      columns={[{ key: 'number', label: 'Número', render: renderNumber }]}
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Seleccionar' }))
  const boxes = screen.getAllByRole('checkbox')
  expect(boxes).toHaveLength(359)
  renderNumber.mockClear()
  fireEvent.click(boxes[358])
  expect(boxes[358]).toBeChecked()
  expect(renderNumber).not.toHaveBeenCalled()
})
