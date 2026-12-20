import { fireEvent, render, screen } from '@testing-library/react'
import DataTable from '@/components/DataTable'

it('selecciona entre 359 filas sin recalcular sus celdas', () => {
  const data = Array.from({ length: 359 }, (_, i) => ({ id: String(i + 1) }))
  const renderNumber = jest.fn((animal: { id: string }) => animal.id)
  render(
    <DataTable
      data={data}
      rowKey={(animal) => animal.id}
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

it('muestra todos los resultados ordenados en la tabla y la cuadrícula', () => {
  const data = Array.from({ length: 35 }, (_, i) => ({ id: String(35 - i) }))
  render(
    <DataTable
      data={data}
      rowKey={(row) => row.id}
      defaultSortKey="number"
      columns={[
        {
          key: 'number',
          label: 'Número',
          sortable: true,
          sortFn: (a, b) => Number(a.id) - Number(b.id),
          render: (row) => row.id,
        },
      ]}
      renderCard={(row) => <button type="button">Animal {row.id}</button>}
    />,
  )
  const cells = screen.getAllByRole('cell')
  expect(cells).toHaveLength(35)
  expect(cells[0]).toHaveTextContent(/^1$/)
  expect(screen.queryByLabelText('Filas por página')).not.toBeInTheDocument()
  fireEvent.click(screen.getByText('Número'))
  fireEvent.click(screen.getByTitle('Vista de tarjetas'))
  const tags = screen.getAllByRole('button', { name: /^Animal / })
  expect(tags).toHaveLength(35)
  expect(tags[0]).toHaveTextContent('Animal 35')
})
