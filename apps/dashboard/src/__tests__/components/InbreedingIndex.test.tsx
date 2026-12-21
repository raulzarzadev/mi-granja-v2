import { fireEvent, render, screen, within } from '@testing-library/react'
import { AnimalInbreeding, InbreedingIndex } from '@/components/InbreedingIndex'
import { highestOffspringInbreeding } from '@/lib/inbreeding'
import type { Animal } from '@/types/animals'

jest.mock('react-redux', () => ({ useSelector: () => undefined }))
jest.mock('@/lib/analytics/track', () => ({ trackAnimalViewed: jest.fn() }))
jest.mock('@/components/AnimalDetailView', () => ({
  __esModule: true,
  default: ({ animal }: { animal: Animal }) => <p>Ficha de {animal.animalNumber}</p>,
}))
const animal = (id: string, extra: Partial<Animal> = {}) =>
  ({
    id,
    animalNumber: id,
    type: 'oveja',
    gender: 'hembra',
    stage: 'reproductor',
    ...extra,
  }) as Animal
const male = animal('M1', { gender: 'macho', fatherId: 'P' })
const animals = [
  male,
  animal('P', { gender: 'macho', name: 'Sol' }),
  animal('H1', { fatherId: 'P' }),
  animal('H2', { fatherId: 'M1' }),
  animal('H3'),
]
function setup(femaleIds: string[], herd = animals, sire = male) {
  const select = jest.fn()
  render(
    <div onClick={select}>
      <InbreedingIndex
        male={sire}
        animals={herd}
        femaleIds={femaleIds}
        estimate={highestOffspringInbreeding(sire, femaleIds, herd)}
      />
    </div>,
  )
  const button = screen.getByRole('button', { name: /Ver parentesco/ })
  fireEvent.click(button)
  return { select, button, modal: within(screen.getByRole('dialog')) }
}
it('abre solo el parentesco, ordena los cruces y restaura el foco', () => {
  const { select, button, modal } = setup(['H1', 'H3', 'H2'])
  expect(modal.getByRole('button', { name: 'Cerrar modal' })).toBeInTheDocument()
  const rows = modal.getAllByRole('listitem')
  expect(rows).toHaveLength(2)
  expect(rows[0]).toHaveTextContent('H2')
  expect(rows[0]).toHaveTextContent('25 %')
  expect(rows[1]).toHaveTextContent('H1')
  expect(rows[1]).toHaveTextContent('Padre común P · Sol')
  expect(modal.queryByText('H3')).toBeNull()
  fireEvent.click(modal.getByText('Cerrar'))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(button).toHaveFocus()
  expect(select).not.toHaveBeenCalled()
})
it('distingue parentesco desconocido y fichas ausentes', () => {
  const { modal } = setup(['H3', 'faltante'])
  expect(modal.getByText(/Sin parentesco conocido/)).toBeInTheDocument()
  expect(modal.getByText(/sin ficha disponible: 1/)).toBeInTheDocument()
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('abre cada ficha sobre el parentesco y devuelve el foco sin seleccionar el empadre', () => {
  const { select, modal } = setup(['H1', 'H2'])
  for (const number of ['M1', 'H2', 'H1']) {
    const tag = modal.getByRole('button', { name: new RegExp(`^${number}`) })
    tag.focus()
    fireEvent.click(tag)
    const details = screen.getByRole('dialog', { name: 'Detalles del animal' })
    expect(details).toHaveTextContent(`Ficha de ${number}`)
    expect(screen.getAllByRole('dialog')).toHaveLength(2)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(details).not.toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Consanguinidad' })).toBeInTheDocument()
    expect(tag).toHaveFocus()
  }
  expect(select).not.toHaveBeenCalled()
})

it('explica únicamente el cruce elegido, conserva las fichas y restaura la chip', () => {
  const { modal, select } = setup(['H1', 'H2'])
  const chip = modal.getByRole('button', { name: /entre M1 y H1/ })
  chip.focus()
  fireEvent.click(chip)
  const detail = screen.getByRole('dialog', { name: 'Detalle del parentesco' })
  expect(detail).toHaveTextContent('M1 y H1 comparten padre, P · Sol.')
  expect(detail).toHaveTextContent('12.5 %')
  expect(detail).not.toHaveTextContent('H2')
  for (const number of ['M1', 'H1']) {
    const tag = within(detail).getByRole('button', { name: new RegExp(number) })
    tag.focus()
    fireEvent.click(tag)
    expect(screen.getByRole('dialog', { name: 'Detalles del animal' })).toHaveTextContent(
      `Ficha de ${number}`,
    )
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(tag).toHaveFocus()
  }
  fireEvent.click(within(detail).getByRole('button', { name: 'Volver a consanguinidad' }))
  expect(chip).toHaveFocus()
  fireEvent.click(modal.getByRole('button', { name: /entre M1 y H2/ }))
  const direct = screen.getByRole('dialog', { name: 'Detalle del parentesco' })
  expect(direct).toHaveTextContent('M1 es padre de H2.')
  expect(direct).not.toHaveTextContent('Sol')
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.getAllByRole('dialog')).toHaveLength(1)
  expect(select).not.toHaveBeenCalled()
})

it('explica padre y abuelo comunes con las ramas reales y sin repetir ancestros del padre', () => {
  const sire = animal('S', { gender: 'macho', fatherId: 'P', motherId: 'A' })
  const herd = [
    sire,
    animal('H', { fatherId: 'P', motherId: 'B' }),
    animal('P', { animalNumber: '20', name: 'Sol', fatherId: 'X' }),
    animal('X', { name: 'Oculto' }),
    animal('A', { fatherId: '30' }),
    animal('B', { fatherId: 'G' }),
    animal('G', { animalNumber: '30', name: 'Rayo' }),
  ]
  const { modal } = setup(['H'], herd, sire)
  fireEvent.click(modal.getByRole('button', { name: /15.625/ }))
  const detail = screen.getByRole('dialog', { name: 'Detalle del parentesco' })
  expect(detail).toHaveTextContent('S y H comparten padre, 20 · Sol.')
  expect(detail).toHaveTextContent('30 · Rayo es abuelo de ambos.')
  const trees = within(detail).getAllByRole('figure')
  expect(trees).toHaveLength(2)
  const tree = within(trees.find((figure) => within(figure).queryByText('Rayo'))!)
  expect(
    tree.getAllByRole('button').map((button) => button.firstElementChild?.textContent),
  ).toEqual(['30', 'A', 'S', 'B', 'H'])
  fireEvent.click(tree.getByRole('button', { name: 'A' }))
  expect(screen.getByRole('dialog', { name: 'Detalles del animal' })).toHaveTextContent(
    'Ficha de A',
  )
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(detail).toHaveTextContent('12.5 %')
  expect(detail).toHaveTextContent('3.125 %')
  expect(detail).not.toHaveTextContent('Oculto')
})

it('no inventa el nombre de un antepasado sin ficha', () => {
  const { modal } = setup(['H'], [male, animal('H', { fatherId: 'P' })])
  fireEvent.click(modal.getByRole('button', { name: /12.5/ }))
  const detail = screen.getByRole('dialog', { name: 'Detalle del parentesco' })
  expect(detail).toHaveTextContent('falta la ficha')
  expect(detail).not.toHaveTextContent('Sol')
})

it('recalcula la ficha sin reemplazar la estimación guardada al registrar el parto', () => {
  const { rerender } = render(
    <AnimalInbreeding mother={animals[2]} father={male} animals={animals} atBirth={12.5} />,
  )
  const chip = screen.getByRole('button', { name: /Ver parentesco entre M1 y H1/ })
  expect(chip).toHaveTextContent('7/10 · 12.5 %')
  chip.focus()
  fireEvent.click(chip)
  const detail = within(screen.getByRole('dialog', { name: 'Detalle del parentesco' }))
  expect(detail.getByText(/comparten padre, P · Sol/)).toBeInTheDocument()
  fireEvent.click(detail.getByText('Volver a la ficha'))
  expect(chip).toHaveFocus()
  const corrected = animals.map((a) => (a.id === 'H1' ? { ...a, fatherId: 'M1' } : a))
  rerender(
    <AnimalInbreeding mother={corrected[2]} father={male} animals={corrected} atBirth={12.5} />,
  )
  expect(screen.getByRole('button')).toHaveTextContent('9/10 · 25 %')
  expect(screen.getByText('Al registrar el parto · 12.5 %')).toBeInTheDocument()
  rerender(
    <AnimalInbreeding mother={corrected[2]} father={null} animals={corrected} atBirth={12.5} />,
  )
  expect(screen.getByText('Genealogía insuficiente')).toBeInTheDocument()
  expect(screen.getByText('Al registrar el parto · 12.5 %')).toBeInTheDocument()
})
it('distingue una rama vacía de un cruce sin coincidencias y no inventa un histórico', () => {
  const { rerender } = render(
    <AnimalInbreeding mother={animals[4]} father={male} animals={animals} />,
  )
  expect(screen.queryByRole('button')).toBeNull()
  expect(screen.queryByText(/Al registrar el parto/)).toBeNull()
  const mother = animal('H3', { motherId: 'otro' })
  rerender(<AnimalInbreeding mother={mother} father={male} animals={[male, mother]} />)
  expect(screen.getByRole('button')).toHaveTextContent('0/10 · 0 %')
  fireEvent.click(screen.getByRole('button'))
  expect(screen.getByText(/Sin parentesco conocido/)).toBeInTheDocument()
})

it('une ramas de distinta longitud sin inventar una ficha compartida', () => {
  const sire = animal('dea-25', { gender: 'macho', motherId: '247-A' })
  const herd = [
    sire,
    animal('247-A', { fatherId: 'missing' }),
    animal('120-A', { fatherId: 'missing' }),
  ]
  const { modal } = setup(['120-A'], herd, sire)
  fireEvent.click(modal.getByRole('button', { name: /6.25/ }))
  const tree = within(screen.getByRole('figure', { name: 'Árbol de parentesco' }))
  expect(tree.getByText('Sin ficha')).toBeVisible()
  expect(tree.getAllByRole('button')).toHaveLength(3)
  expect(tree.getByText('247-A')).toBeVisible()
  expect(tree.getByText('120-A')).toBeVisible()
  expect(tree.getByText('dea-25')).toBeVisible()
})
