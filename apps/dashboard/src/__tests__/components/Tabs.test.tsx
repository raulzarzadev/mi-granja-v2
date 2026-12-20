import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import Tabs, { useSidebarSubItems } from '@/components/Tabs'

jest.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}))

const FilterSection = () => {
  const [type, setType] = useState(0)
  useSidebarSubItems({
    labels: ['Todos', 'Sanidad'],
    badges: [3, 1],
    activeIndex: type,
    onSelect: setType,
  })
  return <p>Filtro activo: {type}</p>
}

const renderNested = () =>
  render(
    <Tabs
      tabsId="main"
      sidebarOnDesktop
      tabs={[
        {
          label: 'Granja',
          content: (
            <Tabs
              tabsId="farm"
              tabs={[
                { label: 'Resumen', content: <p>Panel resumen</p> },
                { label: 'Ventas', content: <p>Panel ventas</p> },
              ]}
            />
          ),
        },
        { label: 'Perfil', content: <p>Panel perfil</p> },
      ]}
    />,
  )

describe('Tabs sidebarOnDesktop', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/')
  })

  it('muestra los sub-tabs del tab activo en el menú lateral', () => {
    renderNested()
    // Horizontal (role=tab) + menú lateral (button)
    expect(screen.getByRole('tab', { name: 'Ventas' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ventas' })).toBeInTheDocument()
    expect(screen.getByText('Panel resumen')).toBeInTheDocument()
  })

  it('el menú lateral cambia el sub-tab del contenido', () => {
    renderNested()
    const sidebarVentas = screen.getByRole('button', { name: 'Ventas' })
    act(() => fireEvent.click(sidebarVentas))
    expect(screen.getByText('Panel ventas')).toBeInTheDocument()
    expect(sidebarVentas).toHaveAttribute('aria-current', 'page')
    expect(window.location.search).toContain('farm=ventas')
  })

  it('el tab horizontal sincroniza el menú lateral', () => {
    renderNested()
    act(() => fireEvent.click(screen.getByRole('tab', { name: 'Ventas' })))
    const sidebarVentas = screen.getByRole('button', { name: 'Ventas' })
    expect(sidebarVentas).toHaveAttribute('aria-current', 'page')
  })

  it('conserva abiertos los sub-tabs al cambiar a otra sección', () => {
    renderNested()
    act(() => fireEvent.click(screen.getByRole('tab', { name: 'Perfil' })))
    expect(screen.getByRole('button', { name: 'Ventas' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ventas' }))
    expect(screen.getByText('Panel ventas')).toBeInTheDocument()
  })

  it('muestra sub-items controlados (filtros) y los selecciona', () => {
    render(
      <Tabs
        tabsId="main"
        sidebarOnDesktop
        tabs={[{ label: 'Registros', content: <FilterSection /> }]}
      />,
    )
    const sanidad = screen.getByRole('button', { name: /Sanidad/ })
    act(() => fireEvent.click(sanidad))
    expect(screen.getByText('Filtro activo: 1')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Sanidad/ })).toHaveAttribute('aria-current', 'page')
  })
})

describe('Tabs bottomOnMobile', () => {
  it('cambia de sección y restaura la selección al navegar atrás', () => {
    window.history.replaceState({}, '', '/')
    render(
      <Tabs
        tabsId="dashboard-main"
        bottomOnMobile
        sidebarOnDesktop
        tabs={[
          { label: '🐄 Animales', content: <p>Inventario de animales</p> },
          { label: '📆 Recordatorios', badgeCount: 3, content: <p>Lista de recordatorios</p> },
          { label: '👤 Perfil', content: <p>Datos del perfil</p> },
        ]}
      />,
    )
    const reminders = screen.getByRole('tab', { name: /Recordatorios/ })
    expect(reminders).toHaveTextContent('3')
    fireEvent.click(reminders)
    expect(reminders).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Lista de recordatorios')
    expect(window.location.search).toContain('dashboard-main=recordatorios')
    act(() => {
      window.history.replaceState({}, '', '/?dashboard-main=animales')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(screen.getByRole('tab', { name: 'Animales' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Inventario de animales')
  })
})

it('sincroniza la sección cuando un enlace de Next cambia los parámetros sin popstate', () => {
  window.history.replaceState({}, '', '/?dashboard-main=empadres')
  const tabs = [
    { label: 'Recordatorios', content: <p>Panel recordatorios</p> },
    { label: 'Empadres', content: <p>Panel empadres</p> },
  ]
  const { rerender } = render(<Tabs tabsId="dashboard-main" tabs={tabs} />)
  expect(screen.getByRole('tab', { name: 'Empadres' })).toHaveAttribute('aria-selected', 'true')
  window.history.pushState({}, '', '/?dashboard-main=recordatorios')
  rerender(<Tabs tabsId="dashboard-main" tabs={tabs} />)
  expect(screen.getByRole('tab', { name: 'Recordatorios' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  expect(screen.getByText('Panel recordatorios')).toBeInTheDocument()
})

it('abre un filtro controlado de una sección inactiva con su controlador recién montado', () => {
  window.history.replaceState({}, '', '/')
  render(
    <Tabs
      tabsId="main"
      sidebarOnDesktop
      tabs={[
        { label: 'Registros', content: <FilterSection /> },
        { label: 'Otra', content: <p>Otra vista</p> },
      ]}
    />,
  )
  fireEvent.click(screen.getByRole('tab', { name: 'Otra' }))
  expect(screen.getByRole('button', { name: /Sanidad/ })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /Sanidad/ }))
  expect(screen.getByText('Filtro activo: 1')).toBeInTheDocument()
})

it('muestra submenús declarados antes de visitar su sección y abre la opción elegida', () => {
  window.history.replaceState({}, '', '/')
  render(
    <Tabs
      tabsId="main"
      sidebarOnDesktop
      tabs={[
        { label: 'Inicio', content: <p>Inicio</p> },
        {
          label: 'Granja',
          sidebarItems: {
            labels: ['Resumen', 'Ventas'],
            slugs: ['resumen', 'ventas'],
            paramKey: 'farm',
          },
          content: (
            <Tabs
              tabsId="farm"
              tabs={[
                { label: 'Resumen', content: <p>Panel resumen</p> },
                { label: 'Ventas', content: <p>Panel ventas</p> },
              ]}
            />
          ),
        },
      ]}
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Ventas' }))
  expect(screen.getByText('Panel ventas')).toBeInTheDocument()
})

it('limita el lateral al espacio disponible debajo del navbar', () => {
  window.history.replaceState({}, '', '/')
  const measure = jest
    .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
    .mockImplementation(function (this: HTMLElement) {
      return {
        top: this.classList.contains('tabs-scrollbar-shell') ? 120 : 0,
        bottom: 0,
        left: 0,
        right: 0,
        width: 0,
        height: 0,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }
    })
  const { container } = render(
    <Tabs sidebarOnDesktop tabs={[{ label: 'Granja', content: <p>Vista</p> }]} />,
  )
  const shell = container.querySelector('.tabs-scrollbar-shell') as HTMLElement
  expect(shell.style.getPropertyValue('--sidebar-available-height')).toBe(
    `${window.innerHeight - 120 - 16}px`,
  )
  measure.mockRestore()
})

it('cierra y vuelve a abrir el submenú al pulsar de nuevo su sección activa', () => {
  window.history.replaceState({}, '', '/')
  renderNested()
  const parent = screen.getByRole('tab', { name: 'Granja' })
  expect(parent).toHaveAttribute('aria-expanded', 'true')
  fireEvent.click(parent)
  expect(parent).toHaveAttribute('aria-expanded', 'false')
  expect(screen.queryByRole('button', { name: 'Ventas' })).not.toBeInTheDocument()
  expect(screen.getByText('Panel resumen')).toBeInTheDocument()
  fireEvent.click(parent)
  expect(parent).toHaveAttribute('aria-expanded', 'true')
  expect(screen.getByRole('button', { name: 'Ventas' })).toBeInTheDocument()
})

it('sincroniza el selector móvil con las pestañas y los enlaces de Animales', () => {
  window.history.replaceState({}, '', '/?dashboard-main=animales&animals-section=todos')
  const labels = ['📊 Estadísticas', '📋 Todos', '🔄 Etapas', '⛳ Áreas']
  render(
    <Tabs
      tabsId="animals-section"
      mobileGridLabel="Vista de animales"
      tabs={labels.map((label, index) => ({
        label,
        mobileOrder: index === 0 ? 40 : undefined,
        content: <p>Contenido {label}</p>,
      }))}
    />,
  )
  const buttons = screen.getAllByRole('button')
  expect(buttons.map((button) => button.textContent)).toEqual([
    'Todos',
    'Etapas',
    'Áreas',
    'Estadísticas',
  ])
  expect(buttons[0]).toHaveAttribute('aria-pressed', 'true')
  fireEvent.click(buttons[1])
  expect(screen.getByRole('tabpanel')).toHaveTextContent('Contenido 🔄 Etapas')
  expect(location.search).toContain('animals-section=etapas')
  expect(location.search).toContain('dashboard-main=animales')
  fireEvent.click(screen.getByRole('tab', { name: /Áreas/ }))
  expect(buttons[2]).toHaveAttribute('aria-pressed', 'true')
  window.history.replaceState({}, '', '/?dashboard-main=animales')
  fireEvent.popState(window)
  expect(buttons[3]).toHaveAttribute('aria-pressed', 'true')
})

it('distingue los submenús móviles anidados sin cambiar la selección del menú principal', () => {
  window.history.replaceState({}, '', '/')
  render(
    <Tabs
      tabsId="animals-section"
      mobileGridLabel="Vista de animales"
      tabs={[
        {
          label: 'Etapas',
          content: (
            <Tabs
              tabsId="animals-etapas"
              mobileGridLabel="Etapas de animales"
              tabs={[
                { label: 'Cría', content: 'Recién nacidos' },
                { label: 'Juvenil', content: 'Destetados' },
              ]}
            />
          ),
        },
      ]}
    />,
  )
  expect(screen.queryByRole('heading', { name: 'Vista de animales' })).not.toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Etapas de animales' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Juvenil' }))
  expect(screen.getByRole('button', { name: 'Etapas' })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('button', { name: 'Juvenil' })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByText('Destetados')).toBeInTheDocument()
})
