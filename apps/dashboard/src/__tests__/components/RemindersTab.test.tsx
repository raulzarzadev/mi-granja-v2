import { fireEvent, render, screen, within } from '@testing-library/react'
import RemindersTab from '@/components/RemindersTab'

const day = (offset: number) => {
  const d = new Date()
  d.setHours(12, 0, 0, 0)
  d.setDate(d.getDate() + offset)
  return d
}

const reminders = [
  { id: 'r1', title: 'Pesaje lote', dueDate: day(-2), completed: false },
  { id: 'r2', title: 'Vacuna triple', dueDate: day(0), completed: false },
  { id: 'r3', title: 'Revisión', dueDate: day(20), completed: false },
  { id: 'r4', title: 'Desparasitar', dueDate: day(-5), completed: true },
]

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}))
beforeEach(() => window.history.replaceState({}, '', '/'))
jest.mock('@/hooks/useReminders', () => ({
  useReminders: () => ({
    reminders,
    isLoading: false,
    markAsCompleted: jest.fn(),
    markAnimalCompleted: jest.fn(),
    deleteReminder: jest.fn(),
  }),
}))
jest.mock('@/hooks/useAnimalCRUD', () => ({ useAnimalCRUD: () => ({ animals: [] }) }))
jest.mock('@/components/RegisterBirthFromStage', () => ({ __esModule: true, default: () => null }))
jest.mock('@/components/WeanedAnimal', () => ({ ModalWeanAnimal: () => null }))
const farmTasks: any[] = []
jest.mock('@/hooks/useFarmPendingTasks', () => ({ useFarmPendingTasks: () => farmTasks }))
jest.mock('@/components/FarmTaskRow', () => ({
  __esModule: true,
  FarmTaskModal: () => null,
  default: ({ task }: { task: { kind: string; animal: { animalNumber: string } } }) => (
    <p>{`${task.kind} ${task.animal.animalNumber}`}</p>
  ),
}))
jest.mock('@/components/HealthRemindersCard', () => ({ __esModule: true, default: () => null }))
jest.mock('@/components/ReminderRow', () => ({
  __esModule: true,
  REMINDER_TYPE_ICONS: {},
  ReminderDetailModal: () => null,
  default: ({ reminder }: { reminder: { title: string } }) => <p>{reminder.title}</p>,
}))

it('muestra una tabla con vencidos primero y completados aparte', () => {
  render(<RemindersTab />)
  const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1)
  expect(
    rows.map(
      (row) => within(row).getByRole('button').querySelector('span:last-child')?.textContent,
    ),
  ).toEqual(['Pesaje lote', 'Vacuna triple', 'Revisión'])
  expect(screen.queryByText('Desparasitar')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /Completados \(1\)/ }))
  expect(screen.getByText('Desparasitar')).toBeInTheDocument()
})

it('filtra con el buscador', () => {
  render(<RemindersTab />)
  const input = screen.getByRole('searchbox', { name: /Buscar recordatorios/ })
  expect(input.closest('[data-dashboard-search]')).toBeInTheDocument()
  fireEvent.change(input, { target: { value: 'vacuna' } })
  expect(screen.getByText('Vacuna triple')).toBeInTheDocument()
  expect(screen.queryByText('Revisión')).not.toBeInTheDocument()
})

it('intercala partos, destetes y recordatorios por su fecha', () => {
  farmTasks.push(
    { id: 'p1', kind: 'parto', animal: { animalNumber: '02-R' }, dueDate: day(-3), daysUntil: -3 },
    { id: 'd1', kind: 'destete', animal: { animalNumber: '05-C' }, dueDate: day(4), daysUntil: 4 },
  )
  render(<RemindersTab />)
  const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1)
  expect(
    rows.map(
      (row) => within(row).getByRole('button').querySelector('span:last-child')?.textContent,
    ),
  ).toEqual(['Parto · 02-R', 'Pesaje lote', 'Vacuna triple', 'Destete · 05-C', 'Revisión'])
  farmTasks.length = 0
})

it('permite navegar a Partos y Destetes mediante sus pestañas', () => {
  farmTasks.push(
    { id: 'p1', kind: 'parto', animal: { animalNumber: '02-R' }, dueDate: day(-3), daysUntil: -3 },
    { id: 'd1', kind: 'destete', animal: { animalNumber: '05-C' }, dueDate: day(4), daysUntil: 4 },
  )
  render(<RemindersTab />)
  fireEvent.click(screen.getByRole('tab', { name: /Partos/ }))
  expect(screen.getByText('Parto · 02-R')).toBeInTheDocument()
  expect(screen.queryByText('Destete · 05-C')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('tab', { name: /Destetes/ }))
  expect(screen.getByText('Destete · 05-C')).toBeInTheDocument()
  expect(screen.queryByText('Parto · 02-R')).not.toBeInTheDocument()
  farmTasks.length = 0
})

it('cuenta solo vencidos en las pestañas y conserva próximos en la tabla', () => {
  farmTasks.push(
    { id: 'p1', kind: 'parto', animal: { animalNumber: '02-R' }, dueDate: day(-3), daysUntil: -3 },
    { id: 'd1', kind: 'destete', animal: { animalNumber: '05-C' }, dueDate: day(4), daysUntil: 4 },
  )
  render(<RemindersTab />)
  expect(screen.getByRole('tab', { name: /Todos/ })).toHaveTextContent('2')
  expect(screen.getByRole('tab', { name: /Partos/ })).toHaveTextContent('1')
  expect(screen.getByRole('tab', { name: /Destetes/ })).toHaveTextContent(/^Destetes$/)
  expect(screen.queryByRole('tab', { name: /Recordatorios/ })).toBeNull()
  expect(screen.getByRole('table')).toHaveTextContent('Revisión')
  expect(screen.getByRole('table')).toHaveTextContent('Destete · 05-C')
  farmTasks.length = 0
})

it('ordena por fecha al pulsar la cabecera conservando vencidos primero', () => {
  render(<RemindersTab />)
  const header = screen.getByRole('columnheader', { name: /Vencimiento/ })
  expect(header).toHaveAttribute('aria-sort', 'ascending')
  fireEvent.click(screen.getByRole('button', { name: /Vencimiento/ }))
  expect(header).toHaveAttribute('aria-sort', 'descending')
  const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1)
  expect(
    rows.map(
      (row) => within(row).getByRole('button').querySelector('span:last-child')?.textContent,
    ),
  ).toEqual(['Pesaje lote', 'Revisión', 'Vacuna triple'])
})

it('muestra las cuatro columnas solicitadas y creación desconocida para tareas calculadas', () => {
  farmTasks.push({
    id: 'p1',
    kind: 'parto',
    animal: { animalNumber: '02-R' },
    dueDate: day(-3),
    daysUntil: -3,
  })
  render(<RemindersTab />)
  expect(
    screen
      .getAllByRole('columnheader')
      .map((header) => header.textContent?.replace(/[↑↓↕]/g, '').trim()),
  ).toEqual(['Creado hace', 'Vencimiento', 'Tipo', 'Animal(es)'])
  expect(
    screen.getAllByTitle('Pendiente calculado sin fecha de creación propia').length,
  ).toBeGreaterThan(0)
  farmTasks.length = 0
})

it('cuenta el destete una vez aunque el aviso sea de medianoche y conserva otros avisos', () => {
  const dueDate = day(-2)
  dueDate.setHours(0, 0, 0, 0)
  const aviso = {
    id: 'aviso',
    title: 'Destete pendiente: 697-V',
    animalNumbers: ['697-V'],
    dueDate,
    completed: false,
  }
  reminders.push(aviso, { ...aviso, id: 'otro', title: 'Revisar peso de 697-V' })
  farmTasks.push({
    id: 'd',
    kind: 'destete',
    animal: { animalNumber: '697-V' },
    dueDate: day(-2),
    daysUntil: -2,
  })
  try {
    render(<RemindersTab />)
    expect(screen.getByRole('tab', { name: /Todos/ })).toHaveTextContent('3')
    expect(screen.getByText('Destete · 697-V')).toBeInTheDocument()
    expect(screen.queryByText(aviso.title)).toBeNull()
    expect(screen.getByText('Revisar peso de 697-V')).toBeInTheDocument()
  } finally {
    reminders.splice(-2)
    farmTasks.length = 0
  }
})
