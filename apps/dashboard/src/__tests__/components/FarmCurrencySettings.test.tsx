import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import FarmCurrencySettings from '@/components/FarmCurrencySettings'

const updateFarm = jest.fn()
let ownerId = 'owner'
jest.mock('react-redux', () => ({
  useSelector: (select: any) =>
    select({
      farm: { currentFarm: { id: 'f', ownerId, currency: 'MXN' } },
      auth: { user: { id: 'owner' } },
    }),
}))
jest.mock('@/hooks/useFarmCRUD', () => ({ useFarmCRUD: () => ({ updateFarm }) }))
beforeEach(() => {
  ownerId = 'owner'
  jest.clearAllMocks()
})
it('seleccionar no guarda hasta confirmar y guarda la moneda en la granja', async () => {
  updateFarm.mockResolvedValueOnce(undefined)
  render(<FarmCurrencySettings />)
  fireEvent.click(screen.getByLabelText('Moneda'))
  fireEvent.click(screen.getByRole('option', { name: /EUR/ }))
  expect(updateFarm).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
  await waitFor(() => expect(updateFarm).toHaveBeenCalledWith('f', { currency: 'EUR' }))
  expect(await screen.findByRole('status')).toHaveTextContent('Moneda guardada')
})
it('los colaboradores pueden consultar pero no editar la moneda', () => {
  ownerId = 'someone-else'
  render(<FarmCurrencySettings />)
  expect(screen.getByLabelText('Moneda')).toBeDisabled()
  expect(screen.queryByRole('button', { name: 'Guardar' })).not.toBeInTheDocument()
})
