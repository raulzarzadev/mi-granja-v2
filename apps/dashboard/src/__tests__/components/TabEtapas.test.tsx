import { render, screen } from '@testing-library/react'
import TabEtapas from '@/components/Dashboard/Animals/tabs/TabEtapas'

jest.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}))

it('oculta etapas vacías y elige la primera disponible cuando cambian los filtros', () => {
  window.history.replaceState({}, '', '/?animals-etapas=juvenil')
  const stages = (count: number) => [
    { label: 'Cría', count: 0, content: 'Crías' },
    { label: 'Engorda', count: 2, content: 'En engorda' },
    { label: 'Juvenil', count, content: 'Jóvenes' },
    { label: 'Perdidos', count: 0, content: 'Sin localizar' },
  ]
  const { rerender } = render(<TabEtapas etapasTabs={stages(19)} />)
  expect(screen.getByText('Jóvenes')).toBeInTheDocument()
  expect(screen.queryByText(/Perdidos|Cría/)).not.toBeInTheDocument()
  rerender(<TabEtapas etapasTabs={stages(0)} />)
  expect(screen.getByText('En engorda')).toBeInTheDocument()
  expect(screen.queryByText(/Juvenil/)).not.toBeInTheDocument()
  rerender(<TabEtapas etapasTabs={stages(0).map((stage) => ({ ...stage, count: 0 }))} />)
  expect(screen.getByRole('status')).toHaveTextContent('No hay animales')
  expect(screen.queryByRole('tab')).not.toBeInTheDocument()
})
