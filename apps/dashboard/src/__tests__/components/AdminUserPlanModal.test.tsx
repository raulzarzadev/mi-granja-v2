import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import AdminDashboardWithNavigation from '@/components/admin/AdminDashboardWithNavigation'
import AdminUserPlanModal from '@/components/admin/AdminUserPlanModal'

jest.mock('@/components/Modal', () => ({
  Modal: ({ children, footer }: any) => (
    <div>
      {children}
      {footer}
    </div>
  ),
}))
jest.mock('@/components/LoadingSpinner', () => () => <span>Cargando</span>)
jest.mock('@/components/AppFeedbackProvider', () => ({
  useAppFeedback: () => ({ notify: jest.fn() }),
}))
jest.mock('@/lib/firebase', () => ({ auth: { currentUser: { getIdToken: async () => 'token' } } }))
const fetchMock = jest.fn()
const tiers = [
  { id: 'free', label: 'Sin costo', description: 'Hasta 25 animales', priceUsd: 0 },
  {
    id: 'pro',
    label: 'Profesional configurado',
    description: 'De 26 a 900 animales',
    priceUsd: 37.5,
  },
  {
    id: 'empresarial',
    label: 'Acuerdo privado',
    description: 'Más de 900 animales',
    priceUsd: null,
    isVisible: false,
  },
]
const aiMonthlyUsd = { free: 1, inicial: 1, basico: 1, pro: 8, rancho: 12, empresarial: 96 }
const usage = {
  tierId: 'free',
  requiredTierId: 'pro',
  animalCount: 30,
  actualFarmCount: 2,
  actualCollaboratorCount: 3,
}
const ok = (data: unknown) => ({ ok: true, json: async () => data })
beforeEach(() => {
  fetchMock.mockReset()
  global.fetch = fetchMock
  fetchMock.mockImplementation(async (url: string, options: any) =>
    options?.method === 'POST'
      ? ok({ success: true })
      : url.includes('billing-config')
        ? ok({ tiers, aiMonthlyUsd })
        : ok(usage),
  )
})
it('uses configured names, ranges and prices and saves only the manual assignment', async () => {
  const onClose = jest.fn()
  const onSaved = jest.fn().mockResolvedValue(undefined)
  render(
    <AdminUserPlanModal
      userId="client"
      email="client@example.com"
      onClose={onClose}
      onSaved={onSaved}
    />,
  )
  const select = await screen.findByRole('combobox', { name: 'Plan asignado' })
  expect(
    screen.getByText('Plan requerido por inventario: Profesional configurado.'),
  ).toBeInTheDocument()
  fireEvent.click(select)
  expect(
    await screen.findByRole('option', { name: /Sin costo.*USD 1 al mes/s }),
  ).toBeInTheDocument()
  expect(
    screen.getByRole('option', { name: /Profesional configurado.*USD 8 al mes/s }),
  ).toBeInTheDocument()
  expect(
    screen.getByRole('option', { name: /Acuerdo privado.*USD 96 al mes/s }),
  ).toBeInTheDocument()
  expect(
    screen.getByRole('option', { name: /Acuerdo privado — Precio a convenir \(oculto\)/ }),
  ).toBeInTheDocument()
  fireEvent.click(screen.getByRole('option', { name: /Profesional configurado — \$37.5 USD\/mes/ }))
  expect(screen.getByText('IA · USD 8 al mes')).toBeInTheDocument()
  expect(screen.getByText('De 26 a 900 animales')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/admin/billing',
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ userId: 'client', tierId: 'pro' }),
    }),
  )
  expect(
    fetchMock.mock.calls.some(([url]) => url.includes('checkout') || url.includes('stripe')),
  ).toBe(false)
  expect(onClose).toHaveBeenCalledTimes(1)
})
it('blocks saving when configuration fails and allows retry', async () => {
  fetchMock.mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({ ok: false })
  render(
    <AdminUserPlanModal
      userId="client"
      email="client@example.com"
      onClose={() => {}}
      onSaved={async () => {}}
    />,
  )
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo cargar')
  expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
  expect(await screen.findByRole('combobox')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Guardar' })).toBeEnabled()
})
it('preserves the selection on save failure and prevents duplicate submissions', async () => {
  fetchMock.mockImplementation(async (url: string, options: any) =>
    options?.method === 'POST'
      ? { ok: false }
      : url.includes('billing-config')
        ? ok({ tiers, aiMonthlyUsd })
        : ok(usage),
  )
  const onClose = jest.fn()
  render(
    <AdminUserPlanModal
      userId="client"
      email="client@example.com"
      onClose={onClose}
      onSaved={async () => {}}
    />,
  )
  await screen.findByRole('combobox')
  const save = screen.getByRole('button', { name: 'Guardar' })
  fireEvent.click(save)
  fireEvent.click(save)
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar')
  expect(screen.getByRole('combobox')).toHaveTextContent('Sin costo')
  expect(fetchMock.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(1)
  expect(onClose).not.toHaveBeenCalled()
})

it('muestra el consumo histórico del usuario y distingue costos parciales', async () => {
  fetchMock
    .mockResolvedValueOnce(ok(usage))
    .mockResolvedValueOnce(ok({ tiers, aiMonthlyUsd }))
    .mockResolvedValueOnce(ok({ usage: { queries: 3, tokens: 12345, cost: 0.1234, missing: 1 } }))
  render(
    <AdminUserPlanModal
      userId="client"
      email="client@example.com"
      onClose={jest.fn()}
      onSaved={jest.fn()}
    />,
  )
  expect(await screen.findByText('Consumo histórico de IA')).toBeInTheDocument()
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/admin/ai-access?userId=client',
    expect.objectContaining({ cache: 'no-store' }),
  )
  expect(screen.getByText('3 consultas · 12,345 tokens')).toBeInTheDocument()
  expect(screen.getByText('0.1234 USD').parentElement).toHaveTextContent('parcial')
  expect(screen.getByText('1 consulta sin costo informado.')).toBeInTheDocument()
})

it('permite guardar y reintentar si falla IA sin mostrar un costo ficticio', async () => {
  fetchMock
    .mockResolvedValueOnce(ok(usage))
    .mockResolvedValueOnce(ok({ tiers, aiMonthlyUsd }))
    .mockResolvedValueOnce({ ok: false })
    .mockResolvedValueOnce(ok({ usage: { queries: 2, tokens: 420, cost: 0, missing: 2 } }))
  render(
    <AdminUserPlanModal
      userId="client"
      email="client@example.com"
      onClose={jest.fn()}
      onSaved={jest.fn()}
    />,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }))
  expect(screen.getByRole('button', { name: 'Guardar' })).toBeEnabled()
  expect(await screen.findByText('2 consultas sin costo informado.')).toBeInTheDocument()
  expect(screen.queryByText('0.0000 USD')).not.toBeInTheDocument()
})

jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { email: 'admin@example.com' } }) }))
jest.mock('@/components/admin/AdminAiConfig', () => () => null)
jest.mock('@/components/admin/AdminPricing', () => () => null)
jest.mock('@/components/admin/AdminUserActions', () => () => null)
jest.mock('@/components/admin/AdminFarmProfileCharts', () => () => null)
jest.mock('firebase/firestore', () => ({
  collection: (_db: unknown, name: string) => name,
  getDocs: async (name: string) => ({
    docs: name === 'users' ? [{ id: 'client', data: () => ({ email: 'client@example.com' }) }] : [],
  }),
}))

it('muestra el consumo al abrir Gestionar Plan desde la ficha de Usuarios de /admin', async () => {
  fetchMock
    .mockResolvedValueOnce(ok(usage))
    .mockResolvedValueOnce(ok({ tiers, aiMonthlyUsd }))
    .mockResolvedValueOnce(ok({ usage: { queries: 4, tokens: 520, cost: 0.01, missing: 0 } }))
  render(<AdminDashboardWithNavigation />)
  fireEvent.click(await screen.findByText('Usuarios'))
  fireEvent.click(screen.getByText('client@example.com'))
  fireEvent.click(screen.getByRole('button', { name: 'Gestionar Plan' }))
  expect(await screen.findByText('4 consultas · 520 tokens')).toBeInTheDocument()
  expect(screen.getByText('0.0100 USD')).toBeInTheDocument()
})
