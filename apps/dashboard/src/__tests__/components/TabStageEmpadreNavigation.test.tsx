import { fireEvent, render, screen } from '@testing-library/react'
import TabStageEmpadre from '@/components/Dashboard/Animals/tabStages/TabStageEmpadre'

jest.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}))
jest.mock('@/components/BreedingCard', () => () => null)
jest.mock('@/components/BreedingTable', () => ({ records }: any) => (
  <div>
    {records.map((r: any) => (
      <p key={r.id}>{r.id}</p>
    ))}
  </div>
))
jest.mock('@/components/onboarding/ModalOnboarding', () => () => null)
jest.mock('@/hooks/useUserPreferences', () => ({
  useUserPreferences: () => ({
    duplicateEmpadreWarningDismissed: true,
    setDuplicateEmpadreWarningDismissed: jest.fn(),
  }),
}))

it('separa En curso y Terminados y abre Terminados por URL', () => {
  window.history.replaceState({}, '', '/?breedings-section=terminados')
  render(
    <TabStageEmpadre
      {...({
        orderedBreedings: {
          needPregnancyConfirmation: [{ id: 'Activo' }],
          terminated: [{ id: 'Finalizado' }],
        },
        animals: [],
        duplicateEmpadreFemales: [],
      } as any)}
    />,
  )
  expect(screen.getByText('Finalizado')).toBeInTheDocument()
  expect(screen.queryByText('Activo')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('tab', { name: /En curso/ }))
  expect(screen.getByText('Activo')).toBeInTheDocument()
  expect(screen.queryByText('Finalizado')).not.toBeInTheDocument()
})
