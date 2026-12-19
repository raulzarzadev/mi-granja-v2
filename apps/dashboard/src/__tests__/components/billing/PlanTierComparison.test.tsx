import { fireEvent, render, screen } from '@testing-library/react'
import { PlanTierComparison } from '@/components/billing/PlanTierComparison'
import { PLAN_TIERS } from '@/types/billing'

jest.mock('@/lib/firebase', () => ({ auth: { currentUser: { getIdToken: async () => 'token' } } }))
it('compara planes visibles y límites IA configurados sin mostrar costos internos', async () => {
  jest.mocked(fetch).mockResolvedValue({
    ok: true,
    json: async () => ({
      aiMonthlyUsd: { free: 1, inicial: 1, basico: 1, pro: 8, rancho: 12, empresarial: 96 },
    }),
  } as Response)
  const tiers = PLAN_TIERS.map((tier) => ({
    ...tier,
    isVisible: ['free', 'pro', 'rancho'].includes(tier.id),
  }))
  const onSelect = jest.fn()
  render(
    <PlanTierComparison
      tiers={tiers}
      currentTierId="free"
      requiredTierId="pro"
      onSelect={onSelect}
    />,
  )
  expect(await screen.findByText('USD 8 al mes')).toBeInTheDocument()
  expect(screen.getAllByText('USD 1 al mes')).toHaveLength(1)
  expect(screen.getByText('USD 12 al mes')).toBeInTheDocument()
  expect(screen.queryByRole('columnheader', { name: 'Inicial' })).not.toBeInTheDocument()
  expect(screen.getByText('Se renueva el primer día del mes')).toBeInTheDocument()
  fireEvent.click(screen.getAllByRole('button', { name: 'Subir de plan' })[0])
  expect(onSelect).toHaveBeenCalledWith('pro')
})
